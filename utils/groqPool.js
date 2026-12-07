// A pool of Groq API keys (the free tier gives each key its own per-minute and per-day limits).
// Every call goes to the key with the most quota left, read from Groq's rate-limit headers. If a key is rate
// limited, rejected or Groq has a hiccup, the same call is retried at once on the next key, so one tired key
// never shows up as an error to the student. Ported from the KeyPool in clipboard-ai-assistant.
const { OpenAI } = require('openai');

const BASE_URL = 'https://api.groq.com/openai/v1';
const RETRYABLE = new Set([408, 409, 429, 500, 502, 503, 504]);
const BAD_KEY = new Set([401, 403]);

/** Keys from GROQ_API_KEYS (comma or newline separated) and GROQ_API_KEY, without duplicates or blanks. */
function keysFromEnv(env = process.env) {
  const raw = [env.GROQ_API_KEYS, env.GROQ_API_KEY].filter(Boolean).join('\n');
  return [...new Set(raw.split(/[\n,]/).map(k => k.trim()).filter(Boolean))];
}

/** "1m2.5s", "850ms" or "30" (seconds) → milliseconds. */
function parseReset(value) {
  if (!value) return 0;
  const s = String(value).trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s) * 1000;
  let ms = 0;
  for (const [, n, unit] of s.matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/g)) {
    ms += Number(n) * { ms: 1, s: 1000, m: 60000, h: 3600000 }[unit];
  }
  return ms;
}

class GroqPool {
  constructor(keys) {
    this.slots = keys.map((key, i) => ({
      id: i + 1, // logs show the slot number, never the key
      client: new OpenAI({ apiKey: key, baseURL: BASE_URL, maxRetries: 0, timeout: 30000 }),
      remainingTokens: Infinity,
      coolUntil: 0,
      lastUsed: 0,
    }));
  }

  get size() {
    return this.slots.length;
  }

  /** The ready key with the most tokens left (least recently used on a tie), else the one that frees up first. */
  pick(tried) {
    const now = Date.now();
    const open = this.slots.filter(s => !tried.has(s));
    if (!open.length) return null;
    const ready = open.filter(s => s.coolUntil <= now);
    const pool = ready.length ? ready : open;
    pool.sort((a, b) =>
      ready.length ? b.remainingTokens - a.remainingTokens || a.lastUsed - b.lastUsed : a.coolUntil - b.coolUntil);
    pool[0].lastUsed = now;
    return pool[0];
  }

  note(slot, headers) {
    if (!headers || typeof headers.get !== 'function') return;
    const left = Number(headers.get('x-ratelimit-remaining-tokens'));
    if (Number.isFinite(left)) slot.remainingTokens = left;
    const requestsLeft = Number(headers.get('x-ratelimit-remaining-requests'));
    if (requestsLeft === 0) slot.coolUntil = Date.now() + (parseReset(headers.get('x-ratelimit-reset-requests')) || 60000);
  }

  rest(slot, err) {
    const h = err.headers || {};
    const get = k => (typeof h.get === 'function' ? h.get(k) : h[k]);
    const wait = BAD_KEY.has(err.status)
      ? 60 * 60 * 1000 // a rejected key sits out for an hour
      : parseReset(get('retry-after')) || parseReset(get('x-ratelimit-reset-tokens')) || 30000;
    slot.coolUntil = Date.now() + wait;
    slot.remainingTokens = 0;
  }

  /**
   * Runs `call(client)` (which must return an OpenAI SDK request) on the best key, moving to the next key when one
   * is rate limited, rejected or Groq is briefly unavailable. Other errors (a bad request) are thrown at once.
   */
  async run(call) {
    if (!this.size) throw Object.assign(new Error('No Groq keys are set'), { status: 503 });
    const tried = new Set();
    let last;
    for (let attempt = 0; attempt < this.size; attempt++) {
      const slot = this.pick(tried);
      if (!slot) break;
      tried.add(slot);
      try {
        const { data, response } = await call(slot.client).withResponse();
        this.note(slot, response.headers);
        return data;
      } catch (err) {
        last = err;
        if (!RETRYABLE.has(err.status) && !BAD_KEY.has(err.status) && err.name !== 'APIConnectionError' && err.name !== 'APIConnectionTimeoutError') {
          throw err;
        }
        this.rest(slot, err);
        console.warn(`[groq] key ${slot.id} unavailable (${err.status || err.name}); trying the next one`);
      }
    }
    throw Object.assign(new Error('Every AI key is busy right now'), { status: 503, cause: last });
  }
}

module.exports = { GroqPool, keysFromEnv, parseReset };
