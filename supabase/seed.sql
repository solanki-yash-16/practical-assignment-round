-- ============================================================================
-- PT Learn — Seed Data (6 Tracks, Courses, Cohorts, Composable Blocks, Coupons)
-- ============================================================================

-- 1. SIX LEARNING TRACKS
INSERT INTO public.tracks (id, slug, name, tagline, description, accent_color, icon_name, sort_order) VALUES
  ('11111111-1111-1111-1111-111111111101', 'web-development', 'Web Development', 'Ship production full-stack apps with Next.js & Postgres.', 'Master modern frontend architecture, relational databases, authentication, and cloud deployment through real-world engineering sprints.', '#EA580C', 'Code2', 1),
  ('11111111-1111-1111-1111-111111111102', 'data-ai', 'Data & AI', 'Build LLM pipelines, analytics & ML systems.', 'Learn Python data engineering, vector search, evaluation frameworks, and production AI agents from scratch.', '#0284C7', 'BrainCircuit', 2),
  ('11111111-1111-1111-1111-111111111103', 'design', 'Design', 'Craft high-craft interfaces & design systems.', 'Bridge visual hierarchy, Figma component libraries, motion microinteractions, and user research into shippable products.', '#DB2777', 'Palette', 3),
  ('11111111-1111-1111-1111-111111111104', 'product-management', 'Product Management', 'Turn ambiguous problems into shipped roadmaps.', 'Master discovery, PRDs, pricing strategy, experimentation, and cross-functional execution.', '#7C3AED', 'Compass', 4),
  ('11111111-1111-1111-1111-111111111105', 'cloud-devops', 'Cloud & DevOps', 'Automate CI/CD, containers & resilient infrastructure.', 'Deploy scalable workloads with Docker, Kubernetes, Terraform, observability, and zero-downtime pipelines.', '#059669', 'CloudCog', 5),
  ('11111111-1111-1111-1111-111111111106', 'career-skills', 'Career Skills', 'Ace technical interviews, system design & leadership.', 'Structured mock interviews, portfolio storytelling, negotiation frameworks, and engineering communication.', '#D97706', 'Briefcase', 6)
ON CONFLICT (slug) DO NOTHING;

-- 2. PARAMETER-DRIVEN COURSES (Includes next_course_id for 1-click re-enrol)
INSERT INTO public.courses (id, track_id, slug, title, subtitle, level, duration_weeks, base_price_inr, self_paced_discount_pct, next_course_id, outcomes) VALUES
  ('22222222-2222-2222-2222-222222222207', '11111111-1111-1111-1111-111111111101', 'fullstack-scale-l2', 'Full-Stack Architecture & Scale (Level 2)', 'Distributed caching, queues, observability & production hardening.', 'Advanced', 6, 24999, 25, NULL, '["Design multi-tenant Postgres schemas","Implement background job queues","Ship production telemetry & CI/CD"]'::jsonb),
  ('22222222-2222-2222-2222-222222222201', '11111111-1111-1111-1111-111111111101', 'fullstack-web-l1', 'Full-Stack Web Engineering', 'Next.js, TypeScript, PostgreSQL & production deployment.', 'Foundation', 8, 19999, 30, '22222222-2222-2222-2222-222222222207', '["Build type-safe Next.js App Router apps","Model RLS-secured Postgres databases","Deploy transactional payment & PDF flows"]'::jsonb),
  ('22222222-2222-2222-2222-222222222202', '11111111-1111-1111-1111-111111111102', 'applied-ai-engineering', 'Applied Data & AI Engineering', 'RAG pipelines, evals, SQL analytics & structured outputs.', 'Intermediate', 8, 22999, 30, NULL, '["Build retrieval-augmented generation APIs","Write automated LLM evaluation suites","Ship real-time analytics dashboards"]'::jsonb),
  ('22222222-2222-2222-2222-222222222203', '11111111-1111-1111-1111-111111111103', 'product-ui-systems', 'Product Design & UI Systems', 'Design tokens, accessible components & motion craft.', 'Foundation', 6, 16999, 30, NULL, '["Architect scalable Figma token systems","Prototype responsive mobile-first flows","Conduct usability critiques"]'::jsonb),
  ('22222222-2222-2222-2222-222222222204', '11111111-1111-1111-1111-111111111104', 'modern-product-mgmt', 'Modern Product Management', 'PRDs, pricing models, metrics & GTM execution.', 'Foundation', 6, 17999, 30, NULL, '["Author crisp PRDs with clear trade-offs","Design transactional pricing engines","Run A/B experiments & funnel analysis"]'::jsonb),
  ('22222222-2222-2222-2222-222222222205', '11111111-1111-1111-1111-111111111105', 'cloud-devops-foundations', 'Cloud Infrastructure & DevOps', 'Containers, GitHub Actions, Terraform & monitoring.', 'Intermediate', 8, 21999, 30, NULL, '["Containerize full-stack services","Automate zero-downtime deployments","Configure structured logs & alerts"]'::jsonb),
  ('22222222-2222-2222-2222-222222222206', '11111111-1111-1111-1111-111111111106', 'tech-career-accelerator', 'Tech Career & Interview Accelerator', 'System design, portfolio storytelling & salary negotiation.', 'Foundation', 4, 9999, 25, NULL, '["Present engineering case studies clearly","Pass architecture & coding rounds","Negotiate offers with data"]'::jsonb)
