# Kawe

An AI-powered active-recall study app for medical and health-science students. Paste notes or upload PDFs and get questions, flashcards, guides, tests and games built around what you actually know.

- Plain HTML + CSS + vanilla JavaScript, no build step, zero dependencies.
- Server-side AI proxy (Groq, with Gemini and offline fallbacks) so keys never reach the browser.
- Optional Supabase accounts with cloud sync, plus Free and Plus plans with daily AI limits.
- Works without any key or account: the offline generator keeps every tool usable.

---

## Quick start

```bash
cd kawe
npm start
```

Open **http://localhost:4173**.

- Landing page: `http://localhost:4173/`
- Study app: `http://localhost:4173/app.html#dashboard`
- Sign in: `http://localhost:4173/login.html`
- Create account: `http://localhost:4173/signup.html`

No `npm install` is needed — the server has zero dependencies.

### Add your free Groq key

1. Copy `.env.example` to `.env` (already done in this folder).
2. Replace `GROQ_API_KEY=` with your key from <https://console.groq.com/keys>.
3. Restart the server.

Check status at `http://localhost:4173/api/health`.

> Groq retired `llama-3.3-70b-versatile` in August 2026. Kawe uses `openai/gpt-oss-120b` for kit generation and the lighter `openai/gpt-oss-20b` for chat, hints and feedback. You can override the main model with `GROQ_MODEL` in `.env`. A `429` is retried once using the provider's `retry-after` hint before the offline fallback is used.

If no key is present, the primary AI is rate-limited, or the network is down, Kawe tries the optional free backup (`GEMINI_API_KEY` in `.env`, using `gemini-3.5-flash-lite`). If that is also unavailable, it falls back to the built-in offline generator, so every tool still works.

### Accounts and cloud progress

Kawe works as a guest. Signing in is optional and syncs your kits and progress across devices.

1. The Supabase URL and publishable key are already in `js/config.js`.
2. Run `supabase.sql` once in your Supabase SQL editor to create the `kawe_progress` table with row-level security.
3. Sign up at `/signup.html`, then study. Progress is upserted to Supabase after changes and pulled on the next sign-in.

Only the publishable key is in browser code. Never put a service-role key there.

---

## Structure

```
kawe/
├── index.html          Marketing site (landing page)
├── app.html            Study app shell
├── login.html          Sign-in page
├── signup.html         Account creation page
├── chat.html           Dedicated Socratic chat page
├── supabase.sql        Progress table + row-level security
├── server.js           Zero-dependency static server + AI proxy
├── lib/
│   └── demo-engine.js  Offline study-content generator + fallback
├── js/
│   ├── config.js       Supabase URL + publishable key
│   ├── auth.js         Supabase auth + cloud sync (REST, no SDK)
│   ├── auth-page.js    Shared behaviour for login/signup
│   ├── shared.js       Theme, toasts, modals, API wrapper, speech
│   ├── marketing.js    Hero recall card, steps reel, tools reel, marquees
│   ├── chat.js         Socratic chat page with conversation history
│   └── app.js          Study app: state, views, tools, games, live progress
├── css/
│   ├── base.css        Design tokens, buttons, header, footer
│   ├── marketing.css   Landing-page sections
│   ├── app.css         Dashboard and tool views
│   ├── auth.css        Account pages
│   └── chat.css        Chat page layout
├── .env                Your private keys (git-ignored, never share)
├── .env.example        Template
└── package.json
```

---|---|
| Hero with “fastest way to earn better grades” | Hero with animated Smart Study mock |
| “How it works” 4-step row | Interactive 4-step reel |
| Tool selector reel | 8-tool interactive reel |
| Study kits grid | 3 clickable built-in sample kits |
| Progress-tracking section | Real mastery dashboard + heatmap |
| Pricing / “90%+ never pay” | Honest `$0 forever` card |
| App behind mandatory login | App opens instantly; optional account adds sync |
| Hosted AI | Groq proxy + offline fallback |
| Upload anything | txt/md/csv/json/pdf/docx/images (with key) |

---

## Features

### Study kit generation
- Upload multiple files (parsed in the browser) or paste text, or just describe a topic.
- Generates topics, key terms, an editable study guide, flashcards, questions, a summary, and an audio script.
- Questions are grounded in your material: MCQ, short answer, and true/false.

### Smart Study
- Weak topics are prioritised based on per-topic mastery.
- Socratic hints that never reveal the answer.
- Short answers are evaluated semantically by Groq; MCQ/true-false are checked locally.
- Explanations after every answer, plus a session summary.

### Other tools
- **Flashcards** — SM-2-style spaced repetition with Again / Hard / Good / Easy.
- **Study guide** — click any paragraph to edit; copy or download as Markdown.
- **Summaries** — concise overview plus a podcast-style script read by your device's built-in voice (free).
- **Practice tests** — timed, configurable length, with review of every answer.
- **Games** — matching pairs and guess-the-term.
- **History & progress** — every answer recorded, filters, mastery bars, 28-day activity, badges.
- **Ask Kawe** — dedicated chat page with conversation history, quick prompts and a live typing indicator. It explains ideas step by step like a teacher, then asks a checking question — without writing your assignment.

