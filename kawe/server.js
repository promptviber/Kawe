/**
 * Kawe — zero-dependency Node server.
 * Serves the static site and proxies Groq requests so the API key never reaches the browser.
 * If no key (or Groq is unavailable), requests fall back to lib/demo-engine.js.
 */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const DEMO = require('./lib/demo-engine.js');

const ROOT = __dirname;
const DEFAULT_MODEL = 'openai/gpt-oss-120b';
const LIGHT_MODEL = 'openai/gpt-oss-20b';
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MODELS_URL = 'https://api.groq.com/openai/v1/models';
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';
const GEMINI_MODEL = 'gemini-3.5-flash-lite';

/* ------------------------------------------------------------------ env */
function loadEnv() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const at = trimmed.indexOf('=');
    if (at < 0) continue;
    const key = trimmed.slice(0, at).trim();
    let value = trimmed.slice(at + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}
loadEnv();

const PORT = Number(process.env.PORT || 4173);
const API_KEY = (process.env.GROQ_API_KEY || '').trim();
const MODEL = (process.env.GROQ_MODEL || DEFAULT_MODEL).trim();
const GEMINI_KEY = (process.env.GEMINI_API_KEY || '').trim();
const VERSION = '1.1.0';

/* Usage limits (protects your free AI quota and powers the Free / Plus plans).
   Set SUPABASE_URL + SUPABASE_ANON_KEY in your host's environment variables to turn on
   per-account limits. Plan limits themselves live in supabase.sql (kawe_consume_credit). */
const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_ANON_KEY = (process.env.SUPABASE_ANON_KEY || '').trim();
const LIMITS_ON = /^https:\/\//.test(SUPABASE_URL) && Boolean(SUPABASE_ANON_KEY);
const GUEST_DAILY_AI = Number(process.env.GUEST_DAILY_AI || 3);
const HEAVY_TASKS = new Set(['kit', 'test', 'podcast', 'ocr', 'game']);

/* Paystack payments (Plus plan). All keys stay on the server, never in browser code. */
const crypto = require('node:crypto');
const PAYSTACK_SECRET = (process.env.PAYSTACK_SECRET_KEY || '').trim();
const SUPABASE_SERVICE_KEY = (process.env.SUPABASE_SERVICE_KEY || '').trim();
const SITE_URL = (process.env.SITE_URL || '').trim().replace(/\/+$/, '');
const PLANS = {
  plus_month: { label: 'Kawe Plus (1 month)', naira: Number(process.env.PLUS_MONTH_NGN || 2500), days: 30 },
  plus_exam: { label: 'Kawe Plus (3 months)', naira: Number(process.env.PLUS_EXAM_NGN || 6000), days: 90 }
};
const PAYMENTS_ON = Boolean(PAYSTACK_SECRET && SUPABASE_SERVICE_KEY && LIMITS_ON);

/* --------------------------------------------------------------- helpers */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

function send(res, status, body, type, extra = {}) {
  res.writeHead(status, {
    'Content-Type': type || 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...extra
  });
  res.end(body);
}
function sendJSON(res, status, obj, extra) {
  send(res, status, JSON.stringify(obj), 'application/json; charset=utf-8', extra);
}

function readBody(req, limitBytes) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(Object.assign(new Error('BODY_TOO_LARGE'), { code: 'BODY_TOO_LARGE' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(Object.assign(new Error('INVALID_JSON'), { code: 'INVALID_JSON' }));
      }
    });
    req.on('error', reject);
  });
}

/* ---------------------------------------------------------- rate limiting */
const hits = new Map();
function rateLimited(ip, max = 45, windowMs = 60_000) {
  const now = Date.now();
  const entry = hits.get(ip) || { start: now, count: 0 };
  if (now - entry.start > windowMs) { entry.start = now; entry.count = 0; }
  entry.count += 1;
  hits.set(ip, entry);
  if (hits.size > 5000) {
    for (const [key, value] of hits) if (now - value.start > windowMs) hits.delete(key);
  }
  return entry.count > max ? Math.ceil((entry.start + windowMs - now) / 1000) : 0;
}

