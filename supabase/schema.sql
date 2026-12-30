-- ============================================================================
-- PROJECTHUB - Complete PostgreSQL Database Schema (Supabase)
-- Run this file first in the Supabase SQL Editor, then run policies.sql
-- ============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- Sequence & Helper Function for Unique Student IDs and Custom Request IDs
-- ============================================================================
CREATE SEQUENCE IF NOT EXISTS student_id_seq START 1001;
CREATE SEQUENCE IF NOT EXISTS request_code_seq START 1001;

CREATE OR REPLACE FUNCTION public.generate_student_id()
RETURNS TEXT AS $$
BEGIN
  RETURN 'PH-' || EXTRACT(YEAR FROM NOW())::TEXT || '-' || LPAD(nextval('student_id_seq')::TEXT, 4, '0');
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION public.generate_request_code()
RETURNS TEXT AS $$
BEGIN
  RETURN 'REQ-' || EXTRACT(YEAR FROM NOW())::TEXT || '-' || LPAD(nextval('request_code_seq')::TEXT, 4, '0');
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- TABLE 1: profiles
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  student_id TEXT UNIQUE NOT NULL DEFAULT public.generate_student_id(),
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  mobile TEXT,
  profile_photo TEXT,
  age INTEGER CHECK (age IS NULL OR (age >= 14 AND age <= 99)),
  education TEXT CHECK (education IN ('Diploma', 'B.Tech', 'BE', 'BCA', 'BSc', 'BCS', 'MCA', 'Other')),
  college_name TEXT,
  branch TEXT,
  academic_year TEXT CHECK (academic_year IN ('First Year', 'Second Year', 'Third Year', 'Final Year')),
  city TEXT,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);
CREATE INDEX IF NOT EXISTS idx_profiles_student_id ON public.profiles(student_id);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

-- Automatically create a Student Profile when a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  meta JSONB;
BEGIN
  meta := COALESCE(NEW.raw_user_meta_data, '{}'::JSONB);

  INSERT INTO public.profiles (
    id,
    full_name,
    email,
    mobile,
    profile_photo,
    age,
    education,
    college_name,
    branch,
    academic_year,
    city,
    role
  )
  VALUES (
    NEW.id,
    COALESCE(NULLIF(meta->>'full_name', ''), split_part(NEW.email, '@', 1)),
    NEW.email,
    NULLIF(meta->>'mobile', ''),
    NULLIF(meta->>'profile_photo', ''),
    CASE WHEN (meta->>'age') ~ '^[0-9]+$' THEN (meta->>'age')::INTEGER ELSE NULL END,
    NULLIF(meta->>'education', ''),
    NULLIF(meta->>'college_name', ''),
    NULLIF(meta->>'branch', ''),
    NULLIF(meta->>'academic_year', ''),
    NULLIF(meta->>'city', ''),
    'student'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- TABLE 2: projects (Initially empty - no sample projects)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL,
  full_description TEXT,
  introduction TEXT,
  problem_statement TEXT,
  objectives TEXT,
  features JSONB DEFAULT '[]'::JSONB,
  image_url TEXT,
  technology TEXT NOT NULL,
  difficulty_level TEXT DEFAULT 'Intermediate' CHECK (difficulty_level IN ('Beginner', 'Intermediate', 'Advanced')),
  project_type TEXT DEFAULT 'Major Project',
  price NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  demo_url TEXT,
  demo_video_url TEXT,
  screenshots JSONB DEFAULT '[]'::JSONB,
  documentation_path TEXT,
  source_code_path TEXT,
  installation_guide_path TEXT,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_category ON public.projects(category);
CREATE INDEX IF NOT EXISTS idx_projects_published ON public.projects(is_published);
CREATE INDEX IF NOT EXISTS idx_projects_price ON public.projects(price);

-- ============================================================================
-- TABLE 3: wishlist
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.wishlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, project_id)
);

CREATE INDEX IF NOT EXISTS idx_wishlist_user_id ON public.wishlist(user_id);

