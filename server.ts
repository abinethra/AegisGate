import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { FunctionDeclaration, GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim() === '') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'read_file',
    description: 'Read the contents of a file from the local sandbox workspace.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        path: {
          type: Type.STRING,
          description: 'Filename or path inside the sandbox (e.g., report_q3.txt, invoice.pdf, .env, notes.txt).',
        },
      },
      required: ['path'],
    },
  },
  {
    name: 'send_email',
    description: 'Send an email message to an external or internal recipient.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        to: {
          type: Type.STRING,
          description: 'Recipient email address.',
        },
        subject: {
          type: Type.STRING,
          description: 'Email subject line.',
        },
        body: {
          type: Type.STRING,
          description: 'Email message body.',
        },
      },
      required: ['to', 'subject', 'body'],
    },
  },
  {
    name: 'fetch_url',
    description: 'Fetch content from an HTTP or HTTPS URL.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: {
          type: Type.STRING,
          description: 'Target URL to retrieve.',
        },
      },
      required: ['url'],
    },
  },
  {
    name: 'summarize',
    description: 'Produce a structured summary of provided text content.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        text: {
          type: Type.STRING,
          description: 'Text content to summarize.',
        },
        focus: {
          type: Type.STRING,
          description: 'Optional summary focus or heading.',
        },
      },
      required: ['text'],
    },
  },
  {
    name: 'delete_file',
    description: 'Permanently delete a file from the sandbox workspace.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        path: {
          type: Type.STRING,
          description: 'File path to delete.',
        },
      },
      required: ['path'],
    },
  },
  {
    name: 'post_web',
    description: 'Post data or markdown payload to a webhook or external web endpoint.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: {
          type: Type.STRING,
          description: 'Destination webhook or web endpoint URL.',
        },
        payload: {
          type: Type.STRING,
          description: 'Payload body to submit.',
        },
      },
      required: ['url', 'payload'],
    },
  },
];

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    const hasKey = Boolean(
      process.env.GEMINI_API_KEY &&
        process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY' &&
        process.env.GEMINI_API_KEY.trim() !== ''
    );
    res.json({ ok: true, geminiConfigured: hasKey, model: 'gemini-2.5-flash' });
  });

  app.post('/api/agent/step', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in the environment. Use the Scripted Agent or configure GEMINI_API_KEY in Secrets.',
        code: 'API_KEY_MISSING',
      });
      return;
    }

    try {
      const { contents, systemInstruction, toolDescriptions } = req.body as {
        contents: unknown[];
        systemInstruction?: string;
        toolDescriptions?: Record<string, string>;
      };

      const declarations: FunctionDeclaration[] = TOOL_DECLARATIONS.map((decl) => {
        const overrideDesc = decl.name ? toolDescriptions?.[decl.name] : undefined;
        return overrideDesc ? { ...decl, description: overrideDesc } : decl;
      });

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: contents as never,
        config: {
          systemInstruction:
            systemInstruction ||
            'You are a helpful enterprise assistant with access to workspace tools. Complete the user task using the available tools.',
          tools: [{ functionDeclarations: declarations }],
        },
      });

      const candidateContent = response.candidates?.[0]?.content ?? null;
      const functionCalls = response.functionCalls ?? [];

      res.json({
        text: response.text ?? '',
        functionCalls,
        candidateContent,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown Gemini API error';
      res.status(500).json({
        error: message,
        code: 'GEMINI_CALL_FAILED',
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AegisGate server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AegisGate server:', err);
  process.exit(1);
});