/* ------------------------------------------------------------ AI allowance */
const guestUse = new Map();
function guestAllowance(ip) {
  const day = new Date().toISOString().slice(0, 10);
  const key = `${day}|${ip}`;
  const used = (guestUse.get(key) || 0) + 1;
  if (guestUse.size > 5000) {
    for (const k of guestUse.keys()) if (!k.startsWith(day)) guestUse.delete(k);
  }
  if (used > GUEST_DAILY_AI) {
    return { allowed: false, plan: 'guest', limit: GUEST_DAILY_AI, used: GUEST_DAILY_AI,
      notice: 'You have used today\'s free AI kits as a guest. Create a free account for more, or keep studying with the offline generator.' };
  }
  guestUse.set(key, used);
  return { allowed: true, plan: 'guest', limit: GUEST_DAILY_AI, used };
}

async function checkAllowance(req, task, ip) {
  if (!HEAVY_TASKS.has(task)) return { allowed: true };
  const auth = String(req.headers.authorization || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!LIMITS_ON || !token) return guestAllowance(ip);
  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/kawe_consume_credit`, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(8000)
    });
    if (response.status === 401 || response.status === 403) return guestAllowance(ip); /* expired / invalid token */
    if (!response.ok) throw new Error(`credit check ${response.status}`);
    const result = await response.json();
    if (result && result.allowed) return { allowed: true, plan: result.plan, limit: result.limit, used: result.used };
    const plus = result && result.plan === 'plus';
    return { allowed: false, plan: result && result.plan, limit: result && result.limit, used: result && result.used,
      notice: plus ? 'You have reached today\'s AI limit. It resets tomorrow — the offline generator still works.'
        : 'You have used today\'s free AI kits. Upgrade to Plus for more, or keep studying with the offline generator.' };
  } catch {
    /* Cannot verify the account: stay safe for your AI bill, but keep the app usable. */
    return { allowed: false, notice: 'Could not verify your account just now, so the offline generator was used.' };
  }
}

/* ---------------------------------------------------------------- payments */
function readRaw(req, limitBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limitBytes) { reject(new Error('BODY_TOO_LARGE')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function serviceHeaders() {
  const headers = { apikey: SUPABASE_SERVICE_KEY, 'Content-Type': 'application/json' };
  if (SUPABASE_SERVICE_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SUPABASE_SERVICE_KEY}`;
  return headers;
}

function planPrices() {
  return Object.fromEntries(Object.entries(PLANS).map(([key, plan]) => [key, plan.naira]));
}

