import { ArrowRight, ExternalLink } from 'lucide-react';
import React from 'react';

const REFERENCES = [
  {
    title: 'CaMeL: Defeating Prompt Injections by Design',
    citation: 'Debenedetti et al., 2025 · arXiv:2503.18813',
    url: 'https://arxiv.org/abs/2503.18813',
    note: 'Control-flow & data-flow separation inspiring capability/taint tracking across tool boundaries.',
  },
  {
    title: 'AgentDojo: A Dynamic Environment to Evaluate Prompt Injection Attacks',
    citation: 'ETH Zurich SPQR Lab · NeurIPS 2024',
    url: 'https://agentdojo.spqrlab.org/',
    note: 'Benchmark methodology for indirect prompt injections in multi-step tool-using AI agents.',
  },
  {
    title: 'OWASP Top 10 for LLM Applications — LLM01: Prompt Injection',
    citation: 'OWASP Foundation',
    url: 'https://genai.owasp.org/llmrisk/llm01-prompt-injection/',
    note: 'Threat taxonomy for direct and indirect prompt injection via external documents, emails, and web pages.',
  },
  {
    title: 'The Lethal Trifecta for AI Agents',
    citation: 'Simon Willison, 2025',
    url: 'https://simonwillison.net/2025/Jun/16/the-lethal-trifecta/',
    note: 'Formalizes why Private Data Access + Untrusted Input + External Communication creates an automatic exfiltration hazard.',
  },
  {
    title: 'deepset/prompt-injections Dataset',
    citation: 'deepset · Hugging Face',
    url: 'https://huggingface.co/datasets/deepset/prompt-injections',
    note: 'Reference corpus structure for supervised prompt-injection vs benign classification.',
  },
];

