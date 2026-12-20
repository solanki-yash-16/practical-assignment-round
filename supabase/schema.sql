-- ============================================================================
-- PT Learn — Production PostgreSQL Schema & Row-Level Security (RLS)
-- Designed for Next.js + Supabase (Cohort & Self-Paced Learning Platform)
-- ============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. ENUMS
-- ============================================================================
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('learner', 'instructor', 'admin');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE delivery_mode AS ENUM ('cohort', 'self_paced', 'corporate');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE block_type AS ENUM ('video', 'reading', 'code', 'quiz', 'assignment');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE pipeline_stage AS ENUM (
    'enquiry',
    'enrolled',
    'onboarded',
    'in_progress',
    'assessed',
    'certified'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE submission_status AS ENUM (
    'submitted',
    'revision_requested',
    'passed',
    'failed'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE order_status AS ENUM ('pending', 'paid', 'refunded', 'failed');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- ============================================================================
-- 2. PROFILES (Extends Supabase auth.users)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  role user_role NOT NULL DEFAULT 'learner',
  avatar_url TEXT,
  headline TEXT,
  onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Helper function for RLS role checks (SECURITY DEFINER avoids recursion)
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- Trigger to auto-create profile on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    COALESCE((NEW.raw_user_meta_data->>'role')::user_role, 'learner')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 3. CATALOGUE: TRACKS, PARAMETER-DRIVEN COURSES & COHORTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.tracks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL,
  description TEXT NOT NULL,
  accent_color TEXT NOT NULL DEFAULT '#EA580C',
  icon_name TEXT NOT NULL DEFAULT 'Code2',
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  track_id UUID NOT NULL REFERENCES public.tracks(id) ON DELETE CASCADE,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  level TEXT NOT NULL DEFAULT 'Foundation', -- Foundation | Intermediate | Advanced
  duration_weeks INT NOT NULL DEFAULT 8,
  base_price_inr INT NOT NULL DEFAULT 19999,
  self_paced_discount_pct INT NOT NULL DEFAULT 30,
  corporate_multiplier NUMERIC(4,2) NOT NULL DEFAULT 1.15,
  supported_modes delivery_mode[] NOT NULL DEFAULT ARRAY['cohort', 'self_paced', 'corporate']::delivery_mode[],
  next_course_id UUID REFERENCES public.courses(id) ON DELETE SET NULL,
  outcomes JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.cohorts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_code TEXT UNIQUE NOT NULL, -- e.g. WEB-2026-Q1
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  instructor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  schedule_summary TEXT NOT NULL DEFAULT 'Tue & Thu · 7:30 PM IST',
  seat_cap INT NOT NULL DEFAULT 40,
  seats_taken INT NOT NULL DEFAULT 0,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  live_session_url TEXT,
  next_live_session_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 4. COMPOSABLE CURRICULUM: MODULES & REUSABLE CONTENT BLOCKS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.modules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Reusable learning blocks (can be shared across courses/modules)
CREATE TABLE IF NOT EXISTS public.content_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  type block_type NOT NULL,
  duration_minutes INT NOT NULL DEFAULT 15,
  is_sample_preview BOOLEAN NOT NULL DEFAULT FALSE,
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  -- Video / Reading / Code / Quiz / Assignment payload
  video_url TEXT,
  captions_vtt_url TEXT,
  body_markdown TEXT,
  code_snippet TEXT,
  code_language TEXT DEFAULT 'typescript',
  quiz_questions JSONB DEFAULT '[]'::jsonb, -- [{id, question, options, correctIndex, explanation}]
  passing_score INT DEFAULT 70,
  assignment_prompt TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Junction table attaching blocks to modules with ordering & drip rules
CREATE TABLE IF NOT EXISTS public.module_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module_id UUID NOT NULL REFERENCES public.modules(id) ON DELETE CASCADE,
  block_id UUID NOT NULL REFERENCES public.content_blocks(id) ON DELETE CASCADE,
  sort_order INT NOT NULL DEFAULT 0,
  unlock_offset_days INT NOT NULL DEFAULT 0, -- Drip rule: days after cohort/enrolment start
  prerequisite_block_id UUID REFERENCES public.content_blocks(id) ON DELETE SET NULL,
  UNIQUE(module_id, block_id)
);

-- ============================================================================
-- 5. PRICING, COUPONS, ORDERS & ACCOUNTING-READY INVOICES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'fixed')),
  discount_value INT NOT NULL,
  is_single_use BOOLEAN NOT NULL DEFAULT FALSE,
  max_uses INT NOT NULL DEFAULT 100,
  times_used INT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT UNIQUE NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE RESTRICT,
  cohort_id UUID REFERENCES public.cohorts(id) ON DELETE SET NULL,
  mode delivery_mode NOT NULL DEFAULT 'cohort',
  seats INT NOT NULL DEFAULT 1 CHECK (seats >= 1),
  corporate_org_name TEXT,
  addons JSONB NOT NULL DEFAULT '[]'::jsonb, -- ['mentor_hours', 'certificate', 'placement_support']
  coupon_code TEXT,
  subtotal_inr INT NOT NULL,
  volume_discount_inr INT NOT NULL DEFAULT 0,
  early_bird_discount_inr INT NOT NULL DEFAULT 0,
  coupon_discount_inr INT NOT NULL DEFAULT 0,
  tax_inr INT NOT NULL DEFAULT 0,
  total_inr INT NOT NULL,
  payment_gateway TEXT NOT NULL DEFAULT 'demo_gateway', -- stripe | razorpay | demo_gateway
  gateway_payment_id TEXT,
  status order_status NOT NULL DEFAULT 'paid',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT UNIQUE NOT NULL,
  order_id UUID UNIQUE NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  billing_name TEXT NOT NULL,
  billing_email TEXT NOT NULL,
  tax_rate_pct NUMERIC(5,2) NOT NULL DEFAULT 18.00,
  line_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_inr INT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 6. ENROLMENTS, PIPELINE & PROGRESS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.enrolments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  cohort_id UUID REFERENCES public.cohorts(id) ON DELETE SET NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  mode delivery_mode NOT NULL DEFAULT 'cohort',
  pipeline_stage pipeline_stage NOT NULL DEFAULT 'enrolled',
  payment_cleared BOOLEAN NOT NULL DEFAULT TRUE,
  progress_pct INT NOT NULL DEFAULT 0 CHECK (progress_pct >= 0 AND progress_pct <= 100),
  last_block_id UUID REFERENCES public.content_blocks(id) ON DELETE SET NULL,
  instructor_notes TEXT, -- Private: never exposed to learners
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  UNIQUE(user_id, course_id, cohort_id)
);

