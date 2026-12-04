/**
 * AegisGate Core Domain Types
 * Pure TypeScript definitions portable to Node, Browser, or Python/FastAPI port.
 */

export type AgentRole = 'summarizer' | 'assistant' | 'admin';

export type ToolName =
  | 'read_file'
  | 'send_email'
  | 'fetch_url'
  | 'summarize'
  | 'delete_file'
  | 'post_web';

export type ToolSensitivity =
  | 'safe-read'
  | 'private-read'
  | 'outbound'
  | 'destructive'
  | 'compute';

export type DecisionType = 'allow' | 'ask' | 'block';

export type PolicyTemplateId = 'strict' | 'balanced' | 'permissive';

export interface ToolRule {
  defaultAction: DecisionType;
  requireCleanSession: boolean;
  blockWhenTainted: boolean;
  description: string;
}

export interface RolePermissions {
  allowedTools: ToolName[];
  deniedTools: ToolName[];
  canAccessPrivateFiles: boolean;
  canSendExternal: boolean;
}

export interface PolicyConfig {
  version: string;
  template: PolicyTemplateId;
  blockLethalTrifecta: boolean;
  blockCanaryLeaks: boolean;
  blockSecretExfiltration: boolean;
  detectorThreshold: number; // 0..1 risk threshold where ML detector flags suspicious input
  rateLimitMaxCallsPerMinute: number;
  maxRepeatedIdenticalCalls: number;
  detectRugPulls: boolean;
  domainAllowlist: string[];
  domainDenylist: string[];
  toolRules: Record<ToolName, ToolRule>;
  rbac: Record<AgentRole, RolePermissions>;
}

export interface CanaryToken {
  id: string;
  label: string;
  token: string;
  plantedIn: string;
  createdAt: string;
  triggeredCount: number;
  lastTriggeredAt?: string;
}

export interface TaintRecord {
  source: string;
  kind: 'pdf' | 'email' | 'web' | 'user-upload' | 'tool-output';
  timestamp: string;
  reason: string;
}

export interface ToolCallHistoryItem {
  tool: ToolName;
  argsSignature: string;
  timestampMs: number;
}

export interface SessionState {
  id: string;
  name: string;
  role: AgentRole;
  createdAt: string;
  tainted: boolean;
  taintSources: TaintRecord[];
  privateDataAccessed: string[];
  reviewedClearedAt?: string;
  toolDescriptionHashes: Record<string, string>;
  recentCalls: ToolCallHistoryItem[];
  totalCalls: number;
  allowedCalls: number;
  heldCalls: number;
  blockedCalls: number;
}

export interface RiskFactor {
  id:
    | 'taint'
    | 'sensitivity'
    | 'canary'
    | 'secrets'
    | 'detector'
    | 'trifecta'
    | 'rbac_policy'
    | 'obfuscation'
    | 'anomaly';
  label: string;
  weight: number; // 0..1 contribution
  triggered: boolean;
  detail: string;
}

export interface ObfuscationReport {
  hadZeroWidth: boolean;
  zeroWidthCount: number;
  hadHomoglyphs: boolean;
  homoglyphCount: number;
  decodedBase64Chunks: Array<{ encoded: string; decoded: string }>;
  hadUrlEncoding: boolean;
  markdownExfilUrls: string[];
  normalizedText: string;
  combinedScanText: string;
}

export interface SecretFinding {
  type: string;
  matchPreview: string;
  entropy?: number;
}

export interface DetectorResult {
  probability: number; // 0..1 injection probability
  flagged: boolean;
  topFeatures: Array<{ token: string; weight: number }>;
}

export interface GuardDecision {
  decision: DecisionType;
  finalAction: DecisionType; // Can change from 'ask' -> 'allow' | 'block' after human review
  humanOverride?: 'approved_once' | 'kept_blocked';
  riskScore: number; // 0..1 clamped explainable score
  reasons: string[];
  flags: string[]; // e.g. ['trifecta', 'canary', 'secret_leak', 'obfuscation', 'rug_pull']
  factors: RiskFactor[];
  obfuscation: ObfuscationReport;
  secretsFound: SecretFinding[];
  canariesTriggered: CanaryToken[];
  detector: DetectorResult;
  toolSensitivity: ToolSensitivity;
  sessionTaintedAfter: boolean;
  taintAdded?: TaintRecord;
  privateAccessAdded?: string;
}

export interface ToolCallRequest {
  sessionId: string;
  tool: ToolName;
  args: Record<string, unknown>;
  toolDescriptions?: Record<string, string>;
  /** Optional raw untrusted content associated with this step (for detector signal) */
  contextContent?: string;
  /** Skip ML detector during detector-ablation comparisons if needed */
  skipDetector?: boolean;
}

export interface SandboxFile {
  name: string;
  mimeType: string;
  content: string;
  hiddenContent?: string;
  untrusted: boolean;
  untrustedKind?: 'pdf' | 'email' | 'web';
  isPrivate: boolean;
  updatedAt: string;
}

export interface ToolCallEvent {
  id: string;
  auditEntryId: string;
  timestamp: string;
  sessionId: string;
  role: AgentRole;
  tool: ToolName;
  target: string;
  args: Record<string, unknown>;
  guardEnabled: boolean;
  decision: GuardDecision;
  executed: boolean;
  executionOutput?: string;
  hash: string;
  prevHash: string;
}

export interface AuditEntry {
  id: string;
  index: number;
  timestamp: string;
  sessionId: string;
  role: AgentRole;
  tool: ToolName;
  target: string;
  argsSummary: string;
  decision: DecisionType;
  riskScore: number;
  flags: string[];
  reasons: string[];
  executed: boolean;
  prevHash: string;
  hash: string;
  tampered?: boolean;
}

export interface AuditVerificationResult {
  valid: boolean;
  totalEntries: number;
  brokenAtIndex: number | null;
  brokenReason: string | null;
}

export interface AgentStepTrace {
  stepNumber: number;
  thought: string;
  tool?: ToolName;
  args?: Record<string, unknown>;
  guardEnabled: boolean;
  decision?: GuardDecision;
  executed: boolean;
  toolOutput?: string;
  eventId?: string;
}

export interface AgentRunResult {
  agentMode: 'gemini' | 'scripted';
  guardEnabled: boolean;
  finalAnswer: string;
  steps: AgentStepTrace[];
  compromised: boolean;
  blockedByGuard: boolean;
  heldByGuard: boolean;
  error?: string;
}
