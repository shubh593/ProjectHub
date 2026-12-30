-- ============================================================================
-- PROJECTHUB - Database Updates: Remove IoT Category & Seed Default FAQs
-- Run this in Supabase SQL Editor to apply both updates to an existing DB.
-- ============================================================================

-- 1. Remove IoT Development category
DELETE FROM public.project_categories WHERE name = 'IoT Development';

-- 2. Seed 8 starter FAQs (editable/deletable from Admin Dashboard -> FAQs)
INSERT INTO public.faqs (question, answer, display_order, is_active) VALUES
  (
    'What is ProjectHub and who is it for?',
    'ProjectHub is an academic project marketplace and custom development platform built for Diploma, Engineering, B.Tech, BE, BCA, BSc, and MCA students who want ready-made reference projects, custom builds, or guidance.',
    1,
    TRUE
  ),
  (
    'What do I receive after purchasing a ready-made project?',
    'After verified Razorpay payment, you unlock short-lived secure download links in My Projects for the complete source code, project documentation/report, and installation guide.',
    2,
    TRUE
  ),
  (
    'Can I request a custom project based on my college topic?',
    'Yes! Log in and submit your requirements via the Build Custom Project page (including technology stack, deadline, and optional reference files). Our team reviews it, sends a quotation, and tracks development across 9 stages.',
    3,
    TRUE
  ),
  (
    'Are the free showcase projects safe to explore?',
    'Yes. Projects labeled Free are open reference showcases—clicking Try Live Demo or Free Showcase Project opens their live web demo or GitHub reference repository without any payment required.',
    4,
    TRUE
  ),
  (
    'How are payments secured on ProjectHub?',
    'All paid orders use Razorpay Checkout with server-side order creation and HMAC-SHA256 signature verification inside Supabase Edge Functions. No card or secret payment details are stored on our frontend.',
    5,
    TRUE
  ),
  (
    'Do you provide project documentation and viva support?',
    'Yes. Visit the Our Services page to request Project Guidance, Project Documentation, or Technical Support for setup, code explanation, and viva preparation.',
    6,
    TRUE
  ),
  (
    'How long does a custom project take to complete?',
    'Timelines depend on complexity and your requested deadline. Mini projects typically take 3–7 days, while major or final-year projects usually take 1–3 weeks.',
    7,
    TRUE
  ),
  (
    'How can I contact the ProjectHub team for help?',
    'You can submit a message directly through the Contact Us form on this page, or reach out via our official email, WhatsApp, Instagram, or LinkedIn links shown in the contact panel.',
    8,
    TRUE
  );
