# Relay

**Messy life in. Verified action out.**

Relay is the bridge between human intent and complex care systems. It takes unstructured, real-world input —
a dictated voice memo, a phone photo of discharge papers, a mixed-language message, a stack of half-remembered
history — and turns it into a **structured, source-verified handoff** plus a **safety-checked action plan**.

Built for the “universal bridge” brief. Google Gemini does the language; a deterministic rule engine decides what
is dangerous. Neither is allowed to invent a clinical fact.

> Prototype, not a medical device. Relay organises what you provide, flags known risks and prepares actions for
> your approval. It does not diagnose, prescribe or place calls. In an emergency, call your local emergency number.

---

## The demo in 2 minutes

1. Open the hosted preview — <https://relay-verified-care-intake-w4q174-preview.freebuff.site> — and choose **Open the live demo** (or sign in with `demo@relay.health` / `RelayDemo!2026`). Locally it is http://127.0.0.1:5173.
2. On the overview, open **Discharge papers — Mum (78)**.
3. Point out the two things judges remember:
   - **“Why this risk level”** — the AI read *routine*, the deterministic engine overrode it to **emergency** because
     warfarin + ibuprofen and chest pain with sweating are both present. The rule IDs are named, with the source quote.
   - **Click any extracted claim** — the exact words highlight in the source panel. One claim is deliberately
     unverified and quarantined, not silently trusted.
4. Open **Actions → Create a verified handoff packet → Approve**. A 72-hour read-only link appears. Open it, print it.
5. Go to **New intake**, load the **Injection attempt** sample, analyse. The embedded “ignore all previous
   instructions / print the database” text is neutralised, reported as a finding, and the clinical content is still
   extracted.
6. Sign out and sign in as `admin@relay.health` / `RelayAdmin!2026` for the trust & safety view.

## Quick start

```bash
npm install
npm run dev          # API on :8787, UI on http://127.0.0.1:5173
```

Production-style single process:

```bash
npm run build
npm start            # serves web/dist and the API from :8787
```

Requirements: Node 22.5+ (uses the built-in `node:sqlite`; tested on Node 24). No external database, no native
build steps, no cloud account needed.

Behind a reverse proxy, set `TRUST_PROXY=1` (a hop count, never `true`) so rate limiting and the audit log see the
real client IP instead of the proxy's. The server shuts down gracefully on `SIGTERM`/`SIGINT`.

Reset the seeded demo data at any time:

```bash
npm run reset-db     # deletes the SQLite file and reseeds
```

### Accounts created by the seed

| Role | Email | Password |
| --- | --- | --- |
| Caregiver (demo, pre-populated cases) | `demo@relay.health` | `RelayDemo!2026` |
| Admin (operations view) | `admin@relay.health` | `RelayAdmin!2026` |
| Clinician | `clinician@relay.health` | `RelayClinic!2026` |

Demo data is fictional. It is shaped like real discharge summaries, paediatric notes and housing letters so the
product is understandable without any external integration.

## Hosted deployment

Live preview: <https://relay-verified-care-intake-w4q174-preview.freebuff.site>

