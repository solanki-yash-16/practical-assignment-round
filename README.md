# PT Learn — Cohort & Self-Paced Learning Platform

A full-stack, transactional cohort-based and self-paced learning platform built with **Next.js (App Router, TypeScript)**, **Tailwind CSS**, **Node.js Server APIs**, and **Supabase** (PostgreSQL, Auth, Storage, RLS).

---

## Architecture & Directory Structure

```text
├── src/
│   ├── app/
│   │   ├── page.tsx                         # Public 6-Track Hub, Live Price Calculator, Project Showcase
│   │   ├── tracks/[slug]/page.tsx           # Track details, syllabus, cohorts & YouTube sample previews
│   │   ├── login/page.tsx                   # Role-aware Login & Signup (Supabase SSR cookie auth)
│   │   ├── dashboard/page.tsx               # Learner Dashboard (progress rings, invoices, certs, 1-click re-enrol)
│   │   ├── learn/[enrolmentId]/page.tsx     # Interactive Learning Player (video, reading, code, quiz, assignments)
│   │   ├── verify/ & verify/[id]/page.tsx   # Public Certificate Verification
│   │   ├── admin/ & instructor/page.tsx     # Instructor & Admin Operations Console
│   │   └── api/                             # Node.js Server APIs (pricing, Razorpay, checkout, progress, grading, PDF, CSV)
│   ├── components/                          # Reusable UI (PriceCalculator, CourseVideoPlayer, LearningPlayer, ConfirmDialog, etc.)
│   ├── lib/                                 # Domain logic (pricing.ts, certificates.ts, completion.ts, email.ts, supabase/)
│   ├── types/database.ts                    # Shared TypeScript interfaces
│   └── proxy.ts                             # Next.js 16 SSR session refresh & route guard
└── supabase/
    ├── schema.sql                           # Complete PostgreSQL schema, triggers, indexes, storage & RLS policies
    └── seed.sql                             # 6 tracks, 7 courses, 8 cohorts, composable blocks, coupons & showcase
```

---

## Documented Database Schema (`supabase/schema.sql`)

| Domain | Tables | Purpose |
| :--- | :--- | :--- |
| **Users & RBAC** | `profiles` | Extends `auth.users` with `role` (`learner`, `instructor`, `admin`), onboarding status & last active timestamp. |
| **Catalogue & Curriculum** | `tracks`, `courses`, `cohorts`, `modules`, `content_blocks`, `module_blocks` | 6 tracks, parameter-driven courses (`cohort`, `self_paced`, `corporate`), per-cohort settings, and reusable blocks with drip rules. |
| **Pricing & Commerce** | `coupons`, `orders`, `invoices` | Single-use/campaign coupons with expiry & caps, transactional orders, and accounting-ready GST invoices. |
| **Enrolments & Pipeline** | `enrolments`, `announcements`, `learner_projects` | 6-stage pipeline (`enquiry` → `certified`), readiness flags, cohort announcements, and project showcase. |
| **Learning & Progress** | `lesson_progress`, `quiz_attempts`, `learning_events` | Server-side completion, video resume position, bookmarks, auto-graded quizzes, and xAPI-ready event log. |
| **Submissions & Grading** | `submissions`, `submission_feedback` | Versioned assignments (`v1`, `v2`...) with file/repo uploads and instructor feedback log. |
| **Certificates & Email** | `certificates`, `email_logs` | Tamper-evident `PTL-YYYY-XXXXXX` certificates (`CohortID_Track_Date_Output`) and transactional email audit log. |

---

## Setup & Deployment

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Initialize Supabase:**
   - Create a new Supabase project.
   - Run `supabase/schema.sql` in the **SQL Editor**, then run `supabase/seed.sql`.
3. **Configure Environment Variables:**
   Copy `.env.example` to `.env.local` (never committed to git) and set:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_APP_URL`
   - `RESEND_API_KEY` & `EMAIL_FROM` (optional — logs to `email_logs` if unset)
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID` (optional — **Instant Test** checkout works if unset)
4. **Run locally:**
   ```bash
   npm run dev
   ```
5. **Deploy to Vercel:**
   - Connect this repository to a new Vercel project and add the same environment variables in **Project Settings → Environment Variables**.

---

## Testing & Verification

- **Coupons:** `PTLEARN10` (10% off), `FOUNDER2000` (₹2,000 off), `SOLO15` (single-use 15% off).
- **Roles:** Sign up at `/login` (defaults to `learner`). Promote test staff accounts in Supabase SQL Editor:
  ```sql
  update public.profiles set role = 'instructor' where email = 'instructor@ptlearn.dev';
  update public.profiles set role = 'admin' where email = 'admin@ptlearn.dev';
  ```
- **Checks:** Run `npx tsc --noEmit` and `npm run lint` to verify TypeScript and ESLint pass with zero errors.
