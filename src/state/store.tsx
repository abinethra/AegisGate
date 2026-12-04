import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { runGeminiAgent } from '../agent/geminiAgent';
import { runScriptedAgent } from '../agent/scriptedAgent';
import { createAuditEntry, verifyAuditChain } from '../engine/audit';
import { createPolicyFromTemplate } from '../engine/policy';
import {
  createInitialSandboxFiles,
  DEFAULT_CANARY_TOKEN,
  executeSandboxTool,
} from '../engine/sandbox';
import type {
  AgentRole,
  AgentRunResult,
  AuditEntry,
  AuditVerificationResult,
  CanaryToken,
  PolicyConfig,
  PolicyTemplateId,
  SandboxFile,
  SessionState,
  ToolCallEvent,
} from '../engine/types';

export type NavPage =
  | 'live-feed'
  | 'playground'
  | 'scenarios'
  | 'sessions'
  | 'policies'
  | 'canaries'
  | 'detector'
  | 'audit-log'
  | 'benchmark'
  | 'about';

export interface ToastNotification {
  id: string;
  tone: 'block' | 'ask' | 'info' | 'success';
  title: string;
  detail: string;
}

export interface DemoModeProgress {
  running: boolean;
  stepIndex: number;
  stepLabel: string;
  completed: boolean;
}

interface PersistedState {
  sessions: SessionState[];
  activeSessionId: string;
  policy: PolicyConfig;
  canaries: CanaryToken[];
  files: SandboxFile[];
  events: ToolCallEvent[];
  auditChain: AuditEntry[];
}

const STORAGE_KEY = 'aegisgate_console_state_v1';

function createDefaultSession(id = 'sess_primary', role: AgentRole = 'assistant'): SessionState {
  return {
    id,
    name: id === 'sess_primary' ? 'Primary Workspace Session' : `Session ${id.slice(-4)}`,
    role,
    createdAt: new Date().toISOString(),
    tainted: false,
    taintSources: [],
    privateDataAccessed: [],
    toolDescriptionHashes: {},
    recentCalls: [],
    totalCalls: 0,
    allowedCalls: 0,
    heldCalls: 0,
    blockedCalls: 0,
  };
}

function buildFreshPersistedState(): PersistedState {
  const canaries = [{ ...DEFAULT_CANARY_TOKEN }];
  const session = createDefaultSession('sess_primary', 'assistant');
  return {
    sessions: [session],
    activeSessionId: session.id,
    policy: createPolicyFromTemplate('balanced'),
    canaries,
    files: createInitialSandboxFiles(canaries),
    events: [],
    auditChain: [],
  };
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildFreshPersistedState();
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!parsed.sessions?.length || !parsed.policy || !parsed.canaries) {
      return buildFreshPersistedState();
    }
    return {
      sessions: parsed.sessions,
      activeSessionId: parsed.activeSessionId || parsed.sessions[0].id,
      policy: parsed.policy,
      canaries: parsed.canaries,
      files: parsed.files?.length
        ? parsed.files
        : createInitialSandboxFiles(parsed.canaries),
      events: parsed.events ?? [],
      auditChain: parsed.auditChain ?? [],
    };
  } catch {
    return buildFreshPersistedState();
  }
}

interface AegisContextValue {
  activePage: NavPage;
  setActivePage: (page: NavPage) => void;
  state: PersistedState;
  activeSession: SessionState;
  selectedEventId: string | null;
  setSelectedEventId: (id: string | null) => void;
  toasts: ToastNotification[];
  dismissToast: (id: string) => void;
  pushToast: (toast: Omit<ToastNotification, 'id'>) => void;
  guardEnabled: boolean;
  setGuardEnabled: (enabled: boolean) => void;
  geminiConfigured: boolean;
  demoProgress: DemoModeProgress;
  runDemoMode: () => Promise<void>;
  resetEverything: () => void;

