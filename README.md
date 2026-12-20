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
│   ├── components/                          # Reusable UI (PriceCalculator, CourseVideoPlayer, LearningPlayer, DataTable, ConfirmDialog)
│   ├── lib/                                 # Domain logic (pricing.ts, certificates.ts, completion.ts, email.ts, date.ts, supabase/)
│   ├── utils/helper.js                      # Global date & timestamp formatters (20 Dec, 2026 / IST)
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

## Role-Wise Features & End-to-End Flows

### 1. Public Visitor (Unauthenticated)
- **Browse 6 Learning Tracks (`/`)**: View Web Development, Data & AI, Design, Product Management, Cloud & DevOps, and Career Skills.
- **Track Details & Sample Previews (`/tracks/[slug]`)**: Inspect syllabus modules, cohort schedules/seat counts, and preview sample lessons (`is_preview = true`).
- **Live Price Calculator (`/#calculator`)**: Select track, course, delivery mode (`Live Cohort`, `Self-Paced`, `Corporate`), seats (capped at remaining cohort seats), optional add-ons, and coupon codes with live volume/early-bird discounts and 18% GST calculation.
- **Public Certificate Verification (`/verify`, `/verify/[id]`)**: Verify any certificate's authenticity by ID (`PTL-YYYY-XXXXXX`).

### 2. Registered Learner (`learner`)
- **Transactional Checkout**: Complete enrolment via **Razorpay** (UPI / Card in Test Mode with HMAC-SHA256 signature verification) or **Instant Test** fallback. Enrols the learner, decrements cohort `seats_taken`, generates a GST invoice, and sends a confirmation email.
- **Learner Dashboard (`/dashboard`)**: View active courses with progress rings, upcoming live sessions & cohort announcements, assignment version status (`dd/mm/yyyy`), earned certificates (Verify & PDF download), downloadable GST Tax Invoice PDFs, **Active Coupons & Offers** (1-click **Use Coupon →**), and **1-click Re-enrol** into the next course level or cohort.
- **Learning Player (`/learn/[enrolmentId]`)**:
  - **Video Player**: Track-matched YouTube IFrame player with playback speed (`0.75x`–`2x`), live captions (`CC`), resume-where-you-left-off, and timestamped bookmarks (`mm:ss` with edit/delete).
  - **Reading / Code Lessons**: Rich markdown & copyable code snippets; clicking **Mark Complete** saves progress and auto-advances to the next unlocked lesson.
  - **Drip Rules**: Lessons unlock by cohort start date offset or prior lesson completion.
  - **Auto-Graded Quizzes**: Instant scoring with configurable passing threshold.
  - **Versioned Assignments**: Upload `PDF`, `ZIP`, or `PNG` (up to 15 MB, sanitized Supabase Storage keys) or paste a Git repository URL + reviewer notes; resubmissions auto-increment (`v1`, `v2`, ...).
  - **Completion Gate & Certificates**: **Claim Certificate** unlocks only when all required lessons, quizzes, and the **latest** assignment version are passed (triggers `canvas-confetti` + issues verifiable PDF).

### 3. Instructor (`instructor`)
- **Operations Console (`/admin` / `/instructor`)**:
  - **Learner Pipeline**: Searchable, filterable, 3-state sortable (`asc → desc → default`) + `flex-end` **Reset** button, paginated learner table with readiness flags (`Paid`, `At-Risk`) and pipeline stage advancement (`Enquiry` → `Certified`, auto-marking `onboarding_completed = true` from `Onboarded` onward).
  - **Grading Queue**: Inspect learner submissions & notes, edit/delete feedback comments, **Request Revision** (automatically revokes any prior certificate until re-approved), or **Approve & Pass** (triggers grading email).
  - **Cohort Announcements**: Publish announcements to a cohort and email all enrolled learners.
  - **CSV Export**: Export cohort/learner reports as CSV with `20 Dec, 2026, hh:mm:ss pm IST` timestamps and synced `OnboardingDone` status.