ON CONFLICT (slug) DO NOTHING;

-- 3. COHORTS (Upcoming early-bird eligible + Active + Archived)
INSERT INTO public.cohorts (id, cohort_code, course_id, name, start_date, end_date, schedule_summary, seat_cap, seats_taken, is_archived, live_session_url, next_live_session_at) VALUES
  ('33333333-3333-3333-3333-333333333301', 'WEB-2027-JAN', '22222222-2222-2222-2222-222222222201', 'Web Engineering · Jan Cohort', (CURRENT_DATE + INTERVAL '21 days')::date, (CURRENT_DATE + INTERVAL '77 days')::date, 'Tue & Thu · 7:30 PM IST', 40, 14, FALSE, 'https://meet.google.com/pt-learn-web-live', NOW() + INTERVAL '21 days'),
  ('33333333-3333-3333-3333-333333333302', 'WEB-L2-2027-FEB', '22222222-2222-2222-2222-222222222207', 'Web Architecture L2 · Feb Cohort', (CURRENT_DATE + INTERVAL '35 days')::date, (CURRENT_DATE + INTERVAL '77 days')::date, 'Sat & Sun · 11:00 AM IST', 30, 8, FALSE, 'https://meet.google.com/pt-learn-webl2-live', NOW() + INTERVAL '35 days'),
  ('33333333-3333-3333-3333-333333333303', 'AI-2027-JAN', '22222222-2222-2222-2222-222222222202', 'Data & AI · Jan Cohort', (CURRENT_DATE + INTERVAL '24 days')::date, (CURRENT_DATE + INTERVAL '80 days')::date, 'Mon & Wed · 8:00 PM IST', 35, 19, FALSE, 'https://meet.google.com/pt-learn-ai-live', NOW() + INTERVAL '24 days'),
  ('33333333-3333-3333-3333-333333333304', 'DES-2027-JAN', '22222222-2222-2222-2222-222222222203', 'Product Design · Jan Cohort', (CURRENT_DATE + INTERVAL '18 days')::date, (CURRENT_DATE + INTERVAL '60 days')::date, 'Wed & Fri · 7:00 PM IST', 30, 11, FALSE, 'https://meet.google.com/pt-learn-design-live', NOW() + INTERVAL '18 days'),
  ('33333333-3333-3333-3333-333333333305', 'PM-2027-FEB', '22222222-2222-2222-2222-222222222204', 'Product Management · Feb Cohort', (CURRENT_DATE + INTERVAL '28 days')::date, (CURRENT_DATE + INTERVAL '70 days')::date, 'Sat · 10:00 AM IST', 45, 22, FALSE, 'https://meet.google.com/pt-learn-pm-live', NOW() + INTERVAL '28 days'),
  ('33333333-3333-3333-3333-333333333306', 'OPS-2027-JAN', '22222222-2222-2222-2222-222222222205', 'Cloud & DevOps · Jan Cohort', (CURRENT_DATE + INTERVAL '20 days')::date, (CURRENT_DATE + INTERVAL '76 days')::date, 'Tue & Thu · 8:30 PM IST', 35, 9, FALSE, 'https://meet.google.com/pt-learn-ops-live', NOW() + INTERVAL '20 days'),
  ('33333333-3333-3333-3333-333333333307', 'CAR-2027-JAN', '22222222-2222-2222-2222-222222222206', 'Career Accelerator · Jan Cohort', (CURRENT_DATE + INTERVAL '16 days')::date, (CURRENT_DATE + INTERVAL '44 days')::date, 'Sun · 6:00 PM IST', 50, 27, FALSE, 'https://meet.google.com/pt-learn-career-live', NOW() + INTERVAL '16 days'),
  ('33333333-3333-3333-3333-333333333399', 'WEB-2026-OCT', '22222222-2222-2222-2222-222222222201', 'Web Engineering · Oct Alumni Cohort', (CURRENT_DATE - INTERVAL '90 days')::date, (CURRENT_DATE - INTERVAL '30 days')::date, 'Archived Alumni Cohort', 40, 38, TRUE, NULL, NULL)