### Privacy
- Kits and progress live in `localStorage` on your machine by default.
- Signing in adds a per-user cloud copy in Supabase; row-level security keeps it private.
- The AI key never leaves the server.
- Material is sent for generation only when you ask for a kit and only if online generation is available.
- Export/import a JSON backup from **Settings**.

---

## API

`POST /api/generate`

```json
{
  "task": "kit | question | feedback | hint | test | game | podcast | socratic | ocr",
  "payload": { "material": "...", "focus": "...", "language": "English" }
}
```

Other endpoints: `GET /api/health`, `GET /api/models`.

Responses include `engine: "primary" | "backup" | "demo"`, the model used, and a neutral `notice` when fallback occurred.

---

## Deploying to Vercel

The project is Vercel-ready: static files are served directly and `api/*.js` are serverless functions.

1. Push this folder to a GitHub repository.
2. In Vercel, choose **Add New → Project** and import that repository.
3. Add environment variables in the Vercel project settings:
   - `GROQ_API_KEY` — your primary AI key
   - `GEMINI_API_KEY` — optional free backup key
   - `GROQ_MODEL` — optional, defaults to `openai/gpt-oss-120b`
   - `SUPABASE_URL` and `SUPABASE_ANON_KEY` — same values as in `js/config.js`; **required to turn on per-account AI limits**
   - `GUEST_DAILY_AI` — optional, AI kits per guest per day (default 3)
4. Deploy. Vercel reads these from `process.env`; the local `.env` file is not uploaded.

Your Supabase URL and publishable key live in `js/config.js` and are public by design. The study app also works without an account; signing in adds cloud sync.

---

## Plans and AI limits

Heavy AI tasks (`kit`, `test`, `podcast`, `ocr`, `game`) are limited per day so your free AI quota cannot be drained:

| Who | Daily AI kits | Notes |
|---|---|---|
| Guest (no account) | 3 per IP (`GUEST_DAILY_AI`) | Best-effort on serverless hosting |
| Free account | 15 | Counted in Supabase |
| Plus account | 200 | Set automatically after a Paystack payment |

When the limit is reached, Kawe does not fail. It serves the offline generator and shows a friendly notice.

**Setup**
1. Run `supabase.sql` in the Supabase SQL editor (it adds `kawe_profiles`, `kawe_usage` and `kawe_consume_credit()`).
2. Add `SUPABASE_URL` and `SUPABASE_ANON_KEY` to your host's environment variables.
3. Check `/api/health`. It should report `"limits": true`.

**Taking payments with Paystack (₦2,500 per month, ₦6,000 for 3 months)**
1. Create a Paystack account and start in **test mode** (keys that start with `sk_test_`).
2. In Vercel add: `PAYSTACK_SECRET_KEY`, `SUPABASE_SERVICE_KEY`, `SITE_URL` (your live address). Optional: `PLUS_MONTH_NGN`, `PLUS_EXAM_NGN`.
3. Re-run `supabase.sql` (safe to run again). It adds the payments table and `kawe_apply_payment()`.
4. In the Paystack dashboard go to **Settings → API Keys & Webhooks** and set the webhook URL to `https://YOUR-SITE/api/pay-webhook`.
5. Pay yourself with a Paystack test card. Open `/upgrade.html`; Plus should activate within seconds. Then swap in your live keys.

How it works: `/upgrade.html` calls `/api/pay-init`, which opens Paystack checkout. When Paystack confirms the payment it calls `/api/pay-webhook`. The server checks the signature, re-verifies the payment with Paystack, then adds 30 or 90 days of Plus. A payment can only be counted once.

For a founding-member price, set `PLUS_MONTH_NGN=1500` for a while, then change it back.

**Manual upgrade (for friends or testing)**

```sql
update public.kawe_profiles
set plan = 'plus', plan_expires_at = now() + interval '30 days'
where user_id = (select id from auth.users where email = 'student@example.com');
```

---

## Continue with Google (optional)

The "Continue with Google" button works once Google is switched on in Supabase:
1. **Google Cloud Console** → APIs & Services → OAuth consent screen: set it up (External) and **publish** it, otherwise only test users can sign in. Then Credentials → Create OAuth client ID → Web application. Add this Authorized redirect URI: `https://YOUR-PROJECT.supabase.co/auth/v1/callback`. Copy the Client ID and Client Secret.
2. **Supabase** → Authentication → Providers → Google: turn it on and paste the Client ID and Secret.
3. **Supabase** → Authentication → URL Configuration: set Site URL to your live address and add `https://YOUR-SITE/**` (and `http://localhost:4173/**` for local testing) under Redirect URLs.

New Google accounts get a free plan automatically, the same as email sign-ups.

---

## Security checklist
- Never upload, commit or share `.env`. If a key was ever shared, regenerate it.
- Keep `GROQ_API_KEY` and `GEMINI_API_KEY` only in your host's environment variables.
- Only the Supabase publishable key belongs in `js/config.js`. The service key and Paystack secret key stay on the server.

---

## Notes

- PDF parsing uses pdf.js from a CDN; DOCX parsing uses JSZip from a CDN. Text formats work fully offline.
- Image transcription uses Groq's multimodal `qwen/qwen3.8-27b` model and requires a key.
- Groq's free tier is rate-limited (currently 30 requests/minute, 8K tokens/minute, 200K tokens/day). Kawe keeps prompts small and falls back gracefully when you hit a limit.