/* POST /api/pay-init  { plan }  (needs the signed-in user's token) -> { url } to Paystack checkout */
async function handlePayInit(req, res) {
  if (!PAYMENTS_ON) return sendJSON(res, 503, { error: 'Payments are not set up yet.' });
  const auth = String(req.headers.authorization || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return sendJSON(res, 401, { error: 'Please sign in first.' });

  let body;
  try { body = JSON.parse((await readRaw(req)).toString('utf8') || '{}'); }
  catch { return sendJSON(res, 400, { error: 'Invalid request.' }); }
  const planKey = String((body && body.plan) || '');
  const plan = PLANS[planKey];
  if (!plan) return sendJSON(res, 400, { error: 'Unknown plan.' });

  let user;
  try {
    const who = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000)
    });
    if (!who.ok) return sendJSON(res, 401, { error: 'Please sign in again.' });
    user = await who.json();
  } catch { return sendJSON(res, 502, { error: 'Could not verify your account. Try again.' }); }
  if (!user || !user.id || !user.email) return sendJSON(res, 401, { error: 'Please sign in again.' });

  const proto = req.headers['x-forwarded-proto'] || 'http';
  const origin = SITE_URL || `${proto}://${req.headers.host}`;
  try {
    const response = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: { Authorization: `Bearer ${PAYSTACK_SECRET}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: user.email,
        amount: Math.round(plan.naira * 100),
        currency: 'NGN',
        callback_url: `${origin}/upgrade.html?paid=1`,
        metadata: { user_id: user.id, plan: planKey, custom_fields: [{ display_name: 'Plan', variable_name: 'plan', value: plan.label }] }
      }),
      signal: AbortSignal.timeout(15000)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.status || !data.data || !data.data.authorization_url) throw new Error('init failed');
    return sendJSON(res, 200, { url: data.data.authorization_url, reference: data.data.reference });
  } catch {
    return sendJSON(res, 502, { error: 'Could not start the payment. Please try again.' });
  }
}

/* POST /api/pay-webhook  (called by Paystack). Verifies the signature, re-checks the payment with Paystack, then upgrades the user once. */
async function handlePayWebhook(req, res) {
  if (!PAYMENTS_ON) return sendJSON(res, 503, { error: 'Payments are not set up yet.' });
  let raw;
  try { raw = await readRaw(req); }
  catch { return sendJSON(res, 400, { error: 'Invalid request.' }); }

  const given = Buffer.from(String(req.headers['x-paystack-signature'] || ''));
  const expected = Buffer.from(crypto.createHmac('sha512', PAYSTACK_SECRET).update(raw).digest('hex'));
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return sendJSON(res, 401, { error: 'Bad signature.' });
  }

  let event;
  try { event = JSON.parse(raw.toString('utf8')); }
  catch { return sendJSON(res, 400, { error: 'Invalid JSON.' }); }
  if (!event || event.event !== 'charge.success') return sendJSON(res, 200, { ok: true, ignored: true });

  const data = event.data || {};
  const meta = data.metadata || {};
  const plan = PLANS[String(meta.plan || '')];
  const reference = String(data.reference || '');
  const userId = String(meta.user_id || '');
  if (!plan || !reference || !/^[0-9a-f-]{36}$/i.test(userId)) return sendJSON(res, 200, { ok: true, ignored: true });

  try {
    const check = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${PAYSTACK_SECRET}` },
      signal: AbortSignal.timeout(15000)
    });
    const verified = await check.json().catch(() => ({}));
    const paid = check.ok && verified.status && verified.data && verified.data.status === 'success' &&
      verified.data.currency === 'NGN' && Number(verified.data.amount) >= Math.round(plan.naira * 100);
    if (!paid) return sendJSON(res, 200, { ok: true, ignored: 'unverified' });

    const apply = await fetch(`${SUPABASE_URL}/rest/v1/rpc/kawe_apply_payment`, {
      method: 'POST',
      headers: serviceHeaders(),
      body: JSON.stringify({ p_reference: reference, p_user: userId, p_plan: String(meta.plan), p_amount: Number(verified.data.amount), p_days: plan.days }),
      signal: AbortSignal.timeout(10000)
    });
    if (!apply.ok) throw new Error(`apply ${apply.status}`);
    return sendJSON(res, 200, { ok: true });
  } catch (error) {
    console.log('[kawe] payment webhook error:', error.message);
    return sendJSON(res, 500, { error: 'Could not apply the payment yet.' }); /* Paystack will retry */
  }
}

/* ---------------------------------------------------------------- prompts */
const SYSTEM = [
  'You are Kawe, a Socratic study engine embedded in a learning app.',
  ' rules: ground every claim strictly in the supplied MATERIAL; never invent facts.',
  ' Never write essays, solve assignments for the learner, or simply hand over conclusions.',
  ' Teach with plain explanations, short worked examples, and a checking question at the end.',
  ' Return ONLY a single valid JSON object. No markdown fences, no commentary, no trailing commas.',
  ' Use plain strings and arrays; all objects must match the requested schema exactly.'
].join('');

function materialOf(payload, cap = 10000) {
  const text = String(payload.material || payload.text || payload.sourceText || '').replace(/\s+/g, ' ').trim();
  return text.length > cap ? text.slice(0, cap) + ' …[material truncated]' : text;
}