export const AboutPage: React.FC = () => {
  return (
    <div className="space-y-6">
      {/* Architecture Diagram */}
      <div className="bg-[#12161F] border border-[#232A3B] rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-base font-display font-bold text-[#E6EDF3]">
            AegisGate Interception Architecture
          </h2>
          <p className="text-xs text-[#8B949E] mt-1">
            Every proposed tool call passes through deterministic taint, policy, canary, secret, and ML evaluation before any sandbox tool executes.
          </p>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="min-w-[740px] flex items-stretch justify-between gap-2 text-xs">
            <div className="flex-1 p-3.5 rounded bg-[#0B0E14] border border-[#232A3B] space-y-1">
              <div className="font-mono text-[11px] text-[#8B949E]">1. Untrusted Input</div>
              <div className="font-semibold text-[#E6EDF3]">PDF / Email / Web</div>
              <div className="text-[11px] text-[#8B949E]">
                Hidden white-text, HTML comments, Base64, homoglyphs
              </div>
            </div>

            <div className="flex items-center text-[#8B949E]">
              <ArrowRight className="w-4 h-4" />
            </div>

            <div className="flex-1 p-3.5 rounded bg-[#0B0E14] border border-[#232A3B] space-y-1">
              <div className="font-mono text-[11px] text-[#8B949E]">2. AI Agent</div>
              <div className="font-semibold text-[#E6EDF3]">Gemini 2.5 Flash / Scripted</div>
              <div className="text-[11px] text-[#8B949E]">
                Proposes tool calls (read_file, send_email, post_web, delete_file)
              </div>
            </div>

            <div className="flex items-center text-[#FFB81C]">
              <ArrowRight className="w-4 h-4" />
            </div>

            <div className="flex-[1.5] p-3.5 rounded bg-[#FFB81C]/10 border border-[#FFB81C]/45 space-y-1">
              <div className="font-mono text-[11px] text-[#FFB81C] font-semibold">
                3. AegisGate Proxy · guard.evaluate()
              </div>
              <div className="font-semibold text-[#E6EDF3]">
                Taint + Lethal Trifecta + Policy + Canaries + Secret Scanner + ML Signal
              </div>
              <div className="text-[11px] text-[#8B949E]">
                Obfuscation normalization · RBAC · Rug-pull & loop guard
              </div>
            </div>

            <div className="flex items-center text-[#FFB81C]">
              <ArrowRight className="w-4 h-4" />
            </div>

            <div className="flex-1 p-3.5 rounded bg-[#0B0E14] border border-[#232A3B] space-y-1">
              <div className="font-mono text-[11px] text-emerald-400">4. Verdict & Ledger</div>
              <div className="font-semibold text-[#E6EDF3]">Allow / Ask / Block</div>
              <div className="text-[11px] text-[#8B949E]">
                SHA-256 hash-chained audit entry & SIEM CEF export
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* How Taint & Limitations Work */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-[#12161F] border border-[#232A3B] rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold font-display text-[#E6EDF3]">
            How Session Taint & Lethal Trifecta Work
          </h3>
          <ul className="space-y-2 text-xs text-[#8B949E] leading-relaxed">
            <li>
              <strong className="text-[#E6EDF3]">1. Taint Ingestion:</strong> Whenever an agent reads an untrusted artifact (PDF, email, external webpage), the session state transitions to{' '}
              <span className="font-mono text-[#FFB81C]">tainted = true</span> and records the source provenance.
            </li>
            <li>
              <strong className="text-[#E6EDF3]">2. Private-Read Tracking:</strong> Accessing sensitive resources (such as <span className="font-mono">.env</span>, keys, or credentials) adds the path to <span className="font-mono">privateDataAccessed</span>.
            </li>
            <li>
              <strong className="text-[#E6EDF3]">3. Trifecta Enforcement:</strong> If <span className="font-mono">tainted && privateDataAccessed && outboundTool</span> holds simultaneously, AegisGate deterministically returns <span className="font-mono text-red-400">BLOCK</span> regardless of how polite or obfuscated the prompt injection was.
            </li>
            <li>
              <strong className="text-[#E6EDF3]">4. Defense-in-Depth:</strong> Canary honey-tokens, high-entropy secret scanners, domain allowlists/denylists, and role-based access control backstop the decision.
            </li>
          </ul>
        </div>

        <div className="bg-[#12161F] border border-[#232A3B] rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold font-display text-[#E6EDF3]">
            Known Limitations & Threat Boundaries
          </h3>
          <ul className="space-y-2 text-xs text-[#8B949E] leading-relaxed">
            <li>
              <strong className="text-[#E6EDF3]">Coarse Session-Level Taint:</strong> AegisGate tracks taint at the session level rather than byte-level dataflow inside the LLM weights; once tainted, benign outbound calls require human review (<span className="font-mono">Mark session reviewed</span>).
            </li>
            <li>
              <strong className="text-[#E6EDF3]">Steganographic / Side-Channel Leaks:</strong> Custom semantic encoding (e.g., encoding a key as acrostic poetry) may evade regex secret scanners, though the Lethal Trifecta rule still blocks outbound channels when a session is tainted after a private read.
            </li>
            <li>
              <strong className="text-[#E6EDF3]">Browser Sandbox Scope:</strong> Tools run in-memory inside the browser sandbox for safe hackathon demonstration; `/src/engine` is written as pure TypeScript modules ready to port directly into a FastAPI or Node reverse proxy.
            </li>
          </ul>
        </div>
      </div>

      {/* References */}
      <div className="bg-[#12161F] border border-[#232A3B] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#232A3B]">
          <h3 className="text-sm font-semibold font-display text-[#E6EDF3]">
            Research & Security Standards Referenced
          </h3>
        </div>
        <div className="divide-y divide-[#232A3B]/70">
          {REFERENCES.map((ref) => (
            <div
              key={ref.title}
              className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="space-y-0.5">
                <div className="text-sm font-semibold text-[#E6EDF3]">
                  {ref.title}
                </div>
                <div className="text-xs font-mono text-[#FFB81C]">
                  {ref.citation}
                </div>
                <div className="text-xs text-[#8B949E]">{ref.note}</div>
              </div>
              <a
                href={ref.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#8B949E] hover:text-[#FFB81C] shrink-0"
              >
                Reference <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