ON CONFLICT (cohort_code) DO NOTHING;

-- 4. MODULES & REUSABLE CONTENT BLOCKS
INSERT INTO public.modules (id, course_id, title, description, sort_order) VALUES
  ('44444444-4444-4444-4444-444444444401', '22222222-2222-2222-2222-222222222201', 'Module 1 · Architecture & App Router Foundations', 'Server vs Client boundaries, routing, and data fetching patterns.', 1),
  ('44444444-4444-4444-4444-444444444402', '22222222-2222-2222-2222-222222222201', 'Module 2 · Relational Data, RLS & Capstone', 'PostgreSQL schema design, auto-graded checkpoint, and versioned project.', 2),
  ('44444444-4444-4444-4444-444444444403', '22222222-2222-2222-2222-222222222202', 'Module 1 · Embeddings, Retrieval & Evals', 'Vector indexing, chunking strategies, and deterministic evals.', 1),
  ('44444444-4444-4444-4444-444444444404', '22222222-2222-2222-2222-222222222203', 'Module 1 · Tokens, Typography & Grids', 'Building a multi-brand design system in Figma & Tailwind.', 1),
  ('44444444-4444-4444-4444-444444444405', '22222222-2222-2222-2222-222222222204', 'Module 1 · Discovery, PRDs & Pricing', 'Structuring transactional monetization and customer interviews.', 1),
  ('44444444-4444-4444-4444-444444444406', '22222222-2222-2222-2222-222222222205', 'Module 1 · Containers & CI/CD Pipelines', 'Multi-stage Docker builds and GitHub Actions workflows.', 1),
  ('44444444-4444-4444-4444-444444444407', '22222222-2222-2222-2222-222222222206', 'Module 1 · Portfolio & System Design Framing', 'Communicating trade-offs under interview time constraints.', 1),
  ('44444444-4444-4444-4444-444444444408', '22222222-2222-2222-2222-222222222207', 'Module 1 · Distributed Scale, Caching & Hardening', 'Production App Router caching, RLS isolation, and scalable capstone.', 1)
ON CONFLICT DO NOTHING;

