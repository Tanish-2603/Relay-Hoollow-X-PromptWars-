import { HttpError } from '../auth.js';

export async function readJson(c) {
  try {
    return await c.req.json();
  } catch {
    throw new HttpError(400, 'BAD_JSON', 'Send a valid JSON body.');
  }
}

export const ipOf = (c) => c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || 'local';

export function parsePositive(value, fallback, max) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.floor(n), max);
}
