import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  GEMINI_FREE_TIER_MODELS,
  generateGeminiJson,
  parseModelJson,
  resolveGeminiApiKey,
} from './geminiClient';

describe('geminiClient', () => {
  it('trims API key override and falls back cleanly when unconfigured', () => {
    assert.equal(resolveGeminiApiKey('  test-api-key-123  '), 'test-api-key-123');
    assert.equal(resolveGeminiApiKey('   '), '');
    assert.equal(resolveGeminiApiKey(undefined), '');
  });

  it('returns null immediately without network calls when no API key is configured', async () => {
    const result = await generateGeminiJson({
      apiKey: '   ',
      contents: 'Estimate 2 eggs',
    });
    assert.equal(result, null);
    assert.equal(GEMINI_FREE_TIER_MODELS[0], 'gemini-2.5-flash');
  });

  it('falls back across all 4 free-tier models on transient failures and returns first valid parsed result', async () => {
    const attemptedModels: string[] = [];
    const mockClientFactory = () => ({
      models: {
        generateContent: async (args: { model: string }) => {
          attemptedModels.push(args.model);
          if (attemptedModels.length < 4) {
            throw new Error(`Transient error on ${args.model}`);
          }
          return { text: JSON.stringify({ ok: true, model: args.model }) };
        },
      },
    });

    const result = await generateGeminiJson<{ ok: boolean; model: string }>({
      apiKey: 'fake-offline-key',
      contents: 'test prompt',
      clientFactory: mockClientFactory,
    });

    assert.deepEqual(attemptedModels, [...GEMINI_FREE_TIER_MODELS]);
    assert.deepEqual(result, { ok: true, model: 'gemini-1.5-flash-latest' });
  });

  it('short-circuits after 1 call on API_KEY_INVALID and forwards error to onError', async () => {
    let calls = 0;
    let capturedError: unknown = null;
    const mockClientFactory = () => ({
      models: {
        generateContent: async () => {
          calls++;
          throw new Error('API_KEY_INVALID: API key not valid');
        },
      },
    });

    const result = await generateGeminiJson({
      apiKey: 'bad-offline-key',
      contents: 'test prompt',
      clientFactory: mockClientFactory,
      onError: (err) => {
        capturedError = err;
      },
    });

    assert.equal(result, null);
    assert.equal(calls, 1);
    assert.ok(capturedError instanceof Error);
    assert.match(capturedError.message, /API_KEY_INVALID/);
  });

  it('falls back when validate rejects response and invokes onError if all models fail validation', async () => {
    const seenModels: string[] = [];
    let onErrorCalls = 0;
    const isValidShape = (v: unknown): v is { count: number } =>
      typeof v === 'object' && v !== null && typeof (v as { count?: unknown }).count === 'number';

    const recovered = await generateGeminiJson<{ count: number }>({
      apiKey: 'fake-offline-key',
      contents: 'test',
      validate: isValidShape,
      clientFactory: () => ({
        models: {
          generateContent: async (args: { model: string }) => {
            seenModels.push(args.model);
            if (args.model === 'gemini-2.5-flash') {
              return { text: JSON.stringify({ wrong: 'shape' }) };
            }
            return { text: JSON.stringify({ count: 42 }) };
          },
        },
      }),
    });

    assert.deepEqual(seenModels, ['gemini-2.5-flash', 'gemini-2.0-flash']);
    assert.deepEqual(recovered, { count: 42 });

    const allInvalid = await generateGeminiJson<{ count: number }>({
      apiKey: 'fake-offline-key',
      contents: 'test',
      validate: isValidShape,
      onError: () => {
        onErrorCalls++;
      },
      clientFactory: () => ({
        models: {
          generateContent: async () => ({ text: JSON.stringify({ wrong: 'shape' }) }),
        },
      }),
    });

    assert.equal(allInvalid, null);
    assert.equal(onErrorCalls, 1);
  });

  it('parseModelJson strips markdown fences and extracts JSON arrays cleanly', () => {
    const fenced = 'Here is the meal breakdown:\n```json\n[{"name":"Egg","calories":72}]\n```';
    const parsed = parseModelJson(fenced) as Array<{ name: string; calories: number }>;
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].name, 'Egg');
    assert.equal(parsed[0].calories, 72);
  });

  it('supports custom OpenAI-compatible endpoints (e.g. FreeLLMAPI) and falls back cleanly on error', async () => {
    let calledUrl = '';
    let authHeader = '';
    const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      calledUrl = String(url);
      authHeader = String((init?.headers as Record<string, string>)?.Authorization || '');
      return {
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: '```json\n[{"name":"Rice","calories":230}]\n```' } }],
        }),
      } as unknown as Response;
    }) as typeof fetch;

    const result = await generateGeminiJson<Array<{ name: string; calories: number }>>({
      customEndpoint: {
        baseUrl: 'http://127.0.0.1:3001/v1',
        apiKey: 'free-llm-key',
        model: 'auto',
      },
      contents: '180g white rice',
      validate: (v): v is Array<{ name: string; calories: number }> => Array.isArray(v) && v.length > 0,
      fetchImpl: mockFetch,
    });

    assert.equal(calledUrl, 'http://127.0.0.1:3001/v1/chat/completions');
    assert.equal(authHeader, 'Bearer free-llm-key');
    assert.equal(result?.[0].name, 'Rice');
    assert.equal(result?.[0].calories, 230);
  });
});