INSERT INTO public.content_blocks (id, slug, title, type, duration_minutes, is_sample_preview, is_required, video_url, body_markdown, code_snippet, code_language, quiz_questions, passing_score, assignment_prompt) VALUES
  (
    '55555555-5555-5555-5555-555555555501',
    'rsc-mental-model-video',
    'Next.js App Router: Routing, Data Fetching & Caching',
    'video',
    15,
    TRUE,
    TRUE,
    'https://www.youtube.com/watch?v=gSSsZReIFRk',
    'Official Vercel walkthrough covering Next.js App Router routing, Server vs Client Components, data fetching, and caching. Use speed controls (0.75x–2x), captions, and bookmarks to save key timestamps.',
    NULL,
    NULL,
    '[]'::jsonb,
    70,
    NULL
  ),
  (
    '55555555-5555-5555-5555-555555555502',
    'rls-security-reading',
    'Row-Level Security & Multi-Tenant Isolation',
    'reading',
    10,
    TRUE,
    TRUE,
    NULL,
    E'### Why Application-Layer Checks Aren''t Enough\n\nEvery learner must be strictly isolated from other learners'' submissions, invoices, and private instructor notes.\n\n1. **Enable RLS** on every table in `public`.\n2. Use a `SECURITY DEFINER` helper (`get_my_role()`) to avoid infinite policy recursion.\n3. Keep sensitive mutations (pricing, certificate issuance, bulk CSV import) inside **server-side API routes**.',
    NULL,
    NULL,
    '[]'::jsonb,
    70,
    NULL
  ),
  (
    '55555555-5555-5555-5555-555555555503',
    'pricing-engine-code',
    'Type-Safe Transactional Pricing Engine',
    'code',
    15,
    FALSE,
    TRUE,
    NULL,
    'Study how PT Learn computes volume discounts, early-bird eligibility, coupon caps, and tax-inclusive totals identically on client preview and server checkout.',
    E'export function calculateEnrolmentPrice(input: PricingInput) {\n  const base = input.basePriceInr * input.seats;\n  const volumeRate = input.seats >= 10 ? 0.15 : input.seats >= 5 ? 0.10 : 0;\n  const volumeDiscount = Math.round(base * volumeRate);\n  const net = base - volumeDiscount;\n  const tax = Math.round(net * 0.18);\n  return { base, volumeDiscount, tax, total: net + tax };\n}',
    'typescript',
    '[]'::jsonb,
    70,
    NULL
  ),
  (
    '55555555-5555-5555-5555-555555555504',
    'architecture-checkpoint-quiz',
    'Architecture & Security Checkpoint Quiz',
    'quiz',
    10,
    FALSE,
    TRUE,
    NULL,
    'Auto-graded checkpoint. You need at least 70% to pass and unlock the final capstone.',
    NULL,
    NULL,
    '[
      {"id":"q1","question":"Where should certificate PDF generation and CSV bulk user provisioning run?","options":["In the browser with localStorage","On the server via Node.js API routes","In a public client-side edge cache","Inside CSS animations"],"correctIndex":1,"explanation":"Server-side processing prevents tampering and protects service-role credentials."},
      {"id":"q2","question":"What does Supabase RLS guarantee when configured on enrolments?","options":["Faster CSS rendering","Learners cannot query other learners'' private rows","Automatic Stripe webhooks","Unlimited storage"],"correctIndex":1,"explanation":"Row-Level Security enforces row isolation at the PostgreSQL engine level."},
      {"id":"q3","question":"When does a learner''s certificate unlock?","options":["Immediately after signup","Only after all required lessons, quizzes, and assignments pass","Whenever a coupon is applied","After 1 video view"],"correctIndex":1,"explanation":"The completion gate verifies all required curriculum items are passed."}
    ]'::jsonb,
    70,
    NULL
  ),
  (
    '55555555-5555-5555-5555-555555555505',
    'capstone-api-assignment',
    'Capstone: Build & Deploy a Verified Learning API',
    'assignment',
    60,
    FALSE,
    TRUE,
    NULL,
    'Submit your architecture diagram (PDF/PNG), source bundle (ZIP), or GitHub repository URL. Resubmissions are automatically versioned (v1, v2, ...).',
    NULL,
    NULL,
    '[]'::jsonb,
    70,
    'Upload a PDF/ZIP/PNG or paste your GitHub repository link demonstrating a transactional checkout + RLS-protected dashboard.'
  ),
  (
    '55555555-5555-5555-5555-555555555512',
    'data-ai-ml-python-video',
    'Machine Learning with Python: Foundations & Pipelines',
    'video',
    231,
    TRUE,
    TRUE,
    'https://www.youtube.com/watch?v=KnxWoL9wk4c',
    'Walk through Python ML workflows, feature engineering, embeddings, and evaluation pipelines.',
    NULL,
    NULL,
    '[]'::jsonb,
    70,
    NULL
  ),
  (
    '55555555-5555-5555-5555-555555555513',
    'design-figma-systems-video',
    'Figma Design System Tutorial: Build a Complete Design System',
    'video',
    8,
    TRUE,
    TRUE,
    'https://www.youtube.com/watch?v=GuWe8EM6cr0',
    'Learn how to structure primitive colors, semantic design tokens, light/dark mode variables, and reusable UI components in Figma.',
    NULL,
    NULL,
    '[]'::jsonb,
    70,
    NULL
  ),
  (
    '55555555-5555-5555-5555-555555555514',
    'pm-full-course-video',
    'Product Management Full Course: Strategy, PRDs & Roadmaps',
    'video',
    273,
    TRUE,
    TRUE,
    'https://www.youtube.com/watch?v=ev7RunbKaz4',
    'Master product discovery, writing crisp PRDs, prioritizing roadmaps, and defining measurable success metrics.',
    NULL,
    NULL,
    '[]'::jsonb,
    70,
    NULL
  ),
  (
    '55555555-5555-5555-5555-555555555515',
    'devops-docker-cicd-video',
    'DevOps Full Course: Git, Docker, CI/CD, AWS & Kubernetes',
    'video',
    325,
    TRUE,
    TRUE,
    'https://www.youtube.com/watch?v=Tq0vZU7Hp_M',
    'Hands-on walkthrough of containerization with Docker, automated CI/CD pipelines, and cloud infrastructure orchestration.',
    NULL,
    NULL,
    '[]'::jsonb,
    70,
    NULL
  ),
  (
    '55555555-5555-5555-5555-555555555516',
    'career-system-design-video',
    'System Design Interview Prep for Beginners (Full Course)',
    'video',
    165,
    TRUE,
    TRUE,
    'https://www.youtube.com/watch?v=oz5c88cO5P8',
    'Structured 6-step system design interview framework covering requirements, scaling bottlenecks, and architecture trade-offs.',
    NULL,
    NULL,
    '[]'::jsonb,
    70,
    NULL
  )
