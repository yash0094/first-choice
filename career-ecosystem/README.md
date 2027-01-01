# CareerDesk — GCB Career Ecosystem

A local-first Next.js starter for the resume and career platform. It includes a functional dashboard, editable multi-section resumes, live preview, 12 template choices, document settings, browser print-to-PDF export, local resume/contact persistence, voice dictation where supported, career guidance, contact tracking, and an optional server-side AI adapter.

## Requirements

- Node.js 20.9+ (Node 22 recommended)
- npm

## Run locally

```bash
cp .env.example .env.local
npm install
npm run dev
```

Open http://localhost:3000.

## Current implementation boundaries

- **Local persistence:** resumes, contacts and issue reports are stored in the current browser's localStorage. This is a single-device development mode, not production account storage.
- **AI:** `/api/ai` is a server-side OpenAI-compatible adapter with authenticated-user checks when Supabase is enabled, request validation, timeouts and a basic per-instance rate limit. Add `OPENAI_API_KEY` to `.env.local` to activate AI features.
- **Authentication / cloud DB:** Supabase email/password and Google OAuth flows, protected routes, authenticated resume APIs and an RLS migration are included. Add credentials and apply the migration to activate them.
- **PDF / storage:** server-side Playwright PDF rendering is included; Ghostscript optimization is attempted when installed. Cloudflare R2 private storage and signed download URLs are supported when credentials and authenticated Supabase are configured.
- **GCB:** integrated with the official site at https://global-career-bureau.onrender.com. The dashboard call-to-action and sidebar link open it in a new tab. Override `NEXT_PUBLIC_GCB_URL` only if the official destination changes.
- **Jobs:** sample listings are explicitly labelled as illustrative and must not be treated as live vacancies.

## Product architecture

This is intentionally a modular monolith. The first tracer bullet is the core user workflow: create → edit → preview → save locally → export. External services are adapter boundaries and should be added when credentials and deployment requirements are available.

## Remaining production milestones

1. Run full dependency installation, type-check, build and browser-based end-to-end tests in a network-enabled environment.
2. Configure Supabase, Google OAuth, R2 and the AI provider using real project credentials.
3. Connect the remaining HR contacts, cold-email drafts, issue reports and interview sessions to their database tables.
4. Implement public-share creation/revocation endpoints and the public resume view.
5. Connect a verified job data provider. The GCB website URL is configured.
6. Add CI, staging, monitoring, backup/restore drills and production deployment.

## Supabase authentication and database foundation

Real account flows are now implemented for email/password registration, sign-in, password reset, and Google OAuth. They activate when both `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set. With no credentials, the app intentionally stays in local preview mode rather than pretending guest mode is secure authentication.

1. Create a Supabase project.
2. Add its project URL and anon/publishable key to `.env.local`.
3. In Supabase Authentication → URL Configuration, add `http://localhost:3000/auth/callback` as an allowed redirect URL.
4. Enable Google under Authentication → Sign In / Providers and configure the OAuth credentials there.
5. Run `supabase/migrations/0001_careerdesk.sql` in the Supabase SQL Editor, or apply it using the Supabase CLI.
6. Restart the Next.js server.

The migration creates profiles, resumes, generated-document metadata, share-link metadata, HR contacts, cold email drafts, interview sessions, and issue reports with row-level security. The authenticated `/api/resumes` endpoint supports list, upsert, and delete with server-side user verification. The current editor still uses browser-local storage as its default data adapter; the next integration step is to connect editor autosave and downloads to these authenticated APIs and R2.

Never put the Supabase service-role key in a `NEXT_PUBLIC_` variable. The current browser/server auth flow uses only the anon key and RLS.

## PDF engine and storage

The server-side `/api/pdf` endpoint now renders a real selectable-text PDF with Playwright/Chromium. It validates the payload, uses a fixed font allowlist, escapes all resume text before HTML rendering, and can optionally optimize the generated PDF with Ghostscript when that binary is present. If Cloudflare R2 credentials are configured and the user is authenticated, the PDF is stored under a private user-scoped object key and returned as a short-lived signed download URL. Without R2, the PDF is returned directly as a private download response.

For local PDF generation, install Chromium once:

```bash
npx playwright install chromium
```

For a reproducible self-hosted production runtime, use the included Dockerfile. It installs Chromium and Ghostscript in the container. A serverless Vercel deployment needs a separately configured compatible Chromium runtime or an external PDF worker; do not assume the default Vercel runtime includes a browser binary.

Cloudflare R2 setup: create a private bucket and an API token with object read/write permissions for that bucket, then set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET_NAME`. Keep the bucket private; generated downloads use five-minute signed URLs.