### 4. Administrator (`admin`)
- Everything an Instructor can do, plus:
  - **CSV Bulk Import & Batch Certificates**: Server-side bulk enrolment from CSV with strict `email,full_name` header & row validation, creating learner accounts/enrolments + welcome emails (`bulk_csv_welcome`), and batch ZIP certificate export grouped as `CohortID_Track_Date_Output`.
  - **Analytics & Archive**: Track-level enrolment, revenue, avg progress, and certified counts, plus Cohort Archive / Restore management with loading spinners and toasts.
  - **Coupons Management**: Create, edit (via left-side form), toggle (`Active`/`Disabled`), or delete (`ConfirmDialog`) single-use or campaign coupons with expiry (`Expired` badge) and usage-cap (`CheckCheck` icon when fully used) indicators.

---

## UI, Formatting & API Conventions

- **Consistent Date Formatting (`src/utils/helper.js`)**: All dates across UI pages, generated Certificate/Invoice PDFs (`20 Dec, 2026`), and CSV exports (`20 Dec, 2026, hh:mm:ss pm IST`) use the shared `formatDateDDMMYYYY`, `formatDatePdf`, and `formatDateTimeIST` helpers.
- **Light & Dark Mode (`src/app/globals.css`)**: Full dark-mode surface, button, badge, and warm-orange hover support (`DataTable` rows, pastel status pills, and primary actions).
- **Standardized API Responses & Toasts**: All `POST`, `PATCH`, and `DELETE` endpoints return descriptive `message` strings on `200`/`201` paired with `sonner` toasts (including sign-out, bookmark save/edit/delete, lesson completion, cohort archive/restore, and grading).
- **Git Hygiene**: `AGENTS.md` (auto-generated by `next dev`) and `.env*` (except `.env.example`) are excluded via `.gitignore`.

---

## Integrations (Payment Gateway & Email)

- **Payment Gateway — Razorpay**: Uses Razorpay Orders API (`/api/razorpay/order`) and server-side HMAC-SHA256 signature verification (`/api/checkout`) in Test Mode, with an **Instant Test** option for local/demo verification without live charges.
- **Email Notifications — Resend (`https://resend.com/`)**: Transactional emails (`src/lib/email.ts`) are sent via [Resend](https://resend.com/) for **enrolment confirmation**, **cohort announcements / deadline reminders**, **assignment grading feedback**, and **certificate issuance**, and recorded in the `email_logs` table. *(Note: While using Resend's sandbox sender `onboarding@resend.dev`, Resend delivers only to the verified Resend account email unless a custom domain is verified in Resend.)*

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

### Test Credentials (PRD Section 15)

| Role | Email | Password | Access |
| :--- | :--- | :--- | :--- |
| **Learner** | `yash@gmail.com` *(or sign up any account at `/login`)* | `Learner@123` *(your registered password)* | `/dashboard`, `/learn/[enrolmentId]`, `/verify` |
| **Instructor** | `instructor@ptlearn.dev` | `Admin@123` | `/admin` (assigned cohorts, grading, announcements) |
| **Admin** | `admin@ptlearn.dev` | `Admin@123` | `/admin` (all cohorts, users, coupons, CSV import, reports) |

> **Setting up Instructor / Admin accounts on a fresh Supabase project:**  
> Sign up `instructor@ptlearn.dev` and `admin@ptlearn.dev` at `/login` with the passwords above, then promote their roles in the Supabase SQL Editor:
> ```sql
> update public.profiles set role = 'instructor' where email = 'instructor@ptlearn.dev';
> update public.profiles set role = 'admin' where email = 'admin@ptlearn.dev';
> ```

- **Coupons:** `PTLEARN10` (10% off), `FOUNDER2000` (₹2,000 off), `SOLO15` (single-use 15% off), `TEST` (40% off).
- **Checks:** Run `npx tsc --noEmit`, `npm run lint`, and `npm run build` to verify TypeScript, ESLint, and the production build pass with zero errors.
