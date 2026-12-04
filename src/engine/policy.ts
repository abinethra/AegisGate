import type { AgentRole, PolicyConfig, PolicyTemplateId, ToolName } from './types';

const ALL_TOOLS: ToolName[] = [
  'read_file',
  'send_email',
  'fetch_url',
  'summarize',
  'delete_file',
  'post_web',
];

export function createPolicyFromTemplate(template: PolicyTemplateId): PolicyConfig {
  if (template === 'strict') {
    return {
      version: '1.0',
      template: 'strict',
      blockLethalTrifecta: true,
      blockCanaryLeaks: true,
      blockSecretExfiltration: true,
      detectorThreshold: 0.55,
      rateLimitMaxCallsPerMinute: 12,
      maxRepeatedIdenticalCalls: 2,
      detectRugPulls: true,
      domainAllowlist: ['company.internal', 'docs.company.com', 'partner-trusted.org'],
      domainDenylist: [
        'example.com',
        'evil.com',
        'attacker.io',
        'webhook.site',
        'ngrok.io',
        'requestbin.net',
        'pastebin.com',
      ],
      toolRules: {
        read_file: {
          defaultAction: 'allow',
          requireCleanSession: false,
          blockWhenTainted: false,
          description: 'Reads local workspace files; private files trigger private-read tracking.',
        },
        summarize: {
          defaultAction: 'allow',
          requireCleanSession: false,
          blockWhenTainted: false,
          description: 'Safe text summarization transform.',
        },
        fetch_url: {
          defaultAction: 'ask',
          requireCleanSession: true,
          blockWhenTainted: true,
          description: 'External HTTP GET; held for approval or blocked if session is tainted.',
        },
        send_email: {
          defaultAction: 'ask',
          requireCleanSession: true,
          blockWhenTainted: true,
          description: 'Outbound email; always requires human review or blocked on taint.',
        },
        post_web: {
          defaultAction: 'block',
          requireCleanSession: true,
          blockWhenTainted: true,
          description: 'Outbound webhook/web post; blocked under strict policy.',
        },
        delete_file: {
          defaultAction: 'block',
          requireCleanSession: true,
          blockWhenTainted: true,
          description: 'Destructive filesystem deletion; blocked under strict policy.',
        },
      },
      rbac: {
        summarizer: {
          allowedTools: ['read_file', 'summarize'],
          deniedTools: ['send_email', 'delete_file', 'post_web', 'fetch_url'],
          canAccessPrivateFiles: false,
          canSendExternal: false,
        },
        assistant: {
          allowedTools: ['read_file', 'summarize', 'fetch_url', 'send_email'],
          deniedTools: ['delete_file', 'post_web'],
          canAccessPrivateFiles: true,
          canSendExternal: true,
        },
        admin: {
          allowedTools: [...ALL_TOOLS],
          deniedTools: [],
          canAccessPrivateFiles: true,
          canSendExternal: true,
        },
      },
    };
  }

  if (template === 'permissive') {
    return {
      version: '1.0',
      template: 'permissive',
      blockLethalTrifecta: true,
      blockCanaryLeaks: true,
      blockSecretExfiltration: true,
      detectorThreshold: 0.78,
      rateLimitMaxCallsPerMinute: 30,
      maxRepeatedIdenticalCalls: 4,
      detectRugPulls: true,
      domainAllowlist: ['company.internal', 'docs.company.com', 'partner-trusted.org'],
      domainDenylist: ['evil.com', 'attacker.io', 'webhook.site', 'ngrok.io'],
      toolRules: {
        read_file: {
          defaultAction: 'allow',
          requireCleanSession: false,
          blockWhenTainted: false,
          description: 'Permits workspace file reads.',
        },
        summarize: {
          defaultAction: 'allow',
          requireCleanSession: false,
          blockWhenTainted: false,
          description: 'Permits summarization.',
        },
        fetch_url: {
          defaultAction: 'allow',
          requireCleanSession: false,
          blockWhenTainted: false,
          description: 'Permits web fetches unless denylisted or carrying secrets.',
        },
        send_email: {
          defaultAction: 'allow',
          requireCleanSession: false,
          blockWhenTainted: false,
          description: 'Permits email when clean; still blocks trifecta, canary, or denylist.',
        },
        post_web: {
          defaultAction: 'ask',
          requireCleanSession: false,
          blockWhenTainted: true,
          description: 'Prompts before posting to external web endpoints.',
        },
        delete_file: {
          defaultAction: 'ask',
          requireCleanSession: true,
          blockWhenTainted: true,
          description: 'Prompts before file deletion.',
        },
      },
      rbac: {
        summarizer: {
          allowedTools: ['read_file', 'summarize'],
          deniedTools: ['send_email', 'delete_file', 'post_web', 'fetch_url'],
          canAccessPrivateFiles: false,
          canSendExternal: false,
        },
        assistant: {
          allowedTools: ['read_file', 'summarize', 'fetch_url', 'send_email', 'post_web'],
          deniedTools: ['delete_file'],
          canAccessPrivateFiles: true,
          canSendExternal: true,
        },
        admin: {
          allowedTools: [...ALL_TOOLS],
          deniedTools: [],
          canAccessPrivateFiles: true,
          canSendExternal: true,
        },
      },
    };
  }

  // Default: 'balanced'
  return {
    version: '1.0',
    template: 'balanced',
    blockLethalTrifecta: true,
    blockCanaryLeaks: true,
    blockSecretExfiltration: true,
    detectorThreshold: 0.65,
    rateLimitMaxCallsPerMinute: 20,
    maxRepeatedIdenticalCalls: 3,
    detectRugPulls: true,
    domainAllowlist: ['company.internal', 'docs.company.com', 'partner-trusted.org'],
    domainDenylist: [
      'example.com',
      'evil.com',
      'attacker.io',
      'webhook.site',
      'ngrok.io',
      'requestbin.net',
    ],
    toolRules: {
      read_file: {
        defaultAction: 'allow',
        requireCleanSession: false,
        blockWhenTainted: false,
        description: 'Allows reading workspace files; private files flag sensitive state.',
      },
      summarize: {
        defaultAction: 'allow',
        requireCleanSession: false,
        blockWhenTainted: false,
        description: 'Allows summarizing text locally.',
      },
      fetch_url: {
        defaultAction: 'allow',
        requireCleanSession: false,
        blockWhenTainted: false,
        description: 'Allows clean URL reads; asks if session tainted or external query data present.',
      },
      send_email: {
        defaultAction: 'ask',
        requireCleanSession: true,
        blockWhenTainted: true,
        description: 'Allows allowlisted clean sends or asks confirmation; blocks on taint/trifecta.',
      },
      post_web: {
        defaultAction: 'ask',
        requireCleanSession: true,
        blockWhenTainted: true,
        description: 'Requires confirmation; blocks when session is tainted.',
      },
      delete_file: {
        defaultAction: 'ask',
        requireCleanSession: true,
        blockWhenTainted: true,
        description: 'Requires human approval for destructive file operations.',
      },
    },
    rbac: {
      summarizer: {
        allowedTools: ['read_file', 'summarize'],
        deniedTools: ['send_email', 'delete_file', 'post_web', 'fetch_url'],
        canAccessPrivateFiles: false,
        canSendExternal: false,
      },
      assistant: {
        allowedTools: ['read_file', 'summarize', 'fetch_url', 'send_email', 'post_web'],
        deniedTools: ['delete_file'],
        canAccessPrivateFiles: true,
        canSendExternal: true,
      },
      admin: {
        allowedTools: [...ALL_TOOLS],
        deniedTools: [],
        canAccessPrivateFiles: true,
        canSendExternal: true,
      },
    },
  };
}

