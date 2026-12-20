# PT Learn — Cohort & Self-Paced Learning Platform

A full-stack, transactional learning platform built with **Next.js (App Router, TypeScript)**, **Tailwind CSS**, **Node.js Server APIs**, and **Supabase** (PostgreSQL, Auth, Storage, RLS).

## Key Features
- **Six Learning Tracks**: Web Development, Data & AI, Design, Product Management, Cloud & DevOps, and Career Skills.
- **Transactional Pricing Engine**: Instant live pricing by track, delivery mode (`cohort`, `self_paced`, `corporate`), seats, add-ons, automatic volume discounts (`5+`, `10+`, `20+` seats), early-bird cohort discounts, coupons, and tax-inclusive GST invoices.
- **Interactive Learning Player**: Video playback speed (`0.75x–2x`), captions toggle, timestamped bookmarks, cross-device resume position, reading & code-snippet lessons, auto-graded quizzes, and drip-rule locking.
- **Versioned Assignment Submissions**: Upload `PDF`, `ZIP`, `PNG` or paste a repo link (`v1`, `v2`, ...) with instructor feedback logs and revision requests.
- **Completion Gate & Verifiable Certificates**: Server-side `pdf-lib` certificate generation (`CohortID_Track_Date_Output`) and public `/verify` lookup.
- **Admin & Instructor Console**: Learner pipeline (`Enquiry → Enrolled → Onboarded → In progress → Assessed → Certified`), readiness/at-risk indicators, CSV bulk cohort import, batch certificate ZIP export, CSV report export, and cohort archiving.

## Setup Instructions

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure Supabase**:
   - Create a new Supabase project.
   - Run `supabase/schema.sql` in the Supabase SQL Editor.
   - Run `supabase/seed.sql` in the Supabase SQL Editor to populate the 6 tracks, courses, cohorts, composable blocks, coupons, and project showcase.

3. **Environment Variables**:
   Copy `.env.example` to `.env.local` and fill in your Supabase keys:
   ```bash
   cp .env.example .env.local
   ```
   Never commit `.env.local`.

4. **Run locally**:
   ```bash
   npm run dev
   ```
