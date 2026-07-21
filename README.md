# MicroManus — Deep Research Agent with Usage-Based Billing

Autonomous research agent (search → read → synthesize → PDF) with social login,
a $5 / coupon paywall, BYO API key, and full per-run cost observability
(Agent Trace view — an APM-style waterfall of every LLM & tool call).

## Stack

Next.js 14 (App Router) · Supabase (auth, Postgres, storage) · Stripe Checkout
(test mode) · Brave Search API · OpenAI-compatible clients for OpenAI /
Anthropic / Moonshot (Kimi).

## Setup

### 1. Supabase
1. Create a project at supabase.com.
2. SQL Editor → run `supabase/schema.sql`.
3. Authentication → Providers → enable **Google** and **GitHub**
   (create OAuth apps in Google Cloud Console / GitHub Developer Settings;
   callback URL: `https://YOUR_PROJECT.supabase.co/auth/v1/callback`).
4. Authentication → URL Configuration → set Site URL to your deployed URL and
   add `https://YOUR_APP/auth/callback` to Redirect URLs.
5. Copy Project URL, anon key, service role key into env vars.

### 2. Stripe (test mode)
1. dashboard.stripe.com → test mode → copy the secret key (`sk_test_…`).
2. Developers → Webhooks → add endpoint
   `https://YOUR_APP/api/stripe/webhook`, event `checkout.session.completed`.
   Copy the signing secret (`whsec_…`).
   (The app also verifies sessions directly on the success page, so payments
   unlock even if the webhook is delayed.)

### 3. Brave Search
Get a free API key at brave.com/search/api.

### 4. Env vars
Copy `.env.example` → `.env.local`, fill everything in.
`API_KEY_ENCRYPTION_SECRET` = any long random string.

### 5. Run / Deploy
```
npm install
npm run dev        # local
```
Deploy: push to GitHub → import in Vercel → add all env vars →
set `NEXT_PUBLIC_APP_URL` to the Vercel URL → update Supabase redirect URLs
and the Stripe webhook URL to match.

## Reviewer flow
1. Sign in with Google or GitHub.
2. Paywall: pay $5 with Stripe test card `4242 4242 4242 4242` **or** coupon
   `SID_DRDROID` → 5 credits.
3. Settings → pick a model (GPT-4o, GPT-4o mini, Claude Sonnet 4.5, Kimi K2),
   paste your API key (validated with a live call, encrypted at rest).
4. Chat: the agent loops think → search → read → synthesize, streams its steps
   live, and generates PDF reports as artifacts.
5. Under any answer: **View trace** — waterfall of every call with tokens,
   cache hits, latency, cost.
6. **Usage & Costs**: per-chat spend split by input / output / cached tokens.