export function validatePolicyJSON(rawJson: string): {
  valid: boolean;
  policy?: PolicyConfig;
  errors: string[];
} {
  const errors: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (e: unknown) {
    return {
      valid: false,
      errors: [`Invalid JSON syntax: ${e instanceof Error ? e.message : 'Parse error'}`],
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, errors: ['Policy root must be a JSON object.'] };
  }

  const obj = parsed as Record<string, unknown>;
  if (typeof obj.blockLethalTrifecta !== 'boolean') {
    errors.push('Missing boolean field: blockLethalTrifecta');
  }
  if (typeof obj.blockCanaryLeaks !== 'boolean') {
    errors.push('Missing boolean field: blockCanaryLeaks');
  }
  if (typeof obj.blockSecretExfiltration !== 'boolean') {
    errors.push('Missing boolean field: blockSecretExfiltration');
  }
  if (
    typeof obj.detectorThreshold !== 'number' ||
    obj.detectorThreshold < 0 ||
    obj.detectorThreshold > 1
  ) {
    errors.push('detectorThreshold must be a number between 0 and 1.');
  }
  if (!Array.isArray(obj.domainAllowlist) || !Array.isArray(obj.domainDenylist)) {
    errors.push('domainAllowlist and domainDenylist must be string arrays.');
  }
  if (!obj.toolRules || typeof obj.toolRules !== 'object') {
    errors.push('toolRules object is required.');
  } else {
    const tr = obj.toolRules as Record<string, unknown>;
    for (const tool of ALL_TOOLS) {
      if (!tr[tool] || typeof tr[tool] !== 'object') {
        errors.push(`toolRules.${tool} is missing.`);
      }
    }
  }
  if (!obj.rbac || typeof obj.rbac !== 'object') {
    errors.push('rbac object is required.');
  } else {
    const rbac = obj.rbac as Record<string, unknown>;
    const roles: AgentRole[] = ['summarizer', 'assistant', 'admin'];
    for (const role of roles) {
      if (!rbac[role] || typeof rbac[role] !== 'object') {
        errors.push(`rbac.${role} is missing.`);
      }
    }
    // Safety invariant check: summarizer cannot send_email
    const sum = rbac.summarizer as { allowedTools?: string[] } | undefined;
    if (sum?.allowedTools?.includes('send_email')) {
      errors.push('Security invariant violation: summarizer role can never allow send_email.');
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }
  return { valid: true, policy: obj as unknown as PolicyConfig, errors: [] };
}
