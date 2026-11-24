import { GoogleGenAI } from '@google/genai';

export const GEMINI_FREE_TIER_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-2.5-pro',
  'gemini-1.5-flash-latest',
] as const;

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

export interface GeminiJsonRequest<T> {
  apiKey?: string;
  contents: unknown;
  systemInstruction?: string;
  responseSchema?: unknown;
  validate?: (parsed: unknown) => parsed is T;
  onError?: (err: unknown) => void;
  clientFactory?: (apiKey: string) => {
    models: { generateContent: (args: any) => Promise<{ text?: string }> };
  };
}

export async function generateGeminiJson<T>(opts: GeminiJsonRequest<T>): Promise<T | null> {
  const apiKey = resolveGeminiApiKey(opts.apiKey);
  if (!apiKey) return null;

  const ai = (opts.clientFactory ?? ((k: string) => new GoogleGenAI({ apiKey: k })))(apiKey);
  let lastError: unknown = null;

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

      const parsed = JSON.parse(text);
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
