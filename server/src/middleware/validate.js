const { z } = require('zod');

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function parsePositiveInt(raw, label = 'ID') {
  const str = String(raw ?? '').trim();
  if (!/^[1-9]\d*$/.test(str)) {
    throw new HttpError(400, `Invalid ${label}.`);
  }
  const num = Number(str);
  if (!Number.isSafeInteger(num) || num <= 0) {
    throw new HttpError(400, `Invalid ${label}.`);
  }
  return num;
}

function parsePagination(query = {}, { defaultLimit = 100, maxLimit = 200 } = {}) {
  const rawLimit = query.limit;
  const rawOffset = query.offset;
  let limit = defaultLimit;
  let offset = 0;

  if (rawLimit !== undefined && String(rawLimit).trim() !== '') {
    const parsed = Number(rawLimit);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > maxLimit) {
      throw new HttpError(400, `limit must be an integer between 1 and ${maxLimit}.`);
    }
    limit = parsed;
  }

  if (rawOffset !== undefined && String(rawOffset).trim() !== '') {
    const parsed = Number(rawOffset);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 10000) {
      throw new HttpError(400, 'offset must be a non-negative integer.');
    }
    offset = parsed;
  }

  return { limit, offset };
}

function escapeLike(input = '') {
  return String(input).replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function _dedupeSkills(items) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    const trimmed = String(item).trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(trimmed);
    }
  }
  return result;
}

function parseSkills(raw) {
  if (Array.isArray(raw)) {
    return _dedupeSkills(raw);
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return _dedupeSkills(parsed);
      }
    } catch {
      return _dedupeSkills(raw.split(','));
    }
  }
  return [];
}

const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters long.')
  .max(72, 'Password must be at most 72 characters long.')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter.')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter.')
  .regex(/[0-9]/, 'Password must contain at least one number.')
  .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character.');

module.exports = {
  HttpError,
  asyncRoute,
  parsePositiveInt,
  parsePagination,
  escapeLike,
  parseSkills,
  passwordSchema,
};
