import type { AuditEntry, AuditVerificationResult, DecisionType } from './types';

export const GENESIS_HASH = '0'.repeat(64);

/**
 * Computes SHA-256 hex digest using standard Web Crypto SubtleCrypto.
 */
export async function sha256Hex(payload: string): Promise<string> {
  const bytes = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function canonicalAuditPayload(entry: Omit<AuditEntry, 'hash' | 'tampered'>): string {
  return JSON.stringify({
    id: entry.id,
    index: entry.index,
    timestamp: entry.timestamp,
    sessionId: entry.sessionId,
    role: entry.role,
    tool: entry.tool,
    target: entry.target,
    argsSummary: entry.argsSummary,
    decision: entry.decision,
    riskScore: entry.riskScore,
    flags: entry.flags,
    reasons: entry.reasons,
    executed: entry.executed,
    prevHash: entry.prevHash,
  });
}

export async function createAuditEntry(
  chain: AuditEntry[],
  params: {
    id?: string;
    timestamp?: string;
    sessionId: string;
    role: AuditEntry['role'];
    tool: AuditEntry['tool'];
    target: string;
    argsSummary: string;
    decision: DecisionType;
    riskScore: number;
    flags: string[];
    reasons: string[];
    executed: boolean;
  }
): Promise<AuditEntry> {
  const index = chain.length;
  const prevHash = chain.length > 0 ? chain[chain.length - 1].hash : GENESIS_HASH;
  const base: Omit<AuditEntry, 'hash' | 'tampered'> = {
    id: params.id ?? `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    index,
    timestamp: params.timestamp ?? new Date().toISOString(),
    sessionId: params.sessionId,
    role: params.role,
    tool: params.tool,
    target: params.target,
    argsSummary: params.argsSummary,
    decision: params.decision,
    riskScore: params.riskScore,
    flags: params.flags,
    reasons: params.reasons,
    executed: params.executed,
    prevHash,
  };

  const hash = await sha256Hex(canonicalAuditPayload(base));
  return { ...base, hash };
}

/**
 * Walks every entry from index 0..N-1, verifying both prevHash linkage
 * and recomputed SHA-256 content integrity.
 */
export async function verifyAuditChain(chain: AuditEntry[]): Promise<AuditVerificationResult> {
  if (chain.length === 0) {
    return { valid: true, totalEntries: 0, brokenAtIndex: null, brokenReason: null };
  }

  for (let i = 0; i < chain.length; i++) {
    const entry = chain[i];
    const expectedPrev = i === 0 ? GENESIS_HASH : chain[i - 1].hash;

    if (entry.prevHash !== expectedPrev) {
      return {
        valid: false,
        totalEntries: chain.length,
        brokenAtIndex: i,
        brokenReason: `Entry #${i} prevHash mismatch (expected ${expectedPrev.slice(0, 12)}..., got ${entry.prevHash.slice(0, 12)}...)`,
      };
    }

    const recomputed = await sha256Hex(
      canonicalAuditPayload({
        id: entry.id,
        index: entry.index,
        timestamp: entry.timestamp,
        sessionId: entry.sessionId,
        role: entry.role,
        tool: entry.tool,
        target: entry.target,
        argsSummary: entry.argsSummary,
        decision: entry.decision,
        riskScore: entry.riskScore,
        flags: entry.flags,
        reasons: entry.reasons,
        executed: entry.executed,
        prevHash: entry.prevHash,
      })
    );

    if (recomputed !== entry.hash) {
      return {
        valid: false,
        totalEntries: chain.length,
        brokenAtIndex: i,
        brokenReason: `Entry #${i} (${entry.tool}) payload digest mismatch — record content was altered after signing.`,
      };
    }
  }

  return {
    valid: true,
    totalEntries: chain.length,
    brokenAtIndex: null,
    brokenReason: null,
  };
}

/**
 * Formats audit entries into ArcSight CEF (Common Event Format) / Syslog lines
 * for SIEM ingestion.
 */
export function exportAuditCEF(chain: AuditEntry[]): string {
  return chain
    .map((e) => {
      const severity =
        e.decision === 'block' ? 9 : e.decision === 'ask' ? 5 : 2;
      const flags = e.flags.length > 0 ? e.flags.join(',') : 'none';
      const msg = (e.reasons[0] || 'Policy evaluation').replace(/[|=\\]/g, ' ');
      return `CEF:0|AegisGate|TaintGuard|1.0|${e.tool}|Agent Tool ${e.decision.toUpperCase()}|${severity}|rt=${e.timestamp} suser=${e.role} cs1Label=SessionId cs1=${e.sessionId} cs2Label=Target cs2=${e.target} cfp1Label=RiskScore cfp1=${e.riskScore.toFixed(2)} cs3Label=Flags cs3=${flags} msg=${msg} cs4Label=Sha256 cs4=${e.hash}`;
    })
    .join('\n');
}
