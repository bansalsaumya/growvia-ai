# Growvia AI — Personal AI Freelancing Management & Automation System

Built for **Saumya Bansal** using **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and **Supabase PostgreSQL**.

## Architecture Overview

Growvia AI operates as a 4-agent freelance team connected through a central backend Automation Engine:

1. **AI Lead Hunter** (`/lead-hunter`, `src/lib/agents/lead-hunter.ts`)
   - Discovers businesses via **Google Places API** (or configurable **Web Search API**).
   - Verifies website availability, extracts public contact details without inventing data, prevents duplicates via normalized URLs, and computes an initial lead score (0–100).
2. **AI Website Auditor** (`/website-auditor`, `src/lib/agents/website-auditor.ts`)
   - Inspects HTTPS, mobile viewport, SEO tags (`<title>`, meta description, `<h1>`, image `alt`), contact links, WhatsApp buttons, inquiry forms, broken internal links, and **Google PageSpeed Insights API**.
   - Generates a **Website Opportunity Report** when no website exists, or marks audits `incomplete` if unreachable.
3. **AI Writer** (`/ai-writer`, `src/lib/agents/writer.ts`)
   - Uses a configurable AI provider (**Gemini API** or **Anthropic Claude API**) to draft personalized emails, WhatsApp messages, LinkedIn messages, follow-ups, and proposals grounded strictly in verified audit findings.
4. **AI Closer** (`/ai-closer`, `src/lib/agents/closer.ts`)
   - Syncs Gmail replies, classifies them into 7 categories, identifies objections, suggests replies, drafts proposals, schedules follow-ups, and books **Google Calendar** events after explicit confirmation.

## Setup Instructions

1. **Install Dependencies**
   ```bash
   npm install
   ```

2. **Configure Environment Variables**
   Copy `.env.example` to `.env.local` and fill in your credentials:
   ```bash
   cp .env.example .env.local
   ```
   Never commit `.env.local` to version control.

3. **Run Supabase Database Migrations**
   - Open your Supabase project SQL Editor.
   - Run `supabase/migrations/001_initial_schema.sql` to create all 12 tables, `google_oauth_tokens`, indexes, triggers, and Row Level Security (RLS) policies.
   - Optionally configure `supabase/migrations/002_cron_setup.sql` for daily backend automation.

4. **Start Development Server**
   ```bash
   npm run dev
   ```
   Sign up / Sign in at `/login` to create your owner profile.

## API Configuration Guide

- **Supabase**: Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
- **AI Provider**: Set `GEMINI_API_KEY` and/or `ANTHROPIC_API_KEY`. Switch active provider in **Settings**.
- **Google Places & PageSpeed**: Enable *Places API (New)* and *PageSpeed Insights API* in Google Cloud Console and set `GOOGLE_PLACES_API_KEY` and `GOOGLE_PAGESPEED_API_KEY`.
- **Web Search Provider (Optional fallback)**: Set `SEARCH_API_KEY` and `SEARCH_API_PROVIDER` (`serper` or `google_cse` with `GOOGLE_SEARCH_CX`).
- **Gmail & Google Calendar OAuth**:
  - Enable *Gmail API* and *Google Calendar API* in Google Cloud Console.
  - Create OAuth 2.0 Web Client credentials with redirect URI `http://localhost:3000/api/auth/google/callback` (and your production URL).
  - Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, then click **Connect Google Account** in **Settings**.
- **Backend Cron Automation**: Set `CRON_SECRET` and point Supabase `pg_cron` or Vercel Cron to `POST /api/automation/cron` with `Authorization: Bearer <CRON_SECRET>`.

## Deployment Guide (Vercel)

1. Push the repository to GitHub (ensure `.env.local` is gitignored).
2. Import the project into Vercel and add all environment variables from `.env.example`.
3. Update `GOOGLE_REDIRECT_URI` to `https://your-domain.vercel.app/api/auth/google/callback` and add it to Google Cloud Console.
4. Set up a daily Vercel Cron or Supabase `pg_cron` job calling `/api/automation/cron`.

## Verification Commands

```bash
npm run typecheck
npm test
npm run build
```

