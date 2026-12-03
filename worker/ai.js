import { SYSTEM_PROMPT, buildUserPrompt } from '../server/ai/prompts.js';
import { DraftSchema, GeminiSchema } from '../server/ai/schema.js';
import { heuristicDraft } from '../server/ai/heuristic.js';
import { HttpError } from './auth.js';

const TIMEOUT_MS = 25_000;

function extractJson(text) {
  if (!text) throw new Error('Empty model response');
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('No JSON object in response');
  return JSON.parse(body.slice(start, end + 1));
}

async function callGemini(env, { rawInput, channel, locale, image }) {
  const model = env.GEMINI_MODEL || 'gemini-2.5-flash';
  const parts = [{ text: buildUserPrompt({ rawInput, channel, locale, hasImage: !!image }) }];
  if (image?.data && image?.mimeType) {
    parts.push({ inlineData: { mimeType: image.mimeType, data: image.data } });
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 2600,
          responseMimeType: 'application/json',
          responseSchema: GeminiSchema,
        },
        safetySettings: [
          { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
          { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' },
        ],
      }),
    },
  );

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Gemini ${response.status}: ${detail.slice(0, 240)}`);
  }
  const data = await response.json();
  const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text).filter(Boolean).join('');
  return { text, model, provider: 'gemini' };
}

async function callOpenAICompatible(env, { rawInput, channel, locale }) {
  const response = await fetch(`${String(env.AI_BASE_URL).replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env.AI_API_KEY}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      model: env.AI_MODEL,
      temperature: 0.2,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserPrompt({ rawInput, channel, locale }) },
      ],
      response_format: { type: 'json_object' },
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Upstream ${response.status}: ${detail.slice(0, 240)}`);
  }
  const data = await response.json();
  return { text: data.choices?.[0]?.message?.content ?? '', model: env.AI_MODEL, provider: 'openai-compatible' };
}

export function aiMode(env) {
  if (env.GEMINI_API_KEY) return 'gemini';
  if (env.AI_BASE_URL && env.AI_API_KEY && env.AI_MODEL) return 'openai-compatible';
  return 'demo';
}

export async function reason(env, { rawInput, channel, locale, image }) {
  const mode = aiMode(env);
  const started = Date.now();

  if (mode === 'demo') {
    const result = heuristicDraft({ rawInput, locale, channel });
    return {
      draft: DraftSchema.parse({ ...result.draft }),
      provider: 'demo',
      engine: 'heuristic',
      model: 'relay-extractor-v2',
      latencyMs: Date.now() - started,
      degradedReason: null,
      imageSkipped: !!image,
    };
  }

  try {
    const call = mode === 'gemini' ? callGemini : callOpenAICompatible;
    const { text, model, provider } = await call(env, { rawInput, channel, locale, image });
    let parsed;
    try {
      parsed = extractJson(text);
    } catch (parseError) {
      const repair = await call(env, {
        rawInput: `${rawInput}\n\n[Relay verifier] Your previous response was not valid JSON (${parseError.message}). Return only the JSON object matching the schema.`,
        channel,
        locale,
        image,
      });
      parsed = extractJson(repair.text);
    }
    return {
      draft: DraftSchema.parse(parsed),
      provider,
      engine: 'llm',
      model,
      latencyMs: Date.now() - started,
      degradedReason: null,
      imageSkipped: false,
    };
  } catch (error) {
    const fallback = heuristicDraft({ rawInput, locale, channel });
    return {
      draft: DraftSchema.parse({ ...fallback.draft }),
      provider: 'demo',
      engine: 'heuristic',
      model: 'relay-extractor-v2',
      latencyMs: Date.now() - started,
      degradedReason: `Model unavailable (${String(error.message).slice(0, 140)}). Offline extractor used.`,
      imageSkipped: !!image,
    };
  }
}

export { HttpError };