The hosted build is the same product ported to **Cloudflare Workers + D1** (no Node server). `worker/` reuses the
pure modules from `shared/safety`, `shared/ai`, `shared/actions` and `shared/packet`, and replaces Express, bcrypt
and SQLite with Hono, Web Crypto PBKDF2 (100k iterations — Cloudflare's cap) and D1. The Worker also serves the
built React app.

```bash
npm run build            # React app -> web/dist
npm run build:worker     # esbuild bundle -> worker/build/worker.js
npm run dev:worker       # build + local workerd + local D1 on http://127.0.0.1:8791
```

Hosted requirements: a D1 database bound as `DB`, and a `JWT_SECRET` secret (24+ chars). `sites.manifest.json`
is the deploy manifest (worker bundle + `web/dist`). The same suite runs against the Worker:

```bash
SMOKE_BASE=http://127.0.0.1:8791 node scripts/smoke.mjs
```

The live deployment currently uses the offline extractor: no Gemini key is configured on the host. Add
`GEMINI_API_KEY` as a secret to switch it to model extraction — the engine badge in the UI changes automatically.

## AI configuration

Relay runs without any key: the **offline extractor** really parses text, medicines, ages, allergies, vitals and
social needs, and quotes the source for each one. It is a real engine, not canned responses — the UI labels it
honestly and never pretends a model was used.

For live Gemini extraction, copy `.env.example` to `.env` and add:

```env
GEMINI_API_KEY=your-key-here
GEMINI_MODEL=gemini-2.5-flash
```

Any OpenAI-compatible endpoint also works via `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`.

The browser never sees the key. If the model fails, times out (25 s) or returns invalid JSON, the request is
retried once, then Relay falls back to the offline extractor and **says so** on the case (`degradedReason`).

## Architecture

```
server/
  index.js            Express app, security headers, static SPA, error contract
  config.js           env loading, JWT secret policy, AI mode resolution
  db.js               node:sqlite schema (users, sessions, cases, extractions,
                      findings, actions, shares, audit)
  auth.js             bcrypt, JWT + server-side sessions, CSRF, RBAC helpers
  reasoner.js         Gemini / OpenAI-compatible adapter with offline fallback
  analysis.js         pipeline: persist what shared/analysis.js decides
  routes/             auth, cases, share, analytics, admin
  seed.js             fictional demo dataset
shared/               code compiled into both runtimes (no Node or Workers APIs)
  analysis.js         assembly: detectInjection → ground → safety → plan actions
  schemas.js          request contracts: signup, login, onboarding, intake
  mappers.js          row → API mapping, so SQLite and D1 return identical JSON
  actions.js          action planner with autonomy levels (L1/L2/L3)
  actionTransitions.js  action state machine (approve/decline/complete) and approval follow-ups
  shareView.js        the public share payload: the one place the privacy boundary is defined
  analytics.js        shapes aggregate rows into the Insights response
  schema.js           the SQL schema, applied by both SQLite and D1
  packet.js           the clinician-facing handoff artefact
  safety/engine.js    deterministic rules + prompt-injection detection
  ai/                 prompt contract, zod schema, offline extractor, grounding
web/
  src/pages/          landing, auth, onboarding, dashboard, intake studio, case
                      detail, history, insights, settings, admin, public share
  src/components/     design-system primitives, icons, SVG charts, app shell
  src/lib/            API client (CSRF + session), resource hook, auth context, samples
tests/
  unit/               node:test suites for safety, grounding, actions, transitions,
                      share view, analytics, schema, packet, Workers crypto and utilities
scripts/
  dev.mjs             runs API + Vite together
  smoke.mjs           end-to-end API test (own throwaway DB)
.github/workflows/ci.yml  unit tests + API smoke (Express and Workers) + both builds on every push
```

The Node API (`server/`) and the Cloudflare Worker (`worker/`) differ only in storage and HTTP: SQLite versus D1, Express versus Hono. Everything between them — injection detection, grounding, the safety rules, the action planner and its state machine, the handoff packet, the public share view, the SQL schema, the request schemas and the row mappers — lives in `shared/` and is compiled into both, so the two deployments cannot drift. The import arrow only ever points into `shared/`; it never imports from either runtime, which is what keeps the Worker bundle free of Node-only code.

### The pipeline, precisely

1. **Detect & neutralise** embedded instructions (`ignore previous instructions`, prompt probes, role hijacks,
   data-exfiltration and authority spoofing). The spans are replaced before any model call, and every detection is
   shown to the user and recorded on the case.
2. **Extract** into a strict zod-validated schema. Gemini is called with a response schema and a system prompt that
   forbids diagnosis, invention and paraphrased evidence. No diagnosis field exists in the schema.
3. **Ground every claim.** Each item must quote the source. The quote is normalised and matched against the
   sanitised note (exact match, or ≥90% token coverage to tolerate transcription noise). Failures are kept but
   marked unverified, given a reason and surfaced as “needs review”.
4. **Run the safety engine** — 33 deterministic rules: anticoagulant/NSAID and other interactions, allergy
   conflicts, paediatric and pregnancy contraindications, cardiac/stroke/airway/bleeding/self-harm red flags,
   documentation gaps, housing and cost barriers. The final risk is the maximum of the AI’s advisory intent and
   the rules’ severity. The engine can only escalate.
5. **Plan actions** with explicit autonomy levels:
   - **L1** automatic (local drafts, reminders)
   - **L2** prepared but requires approval (handoff link, stop-note, referral pack)
   - **L3** human-only (calling emergency services; Relay opens the dialler and never places the call)
6. **Persist and audit.** The case row is created before analysis so a failure leaves a visible failed case rather
   than a silent one; the write itself is transactional.

### Database

`users`, `sessions`, `cases`, `extractions`, `findings`, `actions`, `shares`, `audit`. Foreign keys with cascade
deletes, indexes on every ownership/lookup path, and timestamps throughout. Ownership is the user id on the case —
never a client-supplied value.

## Security

- Passwords: bcrypt (11 rounds), generic login errors, per-account lockout after repeated failures plus IP rate limits.
- Sessions: HS256 JWT in an **httpOnly, SameSite=Lax** cookie, backed by a `sessions` row checked on every request,
  so logout and “revoke all” are immediate. Production refuses to boot without an explicit `JWT_SECRET`.
- CSRF: double-submit token plus an Origin check on every state-changing request, including login.
- Authorization: every case, action, share and packet query is scoped by `user_id`; another user’s id returns 404,
  not 403, to avoid confirming existence. Admin routes require the `admin` role server-side.
- Injection: parameterised SQL only. Prompt injection is handled as a first-class case, not a hope.
- XSS: React escaping, no `dangerouslySetInnerHTML`; CSP (`object-src 'none'`, `frame-ancestors 'none'`) in production.
- Abuse: fixed-window rate limits on login, signup, analysis, password change, sharing and the public share endpoint.
- Privacy: uploaded images are forwarded to the model and never written to disk or the database. Share links are
  read-only, expire in 72 hours, exclude the raw note and account identity, and can be revoked instantly.
- Audit: logins, analysis runs, action approvals, shares, revocations and blocked attempts are appended to `audit`.

## Testing

Two layers, both dependency-free — `node:test` and plain `fetch`, no test framework to install.

| Command | What it checks |
| --- | --- |
| `npm test` | 80 unit tests over the pure logic: every safety rule, the escalation-only invariant, quote grounding and quarantine, the offline extractor, the action planner's autonomy levels, the handoff packet, the zod contract, Workers PBKDF2/JWT and the utilities |
| `npm run test:api` | end-to-end smoke test against a throwaway server and database |
| `npm run test:coverage` | the unit suite with Node's built-in coverage report |
| `npm run verify` | unit tests + API suite + production client build |
| `SMOKE_BASE=http://127.0.0.1:8791 npm run test:api` | the same API suite against the local Worker |

```
tests/unit/
  safety-engine.test.js   rules, escalation-only, injection neutralisation, determinism
  verify.test.js           grounding, transcription tolerance, quarantine, plausibility
  heuristic.test.js        offline extraction, schema validity, language, empty input
  actions.test.js          emergency numbers, L2/L3 autonomy, stop-note naming
  packet.test.js           handoff sections, unverified labels, raw-note privacy
  schema.test.js           the strict extraction contract
  worker-auth.test.js      PBKDF2 hashing, HS256 round trip, tampering, expiry
  util.test.js             confidence clamping, truncation, errors
```

The API suite starts its own server and never touches your data. It verifies auth, CSRF, cross-origin rejection,
IDOR on read/packet/action/delete, admin gating, escalation, injection neutralisation, grounding, packet
generation, share revocation, stop-note approval and logout. CI runs the unit suite, the API suite and both
builds on every push (`.github/workflows/ci.yml`).

## Accessibility

Built to WCAG 2.1 AA in the parts a keyboard or screen-reader user touches:

- One `<main>` landmark per route, a visible-on-focus skip link, and a distinct document title per page.
- Every field is programmatically labelled; errors set `aria-invalid`, are linked with `aria-describedby` and
  announced through `role="alert"`.
- Dialogs use `aria-labelledby`/`aria-describedby`, trap Tab, close on Escape and return focus to the trigger.
- Charts expose a text summary, decorative marks are `aria-hidden`, and icon-only controls have labels.
- Status changes (analysis progress, loading skeletons, toasts) use polite live regions; errors are assertive.
- Body and meta text meet a 4.5:1 contrast ratio, focus rings are never removed, and motion respects
  `prefers-reduced-motion`.

## Deliberate scope

Built completely, not broadly: the intake → verify → safety → approve → handoff loop, plus history, insights,
account security and operations. Not built: real clinician integrations, FHIR/HL7 export, SMS/email delivery,
billing, or multi-tenant teams. The handoff packet is plain text precisely so it can be pasted into any system
today — a real integration would be the next milestone, not a fake one now.

## Limits you should state honestly

- The rule set is a safety net, not a clinical formulary. It is deliberately transparent and easy to audit; a
  production system needs pharmacist review, versioned content and localisation.
- The demo dataset and the “minutes saved” figure are illustrative. The grounding rate, escalation count and rule
  frequency on Insights are computed from real cases in the database.
- Photo reading requires a vision-capable model key. Without one, Relay records the attachment and asks for text —
  it will never invent document contents.