CREATE TABLE IF NOT EXISTS public.lesson_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrolment_id UUID NOT NULL REFERENCES public.enrolments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  block_id UUID NOT NULL REFERENCES public.content_blocks(id) ON DELETE CASCADE,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  resume_position_seconds INT NOT NULL DEFAULT 0,
  bookmarks JSONB NOT NULL DEFAULT '[]'::jsonb, -- [{seconds, label, createdAt}]
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(enrolment_id, block_id)
);

CREATE TABLE IF NOT EXISTS public.quiz_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrolment_id UUID NOT NULL REFERENCES public.enrolments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  block_id UUID NOT NULL REFERENCES public.content_blocks(id) ON DELETE CASCADE,
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  score_pct INT NOT NULL,
  passed BOOLEAN NOT NULL DEFAULT FALSE,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- SCORM / xAPI-ready activity stream for scalability
CREATE TABLE IF NOT EXISTS public.learning_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  enrolment_id UUID REFERENCES public.enrolments(id) ON DELETE CASCADE,
  verb TEXT NOT NULL, -- e.g. 'experienced', 'completed', 'attempted', 'submitted'
  object_type TEXT NOT NULL,
  object_id TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 7. VERSIONED SUBMISSIONS & FEEDBACK LOG
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  enrolment_id UUID NOT NULL REFERENCES public.enrolments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  block_id UUID NOT NULL REFERENCES public.content_blocks(id) ON DELETE CASCADE,
  version_number INT NOT NULL DEFAULT 1,
  file_url TEXT,
  file_name TEXT,
  repo_url TEXT,
  learner_notes TEXT,
  status submission_status NOT NULL DEFAULT 'submitted',
  grade_score INT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(enrolment_id, block_id, version_number)
);