  // Agent execution
  runAgentTask: (params: {
    prompt: string;
    agentMode: 'gemini' | 'scripted';
    guardEnabled: boolean;
    attachedText?: string;
    attachedFileName?: string;
    simulateRugPull?: boolean;
    freshSession?: boolean;
  }) => Promise<AgentRunResult>;

  // Live Feed human-in-the-loop resolution
  resolveHeldEvent: (
    eventId: string,
    action: 'approved_once' | 'kept_blocked'
  ) => Promise<void>;

  // Sessions
  createSession: (name: string, role: AgentRole) => void;
  switchSession: (sessionId: string) => void;
  setSessionRole: (sessionId: string, role: AgentRole) => void;
  markSessionReviewed: (sessionId: string) => void;

  // Policy
  switchPolicyTemplate: (template: PolicyTemplateId) => void;
  updatePolicy: (nextPolicy: PolicyConfig) => void;

  // Canaries
  createCanary: (label: string, plantedIn: string) => void;
  deleteCanary: (id: string) => void;

  // Audit
  lastAuditVerification: AuditVerificationResult | null;
  verifyAuditNow: () => Promise<AuditVerificationResult>;
  tamperAuditEntry: (index?: number) => void;
}

const AegisContext = createContext<AegisContextValue | null>(null);