-- ============================================================================
-- TABLE 4: orders
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE RESTRICT,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
  razorpay_order_id TEXT UNIQUE,
  razorpay_payment_id TEXT,
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded')),
  order_status TEXT NOT NULL DEFAULT 'created' CHECK (order_status IN ('created', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_user_id ON public.orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_project_id ON public.orders(project_id);
CREATE INDEX IF NOT EXISTS idx_orders_razorpay_order_id ON public.orders(razorpay_order_id);

-- ============================================================================
-- TABLE 5: custom_requests
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.custom_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_code TEXT UNIQUE NOT NULL DEFAULT public.generate_request_code(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  email TEXT NOT NULL,
  mobile TEXT NOT NULL,
  college_name TEXT,
  education TEXT,
  branch TEXT,
  academic_year TEXT,
  project_title TEXT NOT NULL,
  category TEXT NOT NULL,
  project_type TEXT NOT NULL CHECK (project_type IN ('Mini Project', 'Major Project', 'Final Year Project', 'Custom Project')),
  description TEXT NOT NULL,
  technology TEXT NOT NULL,
  required_features TEXT,
  budget NUMERIC(10, 2),
  deadline DATE,
  reference_file_path TEXT,
  quotation NUMERIC(10, 2),
  admin_notes TEXT,
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'accepted', 'rejected')),
  request_status TEXT NOT NULL DEFAULT 'Request Submitted' CHECK (
    request_status IN (
      'Request Submitted',
      'Under Review',
      'Quotation Sent',
      'Payment Completed',
      'Project Assigned',
      'Development Started',
      'Testing',
      'Completed',
      'Delivered'
    )
  ),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'failed')),
  assigned_team_member TEXT,
  delivery_source_path TEXT,
  delivery_docs_path TEXT,
  razorpay_order_id TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_custom_requests_user_id ON public.custom_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_custom_requests_status ON public.custom_requests(request_status);

-- ============================================================================
-- TABLE 6: payments
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  custom_request_id UUID REFERENCES public.custom_requests(id) ON DELETE SET NULL,
  transaction_id TEXT UNIQUE NOT NULL,
  razorpay_order_id TEXT,
  razorpay_signature TEXT,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
  payment_type TEXT NOT NULL DEFAULT 'ready_made' CHECK (payment_type IN ('ready_made', 'custom')),
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_user_id ON public.payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON public.payments(order_id);

-- ============================================================================
-- TABLE 7: contact_messages
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  mobile TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'replied', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contact_messages_created_at ON public.contact_messages(created_at DESC);

-- ============================================================================
-- TABLE 8: team_members (Initially empty - admin manages team details)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  designation TEXT NOT NULL,
  skills TEXT NOT NULL,
  photo_url TEXT,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_team_members_order ON public.team_members(display_order ASC);

-- ============================================================================
-- SUPPORTING TABLES: service_requests, faqs, project_categories, site_content
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.service_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  service_type TEXT NOT NULL CHECK (service_type IN ('Project Guidance', 'Project Documentation', 'Technical Support')),
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  mobile TEXT NOT NULL,
  topic TEXT NOT NULL,
  details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.faqs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.project_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  icon_class TEXT NOT NULL DEFAULT 'fa-solid fa-folder',
  display_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS public.site_content (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed the 11 active category definitions (no projects, no team members, no FAQs, no fake contacts)
INSERT INTO public.project_categories (name, icon_class, display_order) VALUES
  ('Android Development', 'fa-brands fa-android', 1),
  ('Web Application Development', 'fa-solid fa-globe', 2),
  ('Machine Learning', 'fa-solid fa-robot', 3),
  ('Artificial Intelligence', 'fa-solid fa-brain', 4),
  ('Data Science', 'fa-solid fa-chart-line', 5),
  ('Python Development', 'fa-brands fa-python', 6),
  ('Java Development', 'fa-brands fa-java', 7),
  ('Deep Learning', 'fa-solid fa-network-wired', 8),
  ('Cybersecurity', 'fa-solid fa-shield-halved', 9),
  ('Database Projects', 'fa-solid fa-database', 10),
  ('Cloud Computing', 'fa-solid fa-cloud', 11)
ON CONFLICT (name) DO NOTHING;

-- ============================================================================
-- STORAGE BUCKETS (Private & Public Buckets)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public) VALUES
  ('avatars', 'avatars', true),
  ('project-media', 'project-media', true),
  ('project-resources', 'project-resources', false),
  ('custom-references', 'custom-references', false)
ON CONFLICT (id) DO NOTHING;
