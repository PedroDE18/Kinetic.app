import { GoogleGenAI } from '@google/genai';

export const GEMINI_FREE_TIER_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-2.5-pro',
  'gemini-1.5-flash-latest',
] as const;

export interface CustomAiEndpoint {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
}

export function resolveGeminiApiKey(apiKeyOverride?: string): string {
  return (
    (apiKeyOverride && apiKeyOverride.trim()) ||
    (typeof import.meta !== 'undefined' &&
      import.meta.env &&
      import.meta.env.VITE_GEMINI_API_KEY &&
      import.meta.env.VITE_GEMINI_API_KEY.trim()) ||
    ''
  );
}

/**
 * Parses JSON robustly even when a model wraps output in markdown code fences
 * or prepends brief conversational text.
 */
export function parseModelJson(rawText: string): unknown {
  const trimmed = (rawText || '').trim();
  if (!trimmed) throw new Error('Empty response from model');

  // Strip ```json ... ``` or ``` ... ``` wrappers
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    // Attempt extracting outermost JSON array or object
    const firstBracket = candidate.indexOf('[');
    const firstBrace = candidate.indexOf('{');
    const start =
      firstBracket !== -1 && (firstBrace === -1 || firstBracket < firstBrace)
        ? firstBracket
        : firstBrace;
    if (start === -1) throw new Error('No JSON structure found in model response');
    const endChar = candidate[start] === '[' ? ']' : '}';
    const end = candidate.lastIndexOf(endChar);
    if (end <= start) throw new Error('Incomplete JSON structure in model response');
    return JSON.parse(candidate.slice(start, end + 1));
  }
}

export interface GeminiJsonRequest<T> {
  apiKey?: string;
  customEndpoint?: CustomAiEndpoint;
  contents: unknown;
  systemInstruction?: string;
  responseSchema?: unknown;
  validate?: (parsed: unknown) => parsed is T;
  onError?: (err: unknown) => void;
  fetchImpl?: typeof fetch;
  clientFactory?: (apiKey: string) => {
    models: { generateContent: (args: any) => Promise<{ text?: string }> };
  };
}

async function generateOpenAiCompatibleJson<T>(
  opts: GeminiJsonRequest<T>,
  endpoint: CustomAiEndpoint
): Promise<T> {
  const baseUrl = (endpoint.baseUrl || '').trim().replace(/\/+$/, '');
  const url = baseUrl.endsWith('/chat/completions') ? baseUrl : `${baseUrl}/chat/completions`;
  const model = (endpoint.model || '').trim() || 'auto';
  const promptText =
    typeof opts.contents === 'string' ? opts.contents : JSON.stringify(opts.contents);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (endpoint.apiKey && endpoint.apiKey.trim()) {
    headers.Authorization = `Bearer ${endpoint.apiKey.trim()}`;
  }

  const systemContent = [
    opts.systemInstruction || '',
    'Respond ONLY with valid raw JSON (no markdown fences, no commentary).',
  ]
    .filter(Boolean)
    .join('\n\n');

  const fetcher = opts.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetcher(url, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemContent },
          { role: 'user', content: promptText },
        ],
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Custom AI endpoint HTTP ${res.status}: ${errBody.slice(0, 160)}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error('Custom AI endpoint returned empty message content');
    }

    const parsed = parseModelJson(content);
    if (opts.validate && !opts.validate(parsed)) {
      throw new Error('Custom AI response failed validation');
    }
    return parsed as T;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function generateGeminiJson<T>(opts: GeminiJsonRequest<T>): Promise<T | null> {
  let lastError: unknown = null;

  // 1. Optional OpenAI-compatible endpoint (e.g. FreeLLMAPI at http://127.0.0.1:3001/v1 or HTTPS tunnel)
  if (opts.customEndpoint?.baseUrl && opts.customEndpoint.baseUrl.trim()) {
    try {
      return await generateOpenAiCompatibleJson<T>(opts, opts.customEndpoint);
    } catch (err) {
      lastError = err;
    }
  }

  // 2. Google AI Studio Gemini Free Tier fallback chain
  const apiKey = resolveGeminiApiKey(opts.apiKey);
  if (!apiKey) {
    if (lastError && opts.onError) {
      opts.onError(lastError);
    }
    return null;
  }

  const ai = (opts.clientFactory ?? ((k: string) => new GoogleGenAI({ apiKey: k })))(apiKey);

  for (const model of GEMINI_FREE_TIER_MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: opts.contents as any,
        config: {
          systemInstruction: opts.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: opts.responseSchema,
        },
      });
      const text = response.text;
      if (!text) {
        throw new Error('Empty response from model');
      }

      const parsed = parseModelJson(text);
      if (opts.validate && !opts.validate(parsed)) {
        throw new Error('Model response failed validation');
      }
      return parsed as T;
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || '');
      if (msg.includes('API_KEY_INVALID') || msg.includes('API key not valid')) {
        break;
      }
    }
  }

  if (lastError && opts.onError) {
    opts.onError(lastError);
  }
  return null;
}