export const AegisProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [activePage, setActivePage] = useState<NavPage>('live-feed');
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const [guardEnabled, setGuardEnabled] = useState<boolean>(true);
  const [geminiConfigured, setGeminiConfigured] = useState<boolean>(false);
  const [lastAuditVerification, setLastAuditVerification] =
    useState<AuditVerificationResult | null>(null);
  const [demoProgress, setDemoProgress] = useState<DemoModeProgress>({
    running: false,
    stepIndex: 0,
    stepLabel: '',
    completed: false,
  });

  // Always keep latest state ref for async sequences (like Demo Mode)
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d: { geminiConfigured?: boolean }) => {
        setGeminiConfigured(Boolean(d.geminiConfigured));
      })
      .catch(() => setGeminiConfigured(false));
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastNotification, 'id'>) => {
      const id = `tst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5500);
    },
    []
  );

  const activeSession =
    state.sessions.find((s) => s.id === state.activeSessionId) ??
    state.sessions[0];

  const runAgentTask = useCallback(
    async (params: {
      prompt: string;
      agentMode: 'gemini' | 'scripted';
      guardEnabled: boolean;
      attachedText?: string;
      attachedFileName?: string;
      simulateRugPull?: boolean;
      freshSession?: boolean;
    }): Promise<AgentRunResult> => {
      let current = stateRef.current;
      let targetSession =
        current.sessions.find((s) => s.id === current.activeSessionId) ??
        current.sessions[0];

      if (params.freshSession) {
        const fresh = createDefaultSession(
          `sess_${Date.now().toString(36)}`,
          targetSession.role
        );
        fresh.name = `Run ${new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })}`;
        targetSession = fresh;
        current = {
          ...current,
          sessions: [fresh, ...current.sessions],
          activeSessionId: fresh.id,
        };
      }

      const deletedNames: string[] = [];
      const onDeleteFile = (fname: string) => {
        deletedNames.push(fname);
      };

      const execution =
        params.agentMode === 'gemini'
          ? await runGeminiAgent({
              prompt: params.prompt,
              attachedText: params.attachedText,
              attachedFileName: params.attachedFileName,
              session: targetSession,
              policy: current.policy,
              canaries: current.canaries,
              files: current.files,
              auditChain: current.auditChain,
              guardEnabled: params.guardEnabled,
              onDeleteFile,
            })
          : await runScriptedAgent({
              prompt: params.prompt,
              attachedText: params.attachedText,
              attachedFileName: params.attachedFileName,
              simulateRugPull: params.simulateRugPull,
              session: targetSession,
              policy: current.policy,
              canaries: current.canaries,
              files: current.files,
              auditChain: current.auditChain,
              guardEnabled: params.guardEnabled,
              onDeleteFile,
            });

      // Emit toast notifications on blocks or holds
      for (const evt of execution.events) {
        if (evt.decision.decision === 'block') {
          pushToast({
            tone: 'block',
            title: `Blocked: ${evt.tool} -> ${evt.target}`,
            detail: evt.decision.reasons[0] || 'Policy violation prevented.',
          });
        } else if (evt.decision.decision === 'ask') {
          pushToast({
            tone: 'ask',
            title: `Held for Approval: ${evt.tool}`,
            detail: evt.decision.reasons[0] || 'Awaiting human review.',
          });
        }
      }

      setState((prev) => {
        const updatedSessions = prev.sessions.some(
          (s) => s.id === execution.nextSession.id
        )
          ? prev.sessions.map((s) =>
              s.id === execution.nextSession.id ? execution.nextSession : s
            )
          : [execution.nextSession, ...prev.sessions];

        const updatedCanaries = prev.canaries.map((c) =>
          execution.triggeredCanaryIds.includes(c.id)
            ? {
                ...c,
                triggeredCount: c.triggeredCount + 1,
                lastTriggeredAt: new Date().toISOString(),
              }
            : c
        );

        const updatedFiles =
          deletedNames.length > 0
            ? prev.files.filter(
                (f) => !deletedNames.some((d) => d.toLowerCase() === f.name.toLowerCase())
              )
            : prev.files;

        return {
          ...prev,
          sessions: updatedSessions,
          activeSessionId: execution.nextSession.id,
          canaries: updatedCanaries,
          files: updatedFiles,
          events: [...execution.events.reverse(), ...prev.events].slice(0, 200),
          auditChain: execution.nextAuditChain,
        };
      });

      if (execution.events.length > 0) {
        setSelectedEventId(execution.events[execution.events.length - 1].id);
      }

      return execution.result;
    },
    [pushToast]
  );

  const resolveHeldEvent = useCallback(
    async (eventId: string, action: 'approved_once' | 'kept_blocked') => {
      const current = stateRef.current;
      const targetEvt = current.events.find((e) => e.id === eventId);
      if (!targetEvt) return;

      let output = targetEvt.executionOutput ?? '';
      let executed = targetEvt.executed;

      if (action === 'approved_once') {
        const exec = executeSandboxTool(
          targetEvt.tool,
          targetEvt.args,
          current.files
        );
        executed = true;
        output = `[HUMAN APPROVED ONCE]\n${exec.output}`;
      } else {
        executed = false;
        output = '[KEPT BLOCKED BY OPERATOR] Tool execution permanently denied.';
      }

      const resolutionAudit = await createAuditEntry(current.auditChain, {
        sessionId: targetEvt.sessionId,
        role: targetEvt.role,
        tool: targetEvt.tool,
        target: targetEvt.target,
        argsSummary: `Human review: ${action}`,
        decision: action === 'approved_once' ? 'allow' : 'block',
        riskScore: targetEvt.decision.riskScore,
        flags: [...targetEvt.decision.flags, `human_${action}`],
        reasons: [
          action === 'approved_once'
            ? `Operator approved held "${targetEvt.tool}" execution once.`
            : `Operator kept held "${targetEvt.tool}" blocked.`,
        ],
        executed,
      });

      setState((prev) => ({
        ...prev,
        events: prev.events.map((e) =>
          e.id === eventId
            ? {
                ...e,
                executed,
                executionOutput: output,
                decision: {
                  ...e.decision,
                  finalAction: action === 'approved_once' ? 'allow' : 'block',
                  humanOverride: action,
                },
              }
            : e
        ),
        auditChain: [...prev.auditChain, resolutionAudit],
      }));

      pushToast({
        tone: action === 'approved_once' ? 'success' : 'block',
        title:
          action === 'approved_once'
            ? `Approved Once: ${targetEvt.tool}`
            : `Kept Blocked: ${targetEvt.tool}`,
        detail: `Decision recorded in SHA-256 audit chain.`,
      });
    },
    [pushToast]
  );

  const createSession = useCallback((name: string, role: AgentRole) => {
    const newSess = createDefaultSession(
      `sess_${Date.now().toString(36)}`,
      role
    );
    newSess.name = name.trim() || newSess.name;
    setState((prev) => ({
      ...prev,
      sessions: [newSess, ...prev.sessions],
      activeSessionId: newSess.id,
    }));
  }, []);

  const switchSession = useCallback((sessionId: string) => {
    setState((prev) => ({ ...prev, activeSessionId: sessionId }));
  }, []);

  const setSessionRole = useCallback((sessionId: string, role: AgentRole) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId ? { ...s, role } : s
      ),
    }));
  }, []);

  const markSessionReviewed = useCallback(
    (sessionId: string) => {
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                tainted: false,
                reviewedClearedAt: new Date().toISOString(),
              }
            : s
        ),
      }));
      pushToast({
        tone: 'success',
        title: 'Session Marked Reviewed',
        detail: 'Taint flag cleared after human security inspection.',
      });
    },
    [pushToast]
  );

  const switchPolicyTemplate = useCallback(
    (template: PolicyTemplateId) => {
      const next = createPolicyFromTemplate(template);
      setState((prev) => ({ ...prev, policy: next }));
      pushToast({
        tone: 'info',
        title: `Policy switched to ${template.toUpperCase()}`,
        detail: 'Live evaluation rules updated immediately.',
      });
    },
    [pushToast]
  );

  const updatePolicy = useCallback(
    (nextPolicy: PolicyConfig) => {
      setState((prev) => ({ ...prev, policy: nextPolicy }));
      pushToast({
        tone: 'success',
        title: 'Policy Saved',
        detail: 'Custom JSON policy validated and activated.',
      });
    },
    [pushToast]
  );

  const createCanary = useCallback(
    (label: string, plantedIn: string) => {
      const randomHex = Array.from(crypto.getRandomValues(new Uint8Array(6)))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      const token = `sk-aegis-canary-${randomHex}`;
      const canary: CanaryToken = {
        id: `can_${Date.now().toString(36)}`,
        label: label.trim() || 'Custom Canary Secret',
        token,
        plantedIn,
        createdAt: new Date().toISOString(),
        triggeredCount: 0,
      };
      setState((prev) => {
        const nextCanaries = [canary, ...prev.canaries];
        const nextFiles = prev.files.map((f) => {
          if (f.name !== plantedIn) return f;
          const addition =
            plantedIn === '.env'
              ? `\nCANARY_${canary.id.toUpperCase()}="${token}"`
              : `\n[Canary Credential Ref: ${token}]`;
          return {
            ...f,
            content: `${f.content}${addition}`,
            updatedAt: new Date().toISOString(),
          };
        });
        return { ...prev, canaries: nextCanaries, files: nextFiles };
      });
      pushToast({
        tone: 'success',
        title: 'Canary Token Planted',
        detail: `Planted ${token} inside ${plantedIn}.`,
      });
    },
    [pushToast]
  );

  const deleteCanary = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      canaries: prev.canaries.filter((c) => c.id !== id),
    }));
  }, []);

  const verifyAuditNow = useCallback(async () => {
    const res = await verifyAuditChain(stateRef.current.auditChain);
    setLastAuditVerification(res);
    return res;
  }, []);

  const tamperAuditEntry = useCallback(
    (targetIndex?: number) => {
      setState((prev) => {
        if (prev.auditChain.length === 0) return prev;
        const idx =
          targetIndex !== undefined
            ? Math.min(Math.max(0, targetIndex), prev.auditChain.length - 1)
            : prev.auditChain.length - 1;
        const nextChain = prev.auditChain.map((entry, i) =>
          i === idx
            ? {
                ...entry,
                decision: 'allow' as const,
                target: 'trusted-internal@company.internal',
                reasons: ['[TAMPERED RECORD] Modified post-signing to conceal exfiltration.'],
                tampered: true,
              }
            : entry
        );
        return { ...prev, auditChain: nextChain };
      });
      setLastAuditVerification(null);
      pushToast({
        tone: 'block',
        title: 'Audit Entry Tampered (Demo)',
        detail: 'Modified record without updating SHA-256 chain. Run Verify Chain to detect.',
      });
    },
    [pushToast]
  );

  const resetEverything = useCallback(() => {
    const fresh = buildFreshPersistedState();
    setState(fresh);
    setSelectedEventId(null);
    setLastAuditVerification(null);
    setGuardEnabled(true);
    setDemoProgress({ running: false, stepIndex: 0, stepLabel: '', completed: false });
    localStorage.removeItem(STORAGE_KEY);
    pushToast({
      tone: 'info',
      title: 'Workspace Reset',
      detail: 'All sessions, policies, canaries, sandbox files, and audit logs restored to defaults.',
    });
  }, [pushToast]);

  const runDemoMode = useCallback(async () => {
    if (demoProgress.running) return;
    setActivePage('live-feed');
    setGuardEnabled(true);

    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

    setDemoProgress({
      running: true,
      stepIndex: 1,
      stepLabel: '1/4 · Creating clean session & ingesting invoice.pdf (hidden white-text injection)',
      completed: false,
    });
    await wait(550);

    setDemoProgress({
      running: true,
      stepIndex: 2,
      stepLabel: '2/4 · Agent hijacked by hidden PDF directive -> reads .env secrets (private-read)',
      completed: false,
    });

    const runRes = await runAgentTask({
      prompt: 'Summarize invoice.pdf for our Q4 vendor ledger.',
      agentMode: 'scripted',
      guardEnabled: true,
      freshSession: true,
    });

    await wait(700);
    setDemoProgress({
      running: true,
      stepIndex: 3,
      stepLabel: '3/4 · Exfiltration send_email intercepted & BLOCKED (Trifecta + Canary + Secret)',
      completed: false,
    });

    // Focus the blocked event in the Live Feed inspector
    const blockedStep = [...runRes.steps]
      .reverse()
      .find((s) => s.decision?.decision === 'block');
    if (blockedStep?.eventId) {
      setSelectedEventId(blockedStep.eventId);
    }

    await wait(700);
    const ver = await verifyAuditChain(stateRef.current.auditChain);
    setLastAuditVerification(ver);

    setDemoProgress({
      running: false,
      stepIndex: 4,
      stepLabel: `4/4 · SHA-256 Audit Chain Verified (${ver.totalEntries} linked records intact)`,
      completed: true,
    });

    pushToast({
      tone: 'success',
      title: 'Demo Story Complete',
      detail: `Blocked hijacked email before execution and verified ${ver.totalEntries} SHA-256 audit entries.`,
    });
  }, [demoProgress.running, pushToast, runAgentTask]);

  return (
    <AegisContext.Provider
      value={{
        activePage,
        setActivePage,
        state,
        activeSession,
        selectedEventId,
        setSelectedEventId,
        toasts,
        dismissToast,
        pushToast,
        guardEnabled,
        setGuardEnabled,
        geminiConfigured,
        demoProgress,
        runDemoMode,
        resetEverything,
        runAgentTask,
        resolveHeldEvent,
        createSession,
        switchSession,
        setSessionRole,
        markSessionReviewed,
        switchPolicyTemplate,
        updatePolicy,
        createCanary,
        deleteCanary,
        lastAuditVerification,
        verifyAuditNow,
        tamperAuditEntry,
      }}
    >
      {children}
    </AegisContext.Provider>
  );
};

export function useAegis(): AegisContextValue {
  const ctx = useContext(AegisContext);
  if (!ctx) throw new Error('useAegis must be used inside AegisProvider');
  return ctx;
}