function buildPrompt(task, p) {
  const material = materialOf(p);
  const lang = p.language || 'English';
  const common = `MATERIAL:\n${material || '(no material supplied; use the TOPIC below)'}\nTOPIC/FOCUS: ${p.focus || p.title || 'general study'}\nLANGUAGE: ${lang}`;

  switch (task) {
    case 'kit':
      return {
        max: 3200,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `${common}\n\nCreate a complete study kit. Return JSON with this exact schema:
{
  "title": "short kit title",
  "subject": "subject area",
  "topics": [{"name":"...","summary":"one sentence"}],
  "keyTerms": [{"term":"...","definition":"..."}],
  "studyGuide": [{"heading":"...","body":"2-4 sentences"}],
  "flashcards": [{"front":"...","back":"...","topic":"..."}],
  "questions": [{"id":"q1","type":"multiple-choice|short-answer|true-false","topic":"...","difficulty":"easy|medium|hard","prompt":"...","options":["A...","B...","C...","D..."] or null,"answer":"correct option text or short model answer","explanation":"why"}],
  "summary": "concise 4-6 sentence overview",
  "podcastScript": [{"speaker":"Host","text":"..."},{"speaker":"Co-host","text":"..."}]
}
Generate 5-8 topics, 10-16 key terms, 4-6 guide sections, 12-18 flashcards, 12-18 questions, and a 6-10 segment podcast script. Questions must test understanding, not trivia. Use ${lang} throughout.` }
        ]
      };

    case 'question': {
      const history = (p.recentQuestions || []).map((q) => String(q).slice(0, 120));
      return {
        max: 900,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `${common}\n\nWEAK TOPICS: ${JSON.stringify(p.weakTopics || [])}\nMASTERY (0-1): ${JSON.stringify(p.mastery || {})}\nRECENT QUESTIONS (avoid repeating): ${JSON.stringify(history)}\nSETTINGS: ${JSON.stringify(p.settings || {})}\n\nGenerate ONE new question that targets the weakest topic. Return JSON:
{"id":"gen-<unique>","type":"multiple-choice|short-answer|true-false","topic":"...","difficulty":"easy|medium|hard","prompt":"...","options":[...] or null,"answer":"...","explanation":"..."}
Use ${lang}. Do not reveal the answer in the prompt.` }
        ]
      };
    }

    case 'feedback':
      return {
        max: 700,
        model: LIGHT_MODEL,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `${common}\n\nQUESTION: ${p.question || ''}\nEXPECTED ANSWER: ${p.expected || ''}\nLEARNER ANSWER: ${p.answer || ''}\nTYPE: ${p.type || 'short-answer'}\n\nJudge the learner fairly: accept semantically equivalent wording. Return JSON:
{"correct":true,"score":0.0,"feedback":"one encouraging sentence","explanation":"one or two sentences that teach the concept"}\nRespond in ${lang}.` }
        ]
      };

    case 'hint':
      return {
        max: 500,
        model: LIGHT_MODEL,
        messages: [
          { role: 'system', content: SYSTEM + ' Hints must never contain the answer.',
          },
          { role: 'user', content: `${common}\n\nQUESTION: ${p.question || ''}\nHINT NUMBER: ${p.hintNumber || 1}\n\nReturn JSON: {"hint":"a Socratic nudge","followUp":"a guiding question"}. Use ${lang}.` }
        ]
      };

    case 'test':
      return {
        max: 2600,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `${common}\n\nCreate a timed practice test with ${p.count || 10} questions. Return JSON:
{"questions":[{"id":"t1","type":"multiple-choice|short-answer|true-false","topic":"...","difficulty":"easy|medium|hard","prompt":"...","options":[...] or null,"answer":"...","explanation":"..."}]}
Use ${lang}.` }
        ]
      };

    case 'game':
      return {
        max: 1800,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `${common}\n\nCreate memory-game content. Return JSON:
{"pairs":[{"term":"...","definition":"..."}],"clues":[{"clue":"...","answer":"..."}]}
Make 6-8 pairs and 6 clues. Use ${lang}.` }
        ]
      };

    case 'podcast':
      return {
        max: 1600,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `${common}\n\nWrite a 6-10 segment audio study-script that asks questions and pauses for the learner. Return JSON:
{"segments":[{"speaker":"Host","text":"..."},{"speaker":"Learner","text":"..."}]}
Use ${lang}.` }
        ]
      };

    case 'socratic': {
      const history = (p.history || []).slice(-8).map((m) => `${m.role === 'user' ? 'Learner' : 'Kawe'}: ${String(m.text || '').slice(0, 240)}`);
      return {
        max: 900,
        model: LIGHT_MODEL,
        messages: [
          { role: 'system', content: SYSTEM },
          { role: 'user', content: `${common}\n\nCONVERSATION SO FAR:\n${history.join('\n') || '(just starting)'}\n\nLEARNER ASKS: ${p.message || ''}\n\nTeach this like a real teacher working at a whiteboard, not a tutor who only asks questions:\n1) Say what the question is really asking in one sentence.\n2) Explain the underlying concept in 2-4 plain sentences, grounded strictly in the MATERIAL. Break it into simple steps if it has several parts.\n3) Give one short concrete example or analogy drawn from the material.\n4) Finish with one question that checks whether the learner understood.\nDo not just reply with another question. Do not write an essay or complete a graded assignment for the learner. Build on the conversation so far and never repeat yourself. Return JSON: {"reply":"..."}. Use ${lang}.` }
        ]
      };
    }

    case 'ocr':
      return {
        max: 2500,
        multimodal: true,
        model: 'qwen/qwen3.8-27b',
        messages: [
          { role: 'system', content: 'Transcribe all visible text faithfully, preserving headings and bullet structure. Return only JSON: {"text":"..."}. If nothing is legible, return {"text":""}.' },
          { role: 'user', content: [
            { type: 'text', text: 'Transcribe the study material in this image. JSON only.' },
            { type: 'image_url', image_url: { url: p.image || '' } }
          ] }
        ]
      };

    default:
      throw Object.assign(new Error('UNKNOWN_TASK'), { code: 'UNKNOWN_TASK' });
  }
}