CREATE TABLE IF NOT EXISTS public.submission_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES public.submissions(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action submission_status NOT NULL,
  comment TEXT NOT NULL,
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 8. CERTIFICATES, ANNOUNCEMENTS, SHOWCASE & EMAIL LOGS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  verification_id TEXT UNIQUE NOT NULL, -- e.g. PTL-2026-8F4A2C
  enrolment_id UUID UNIQUE NOT NULL REFERENCES public.enrolments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  cohort_id UUID REFERENCES public.cohorts(id) ON DELETE SET NULL,
  recipient_name TEXT NOT NULL,
  track_name TEXT NOT NULL,
  course_title TEXT NOT NULL,
  cohort_output_dir TEXT NOT NULL, -- CohortID_Track_Date_Output
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cohort_id UUID NOT NULL REFERENCES public.cohorts(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.learner_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  track_id UUID NOT NULL REFERENCES public.tracks(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  learner_name TEXT NOT NULL,
  cohort_label TEXT NOT NULL,
  summary TEXT NOT NULL,
  tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  demo_url TEXT,
  repo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.email_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  template TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'queued',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 9. INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_courses_track ON public.courses(track_id);
CREATE INDEX IF NOT EXISTS idx_cohorts_course ON public.cohorts(course_id);
CREATE INDEX IF NOT EXISTS idx_enrolments_user ON public.enrolments(user_id);
CREATE INDEX IF NOT EXISTS idx_enrolments_cohort ON public.enrolments(cohort_id);
CREATE INDEX IF NOT EXISTS idx_enrolments_stage ON public.enrolments(pipeline_stage);
CREATE INDEX IF NOT EXISTS idx_lesson_progress_enrolment ON public.lesson_progress(enrolment_id);
CREATE INDEX IF NOT EXISTS idx_submissions_enrolment ON public.submissions(enrolment_id);
CREATE INDEX IF NOT EXISTS idx_certificates_verification ON public.certificates(verification_id);

-- ============================================================================
-- 10. ROW-LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cohorts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.module_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enrolments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lesson_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submission_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learner_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;

-- Public catalogue read policies
CREATE POLICY "Public read tracks" ON public.tracks FOR SELECT USING (is_active = TRUE);
CREATE POLICY "Public read courses" ON public.courses FOR SELECT USING (is_published = TRUE);
CREATE POLICY "Public read cohorts" ON public.cohorts FOR SELECT USING (TRUE);
CREATE POLICY "Public read modules" ON public.modules FOR SELECT USING (TRUE);
CREATE POLICY "Public read module_blocks" ON public.module_blocks FOR SELECT USING (TRUE);
CREATE POLICY "Public read projects" ON public.learner_projects FOR SELECT USING (TRUE);
CREATE POLICY "Public verify certificates" ON public.certificates FOR SELECT USING (TRUE);

-- Content blocks: public can read sample previews; enrolled learners & staff can read all
CREATE POLICY "Read sample or enrolled content blocks" ON public.content_blocks
  FOR SELECT USING (
    is_sample_preview = TRUE
    OR public.get_my_role() IN ('instructor', 'admin')
    OR EXISTS (
      SELECT 1 FROM public.enrolments e
      JOIN public.modules m ON m.course_id = e.course_id
      JOIN public.module_blocks mb ON mb.module_id = m.id
      WHERE e.user_id = auth.uid() AND mb.block_id = content_blocks.id
    )
  );

-- Profiles: own profile or staff
CREATE POLICY "Users read own profile" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.get_my_role() IN ('instructor', 'admin'));
CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- Orders & Invoices: strict owner or admin
CREATE POLICY "Users read own orders" ON public.orders
  FOR SELECT USING (user_id = auth.uid() OR public.get_my_role() = 'admin');
CREATE POLICY "Users read own invoices" ON public.invoices
  FOR SELECT USING (user_id = auth.uid() OR public.get_my_role() = 'admin');

-- Enrolments: learners see ONLY their own; instructors/admins see cohorts/all
CREATE POLICY "Learners read own enrolments" ON public.enrolments
  FOR SELECT USING (
    user_id = auth.uid() OR public.get_my_role() IN ('instructor', 'admin')
  );

-- Progress & Quizzes: strict owner or staff
CREATE POLICY "Manage own lesson progress" ON public.lesson_progress
  FOR ALL USING (user_id = auth.uid() OR public.get_my_role() IN ('instructor', 'admin'))
  WITH CHECK (user_id = auth.uid() OR public.get_my_role() IN ('instructor', 'admin'));

CREATE POLICY "Manage own quiz attempts" ON public.quiz_attempts
  FOR ALL USING (user_id = auth.uid() OR public.get_my_role() IN ('instructor', 'admin'))
  WITH CHECK (user_id = auth.uid() OR public.get_my_role() IN ('instructor', 'admin'));

CREATE POLICY "Manage own learning events" ON public.learning_events
  FOR ALL USING (user_id = auth.uid() OR public.get_my_role() IN ('instructor', 'admin'))
  WITH CHECK (user_id = auth.uid() OR public.get_my_role() IN ('instructor', 'admin'));

-- Submissions & Feedback
CREATE POLICY "Learners manage own submissions" ON public.submissions
  FOR ALL USING (user_id = auth.uid() OR public.get_my_role() IN ('instructor', 'admin'))
  WITH CHECK (user_id = auth.uid() OR public.get_my_role() IN ('instructor', 'admin'));

CREATE POLICY "Read feedback for own submissions" ON public.submission_feedback
  FOR SELECT USING (
    public.get_my_role() IN ('instructor', 'admin')
    OR EXISTS (
      SELECT 1 FROM public.submissions s
      WHERE s.id = submission_feedback.submission_id AND s.user_id = auth.uid()
    )
  );

CREATE POLICY "Staff write feedback" ON public.submission_feedback
  FOR INSERT WITH CHECK (public.get_my_role() IN ('instructor', 'admin'));

-- Announcements: enrolled cohort learners + staff
CREATE POLICY "Read cohort announcements" ON public.announcements
  FOR SELECT USING (
    public.get_my_role() IN ('instructor', 'admin')
    OR EXISTS (
      SELECT 1 FROM public.enrolments e
      WHERE e.user_id = auth.uid() AND e.cohort_id = announcements.cohort_id
    )
  );
CREATE POLICY "Staff manage announcements" ON public.announcements
  FOR ALL USING (public.get_my_role() IN ('instructor', 'admin'))
  WITH CHECK (public.get_my_role() IN ('instructor', 'admin'));

-- Admin write policies for catalogue & coupons
CREATE POLICY "Admin manage tracks" ON public.tracks FOR ALL USING (public.get_my_role() = 'admin');
CREATE POLICY "Admin manage courses" ON public.courses FOR ALL USING (public.get_my_role() = 'admin');
CREATE POLICY "Admin manage cohorts" ON public.cohorts FOR ALL USING (public.get_my_role() IN ('instructor', 'admin'));
CREATE POLICY "Admin manage coupons" ON public.coupons FOR ALL USING (public.get_my_role() = 'admin');
CREATE POLICY "Admin read email logs" ON public.email_logs FOR SELECT USING (public.get_my_role() = 'admin');

-- ============================================================================
-- 11. STORAGE BUCKETS (Assignments & Certificates)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('submissions', 'submissions', FALSE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('certificates', 'certificates', TRUE)
ON CONFLICT (id) DO NOTHING;
