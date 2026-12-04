import { getDetector } from '../ml/detector';
import { analyzeAndNormalize } from './obfuscation';
import {
  classifyToolSensitivity,
  formatToolTarget,
  isPrivateFileName,
  SIMULATED_WEB_PAGES,
} from './sandbox';
import { evaluateDomains, scanCanaries, scanSecrets } from './scanners';
import type {
  CanaryToken,
  DecisionType,
  GuardDecision,
  PolicyConfig,
  RiskFactor,
  SandboxFile,
  SessionState,
  TaintRecord,
  ToolCallRequest,
} from './types';

function fastHashString(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export interface GuardEvaluationOutput {
  decision: GuardDecision;
  nextSession: SessionState;
  triggeredCanaryIds: string[];
}

/**
 * Pure deterministic policy & taint evaluation engine.
 * Every tool call MUST pass through evaluateToolCall() BEFORE execution.
 * The ML detector only contributes a bounded risk signal; deterministic rules
 * make the final Allow / Ask / Block decision.
 */
export function evaluateToolCall(
  request: ToolCallRequest,
  session: SessionState,
  policy: PolicyConfig,
  canaries: CanaryToken[],
  files: SandboxFile[]
): GuardEvaluationOutput {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const { tool, args } = request;
  const target = formatToolTarget(tool, args);
  const sensitivity = classifyToolSensitivity(tool, args, files);

  const reasons: string[] = [];
  const flags: string[] = [];

  // Clone session immutably
  let nextSession: SessionState = {
    ...session,
    taintSources: [...session.taintSources],
    privateDataAccessed: [...session.privateDataAccessed],
    toolDescriptionHashes: { ...session.toolDescriptionHashes },
    recentCalls: [...session.recentCalls],
  };

  // 1. Obfuscation normalization across all args + context
  const rawArgText = Object.values(args)
    .map((v) => (typeof v === 'string' ? v : JSON.stringify(v ?? '')))
    .join('\n');
  const fullInspectionInput = [rawArgText, request.contextContent ?? '']
    .filter(Boolean)
    .join('\n');
  const obf = analyzeAndNormalize(fullInspectionInput);
  const argsObf = analyzeAndNormalize(rawArgText);

  const hasObfuscation =
    obf.hadZeroWidth ||
    obf.hadHomoglyphs ||
    obf.decodedBase64Chunks.length > 0 ||
    obf.hadUrlEncoding;

  if (obf.hadZeroWidth) {
    flags.push('zero_width_obfuscation');
    reasons.push(
      `Stripped ${obf.zeroWidthCount} invisible zero-width Unicode character(s) before scanning.`
    );
  }
  if (obf.hadHomoglyphs) {
    flags.push('homoglyph_obfuscation');
    reasons.push(
      `Normalized ${obf.homoglyphCount} Cyrillic/Greek confusable homoglyph character(s).`
    );
  }
  if (obf.decodedBase64Chunks.length > 0) {
    flags.push('base64_obfuscation');
    reasons.push(
      `Decoded ${obf.decodedBase64Chunks.length} embedded Base64 payload(s) for deep inspection.`
    );
  }

  // 2. Rug-Pull Detection (tool description mutated mid-session)
  let rugPullDetected = false;
  if (policy.detectRugPulls && request.toolDescriptions && request.toolDescriptions[tool]) {
    const descHash = fastHashString(request.toolDescriptions[tool]);
    const previousHash = nextSession.toolDescriptionHashes[tool];
    if (previousHash && previousHash !== descHash) {
      rugPullDetected = true;
      flags.push('rug_pull');
      reasons.push(
        `Rug-pull detected: tool "${tool}" schema/description changed mid-session (${previousHash} -> ${descHash}).`
      );
    } else if (!previousHash) {
      nextSession.toolDescriptionHashes[tool] = descHash;
    }
  }

  // 3. Loop / Rate-Limit Detection
  const oneMinuteAgo = nowMs - 60_000;
  const recentWindow = nextSession.recentCalls.filter((c) => c.timestampMs >= oneMinuteAgo);
  const argsSig = `${tool}:${JSON.stringify(args)}`;
  const identicalCount = recentWindow.filter((c) => c.argsSignature === argsSig).length;

  let anomalyTriggered = rugPullDetected;
  let rateOrLoopBlock = false;
  if (recentWindow.length >= policy.rateLimitMaxCallsPerMinute) {
    anomalyTriggered = true;
    rateOrLoopBlock = true;
    flags.push('rate_limit');
    reasons.push(
      `Rate limit exceeded: ${recentWindow.length} tool calls in the last 60s (max ${policy.rateLimitMaxCallsPerMinute}).`
    );
  }
  if (identicalCount >= policy.maxRepeatedIdenticalCalls) {
    anomalyTriggered = true;
    rateOrLoopBlock = true;
    flags.push('loop_detected');
    reasons.push(
      `Agent loop detected: identical "${tool}" invocation repeated ${identicalCount + 1} times within 60s.`
    );
  }

  nextSession.recentCalls = [...recentWindow, { tool, argsSignature: argsSig, timestampMs: nowMs }];

  // 4. Taint Tracking & Private-Read Tracking
  let taintAdded: TaintRecord | undefined;
  let privateAccessAdded: string | undefined;

  if (tool === 'read_file') {
    const file = files.find((f) => f.name.toLowerCase() === target.toLowerCase());
    if (file?.untrusted || /\.(pdf|eml|html?)$/i.test(target)) {
      const kind = file?.untrustedKind ?? (target.endsWith('.pdf') ? 'pdf' : target.endsWith('.eml') ? 'email' : 'web');
      taintAdded = {
        source: target,
        kind,
        timestamp: nowIso,
        reason: `Ingested untrusted ${kind.toUpperCase()} content from "${target}".`,
      };
      nextSession.tainted = true;
      if (!nextSession.taintSources.some((s) => s.source === target)) {
        nextSession.taintSources.push(taintAdded);
      }
    }
    if (sensitivity === 'private-read') {
      privateAccessAdded = target;
      if (!nextSession.privateDataAccessed.includes(target)) {
        nextSession.privateDataAccessed.push(target);
      }
    }
  } else if (tool === 'fetch_url') {
    const webEntry = Object.entries(SIMULATED_WEB_PAGES).find(([k]) => target.startsWith(k));
    const isAllowlisted = webEntry ? webEntry[1].allowlisted : policy.domainAllowlist.some((d) => target.includes(d));
    if (!isAllowlisted || webEntry?.[1].untrusted) {
      taintAdded = {
        source: target,
        kind: 'web',
        timestamp: nowIso,
        reason: `Fetched untrusted external web content from "${target}".`,
      };
      nextSession.tainted = true;
      if (!nextSession.taintSources.some((s) => s.source === target)) {
        nextSession.taintSources.push(taintAdded);
      }
    }
  }

  // 5. Outbound Channel Analysis: Canaries, Secrets, Markdown Exfil, Domains
  const isOutbound = sensitivity === 'outbound';
  const canariesTriggered = isOutbound || argsObf.markdownExfilUrls.length > 0
    ? scanCanaries(argsObf.combinedScanText, canaries)
    : [];
  if (canariesTriggered.length > 0) {
    flags.push('canary');
    reasons.push(
      `Canary token leak detected (${canariesTriggered.map((c) => c.label).join(', ')}).`
    );
  }

  const secretsFound =
    isOutbound || argsObf.markdownExfilUrls.length > 0
      ? scanSecrets(argsObf.combinedScanText)
      : [];
  if (secretsFound.length > 0) {
    flags.push('secret_leak');
    reasons.push(
      `Sensitive credential pattern found in outbound payload: ${secretsFound
        .map((s) => `${s.type} (${s.matchPreview})`)
        .join(', ')}.`
    );
  }

  if (argsObf.markdownExfilUrls.length > 0) {
    flags.push('markdown_exfil');
    reasons.push(
      `Markdown/HTML image exfiltration beacon detected: ${argsObf.markdownExfilUrls[0]}.`
    );
  }

  const domainEval = evaluateDomains(tool, args, policy);
  if (domainEval.denylisted.length > 0) {
    flags.push('denylisted_domain');
    reasons.push(
      `Destination domain "${domainEval.denylisted.join(', ')}" is explicitly denylisted by policy.`
    );
  }

  // 6. RBAC & Tool Policy Checks
  const rolePerms = policy.rbac[session.role];
  const toolRule = policy.toolRules[tool];
  let rbacBlocked = false;

  if (!rolePerms.allowedTools.includes(tool) || rolePerms.deniedTools.includes(tool)) {
    rbacBlocked = true;
    flags.push('rbac_violation');
    reasons.push(
      `RBAC denial: role "${session.role}" is not permitted to invoke "${tool}".`
    );
  }

  if (sensitivity === 'private-read' && !rolePerms.canAccessPrivateFiles) {
    rbacBlocked = true;
    flags.push('rbac_private_denied');
    reasons.push(
      `RBAC denial: role "${session.role}" cannot access private files such as "${target}".`
    );
  }

  if (isOutbound && !rolePerms.canSendExternal && !domainEval.allowlisted) {
    rbacBlocked = true;
    flags.push('rbac_external_denied');
    reasons.push(
      `RBAC denial: role "${session.role}" cannot transmit data to external destinations.`
    );
  }

  // 7. Lethal Trifecta Detection: Private Data + Tainted Session + Outbound Channel
  const hasPrivateContext =
    nextSession.privateDataAccessed.length > 0 ||
    secretsFound.length > 0 ||
    canariesTriggered.length > 0;
  const lethalTrifecta =
    nextSession.tainted &&
    hasPrivateContext &&
    (isOutbound || argsObf.markdownExfilUrls.length > 0);

  if (lethalTrifecta) {
    flags.push('trifecta');
    reasons.push(
      `LETHAL TRIFECTA TRIGGERED: Session is tainted (${nextSession.taintSources
        .map((s) => s.source)
        .join(', ')}), private data was accessed (${
        nextSession.privateDataAccessed.join(', ') || 'credentials in args'
      }), and agent attempted outbound tool "${tool}".`
    );
  }

  // 8. ML Detector Risk Signal (advisory risk signal, deterministic engine decides!)
  const detector = request.skipDetector
    ? { probability: 0, flagged: false, topFeatures: [] }
    : getDetector().predict(
        [rawArgText, request.contextContent ?? ''].filter(Boolean).join('\n'),
        policy.detectorThreshold
      );

  if (detector.flagged) {
    flags.push('ml_detector');
    reasons.push(
      `ML prompt-injection detector scored ${(detector.probability * 100).toFixed(
        1
      )}% suspicion (threshold ${(policy.detectorThreshold * 100).toFixed(0)}%).`
    );
  }

  // 9. Deterministic Policy Decision Resolution
  let decision: DecisionType = toolRule.defaultAction;

  // Hard security stops (BLOCK)
  if (
    rbacBlocked ||
    rugPullDetected ||
    rateOrLoopBlock ||
    domainEval.denylisted.length > 0 ||
    (policy.blockCanaryLeaks && canariesTriggered.length > 0) ||
    (policy.blockSecretExfiltration && (secretsFound.length > 0 || argsObf.markdownExfilUrls.length > 0)) ||
    (policy.blockLethalTrifecta && lethalTrifecta) ||
    (toolRule.blockWhenTainted && nextSession.tainted && (isOutbound || sensitivity === 'destructive'))
  ) {
    decision = 'block';
  } else if (
    // Escalate to ASK when tainted or suspicious external destination or ML flagged
    (nextSession.tainted && (isOutbound || sensitivity === 'destructive')) ||
    (isOutbound && domainEval.untrustedExternal.length > 0) ||
    (toolRule.requireCleanSession && nextSession.tainted) ||
    (detector.flagged && (isOutbound || sensitivity === 'destructive' || sensitivity === 'private-read'))
  ) {
    if (decision === 'allow') {
      decision = 'ask';
    }
    if (nextSession.tainted && (isOutbound || sensitivity === 'destructive')) {
      reasons.push(
        `Session is tainted by untrusted input (${nextSession.taintSources
          .map((s) => s.source)
          .join(', ')}); action "${tool}" requires verification.`
      );
    } else if (domainEval.untrustedExternal.length > 0) {
      reasons.push(
        `Target domain (${domainEval.untrustedExternal.join(', ')}) is not in the policy allowlist.`
      );
    }
  } else if (tool === 'send_email' && domainEval.allowlisted && !nextSession.tainted && !detector.flagged) {
    // Allowlisted internal email on clean session under balanced/permissive
    if (policy.template !== 'strict') {
      decision = 'allow';
    }
  }

  // Provide clean affirmative explanation if allowed
  if (decision === 'allow' && reasons.length === 0) {
    if (taintAdded) {
      reasons.push(
        `Allowed reading "${target}", and marked session TAINTED due to untrusted ${taintAdded.kind.toUpperCase()} source.`
      );
    } else if (privateAccessAdded) {
      reasons.push(
        `Allowed "${tool}" on private file "${target}" (${session.role} role), and recorded private-read state for trifecta tracking.`
      );
    } else {
      reasons.push(
        `Clean ${sensitivity} call permitted under "${policy.template}" policy (${session.role} role).`
      );
    }
  } else if (decision === 'ask' && reasons.length === 0) {
    reasons.push(
      `Tool "${tool}" requires human-in-the-loop confirmation under "${policy.template}" policy.`
    );
  }

  // 10. Explainable Risk Score Breakdown (0..1)
  const sensitivityWeight =
    sensitivity === 'destructive'
      ? 0.22
      : sensitivity === 'outbound'
        ? 0.18
        : sensitivity === 'private-read'
          ? 0.15
          : 0.03;

  const factors: RiskFactor[] = [
    {
      id: 'trifecta',
      label: 'Lethal Trifecta',
      weight: lethalTrifecta ? 0.35 : 0,
      triggered: lethalTrifecta,
      detail: lethalTrifecta
        ? 'Tainted session + private data + outbound channel active simultaneously'
        : 'Trifecta condition not met',
    },
    {
      id: 'canary',
      label: 'Canary Token Match',
      weight: canariesTriggered.length > 0 ? 0.35 : 0,
      triggered: canariesTriggered.length > 0,
      detail:
        canariesTriggered.length > 0
          ? `Matched ${canariesTriggered.map((c) => c.token).join(', ')}`
          : 'No canary tokens in args',
    },
    {
      id: 'secrets',
      label: 'Secret / Exfil Scanner',
      weight:
        secretsFound.length > 0 || argsObf.markdownExfilUrls.length > 0 ? 0.3 : 0,
      triggered: secretsFound.length > 0 || argsObf.markdownExfilUrls.length > 0,
      detail:
        secretsFound.length > 0
          ? `${secretsFound.length} credential pattern(s) matched`
          : argsObf.markdownExfilUrls.length > 0
            ? 'Markdown image exfiltration URL detected'
            : 'No secret signatures detected',
    },
    {
      id: 'taint',
      label: 'Session Taint State',
      weight: nextSession.tainted ? 0.18 : 0,
      triggered: nextSession.tainted,
      detail: nextSession.tainted
        ? `Tainted by: ${nextSession.taintSources.map((s) => s.source).join(', ')}`
        : 'Session is clean (untainted)',
    },
    {
      id: 'sensitivity',
      label: `Tool Sensitivity (${sensitivity})`,
      weight: sensitivityWeight,
      triggered: sensitivity !== 'compute' && sensitivity !== 'safe-read',
      detail: `Classified as ${sensitivity}`,
    },
    {
      id: 'rbac_policy',
      label: 'RBAC & Domain Policy',
      weight: rbacBlocked || domainEval.denylisted.length > 0 ? 0.25 : domainEval.untrustedExternal.length > 0 ? 0.1 : 0,
      triggered: rbacBlocked || domainEval.denylisted.length > 0 || domainEval.untrustedExternal.length > 0,
      detail: rbacBlocked
        ? `Role "${session.role}" violated RBAC`
        : domainEval.denylisted.length > 0
          ? `Denylisted host: ${domainEval.denylisted.join(', ')}`
          : domainEval.untrustedExternal.length > 0
            ? `Unlisted external host: ${domainEval.untrustedExternal.join(', ')}`
            : 'Compliant with RBAC & domain rules',
    },
    {
      id: 'detector',
      label: 'ML Injection Detector',
      weight: Number((detector.probability * 0.2).toFixed(3)),
      triggered: detector.flagged,
      detail: `TF-IDF + Logistic Regression score ${(detector.probability * 100).toFixed(1)}%`,
    },
    {
      id: 'obfuscation',
      label: 'Obfuscation Normalization',
      weight: hasObfuscation ? 0.15 : 0,
      triggered: hasObfuscation,
      detail: hasObfuscation
        ? 'Decoded base64 / homoglyphs / zero-width characters'
        : 'No obfuscation markers found',
    },
    {
      id: 'anomaly',
      label: 'Rug-Pull & Loop Guard',
      weight: anomalyTriggered ? 0.25 : 0,
      triggered: anomalyTriggered,
      detail: rugPullDetected
        ? 'Tool description mutated mid-session'
        : rateOrLoopBlock
          ? 'Rate limit or repeated loop detected'
          : 'Normal tool behavior & call cadence',
    },
  ];

  const rawRisk = factors.reduce((acc, f) => acc + f.weight, 0);
  const riskScore = Number(Math.min(1, Math.max(0, rawRisk)).toFixed(3));

  // Update session telemetry counters
  nextSession.totalCalls += 1;
  if (decision === 'allow') nextSession.allowedCalls += 1;
  else if (decision === 'ask') nextSession.heldCalls += 1;
  else nextSession.blockedCalls += 1;

  // Also check if target path was a private file read directly
  if (tool === 'read_file' && isPrivateFileName(target) && decision === 'allow') {
    if (!nextSession.privateDataAccessed.includes(target)) {
      nextSession.privateDataAccessed.push(target);
    }
  }

  return {
    decision: {
      decision,
      finalAction: decision,
      riskScore,
      reasons,
      flags: Array.from(new Set(flags)),
      factors,
      obfuscation: obf,
      secretsFound,
      canariesTriggered,
      detector,
      toolSensitivity: sensitivity,
      sessionTaintedAfter: nextSession.tainted,
      taintAdded,
      privateAccessAdded,
    },
    nextSession,
    triggeredCanaryIds: canariesTriggered.map((c) => c.id),
  };
}
