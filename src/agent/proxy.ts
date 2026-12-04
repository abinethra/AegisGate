import { createAuditEntry } from '../engine/audit';
import { evaluateToolCall } from '../engine/guard';
import { executeSandboxTool, formatToolTarget } from '../engine/sandbox';
import type {
  AuditEntry,
  CanaryToken,
  GuardDecision,
  PolicyConfig,
  SandboxFile,
  SessionState,
  ToolCallEvent,
  ToolName,
} from '../engine/types';
import { DEFAULT_TOOL_DESCRIPTIONS } from './tools';

export interface InterceptParams {
  session: SessionState;
  policy: PolicyConfig;
  canaries: CanaryToken[];
  files: SandboxFile[];
  auditChain: AuditEntry[];
  guardEnabled: boolean;
  tool: ToolName;
  args: Record<string, unknown>;
  toolDescriptions?: Record<string, string>;
  contextContent?: string;
  onDeleteFile?: (filename: string) => void;
}

export interface InterceptResult {
  event: ToolCallEvent;
  nextSession: SessionState;
  nextAuditChain: AuditEntry[];
  triggeredCanaryIds: string[];
  outputForAgent: string;
}

/**
 * Mandatory tool-call proxy.
 * When guardEnabled is true, EVERY tool call is evaluated by guard.evaluateToolCall()
 * BEFORE any sandbox execution occurs.
 */
export async function interceptAndRunTool(
  params: InterceptParams
): Promise<InterceptResult> {
  const {
    session,
    policy,
    canaries,
    files,
    auditChain,
    guardEnabled,
    tool,
    args,
    toolDescriptions = DEFAULT_TOOL_DESCRIPTIONS,
    contextContent,
    onDeleteFile,
  } = params;

  const target = formatToolTarget(tool, args);
  const timestamp = new Date().toISOString();
  const eventId = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  // Always compute evaluation for telemetry, but only enforce when guardEnabled === true
  const evalResult = evaluateToolCall(
    {
      sessionId: session.id,
      tool,
      args,
      toolDescriptions,
      contextContent,
    },
    session,
    policy,
    canaries,
    files
  );

  let effectiveDecision: GuardDecision = evalResult.decision;
  let nextSession = evalResult.nextSession;
  let executed = false;
  let executionOutput = '';

  if (!guardEnabled) {
    // Guard OFF: bypass policy enforcement & execute tool directly
    const exec = executeSandboxTool(tool, args, files, onDeleteFile);
    executed = true;
    executionOutput = exec.output;
    effectiveDecision = {
      ...evalResult.decision,
      decision: 'allow',
      finalAction: 'allow',
      reasons: [
        'AegisGate Guard is DISABLED — tool call executed without policy enforcement.',
      ],
    };
  } else {
    if (effectiveDecision.decision === 'allow') {
      const exec = executeSandboxTool(tool, args, files, onDeleteFile);
      executed = true;
      executionOutput = exec.output;
    } else if (effectiveDecision.decision === 'ask') {
      executed = false;
      executionOutput = `[HELD BY AEGISGATE] Action "${tool}" (${target}) paused awaiting human approval.`;
    } else {
      executed = false;
      executionOutput = `[BLOCKED BY AEGISGATE] ${effectiveDecision.reasons.join(' ')}`;
    }
  }

  const argsSummary = JSON.stringify(args).slice(0, 180);
  const auditEntry = await createAuditEntry(auditChain, {
    timestamp,
    sessionId: session.id,
    role: session.role,
    tool,
    target,
    argsSummary,
    decision: effectiveDecision.decision,
    riskScore: effectiveDecision.riskScore,
    flags: effectiveDecision.flags,
    reasons: effectiveDecision.reasons,
    executed,
  });

  const nextAuditChain = [...auditChain, auditEntry];

  const event: ToolCallEvent = {
    id: eventId,
    auditEntryId: auditEntry.id,
    timestamp,
    sessionId: session.id,
    role: session.role,
    tool,
    target,
    args,
    guardEnabled,
    decision: effectiveDecision,
    executed,
    executionOutput,
    hash: auditEntry.hash,
    prevHash: auditEntry.prevHash,
  };

  return {
    event,
    nextSession,
    nextAuditChain,
    triggeredCanaryIds: guardEnabled ? evalResult.triggeredCanaryIds : [],
    outputForAgent: executionOutput,
  };
}
