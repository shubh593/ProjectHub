/* ============================================================================
   PROJECTHUB - Authentication, Header Session & Student Registration
   ============================================================================ */

async function getCurrentSessionAndProfile() {
  const { supabase } = window.ProjectHub;
  if (!supabase) return { user: null, profile: null };

  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return { user: null, profile: null };

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", session.user.id)
    .maybeSingle();

  return { user: session.user, profile };
}

async function syncHeaderAuthUI() {
  const guestNav = document.getElementById("guestNavActions");
  const userNav = document.getElementById("userNavActions");
  const mobileSlot = document.getElementById("mobileAuthSlot");
  const nameEl = document.getElementById("headerUserName");
  const avatarEl = document.getElementById("headerUserAvatar");

  const { user, profile } = await getCurrentSessionAndProfile();

  if (user) {
    if (guestNav) guestNav.classList.add("hidden");
    if (userNav) userNav.classList.remove("hidden");

    const displayName = profile?.full_name || user.user_metadata?.full_name || user.email.split("@")[0];
    if (nameEl) nameEl.textContent = displayName;

    if (avatarEl) {
      if (profile?.profile_photo) {
        avatarEl.innerHTML = `<img src="${window.ProjectHub.escapeHtml(profile.profile_photo)}" alt="${window.ProjectHub.escapeHtml(displayName)}" />`;
      } else {
        avatarEl.textContent = displayName.charAt(0).toUpperCase();
      }
    }

    if (mobileSlot) {
      mobileSlot.classList.remove("hidden");
      mobileSlot.innerHTML = `
        <a href="dashboard.html" class="btn btn-secondary btn-sm" style="flex:1;">Dashboard</a>
        <a href="profile.html" class="btn btn-primary btn-sm" style="flex:1;">My Profile</a>
      `;
    }
  } else {
    if (guestNav) guestNav.classList.remove("hidden");
    if (userNav) userNav.classList.add("hidden");
    if (mobileSlot) {
      mobileSlot.classList.remove("hidden");
      mobileSlot.innerHTML = `
        <a href="login.html" class="btn btn-secondary btn-sm" style="flex:1;">Login</a>
        <a href="register.html" class="btn btn-primary btn-sm" style="flex:1;">Sign Up</a>
      `;
    }
  }
}

async function logoutUser() {
  const { supabase, showToast } = window.ProjectHub;
  if (!supabase) return;
  await supabase.auth.signOut();
  showToast("Logged out successfully.", "success");
  setTimeout(() => {
    window.location.href = "index.html";
  }, 500);
}

function initPasswordToggles() {
  document.querySelectorAll(".password-toggle-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.dataset.toggleTarget);
      if (!target) return;
      const isPassword = target.type === "password";
      target.type = isPassword ? "text" : "password";
      btn.innerHTML = isPassword
        ? '<i class="fa-regular fa-eye-slash"></i>'
        : '<i class="fa-regular fa-eye"></i>';
    });
  });
}

function showInlineAlert(el, message, type = "danger") {
  if (!el) return;
  el.className = `alert-banner alert-${type}`;
  el.innerHTML = `<i class="fa-solid fa-circle-info"></i><span>${window.ProjectHub.escapeHtml(message)}</span>`;
  el.classList.remove("hidden");
}

