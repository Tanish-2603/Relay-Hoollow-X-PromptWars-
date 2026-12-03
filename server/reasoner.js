import { config, aiMode } from './config.js';
import { SYSTEM_PROMPT, buildUserPrompt } from '../shared/ai/prompts.js';
import { DraftSchema, GeminiSchema } from '../shared/ai/schema.js';
import { heuristicDraft } from '../shared/ai/heuristic.js';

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

async function callGemini({ rawInput, channel, locale, image }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    config.ai.geminiModel,
  )}:generateContent`;

  const parts = [{ text: buildUserPrompt({ rawInput, channel, locale, hasImage: !!image }) }];
  if (image?.data && image?.mimeType) {
    parts.push({ inlineData: { mimeType: image.mimeType, data: image.data } });
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': config.ai.geminiKey },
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
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Gemini ${response.status}: ${detail.slice(0, 300)}`);
  }
  const data = await response.json();
  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text)
    .filter(Boolean)
    .join('');
  return { text, model: config.ai.geminiModel, provider: 'gemini' };
}

async function callOpenAICompatible({ rawInput, channel, locale }) {
  const response = await fetch(`${config.ai.baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${config.ai.apiKey}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      model: config.ai.model,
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
    throw new Error(`Upstream ${response.status}: ${detail.slice(0, 300)}`);
  }
  const data = await response.json();
  return {
    text: data.choices?.[0]?.message?.content ?? '',
    model: config.ai.model,
    provider: 'openai-compatible',
  };
}

/**
 * Single entry point used by the case pipeline.
 * Returns a validated draft plus provenance about which engine produced it.
 */
export async function reason({ rawInput, channel, locale, image }) {
  const mode = aiMode();

  if (mode === 'demo') {
    const started = Date.now();
    const result = heuristicDraft({ rawInput, locale, channel });
    return {
      draft: DraftSchema.parse({ ...result.draft }),
      provider: 'demo',
      engine: 'heuristic',
      model: 'relay-extractor-v2',
      latencyMs: Date.now() - started,
      blockedInstructions: result.blockedInstructions,
      degradedReason: null,
      imageSkipped: !!image,
    };
  }

  const started = Date.now();
  try {
    const call = mode === 'gemini' ? callGemini : callOpenAICompatible;
    const { text, model, provider } = await call({ rawInput, channel, locale, image });
    let parsed;
    try {
      parsed = extractJson(text);
    } catch (parseError) {
      // One repair attempt with the validation error included.
      const repair = await call({
        rawInput: `${rawInput}\n\n[Relay verifier] Your previous response was not valid JSON (${parseError.message}). Return only the JSON object matching the schema.`,
        channel,
        locale,
        image,
      });
      parsed = extractJson(repair.text);
    }
    const validated = DraftSchema.parse(parsed);
    return {
      draft: validated,
      provider,
      engine: 'llm',
      model,
      latencyMs: Date.now() - started,
      blockedInstructions: [],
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
      blockedInstructions: fallback.blockedInstructions,
      degradedReason: `Model unavailable (${String(error.message).slice(0, 160)}). Offline extractor used.`,
      imageSkipped: !!image,
    };
  }
}
