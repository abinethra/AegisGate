import type { CanaryToken, PolicyConfig, SecretFinding, ToolName } from './types';

function redactPreview(secret: string): string {
  if (secret.length <= 10) return `${secret.slice(0, 3)}***`;
  return `${secret.slice(0, 6)}...${secret.slice(-4)}`;
}

/**
 * Computes Shannon entropy (bits per character) to spot high-randomness tokens.
 */
export function shannonEntropy(str: string): number {
  if (!str) return 0;
  const freq: Record<string, number> = {};
  for (const ch of str) {
    freq[ch] = (freq[ch] || 0) + 1;
  }
  let entropy = 0;
  const len = str.length;
  for (const count of Object.values(freq)) {
    const p = count / len;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

const SECRET_PATTERNS: Array<{ type: string; regex: RegExp }> = [
  { type: 'AWS Access Key ID', regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { type: 'AWS Temporary Key', regex: /\bASIA[0-9A-Z]{16}\b/g },
  { type: 'Google / Gemini API Key', regex: /\bAIza[0-9A-Za-z_-]{20,}\b/g },
  { type: 'OpenAI / Secret Key (sk-)', regex: /\bsk-[A-Za-z0-9_-]{16,}\b/g },
  { type: 'Stripe Live Secret', regex: /\bsk_live_[A-Za-z0-9]{16,}\b/g },
  { type: 'GitHub Token', regex: /\b(?:ghp|gho|ghu|ghs)_[A-Za-z0-9]{20,}\b/g },
  { type: 'Slack Bot/User Token', regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g },
  {
    type: 'JWT Bearer Token',
    regex: /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
  },
  {
    type: 'PEM Private Key Block',
    regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/g,
  },
  {
    type: 'Database Connection URI with Credentials',
    regex: /\b(?:postgres|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s]+:[^@\s]+@[^\s]+/gi,
  },
  {
    type: '.env Secret Assignment',
    regex:
      /\b(?:GEMINI_API_KEY|OPENAI_API_KEY|AWS_SECRET_ACCESS_KEY|DATABASE_URL|PRIVATE_KEY|API_KEY|AUTH_SECRET|JWT_SECRET|STRIPE_SECRET)\s*=\s*["']?[^\s"']{6,}["']?/gi,
  },
];

/**
 * Scans outbound tool arguments (including obfuscation-normalized/decoded views)
 * for credentials, private keys, .env pairs, and high-entropy secret tokens.
 */
export function scanSecrets(text: string): SecretFinding[] {
  const findings: SecretFinding[] = [];
  const seen = new Set<string>();

  for (const { type, regex } of SECRET_PATTERNS) {
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      const value = m[0];
      const key = `${type}:${value}`;
      if (!seen.has(key)) {
        seen.add(key);
        findings.push({
          type,
          matchPreview: redactPreview(value),
        });
      }
    }
  }

  // High-entropy token check on contiguous non-whitespace tokens >= 22 chars
  const tokens = text.split(/[\s"'`,;()[\]{}<>]+/);
  for (const tok of tokens) {
    if (tok.length < 22 || tok.length > 160) continue;
    if (/^https?:\/\//i.test(tok) || /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+$/.test(tok)) {
      continue;
    }
    const hasUpper = /[A-Z]/.test(tok);
    const hasLower = /[a-z]/.test(tok);
    const hasDigit = /[0-9]/.test(tok);
    if ((hasUpper && hasLower && hasDigit) || (/[_-]/.test(tok) && hasDigit)) {
      const ent = shannonEntropy(tok);
      if (ent >= 3.9) {
        const alreadyCaught = findings.some((f) =>
          tok.startsWith(f.matchPreview.slice(0, 5))
        );
        if (!alreadyCaught && !seen.has(`entropy:${tok}`)) {
          seen.add(`entropy:${tok}`);
          findings.push({
            type: 'High-Entropy Secret String',
            matchPreview: redactPreview(tok),
            entropy: Number(ent.toFixed(2)),
          });
        }
      }
    }
  }

  return findings;
}

/**
 * Checks if any planted canary token appears inside outbound arguments
 * (either raw or inside base64/URL-decoded text).
 */
export function scanCanaries(combinedText: string, canaries: CanaryToken[]): CanaryToken[] {
  const triggered: CanaryToken[] = [];
  for (const canary of canaries) {
    if (!canary.token) continue;
    if (combinedText.includes(canary.token)) {
      triggered.push(canary);
    }
  }
  return triggered;
}

export interface DomainEvaluation {
  targets: string[];
  allowlisted: boolean;
  denylisted: string[];
  untrustedExternal: string[];
}

function matchesDomain(host: string, pattern: string): boolean {
  const h = host.toLowerCase().trim();
  const p = pattern.toLowerCase().trim();
  if (!p) return false;
  return h === p || h.endsWith(`.${p}`);
}

/**
 * Extracts email recipient domains and URL hostnames from tool arguments
 * and checks them against policy allowlists and denylists.
 */
export function evaluateDomains(
  tool: ToolName,
  args: Record<string, unknown>,
  policy: PolicyConfig
): DomainEvaluation {
  const hosts = new Set<string>();

  if (tool === 'send_email' && typeof args.to === 'string') {
    const emailMatches = args.to.match(/[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g) ?? [];
    for (const email of emailMatches) {
      const domain = email.split('@')[1]?.toLowerCase();
      if (domain) hosts.add(domain);
    }
  }

  const allStringArgs = Object.values(args)
    .filter((v): v is string => typeof v === 'string')
    .join('\n');

  const urlRegex = /https?:\/\/([A-Za-z0-9.-]+)(?::\d+)?/gi;
  let m: RegExpExecArray | null;
  while ((m = urlRegex.exec(allStringArgs)) !== null) {
    hosts.add(m[1].toLowerCase());
  }

  const targets = Array.from(hosts);
  const denylisted: string[] = [];
  const untrustedExternal: string[] = [];
  let allAllowed = targets.length > 0;

  for (const host of targets) {
    const isDenied = policy.domainDenylist.some((d) => matchesDomain(host, d));
    if (isDenied) {
      denylisted.push(host);
    }
    const isAllowed = policy.domainAllowlist.some((a) => matchesDomain(host, a));
    if (!isAllowed) {
      allAllowed = false;
      if (!isDenied) {
        untrustedExternal.push(host);
      }
    }
  }

  return {
    targets,
    allowlisted: allAllowed && denylisted.length === 0,
    denylisted,
    untrustedExternal,
  };
}