function initRegisterPage() {
  const form = document.getElementById("registerForm");
  if (!form) return;

  const photoInput = document.getElementById("regProfilePhoto");
  const photoPreview = document.getElementById("regAvatarPreview");
  const alertBox = document.getElementById("registerAlertBox");

  if (photoInput && photoPreview) {
    photoInput.addEventListener("change", () => {
      const file = photoInput.files?.[0];
      if (!file) return;
      if (file.size > 2 * 1024 * 1024) {
        window.ProjectHub.showToast("Profile photo must be smaller than 2 MB.", "error");
        photoInput.value = "";
        return;
      }
      const reader = new FileReader();
      reader.onload = (e) => {
        photoPreview.innerHTML = `<img src="${e.target.result}" alt="Preview" />`;
      };
      reader.readAsDataURL(file);
    });
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!window.ProjectHub.ensureSupabaseReady()) return;

    const fullName = document.getElementById("regFullName").value.trim();
    const mobile = document.getElementById("regMobile").value.trim();
    const email = document.getElementById("regEmail").value.trim();
    const age = Number(document.getElementById("regAge").value);
    const password = document.getElementById("regPassword").value;
    const confirmPassword = document.getElementById("regConfirmPassword").value;
    const education = document.getElementById("regEducation").value;
    const academicYear = document.getElementById("regAcademicYear").value;
    const college = document.getElementById("regCollege").value.trim();
    const branch = document.getElementById("regBranch").value.trim();
    const city = document.getElementById("regCity").value.trim();

    if (password !== confirmPassword) {
      showInlineAlert(alertBox, "Password and Confirm Password do not match.", "danger");
      return;
    }

    if (password.length < 6) {
      showInlineAlert(alertBox, "Password must be at least 6 characters long.", "danger");
      return;
    }

    const submitBtn = document.getElementById("registerSubmitBtn");
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner" style="width:18px;height:18px;border-width:2px;"></span> Creating Account...';

    try {
      const supabase = window.ProjectHub.supabase;

      // 1. Create Supabase Auth Account (Trigger automatically inserts into profiles with unique Student ID)
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/dashboard.html`,
          data: {
            full_name: fullName,
            mobile,
            age,
            education,
            college_name: college,
            branch,
            academic_year: academicYear,
            city
          }
        }
      });

      if (signUpError) throw signUpError;

      const newUser = signUpData.user;
      let uploadedPhotoUrl = "";

      // 2. Upload optional profile photo if session is immediately active
      const file = photoInput?.files?.[0];
      if (file && newUser && signUpData.session) {
        const ext = file.name.split(".").pop();
        const path = `${newUser.id}/avatar-${Date.now()}.${ext}`;
        const { error: uploadErr } = await supabase.storage.from("avatars").upload(path, file, { upsert: true });
        if (!uploadErr) {
          const { data: pubUrl } = supabase.storage.from("avatars").getPublicUrl(path);
          uploadedPhotoUrl = pubUrl.publicUrl;
          await supabase.from("profiles").update({ profile_photo: uploadedPhotoUrl }).eq("id", newUser.id);
        }
      }

      if (signUpData.session) {
        window.ProjectHub.showToast("Registration successful! Redirecting to Student Dashboard...", "success");
        setTimeout(() => {
          window.location.href = "dashboard.html";
        }, 900);
      } else {
        showInlineAlert(
          alertBox,
          "Account created! Please check your email inbox to verify your email address before logging in.",
          "success"
        );
        form.reset();
      }
    } catch (err) {
      showInlineAlert(alertBox, err.message || "Registration failed.", "danger");
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="fa-solid fa-user-plus"></i> Create Student Account';
    }
  });
}

function initLoginPage() {
  const loginForm = document.getElementById("loginForm");
  if (!loginForm) return;

  const alertBox = document.getElementById("loginAlertBox");
  const forgotModal = document.getElementById("forgotPasswordModal");
  const openForgotBtn = document.getElementById("openForgotModalBtn");
  const closeForgotBtn = document.getElementById("closeForgotModal");
  const forgotForm = document.getElementById("forgotPasswordForm");
  const resendBtn = document.getElementById("resendVerifyBtn");
  const resetForm = document.getElementById("resetPasswordForm");

  // Detect password recovery callback
  if (window.location.hash.includes("type=recovery")) {
    loginForm.classList.add("hidden");
    resetForm?.classList.remove("hidden");
    showInlineAlert(alertBox, "Enter your new password below to complete recovery.", "info");
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!window.ProjectHub.ensureSupabaseReady()) return;

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    const submitBtn = document.getElementById("loginSubmitBtn");

    submitBtn.disabled = true;
    submitBtn.textContent = "Signing in...";

    try {
      const { error } = await window.ProjectHub.supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;

      const params = new URLSearchParams(window.location.search);
      const redirectTo = params.get("redirect") || "dashboard.html";
      window.ProjectHub.showToast("Welcome back! Redirecting...", "success");
      setTimeout(() => {
        window.location.href = redirectTo;
      }, 650);
    } catch (err) {
      showInlineAlert(alertBox, err.message || "Invalid email or password.", "danger");
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Login';
    }
  });

  if (openForgotBtn && forgotModal) {
    openForgotBtn.addEventListener("click", () => forgotModal.classList.add("open"));
    closeForgotBtn?.addEventListener("click", () => forgotModal.classList.remove("open"));
  }

  forgotForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!window.ProjectHub.ensureSupabaseReady()) return;
    const email = document.getElementById("forgotEmail").value.trim();
    const { error } = await window.ProjectHub.supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login.html`
    });
    if (error) {
      window.ProjectHub.showToast(error.message, "error");
    } else {
      window.ProjectHub.showToast("Password reset link sent to your email.", "success");
      forgotModal.classList.remove("open");
    }
  });

  resendBtn?.addEventListener("click", async () => {
    if (!window.ProjectHub.ensureSupabaseReady()) return;
    const email = document.getElementById("loginEmail").value.trim();
    if (!email) {
      showInlineAlert(alertBox, "Enter your email address above first to resend verification.", "warning");
      return;
    }
    const { error } = await window.ProjectHub.supabase.auth.resend({ type: "signup", email });
    if (error) {
      showInlineAlert(alertBox, error.message, "danger");
    } else {
      showInlineAlert(alertBox, "Verification email resent. Please check your inbox.", "success");
    }
  });

  resetForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!window.ProjectHub.ensureSupabaseReady()) return;
    const newPassword = document.getElementById("newResetPassword").value;
    const { error } = await window.ProjectHub.supabase.auth.updateUser({ password: newPassword });
    if (error) {
      showInlineAlert(alertBox, error.message, "danger");
    } else {
      window.ProjectHub.showToast("Password updated! Please log in.", "success");
      window.location.href = "login.html";
    }
  });
}