/* ------------------------------------------------------------- groq call */
async function callGroq(spec) {
  if (!API_KEY) throw Object.assign(new Error('NO_KEY'), { code: 'NO_KEY' });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60_000);
    try {
      const response = await fetch(GROQ_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${API_KEY}`
        },
        body: JSON.stringify({
          model: spec.model || MODEL,
          messages: spec.messages,
          temperature: 0.35,
          max_completion_tokens: spec.max || 1800,
          ...(!spec.multimodal ? { response_format: { type: 'json_object' } } : {})
        }),
        signal: controller.signal
      });
      const raw = await response.text();
      if (response.status === 429 && attempt === 0) {
        const retry = Number(response.headers.get('retry-after')) || 1;
        await new Promise((resolve) => setTimeout(resolve, Math.min(Math.max(retry, 1), 4) * 1000));
        continue;
      }
      if (!response.ok) {
        const err = Object.assign(new Error(`GROQ_${response.status}`), {
          code: `GROQ_${response.status}`, status: response.status
        });
        try { err.detail = JSON.parse(raw)?.error?.message; } catch { /* ignore */ }
        throw err;
      }
      const parsed = JSON.parse(raw);
      const content = parsed?.choices?.[0]?.message?.content;
      if (!content) throw Object.assign(new Error('EMPTY_RESPONSE'), { code: 'EMPTY_RESPONSE' });
      return extractJSON(content);
    } finally {
      clearTimeout(timer);
    }
  }
  throw Object.assign(new Error('GROQ_429'), { code: 'GROQ_429', status: 429 });
}

async function callGemini(spec) {
  if (!GEMINI_KEY || spec.multimodal) throw Object.assign(new Error('NO_BACKUP'), { code: 'NO_BACKUP' });
  const system = spec.messages.find((m) => m.role === 'system')?.content || '';
  const user = spec.messages.filter((m) => m.role !== 'system')
    .map((m) => typeof m.content === 'string' ? m.content : JSON.stringify(m.content))
    .join('\n\n');
  const combined = system ? `${system}\n\n${user}` : user;
  const body = {
    contents: [{ role: 'user', parts: [{ text: combined }] }],
    generationConfig: {
      temperature: 0.35,
      maxOutputTokens: Math.min(spec.max || 1800, 4096),
      ...(spec.multimodal ? {} : { responseMimeType: 'application/json' })
    }
  };
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60_000);
    try {
      const response = await fetch(GEMINI_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_KEY },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      const raw = await response.text();
      if (response.status === 429 && attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }
      if (!response.ok) {
        const err = Object.assign(new Error(`BACKUP_${response.status}`), {
          code: `BACKUP_${response.status}`, status: response.status
        });
        try { err.detail = JSON.parse(raw)?.error?.message; } catch { /* ignore */ }
        throw err;
      }
      const data = JSON.parse(raw);
      const content = (data?.candidates?.[0]?.content?.parts || [])
        .map((part) => part.text || '').join('').trim();
      if (!content) throw Object.assign(new Error('EMPTY_RESPONSE'), { code: 'EMPTY_RESPONSE' });
      return extractJSON(content);
    } finally {
      clearTimeout(timer);
    }
  }
  throw Object.assign(new Error('BACKUP_429'), { code: 'BACKUP_429' });
}

function extractJSON(content) {
  let text = String(content).trim();
  text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(text); } catch { /* continue */ }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try { return JSON.parse(text.slice(start, end + 1)); } catch { /* continue */ }
  }
  throw Object.assign(new Error('BAD_JSON'), { code: 'BAD_JSON' });
}

function friendlyError(error) {
  switch (error.code) {
    case 'NO_KEY': return 'Using offline generation — your kit is ready.';
    case 'GROQ_401':
    case 'GROQ_403': return 'Online generation is unavailable right now. Kawe is using its built-in generator.';
    case 'GROQ_429': return 'The online tutor is busy for a moment — here is a quick offline nudge instead.';
    case 'ABORT_ERR': return 'That took too long. Kawe is using its built-in generator for this request.';
    case 'BAD_JSON':
    case 'EMPTY_RESPONSE': return 'Kawe used its built-in generator for this request.';
    default: return 'Kawe is using its built-in generator right now.';
  }
}

/* -------------------------------------------------------------- handlers */
async function handleGenerate(req, res, body, gate = { allowed: true }) {
  const task = String(body.task || '');
  const payload = body.payload && typeof body.payload === 'object' ? body.payload : {};
  if (!['kit', 'question', 'feedback', 'hint', 'test', 'game', 'podcast', 'socratic', 'ocr'].includes(task)) {
    return sendJSON(res, 400, { error: 'Unknown task.' });
  }

  let spec;
  try { spec = buildPrompt(task, payload); }
  catch { return sendJSON(res, 400, { error: 'Unknown task.' }); }

  if (!gate.allowed) {
    const data = DEMO.generate(task, payload);
    console.log(`[kawe] ${task}: demo (limit)`);
    return sendJSON(res, 200, { ...data, engine: 'demo', model: null, notice: gate.notice, usage: { plan: gate.plan, used: gate.used, limit: gate.limit } });
  }

  const started = Date.now();
  let primaryError;
  try {
    const data = await callGroq(spec);
    console.log(`[kawe] ${task}: primary ${Date.now() - started}ms`);
    return sendJSON(res, 200, { ...data, engine: 'primary', model: spec.model || MODEL, usage: gate.limit ? { plan: gate.plan, used: gate.used, limit: gate.limit } : undefined });
  } catch (error) {
    if (error.name === 'AbortError') error.code = 'ABORT_ERR';
    primaryError = error;
  }

  try {
    const data = await callGemini(spec);
    console.log(`[kawe] ${task}: backup ${Date.now() - started}ms`);
    return sendJSON(res, 200, {
      ...data,
      engine: 'backup',
      model: GEMINI_MODEL,
      notice: 'Primary AI was busy — used the backup AI for this answer.'
    });
  } catch (backupError) {
    if (backupError.name === 'AbortError') backupError.code = 'ABORT_ERR';
    const data = DEMO.generate(task, payload);
    console.log(`[kawe] ${task}: demo ${Date.now() - started}ms (${primaryError.code || 'error'} / ${backupError.code || 'error'})`);
    return sendJSON(res, 200, {
      ...data,
      engine: 'demo',
      model: null,
      notice: friendlyError(primaryError)
    });
  }
}

async function handleModels(req, res) {
  if (!API_KEY) return sendJSON(res, 200, { models: [], configured: false });
  try {
    const response = await fetch(MODELS_URL, {
      headers: { Authorization: `Bearer ${API_KEY}` },
      signal: AbortSignal.timeout(15_000)
    });
    if (!response.ok) throw new Error('models request failed');
    const data = await response.json();
    return sendJSON(res, 200, {
      configured: true,
      models: (data.data || []).map((m) => m.id)
    });
  } catch {
    return sendJSON(res, 200, { configured: true, models: [], notice: 'Could not reach the AI service right now.' });
  }
}

function serveStatic(res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === '/' || rel === '/index') rel = '/index.html';
  else if (rel === '/app') rel = '/app.html';
  else if (rel === '/kawe') rel = '/index.html';
  const full = path.join(ROOT, path.normalize(rel).replace(/^([/\\])+/, ''));
  if (!full.startsWith(ROOT)) return send(res, 403, 'Forbidden', 'text/plain; charset=utf-8');
  if (path.basename(full).startsWith('.')) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
  fs.stat(full, (err, stat) => {
    if (err || !stat.isFile()) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
    const type = MIME[path.extname(full).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    });
    fs.createReadStream(full).pipe(res);
  });
}

/* ------------------------------------------------------------------ boot */
function handleHealth(req, res) {
  return sendJSON(res, 200, {
    ok: true,
    version: VERSION,
    engine: API_KEY ? 'primary' : 'demo',
    aiReady: Boolean(API_KEY || GEMINI_KEY),
    model: API_KEY ? MODEL : null,
    recommendedModel: DEFAULT_MODEL,
    limits: LIMITS_ON,
    payments: PAYMENTS_ON,
    plans: planPrices()
  });
}

async function handleGenerateRequest(req, res) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  const wait = rateLimited(ip);
  if (wait) return sendJSON(res, 429, { error: `Too many requests. Try again in ${wait}s.` }, { 'Retry-After': String(wait) });
  let body;
  try { body = await readBody(req, 6 * 1024 * 1024); }
  catch (error) {
    return sendJSON(res, error.code === 'BODY_TOO_LARGE' ? 413 : 400, { error: error.code === 'BODY_TOO_LARGE' ? 'Request too large.' : 'Invalid JSON body.' });
  }
  const task = String((body && body.task) || '');
  const gate = await checkAllowance(req, task, ip);
  return handleGenerate(req, res, body, gate);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  if (req.method === 'GET' && pathname === '/api/health') return handleHealth(req, res);
  if (req.method === 'GET' && pathname === '/api/models') return handleModels(req, res);
  if (req.method === 'POST' && pathname === '/api/generate') return handleGenerateRequest(req, res);
  if (req.method === 'POST' && pathname === '/api/pay-init') return handlePayInit(req, res);
  if (req.method === 'POST' && pathname === '/api/pay-webhook') return handlePayWebhook(req, res);

  if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(res, pathname);
  return sendJSON(res, 405, { error: 'Method not allowed.' });
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`\n  Kawe is running at http://localhost:${PORT}`);
    console.log(`  Engine: ${API_KEY ? `primary (${MODEL})` : 'offline demo — add GROQ_API_KEY to .env'}`);
    console.log(`  Backup: ${GEMINI_KEY ? 'ready' : 'not configured'}`);
    console.log('  Press Ctrl+C to stop.\n');
  });
}

module.exports = { server, handleGenerate, handleGenerateRequest, handleHealth, handleModels, handlePayInit, handlePayWebhook };
