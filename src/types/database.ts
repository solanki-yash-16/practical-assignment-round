export type UserRole = 'learner' | 'instructor' | 'admin';
export type DeliveryMode = 'cohort' | 'self_paced' | 'corporate';
export type BlockType = 'video' | 'reading' | 'code' | 'quiz' | 'assignment';
export type PipelineStage =
  | 'enquiry'
  | 'enrolled'
  | 'onboarded'
  | 'in_progress'
  | 'assessed'
  | 'certified';
export type SubmissionStatus =
  | 'submitted'
  | 'revision_requested'
  | 'passed'
  | 'failed';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  avatar_url: string | null;
  headline: string | null;
  onboarding_completed: boolean;
  last_active_at: string;
  created_at: string;
}

export interface Track {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  accent_color: string;
  icon_name: string;
  sort_order: number;
  is_active: boolean;
}

export interface Course {
  id: string;
  track_id: string;
  slug: string;
  title: string;
  subtitle: string;
  level: string;
  duration_weeks: number;
  base_price_inr: number;
  self_paced_discount_pct: number;
  corporate_multiplier: number;
  supported_modes: DeliveryMode[];
  next_course_id: string | null;
  outcomes: string[];
  is_published: boolean;
  tracks?: Track;
}

export interface Cohort {
  id: string;
  cohort_code: string;
  course_id: string;
  name: string;
  instructor_id: string | null;
  start_date: string;
  end_date: string;
  schedule_summary: string;
  seat_cap: number;
  seats_taken: number;
  is_archived: boolean;
  live_session_url: string | null;
  next_live_session_at: string | null;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
}

export interface ContentBlock {
  id: string;
  slug: string;
  title: string;
  type: BlockType;
  duration_minutes: number;
  is_sample_preview: boolean;
  is_required: boolean;
  video_url: string | null;
  captions_vtt_url: string | null;
  body_markdown: string | null;
  code_snippet: string | null;
  code_language: string | null;
  quiz_questions: QuizQuestion[];
  passing_score: number;
  assignment_prompt: string | null;
}

export interface Coupon {
  id: string;
  code: string;
  description: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  is_single_use: boolean;
  max_uses: number;
  times_used: number;
  expires_at: string | null;
  is_active: boolean;
}

export interface Enrolment {
  id: string;
  user_id: string;
  course_id: string;
  cohort_id: string | null;
  order_id: string | null;
  mode: DeliveryMode;
  pipeline_stage: PipelineStage;
  payment_cleared: boolean;
  progress_pct: number;
  last_block_id: string | null;
  enrolled_at: string;
  completed_at: string | null;
}

export interface Submission {
  id: string;
  enrolment_id: string;
  user_id: string;
  block_id: string;
  version_number: number;
  file_url: string | null;
  file_name: string | null;
  repo_url: string | null;
  learner_notes: string | null;
  status: SubmissionStatus;
  grade_score: number | null;
  submitted_at: string;
}

export interface Certificate {
  id: string;
  verification_id: string;
  enrolment_id: string;
  user_id: string;
  course_id: string;
  cohort_id: string | null;
  recipient_name: string;
  track_name: string;
  course_title: string;
  cohort_output_dir: string;
  issued_at: string;
}

export interface LearnerProject {
  id: string;
  track_id: string;
  title: string;
  learner_name: string;
  cohort_label: string;
  summary: string;
  tags: string[];
  demo_url: string | null;
  repo_url: string | null;
}