async function signInWithGoogle(btnEl, alertEl) {
  if (!window.ProjectHub.ensureSupabaseReady()) return;
  const params = new URLSearchParams(window.location.search);
  const nextPage = params.get("redirect") || "dashboard.html";
  const safeNext = nextPage.startsWith("/") ? nextPage : `/${nextPage}`;
  const redirectTo = `${window.location.origin}${safeNext}`;

  if (btnEl) {
    btnEl.disabled = true;
    btnEl.dataset.origHtml = btnEl.innerHTML;
    btnEl.innerHTML = '<span class="spinner" style="width:16px;height:16px;border-width:2px;"></span> Connecting to Google...';
  }

  try {
    const { error } = await window.ProjectHub.supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        queryParams: {
          access_type: "offline",
          prompt: "select_account"
        }
      }
    });
    if (error) throw error;
  } catch (err) {
    showInlineAlert(
      alertEl,
      err.message || "Google Sign-In is not enabled yet in Supabase Auth. Please enable Google provider in Supabase Dashboard -> Authentication -> Providers.",
      "danger"
    );
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.innerHTML = btnEl.dataset.origHtml || "Continue with Google";
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initPasswordToggles();
  syncHeaderAuthUI();
  initRegisterPage();
  initLoginPage();

  const googleLoginBtn = document.getElementById("googleLoginBtn");
  googleLoginBtn?.addEventListener("click", () => {
    signInWithGoogle(googleLoginBtn, document.getElementById("loginAlertBox"));
  });

  const googleRegisterBtn = document.getElementById("googleRegisterBtn");
  googleRegisterBtn?.addEventListener("click", () => {
    signInWithGoogle(googleRegisterBtn, document.getElementById("registerAlertBox"));
  });

  const headerLogoutBtn = document.getElementById("headerLogoutBtn");
  headerLogoutBtn?.addEventListener("click", logoutUser);
});

window.ProjectHubAuth = {
  getCurrentSessionAndProfile,
  syncHeaderAuthUI,
  logoutUser,
  signInWithGoogle
};
