/* ============================================================================
   PROJECTHUB - Admin Dashboard Logic (Role-Based Access Control)
   Covers all 16 Admin Sections cleanly using Supabase RLS
   ============================================================================ */

let adminCache = {
  students: [],
  projects: [],
  categories: [],
  customRequests: [],
  orders: [],
  payments: [],
  team: [],
  messages: [],
  faqs: []
};

async function fetchAllRows(table, { select = "*", orderBy = "created_at", ascending = false, maxRows = 5000 } = {}) {
  const supabase = window.ProjectHub.supabase;
  const pageSize = 1000;
  let rows = [];
  let from = 0;

  while (from < maxRows) {
    let query = supabase.from(table).select(select);
    if (orderBy) {
      query = query.order(orderBy, { ascending });
    }
    const { data, error } = await query.range(from, from + pageSize - 1);
    if (error) {
      console.error(`Failed loading ${table}:`, error);
      break;
    }
    if (!data || data.length === 0) break;
    rows = rows.concat(data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return rows;
}

async function verifyAdminAccess() {
  const gate = document.getElementById("adminLoginGate");
  const workspace = document.getElementById("adminWorkspace");
  const logoutBtn = document.getElementById("adminLogoutBtn");
  const alertBox = document.getElementById("adminGateAlert");

  if (!window.ProjectHub.isSupabaseConfigured) {
    alertBox.className = "alert-banner alert-warning";
    alertBox.innerHTML = "Configure SUPABASE_URL and SUPABASE_ANON_KEY in <code>js/supabase-config.js</code> first.";
    alertBox.classList.remove("hidden");
    return false;
  }

  const { user, profile } = await window.ProjectHubAuth.getCurrentSessionAndProfile();
  if (user && profile?.role === "admin") {
    if (profile.account_status === "suspended") {
      alertBox.className = "alert-banner alert-danger";
      alertBox.innerHTML = '<span>This admin account is currently suspended.</span>';
      alertBox.classList.remove("hidden");
      gate.classList.remove("hidden");
      workspace.classList.add("hidden");
      return false;
    }
    alertBox.classList.add("hidden");
    gate.classList.add("hidden");
    workspace.classList.remove("hidden");
    logoutBtn.classList.remove("hidden");
    await loadAllAdminData();
    return true;
  }

  if (user && profile?.role !== "admin") {
    const emailSafe = window.ProjectHub.escapeHtml(user.email || "");
    alertBox.className = "alert-banner alert-danger";
    alertBox.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:8px;width:100%;">
        <span><strong>Access Denied:</strong> Signed in as <code>${emailSafe}</code>, which does not have <code>admin</code> privileges.</span>
        <button type="button" class="btn btn-secondary btn-sm" id="adminSwitchAccountBtn" style="align-self:flex-start;">
          <i class="fa-solid fa-right-from-bracket"></i> Sign Out &amp; Switch Account
        </button>
      </div>
    `;
    alertBox.classList.remove("hidden");
    document.getElementById("adminSwitchAccountBtn")?.addEventListener("click", async () => {
      await window.ProjectHub.supabase.auth.signOut();
      alertBox.classList.add("hidden");
      logoutBtn.classList.add("hidden");
      window.ProjectHub.showToast("Signed out. Please log in with an admin account.", "info");
    });
  } else {
    alertBox.classList.add("hidden");
    logoutBtn.classList.add("hidden");
  }

  gate.classList.remove("hidden");
  workspace.classList.add("hidden");
  return false;
}

function switchAdminSection(sectionId) {
  document.querySelectorAll(".admin-nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.section === sectionId));
  document.querySelectorAll(".admin-section").forEach((s) => s.classList.toggle("active", s.id === `sec-${sectionId}`));
  document.getElementById("adminSidebar")?.classList.remove("open");
}

async function loadAllAdminData() {
  const { supabase, escapeHtml, formatINR, formatDate } = window.ProjectHub;

  const [students, projects, categories, customRequests, orders, payments, team, messages, faqs, contentRows] =
    await Promise.all([
      fetchAllRows("profiles", { orderBy: "created_at", ascending: false, maxRows: 5000 }),
      fetchAllRows("projects", { orderBy: "created_at", ascending: false, maxRows: 5000 }),
      fetchAllRows("project_categories", { orderBy: "display_order", ascending: true, maxRows: 500 }),
      fetchAllRows("custom_requests", { orderBy: "created_at", ascending: false, maxRows: 5000 }),
      fetchAllRows("orders", { select: "*, profiles(full_name, email), projects(title)", orderBy: "created_at", ascending: false, maxRows: 5000 }),
      fetchAllRows("payments", { select: "*, profiles(full_name, email)", orderBy: "created_at", ascending: false, maxRows: 5000 }),
      fetchAllRows("team_members", { orderBy: "display_order", ascending: true, maxRows: 500 }),
      fetchAllRows("contact_messages", { orderBy: "created_at", ascending: false, maxRows: 5000 }),
      fetchAllRows("faqs", { orderBy: "display_order", ascending: true, maxRows: 500 }),
      fetchAllRows("site_content", { orderBy: "key", ascending: true, maxRows: 500 })
    ]);

  const contentRes = { data: contentRows };

  adminCache = {
    students,
    projects,
    categories,
    customRequests,
    orders,
    payments,
    team,
    messages,
    faqs
  };

  // 1. Overview Stats (Actual counts only - 0 if empty)
  const studentList = adminCache.students.filter((s) => s.role === "student");
  const paidTotal = adminCache.payments
    .filter((p) => p.payment_status === "paid")
    .reduce((acc, p) => acc + Number(p.amount || 0), 0);

  document.getElementById("admStatStudents").textContent = studentList.length;
  document.getElementById("admStatProjects").textContent = adminCache.projects.length;
  document.getElementById("admStatRequests").textContent = adminCache.customRequests.length;
  document.getElementById("admStatRevenue").textContent = formatINR(paidTotal);

  // 2. Student Management
  document.getElementById("adminStudentsTable").innerHTML = studentList.length
    ? `<table class="data-table"><thead><tr><th>Student ID</th><th>Name</th><th>Email</th><th>Mobile</th><th>Education</th><th>College</th><th>Joined</th></tr></thead><tbody>
      ${studentList
        .map(
          (s) => `<tr><td><strong>${escapeHtml(s.student_id)}</strong></td><td>${escapeHtml(s.full_name)}</td><td>${escapeHtml(s.email)}</td><td>${escapeHtml(s.mobile || "--")}</td><td>${escapeHtml(s.education || "--")}</td><td>${escapeHtml(s.college_name || "--")}</td><td>${formatDate(s.created_at)}</td></tr>`
        )
        .join("")}
      </tbody></table>`
    : `<p style="color:var(--secondary-text);">No students registered yet.</p>`;

  // 3. Project Management + Category Dropdowns + Edit/Delete
  const catOptions = adminCache.categories.map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join("");
  document.getElementById("newProjCategory").innerHTML = catOptions;
  document.getElementById("editProjCategory").innerHTML = catOptions;

  document.getElementById("adminProjectsTable").innerHTML = adminCache.projects.length
    ? `<table class="data-table"><thead><tr><th>Title</th><th>Category</th><th>Technology</th><th>Price</th><th>Status</th><th>Action</th></tr></thead><tbody>
      ${adminCache.projects
        .map(
          (p) => `<tr>
            <td><strong>${escapeHtml(p.title)}</strong></td>
            <td>${escapeHtml(p.category)}</td>
            <td>${escapeHtml(p.technology)}</td>
            <td>${formatINR(p.price)}</td>
            <td><span class="status-badge ${p.is_published ? "badge-success" : "badge-warning"}">${p.is_published ? "Published" : "Draft"}</span></td>
            <td><button type="button" class="btn btn-secondary btn-sm toggle-pub-btn" data-id="${p.id}" data-pub="${p.is_published}">${p.is_published ? "Unpublish" : "Publish"}</button></td>
          </tr>`
        )
        .join("")}
      </tbody></table>`
    : `<p style="color:var(--secondary-text);">No projects uploaded yet.</p>`;

  document.querySelectorAll(".toggle-pub-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const nextState = btn.dataset.pub !== "true";
      await supabase.from("projects").update({ is_published: nextState }).eq("id", btn.dataset.id);
      window.ProjectHub.showToast(`Project ${nextState ? "published" : "unpublished"}.`, "success");
      loadAllAdminData();
    });
  });

  // 5. Edit Project Select
  const editSel = document.getElementById("editProjSelect");
  editSel.innerHTML =
    '<option value="">-- Select a project --</option>' +
    adminCache.projects.map((p) => `<option value="${p.id}">${escapeHtml(p.title)}</option>`).join("");

  // 6. Delete Projects List
  document.getElementById("adminDeleteProjectsList").innerHTML = adminCache.projects.length
    ? adminCache.projects
        .map(
          (p) => `<div class="locked-resource-box"><div><strong>${escapeHtml(p.title)}</strong> <small style="color:var(--secondary-text);">(${escapeHtml(p.category)})</small></div><button type="button" class="btn btn-secondary btn-sm del-proj-btn" style="color:var(--danger);" data-id="${p.id}">Delete</button></div>`
        )
        .join("")
    : `<p style="color:var(--secondary-text);">No projects to delete.</p>`;

  document.querySelectorAll(".del-proj-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Delete this project permanently?")) return;
      const { error } = await supabase.from("projects").delete().eq("id", btn.dataset.id);
      if (error) window.ProjectHub.showToast(error.message, "error");
      else {
        window.ProjectHub.showToast("Project deleted.", "success");
        loadAllAdminData();
      }
    });
  });

  // 7. Categories Table
  document.getElementById("adminCategoriesTable").innerHTML = `<table class="data-table"><thead><tr><th>Name</th><th>Icon Class</th><th>Action</th></tr></thead><tbody>
    ${adminCache.categories
      .map(
        (c) => `<tr><td>${escapeHtml(c.name)}</td><td><code>${escapeHtml(c.icon_class)}</code></td><td><button type="button" class="btn btn-secondary btn-sm del-cat-btn" data-id="${c.id}">Delete</button></td></tr>`
      )
      .join("")}
  </tbody></table>`;

  document.querySelectorAll(".del-cat-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await supabase.from("project_categories").delete().eq("id", btn.dataset.id);
      loadAllAdminData();
    });
  });

  // 8 & 9. Custom Requests & Quotation Select
  document.getElementById("adminCustomRequestsTable").innerHTML = adminCache.customRequests.length
    ? `<table class="data-table"><thead><tr><th>Request ID</th><th>Student</th><th>Project Title</th><th>Budget</th><th>Quotation</th><th>Status</th><th>Payment</th></tr></thead><tbody>
      ${adminCache.customRequests
        .map(
          (r) => `<tr><td><strong>${escapeHtml(r.request_code)}</strong></td><td>${escapeHtml(r.student_name)}<br><small>${escapeHtml(r.email)}</small></td><td>${escapeHtml(r.project_title)}</td><td>${formatINR(r.budget)}</td><td>${r.quotation ? formatINR(r.quotation) : "--"}</td><td><span class="status-badge badge-purple">${escapeHtml(r.request_status)}</span></td><td>${escapeHtml(r.payment_status)}</td></tr>`
        )
        .join("")}
      </tbody></table>`
    : `<p style="color:var(--secondary-text);">No custom project requests yet.</p>`;

  document.getElementById("quoteRequestSelect").innerHTML =
    '<option value="">-- Select Custom Request --</option>' +
    adminCache.customRequests.map((r) => `<option value="${r.id}">${escapeHtml(r.request_code)} - ${escapeHtml(r.project_title)}</option>`).join("");

  // 10. Orders
  document.getElementById("adminOrdersTable").innerHTML = adminCache.orders.length
    ? `<table class="data-table"><thead><tr><th>Order ID</th><th>Student</th><th>Project</th><th>Amount</th><th>Payment</th><th>Date</th></tr></thead><tbody>
      ${adminCache.orders
        .map(
          (o) => `<tr><td><code>${escapeHtml(o.razorpay_order_id || o.id)}</code></td><td>${escapeHtml(o.profiles?.full_name || "--")}</td><td>${escapeHtml(o.projects?.title || "--")}</td><td>${formatINR(o.amount)}</td><td>${escapeHtml(o.payment_status)}</td><td>${formatDate(o.created_at)}</td></tr>`
        )
        .join("")}
      </tbody></table>`
    : `<p style="color:var(--secondary-text);">No orders yet.</p>`;

  // 11. Payments
  document.getElementById("adminPaymentsTable").innerHTML = adminCache.payments.length
    ? `<table class="data-table"><thead><tr><th>Transaction ID</th><th>Student</th><th>Type</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead><tbody>
      ${adminCache.payments
        .map(
          (p) => `<tr><td><code>${escapeHtml(p.transaction_id)}</code></td><td>${escapeHtml(p.profiles?.full_name || "--")}</td><td>${escapeHtml(p.payment_type)}</td><td>${formatINR(p.amount)}</td><td>${escapeHtml(p.payment_status)}</td><td>${formatDate(p.created_at)}</td></tr>`
        )
        .join("")}
      </tbody></table>`
    : `<p style="color:var(--secondary-text);">No payments recorded yet.</p>`;

  // 12. Team Management
  document.getElementById("adminTeamTable").innerHTML = adminCache.team.length
    ? `<table class="data-table"><thead><tr><th>Order</th><th>Name</th><th>Designation</th><th>Skills</th><th>Action</th></tr></thead><tbody>
      ${adminCache.team
        .map(
          (t) => `<tr><td>${t.display_order}</td><td>${escapeHtml(t.name)}</td><td>${escapeHtml(t.designation)}</td><td>${escapeHtml(t.skills)}</td><td><button type="button" class="btn btn-secondary btn-sm del-team-btn" data-id="${t.id}">Remove</button></td></tr>`
        )
        .join("")}
      </tbody></table>`
    : `<p style="color:var(--secondary-text);">No team members added yet. Public page displays 5 empty placeholder cards.</p>`;

  document.querySelectorAll(".del-team-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await supabase.from("team_members").delete().eq("id", btn.dataset.id);
      loadAllAdminData();
    });
  });

  // 13. Contact Messages
  document.getElementById("adminMessagesTable").innerHTML = adminCache.messages.length
    ? `<table class="data-table"><thead><tr><th>Name</th><th>Email / Mobile</th><th>Subject</th><th>Message</th><th>Date</th></tr></thead><tbody>
      ${adminCache.messages
        .map(
          (m) => `<tr><td>${escapeHtml(m.name)}</td><td>${escapeHtml(m.email)}<br><small>${escapeHtml(m.mobile)}</small></td><td>${escapeHtml(m.subject)}</td><td>${escapeHtml(m.message)}</td><td>${formatDate(m.created_at)}</td></tr>`
        )
        .join("")}
      </tbody></table>`
    : `<p style="color:var(--secondary-text);">No contact messages yet.</p>`;

  // 14. FAQs
  document.getElementById("adminFaqsTable").innerHTML = adminCache.faqs.length
    ? `<table class="data-table"><thead><tr><th>Question</th><th>Answer</th><th>Action</th></tr></thead><tbody>
      ${adminCache.faqs
        .map(
          (f) => `<tr><td>${escapeHtml(f.question)}</td><td>${escapeHtml(f.answer)}</td><td><button type="button" class="btn btn-secondary btn-sm del-faq-btn" data-id="${f.id}">Delete</button></td></tr>`
        )
        .join("")}
      </tbody></table>`
    : `<p style="color:var(--secondary-text);">No FAQs added yet.</p>`;

  document.querySelectorAll(".del-faq-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await supabase.from("faqs").delete().eq("id", btn.dataset.id);
      loadAllAdminData();
    });
  });

  // 15. Site Content
  const contentMap = {};
  (contentRes.data || []).forEach((r) => (contentMap[r.key] = r.value));
  document.getElementById("siteHeroImageUrl").value = contentMap.hero_image_url || "";
  document.getElementById("siteOfficialEmail").value = contentMap.official_email || "";
  document.getElementById("siteWhatsapp").value = contentMap.whatsapp_number || "";
  document.getElementById("sitePhone").value = contentMap.contact_number || "";
  document.getElementById("siteInstagram").value = contentMap.instagram_url || "";
  document.getElementById("siteLinkedin").value = contentMap.linkedin_url || "";
  document.getElementById("siteYoutube").value = contentMap.youtube_url || "";

  // 16. Reports & Analytics
  document.getElementById("adminReportsSummary").innerHTML = `
    <div class="grid-3">
      <div class="card"><h4>Published Projects</h4><p style="font-size:1.8rem;font-weight:800;color:var(--primary-purple);">${adminCache.projects.filter((p) => p.is_published).length}</p></div>
      <div class="card"><h4>Paid Orders</h4><p style="font-size:1.8rem;font-weight:800;color:var(--primary-purple);">${adminCache.orders.filter((o) => o.payment_status === "paid").length}</p></div>
      <div class="card"><h4>Pending Custom Quotes</h4><p style="font-size:1.8rem;font-weight:800;color:var(--primary-purple);">${adminCache.customRequests.filter((r) => !r.quotation).length}</p></div>
    </div>
  `;
}

document.addEventListener("DOMContentLoaded", async () => {
  if (!document.getElementById("adminLoginGate")) return;

  await verifyAdminAccess();

  // Admin Login Form
  document.getElementById("adminLoginForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!window.ProjectHub.ensureSupabaseReady()) return;

    const email = document.getElementById("adminEmail").value.trim();
    const password = document.getElementById("adminPassword").value;
    const alertBox = document.getElementById("adminGateAlert");
    const submitBtn = document.getElementById("adminLoginSubmitBtn");

    if (!email || !password) {
      alertBox.className = "alert-banner alert-warning";
      alertBox.textContent = "Please enter both your admin email and password.";
      alertBox.classList.remove("hidden");
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span class="spinner" style="width:16px;height:16px;border-width:2px;"></span> Verifying Admin Access...';
    }

    try {
      const { error } = await window.ProjectHub.supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await verifyAdminAccess();
    } catch (err) {
      alertBox.className = "alert-banner alert-danger";
      alertBox.textContent = err.message || "Invalid admin credentials.";
      alertBox.classList.remove("hidden");
      window.ProjectHub.showToast(err.message || "Admin login failed.", "error");
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Sign In to Admin Dashboard';
      }
    }
  });

  document.getElementById("adminLogoutBtn")?.addEventListener("click", () => window.ProjectHubAuth.logoutUser());
  document.getElementById("adminSidebarToggle")?.addEventListener("click", () => {
    document.getElementById("adminSidebar")?.classList.toggle("open");
  });
  document.getElementById("refreshAdminBtn")?.addEventListener("click", loadAllAdminData);

  document.querySelectorAll(".admin-nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchAdminSection(btn.dataset.section));
  });
  document.querySelectorAll("[data-jump]").forEach((btn) => {
    btn.addEventListener("click", () => switchAdminSection(btn.dataset.jump));
  });

  // Add Project Form
  document.getElementById("adminAddProjectForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const supabase = window.ProjectHub.supabase;
    let imageUrl = document.getElementById("newProjImageUrl").value.trim();
    const imgFile = document.getElementById("newProjImageFile").files?.[0];
    if (imgFile) {
      const path = `covers/${Date.now()}_${imgFile.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const { error: upErr } = await supabase.storage.from("project-media").upload(path, imgFile);
      if (!upErr) {
        imageUrl = supabase.storage.from("project-media").getPublicUrl(path).data.publicUrl;
      }
    }

    let sourcePath = "";
    const srcFile = document.getElementById("newProjSourceFile").files?.[0];
    if (srcFile) {
      sourcePath = `source/${Date.now()}_${srcFile.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      await supabase.storage.from("project-resources").upload(sourcePath, srcFile);
    }

    let docPath = "";
    const docFile = document.getElementById("newProjDocFile").files?.[0];
    if (docFile) {
      docPath = `docs/${Date.now()}_${docFile.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      await supabase.storage.from("project-resources").upload(docPath, docFile);
    }

    const features = document.getElementById("newProjFeatures").value.split(",").map((s) => s.trim()).filter(Boolean);
    const screenshots = document.getElementById("newProjScreenshots").value.split(",").map((s) => s.trim()).filter(Boolean);

    const { error } = await supabase.from("projects").insert({
      title: document.getElementById("newProjTitle").value.trim(),
      category: document.getElementById("newProjCategory").value,
      technology: document.getElementById("newProjTech").value.trim(),
      price: Number(document.getElementById("newProjPrice").value),
      difficulty_level: document.getElementById("newProjDifficulty").value,
      project_type: document.getElementById("newProjType").value,
      image_url: imageUrl,
      demo_url: document.getElementById("newProjDemoUrl").value.trim(),
      demo_video_url: document.getElementById("newProjVideoUrl").value.trim(),
      description: document.getElementById("newProjDesc").value.trim(),
      full_description: document.getElementById("newProjFullDesc").value.trim(),
      problem_statement: document.getElementById("newProjProblem").value.trim(),
      objectives: document.getElementById("newProjObjectives").value.trim(),
      features,
      screenshots,
      source_code_path: sourcePath || null,
      documentation_path: docPath || null,
      is_published: document.getElementById("newProjPublished").checked
    });

    if (error) {
      window.ProjectHub.showToast(error.message, "error");
    } else {
      window.ProjectHub.showToast("Project saved to Supabase!", "success");
      e.target.reset();
      await loadAllAdminData();
      switchAdminSection("projects");
    }
  });

  // Edit Project Select & Submit
  document.getElementById("editProjSelect")?.addEventListener("change", (e) => {
    const form = document.getElementById("adminEditProjectForm");
    const proj = adminCache.projects.find((p) => p.id === e.target.value);
    if (!proj) {
      form.classList.add("hidden");
      return;
    }
    form.classList.remove("hidden");
    document.getElementById("editProjId").value = proj.id;
    document.getElementById("editProjTitle").value = proj.title;
    document.getElementById("editProjCategory").value = proj.category;
    document.getElementById("editProjTech").value = proj.technology;
    document.getElementById("editProjPrice").value = proj.price;
    document.getElementById("editProjImageUrl").value = proj.image_url || "";
    document.getElementById("editProjDemoUrl").value = proj.demo_url || "";
    document.getElementById("editProjDesc").value = proj.description;
    document.getElementById("editProjPublished").checked = Boolean(proj.is_published);
  });

  document.getElementById("adminEditProjectForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("editProjId").value;
    const { error } = await window.ProjectHub.supabase
      .from("projects")
      .update({
        title: document.getElementById("editProjTitle").value.trim(),
        category: document.getElementById("editProjCategory").value,
        technology: document.getElementById("editProjTech").value.trim(),
        price: Number(document.getElementById("editProjPrice").value),
        image_url: document.getElementById("editProjImageUrl").value.trim(),
        demo_url: document.getElementById("editProjDemoUrl").value.trim(),
        description: document.getElementById("editProjDesc").value.trim(),
        is_published: document.getElementById("editProjPublished").checked
      })
      .eq("id", id);

    if (error) window.ProjectHub.showToast(error.message, "error");
    else {
      window.ProjectHub.showToast("Project updated!", "success");
      loadAllAdminData();
    }
  });

  // Add Category
  document.getElementById("adminAddCategoryForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const { error } = await window.ProjectHub.supabase.from("project_categories").insert({
      name: document.getElementById("newCatName").value.trim(),
      icon_class: document.getElementById("newCatIcon").value.trim()
    });
    if (error) window.ProjectHub.showToast(error.message, "error");
    else {
      e.target.reset();
      loadAllAdminData();
    }
  });

  // Quotation Management
  document.getElementById("adminQuotationForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("quoteRequestSelect").value;
    if (!id) return;
    const { error } = await window.ProjectHub.supabase
      .from("custom_requests")
      .update({
        quotation: Number(document.getElementById("quoteAmountInput").value),
        request_status: document.getElementById("quoteStatusSelect").value,
        assigned_team_member: document.getElementById("quoteAssignMember").value.trim()
      })
      .eq("id", id);

    if (error) window.ProjectHub.showToast(error.message, "error");
    else {
      window.ProjectHub.showToast("Quotation & status updated!", "success");
      loadAllAdminData();
    }
  });

  // Add Team Member
  document.getElementById("adminAddTeamForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const { error } = await window.ProjectHub.supabase.from("team_members").insert({
      name: document.getElementById("teamNameInput").value.trim(),
      designation: document.getElementById("teamRoleInput").value.trim(),
      skills: document.getElementById("teamSkillsInput").value.trim(),
      photo_url: document.getElementById("teamPhotoInput").value.trim(),
      display_order: Number(document.getElementById("teamOrderInput").value) || 1
    });
    if (error) window.ProjectHub.showToast(error.message, "error");
    else {
      window.ProjectHub.showToast("Team member added!", "success");
      e.target.reset();
      loadAllAdminData();
    }
  });

  // Add FAQ
  document.getElementById("adminAddFaqForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const { error } = await window.ProjectHub.supabase.from("faqs").insert({
      question: document.getElementById("faqQuestionInput").value.trim(),
      answer: document.getElementById("faqAnswerInput").value.trim()
    });
    if (error) window.ProjectHub.showToast(error.message, "error");
    else {
      window.ProjectHub.showToast("FAQ added!", "success");
      e.target.reset();
      loadAllAdminData();
    }
  });

  // Website Content Form
  document.getElementById("adminContentForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const rows = [
      { key: "hero_image_url", value: document.getElementById("siteHeroImageUrl").value.trim() },
      { key: "official_email", value: document.getElementById("siteOfficialEmail").value.trim() },
      { key: "whatsapp_number", value: document.getElementById("siteWhatsapp").value.trim() },
      { key: "contact_number", value: document.getElementById("sitePhone").value.trim() },
      { key: "instagram_url", value: document.getElementById("siteInstagram").value.trim() },
      { key: "linkedin_url", value: document.getElementById("siteLinkedin").value.trim() },
      { key: "youtube_url", value: document.getElementById("siteYoutube").value.trim() }
    ];
    const { error } = await window.ProjectHub.supabase.from("site_content").upsert(rows, { onConflict: "key" });
    if (error) window.ProjectHub.showToast(error.message, "error");
    else window.ProjectHub.showToast("Website content saved!", "success");
  });
});