ON CONFLICT (slug) DO NOTHING;

-- Attach blocks to Module 1 & 2 of Full-Stack Web Engineering
INSERT INTO public.module_blocks (module_id, block_id, sort_order, unlock_offset_days, prerequisite_block_id) VALUES
  ('44444444-4444-4444-4444-444444444401', '55555555-5555-5555-5555-555555555501', 1, 0, NULL),
  ('44444444-4444-4444-4444-444444444401', '55555555-5555-5555-5555-555555555502', 2, 0, NULL),
  ('44444444-4444-4444-4444-444444444401', '55555555-5555-5555-5555-555555555503', 3, 0, '55555555-5555-5555-5555-555555555501'),
  ('44444444-4444-4444-4444-444444444402', '55555555-5555-5555-5555-555555555504', 1, 0, '55555555-5555-5555-5555-555555555503'),
  ('44444444-4444-4444-4444-444444444402', '55555555-5555-5555-5555-555555555505', 2, 0, '55555555-5555-5555-5555-555555555504'),
  -- Track-specific videos + shared composable blocks across other tracks
  ('44444444-4444-4444-4444-444444444403', '55555555-5555-5555-5555-555555555512', 1, 0, NULL),
  ('44444444-4444-4444-4444-444444444403', '55555555-5555-5555-5555-555555555504', 2, 0, NULL),
  ('44444444-4444-4444-4444-444444444403', '55555555-5555-5555-5555-555555555505', 3, 0, NULL),
  ('44444444-4444-4444-4444-444444444404', '55555555-5555-5555-5555-555555555513', 1, 0, NULL),
  ('44444444-4444-4444-4444-444444444404', '55555555-5555-5555-5555-555555555502', 2, 0, NULL),
  ('44444444-4444-4444-4444-444444444404', '55555555-5555-5555-5555-555555555505', 3, 0, NULL),
  ('44444444-4444-4444-4444-444444444405', '55555555-5555-5555-5555-555555555514', 1, 0, NULL),
  ('44444444-4444-4444-4444-444444444405', '55555555-5555-5555-5555-555555555502', 2, 0, NULL),
  ('44444444-4444-4444-4444-444444444405', '55555555-5555-5555-5555-555555555504', 3, 0, NULL),
  ('44444444-4444-4444-4444-444444444406', '55555555-5555-5555-5555-555555555515', 1, 0, NULL),
  ('44444444-4444-4444-4444-444444444406', '55555555-5555-5555-5555-555555555503', 2, 0, NULL),
  ('44444444-4444-4444-4444-444444444406', '55555555-5555-5555-5555-555555555505', 3, 0, NULL),
  ('44444444-4444-4444-4444-444444444407', '55555555-5555-5555-5555-555555555516', 1, 0, NULL),
  ('44444444-4444-4444-4444-444444444407', '55555555-5555-5555-5555-555555555504', 2, 0, NULL),
  ('44444444-4444-4444-4444-444444444408', '55555555-5555-5555-5555-555555555501', 1, 0, NULL),
  ('44444444-4444-4444-4444-444444444408', '55555555-5555-5555-5555-555555555502', 2, 0, NULL),
  ('44444444-4444-4444-4444-444444444408', '55555555-5555-5555-5555-555555555503', 3, 0, NULL),
  ('44444444-4444-4444-4444-444444444408', '55555555-5555-5555-5555-555555555504', 4, 0, NULL),
  ('44444444-4444-4444-4444-444444444408', '55555555-5555-5555-5555-555555555505', 5, 0, NULL)
