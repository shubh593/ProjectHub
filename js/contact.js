/* ============================================================================
   PROJECTHUB - Contact Us Form, Contact Placeholders & FAQ Accordion
   ============================================================================ */

document.addEventListener("DOMContentLoaded", async () => {
  const { supabase, SITE_CONTACT_CONFIG, escapeHtml, showToast } = window.ProjectHub;

  // Hydrate editable contact placeholders
  const contactData = {
    official_email: SITE_CONTACT_CONFIG.officialEmail,
    whatsapp_number: SITE_CONTACT_CONFIG.whatsappNumber,
    contact_number: SITE_CONTACT_CONFIG.contactNumber,
    instagram_url: SITE_CONTACT_CONFIG.instagramUrl,
    linkedin_url: SITE_CONTACT_CONFIG.linkedinUrl,
    youtube_url: SITE_CONTACT_CONFIG.youtubeUrl
  };

  if (supabase) {
    const { data: contentRows } = await supabase.from("site_content").select("key, value");
    (contentRows || []).forEach((r) => {
      if (r.value) contactData[r.key] = r.value;
    });
  }

  const emailEl = document.getElementById("contactEmailValue");
  const waEl = document.getElementById("contactWhatsappValue");
  const phoneEl = document.getElementById("contactPhoneValue");
  if (emailEl && contactData.official_email) emailEl.textContent = contactData.official_email;
  if (waEl && contactData.whatsapp_number) waEl.textContent = contactData.whatsapp_number;
  if (phoneEl && contactData.contact_number) phoneEl.textContent = contactData.contact_number;

  const setSocialBtn = (id, url, label) => {
    const el = document.getElementById(id);
    if (el && url) {
      el.href = url;
      el.target = "_blank";
      el.rel = "noopener noreferrer";
      el.innerHTML = `<i class="fa-brands fa-${label.toLowerCase()}"></i> ${label}`;
    }
  };
  setSocialBtn("contactInstagramLink", contactData.instagram_url, "Instagram");
  setSocialBtn("contactLinkedinLink", contactData.linkedin_url, "LinkedIn");
  setSocialBtn("contactYoutubeLink", contactData.youtube_url, "YouTube");

  // Contact Form Submission
  const contactForm = document.getElementById("contactForm");
  if (contactForm) {
    const { user, profile } = await window.ProjectHubAuth.getCurrentSessionAndProfile();
    if (user) {
      document.getElementById("contactName").value = profile?.full_name || "";
      document.getElementById("contactEmail").value = profile?.email || user.email || "";
      document.getElementById("contactMobile").value = profile?.mobile || "";
    }

    contactForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!window.ProjectHub.ensureSupabaseReady()) return;

      const btn = document.getElementById("contactSubmitBtn");
      btn.disabled = true;
      btn.textContent = "Sending...";

      try {
        const { error } = await supabase.from("contact_messages").insert({
          user_id: user?.id || null,
          name: document.getElementById("contactName").value.trim(),
          email: document.getElementById("contactEmail").value.trim(),
          mobile: document.getElementById("contactMobile").value.trim(),
          subject: document.getElementById("contactSubject").value.trim(),
          message: document.getElementById("contactMessage").value.trim()
        });
        if (error) throw error;
        showToast("Message sent! Our team will get back to you.", "success");
        contactForm.reset();
      } catch (err) {
        showToast(err.message || "Could not send message.", "error");
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Send Message';
      }
    });
  }

  // Expandable FAQ Accordion (Loads from Supabase, falls back to default ProjectHub FAQs)
  const faqList = document.getElementById("faqAccordionList");
  if (faqList) {
    const DEFAULT_FAQS = [
      {
        question: "What is ProjectHub and who is it for?",
        answer:
          "ProjectHub is an academic project marketplace and custom development platform built for Diploma, Engineering, B.Tech, BE, BCA, BSc, and MCA students who want ready-made reference projects, custom builds, or guidance."
      },
      {
        question: "What do I receive after purchasing a ready-made project?",
        answer:
          "After verified Razorpay payment, you unlock short-lived secure download links in My Projects for the complete source code, project documentation/report, and installation guide."
      },
      {
        question: "Can I request a custom project based on my college topic?",
        answer:
          "Yes! Log in and submit your requirements via the Build Custom Project page (including technology stack, deadline, and optional reference files). Our team reviews it, sends a quotation, and tracks development across 9 stages."
      },
      {
        question: "Are the free showcase projects safe to explore?",
        answer:
          "Yes. Projects labeled Free are open reference showcases—clicking Try Live Demo or Free Showcase Project opens their live web demo or GitHub reference repository without any payment required."
      },
      {
        question: "How are payments secured on ProjectHub?",
        answer:
          "All paid orders use Razorpay Checkout with server-side order creation and HMAC-SHA256 signature verification inside Supabase Edge Functions. No card or secret payment details are stored on our frontend."
      },
      {
        question: "Do you provide project documentation and viva support?",
        answer:
          "Yes. Visit the Our Services page to request Project Guidance, Project Documentation, or Technical Support for setup, code explanation, and viva preparation."
      },
      {
        question: "How long does a custom project take to complete?",
        answer:
          "Timelines depend on complexity and your requested deadline. Mini projects typically take 3–7 days, while major or final-year projects usually take 1–3 weeks."
      },
      {
        question: "How can I contact the ProjectHub team for help?",
        answer:
          "You can submit a message directly through the Contact Us form on this page, or reach out via our official email, WhatsApp, Instagram, or LinkedIn links shown in the contact panel."
      }
    ];

    let faqs = [];
    if (supabase) {
      const { data } = await supabase
        .from("faqs")
        .select("*")
        .eq("is_active", true)
        .order("display_order", { ascending: true });
      faqs = data || [];
    }

    const renderFaqs = faqs.length > 0 ? faqs : DEFAULT_FAQS;
    faqList.innerHTML = renderFaqs
      .map(
        (f) => `
        <div class="faq-item">
          <button type="button" class="faq-question">
            <span>${escapeHtml(f.question)}</span>
            <i class="fa-solid fa-chevron-down"></i>
          </button>
          <div class="faq-answer">
            <p>${escapeHtml(f.answer)}</p>
          </div>
        </div>
      `
      )
      .join("");

    faqList.querySelectorAll(".faq-question").forEach((btn) => {
      btn.addEventListener("click", () => {
        btn.closest(".faq-item")?.classList.toggle("open");
      });
    });
  }
});