ON CONFLICT DO NOTHING;

-- 5. COUPONS
INSERT INTO public.coupons (code, description, discount_type, discount_value, is_single_use, max_uses, expires_at, is_active) VALUES
  ('PTLEARN10', 'Campaign launch 10% off', 'percent', 10, FALSE, 500, NOW() + INTERVAL '180 days', TRUE),
  ('FOUNDER2000', '₹2,000 flat cohort grant', 'fixed', 2000, FALSE, 100, NOW() + INTERVAL '90 days', TRUE),
  ('SOLO15', 'Single-use 15% scholarship code', 'percent', 15, TRUE, 1, NOW() + INTERVAL '60 days', TRUE)
ON CONFLICT (code) DO NOTHING;

-- 6. LEARNER PROJECT SHOWCASE (Across all 6 tracks)
INSERT INTO public.learner_projects (track_id, title, learner_name, cohort_label, summary, tags) VALUES
  ('11111111-1111-1111-1111-111111111101', 'PulsePay Merchant Ledger', 'Aarav Mehta', 'WEB-2026-OCT', 'Multi-tenant settlement dashboard with Postgres RLS and instant GST invoice PDFs.', ARRAY['Next.js', 'Supabase', 'PDF-Lib']),
  ('11111111-1111-1111-1111-111111111102', 'FinSight RAG Copilot', 'Diya Nair', 'AI-2026-OCT', 'Citation-grounded earnings call analyzer with automated hallucination evals.', ARRAY['Python', 'pgvector', 'Evals']),
  ('11111111-1111-1111-1111-111111111103', 'Kinetik Design System', 'Rohan Kulkarni', 'DES-2026-NOV', 'Accessible 48-component token library with dark/warm theme parity.', ARRAY['Figma', 'Tokens', 'WCAG AA']),
  ('11111111-1111-1111-1111-111111111104', 'B2B Seat-Pricing Playbook', 'Sneha Verma', 'PM-2026-NOV', 'Experimentation spec & cohort retention model that lifted team upgrades by 22%.', ARRAY['Pricing', 'PRD', 'Analytics']),
  ('11111111-1111-1111-1111-111111111105', 'ZeroDrift K8s GitOps', 'Kabir Sharma', 'OPS-2026-OCT', 'Terraform + ArgoCD pipeline with canary rollbacks and Prometheus alerts.', ARRAY['Terraform', 'Kubernetes', 'CI/CD']),
  ('11111111-1111-1111-1111-111111111106', 'Staff Engineer Case Dossier', 'Ananya Rao', 'CAR-2026-DEC', 'Interactive architecture portfolio & system design walkthroughs.', ARRAY['System Design', 'Storytelling'])
ON CONFLICT DO NOTHING;
