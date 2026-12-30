/* ============================================================================
   PROJECTHUB - Explore Projects & Project Details Logic
   ============================================================================ */

const DEFAULT_CATEGORIES = [
  { name: "Android Development", icon_class: "fa-brands fa-android" },
  { name: "Web Application Development", icon_class: "fa-solid fa-globe" },
  { name: "Machine Learning", icon_class: "fa-solid fa-robot" },
  { name: "Artificial Intelligence", icon_class: "fa-solid fa-brain" },
  { name: "Data Science", icon_class: "fa-solid fa-chart-line" },
  { name: "Python Development", icon_class: "fa-brands fa-python" },
  { name: "Java Development", icon_class: "fa-brands fa-java" },
  { name: "Deep Learning", icon_class: "fa-solid fa-network-wired" },
  { name: "Cybersecurity", icon_class: "fa-solid fa-shield-halved" },
  { name: "Database Projects", icon_class: "fa-solid fa-database" },
  { name: "Cloud Computing", icon_class: "fa-solid fa-cloud" }
];

let allLoadedProjects = [];
let userWishlistIds = new Set();
let selectedCategoryFilter = "all";

function isValidUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || ""));
}

function formatProjectPrice(amount) {
  const num = Number(amount || 0);
  if (num === 0) return "Free";
  return window.ProjectHub.formatINR(num);
}

async function loadCategoriesAndProjects() {
  const { supabase } = window.ProjectHub;
  let categories = [...DEFAULT_CATEGORIES];
  let dbProjects = [];

  if (supabase) {
    const { data: catRows } = await supabase
      .from("project_categories")
      .select("*")
      .eq("is_active", true)
      .order("display_order", { ascending: true });
    if (catRows && catRows.length) categories = catRows;

    const { data: projRows } = await supabase
      .from("projects")
      .select("*")
      .eq("is_published", true)
      .order("created_at", { ascending: false });
    if (projRows) dbProjects = projRows;

    const { user } = await window.ProjectHubAuth.getCurrentSessionAndProfile();
    if (user) {
      const { data: wishRows } = await supabase.from("wishlist").select("project_id").eq("user_id", user.id);
      userWishlistIds = new Set((wishRows || []).map((w) => w.project_id));
    }
  }

  // Merge Supabase projects with local projects-data.js array (both empty initially)
  const localList = Array.isArray(window.LOCAL_PROJECTS_DATA) ? window.LOCAL_PROJECTS_DATA : [];
  allLoadedProjects = [...dbProjects, ...localList];

  return categories;
}

function renderCategoriesGrid(categories) {
  const grid = document.getElementById("categoryCardsGrid");
  const catSelect = document.getElementById("filterCategorySelect");
  if (!grid) return;

  const { escapeHtml } = window.ProjectHub;

  grid.innerHTML = categories
    .map(
      (cat) => `
      <div class="category-card animated-border-card ${selectedCategoryFilter === cat.name ? "active" : ""}" data-category="${escapeHtml(cat.name)}">
        <div class="category-icon"><i class="${escapeHtml(cat.icon_class)}"></i></div>
        <div class="category-info">
          <h4>${escapeHtml(cat.name)}</h4>
          <span>${allLoadedProjects.filter((p) => p.category === cat.name).length} Projects</span>
        </div>
      </div>
    `
    )
    .join("");

  if (catSelect) {
    catSelect.innerHTML =
      '<option value="all">All Categories</option>' +
      categories.map((c) => `<option value="${escapeHtml(c.name)}">${escapeHtml(c.name)}</option>`).join("");
    catSelect.value = selectedCategoryFilter;
  }

  grid.querySelectorAll(".category-card").forEach((card) => {
    card.addEventListener("click", () => {
      const chosen = card.dataset.category;
      selectedCategoryFilter = selectedCategoryFilter === chosen ? "all" : chosen;
      if (catSelect) catSelect.value = selectedCategoryFilter;
      grid.querySelectorAll(".category-card").forEach((c) => c.classList.toggle("active", c.dataset.category === selectedCategoryFilter));
      applyProjectFilters();
      document.getElementById("projectsContainer")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
}

function populateTechFilter(projectsList) {
  const techSelect = document.getElementById("filterTechSelect");
  if (!techSelect) return;

  const techSet = new Set();
  projectsList.forEach((p) => {
    String(p.technology || "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean)
      .forEach((t) => techSet.add(t));
  });

  techSelect.innerHTML =
    '<option value="all">All Technologies</option>' +
    Array.from(techSet)
      .sort()
      .map((t) => `<option value="${window.ProjectHub.escapeHtml(t)}">${window.ProjectHub.escapeHtml(t)}</option>`)
      .join("");
}

function renderEmptyProjectsPlaceholder(container) {
  const placeholderCards = [1, 2, 3]
    .map(
      (idx) => `
      <article class="project-card placeholder-project-card animated-placeholder-box">
        <div class="project-image-box">
          <div class="placeholder-box-content">
            <div class="placeholder-icon-ring" style="width:56px;height:56px;font-size:1.3rem;">
              <i class="fa-regular fa-image"></i>
            </div>
            <span class="empty-slot-pill">Project Slot ${idx} (Empty)</span>
          </div>
        </div>
        <div class="project-card-body">
          <div class="placeholder-shimmer-line" style="width:70%;"></div>
          <div class="placeholder-shimmer-line" style="width:95%;"></div>
          <div class="placeholder-shimmer-line" style="width:55%;margin-bottom:18px;"></div>
          <div class="project-card-footer">
            <span class="empty-slot-pill">Price: --</span>
            <span class="empty-slot-pill">Awaiting Upload</span>
          </div>
        </div>
      </article>
    `
    )
    .join("");

  const headingText =
    selectedCategoryFilter && selectedCategoryFilter !== "all"
      ? `No Projects Available in ${window.ProjectHub.escapeHtml(selectedCategoryFilter)} Yet`
      : "No Projects Available Yet";

  container.innerHTML = `
    <div class="empty-state-box">
      <div class="placeholder-icon-ring"><i class="fa-solid fa-folder-open"></i></div>
      <h3>${headingText}</h3>
      <p>
        Projects added via the Admin Dashboard or <code>js/projects-data.js</code> will appear here automatically.
        Meanwhile, you can request a custom academic project built to your requirements.
      </p>
      <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">
        ${
          selectedCategoryFilter && selectedCategoryFilter !== "all"
            ? `<button type="button" class="btn btn-secondary" id="clearCategoryEmptyBtn"><i class="fa-solid fa-grid-2"></i> Show All Categories</button>`
            : ""
        }
        <a href="custom-project.html" class="btn btn-primary"><i class="fa-solid fa-wand-magic-sparkles"></i> Request Custom Project</a>
      </div>
    </div>
    <div class="projects-grid">${placeholderCards}</div>
  `;

  document.getElementById("clearCategoryEmptyBtn")?.addEventListener("click", () => {
    document.getElementById("resetFiltersBtn")?.click();
  });
}

function renderProjectsList(list) {
  const container = document.getElementById("projectsContainer");
  if (!container) return;

  if (!list || list.length === 0) {
    renderEmptyProjectsPlaceholder(container);
    return;
  }

  const { escapeHtml, formatINR } = window.ProjectHub;

  container.innerHTML = `
    <div class="projects-grid">
      ${list
        .map((proj) => {
          const techs = String(proj.technology || "")
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean);
          const isWished = userWishlistIds.has(proj.id);

          return `
          <article class="project-card animated-border-card">
            <div class="project-image-box">
              ${
                proj.image_url
                  ? `<img src="${escapeHtml(proj.image_url)}" alt="${escapeHtml(proj.title)}" />`
                  : `<div class="placeholder-box-content"><i class="fa-regular fa-image" style="font-size:2rem;color:var(--primary-purple);"></i><span class="empty-slot-pill">Project Image Placeholder</span></div>`
              }
              <span class="project-badge-top">${escapeHtml(proj.category)}</span>
              <button type="button" class="wishlist-icon-btn ${isWished ? "active" : ""}" data-wishlist-id="${escapeHtml(proj.id)}" title="Save to Wishlist">
                <i class="fa-${isWished ? "solid" : "regular"} fa-heart"></i>
              </button>
            </div>
            <div class="project-card-body">
              <h3 class="project-card-title">${escapeHtml(proj.title)}</h3>
              <p class="project-card-desc">${escapeHtml(proj.description)}</p>
              <div class="tech-tags">
                ${techs.map((t) => `<span class="tech-tag">${escapeHtml(t)}</span>`).join("")}
              </div>
              <div class="project-card-footer">
                <div class="project-price">${formatProjectPrice(proj.price)}</div>
                <a href="project-details.html?id=${encodeURIComponent(proj.id)}" class="btn btn-primary btn-sm">
                  View Details <i class="fa-solid fa-arrow-right"></i>
                </a>
              </div>
            </div>
          </article>
        `;
        })
        .join("")}
    </div>
  `;

  container.querySelectorAll("[data-wishlist-id]").forEach((btn) => {
    btn.addEventListener("click", () => toggleWishlist(btn.dataset.wishlistId, btn));
  });
}

async function toggleWishlist(projectId, btnEl) {
  if (!window.ProjectHub.ensureSupabaseReady()) return;
  if (!isValidUuid(projectId)) {
    window.ProjectHub.showToast("Wishlist is available for published catalog projects only.", "info");
    return;
  }
  const { user } = await window.ProjectHubAuth.getCurrentSessionAndProfile();
  if (!user) {
    window.ProjectHub.showToast("Please log in to save projects to your wishlist.", "warning");
    setTimeout(() => {
      window.location.href = `login.html?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    }, 800);
    return;
  }

  const supabase = window.ProjectHub.supabase;
  if (userWishlistIds.has(projectId)) {
    const { error } = await supabase.from("wishlist").delete().eq("user_id", user.id).eq("project_id", projectId);
    if (!error) {
      userWishlistIds.delete(projectId);
      btnEl.classList.remove("active");
      btnEl.innerHTML = '<i class="fa-regular fa-heart"></i>';
      window.ProjectHub.showToast("Removed from wishlist.", "info");
    }
  } else {
    const { error } = await supabase.from("wishlist").insert({ user_id: user.id, project_id: projectId });
    if (!error) {
      userWishlistIds.add(projectId);
      btnEl.classList.add("active");
      btnEl.innerHTML = '<i class="fa-solid fa-heart"></i>';
      window.ProjectHub.showToast("Added to your wishlist!", "success");
    }
  }
}

function applyProjectFilters() {
  const search = (document.getElementById("projectSearchInput")?.value || "").trim().toLowerCase();
  const cat = document.getElementById("filterCategorySelect")?.value || "all";
  const tech = document.getElementById("filterTechSelect")?.value || "all";
  const sort = document.getElementById("sortPriceSelect")?.value || "newest";

  selectedCategoryFilter = cat;

  let filtered = allLoadedProjects.filter((proj) => {
    const matchSearch =
      !search ||
      String(proj.title || "").toLowerCase().includes(search) ||
      String(proj.description || "").toLowerCase().includes(search) ||
      String(proj.technology || "").toLowerCase().includes(search);
    const matchCat = cat === "all" || proj.category === cat;
    const matchTech =
      tech === "all" ||
      String(proj.technology || "")
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .includes(tech.toLowerCase());
    return matchSearch && matchCat && matchTech;
  });

  if (sort === "price_asc") {
    filtered.sort((a, b) => Number(a.price) - Number(b.price));
  } else if (sort === "price_desc") {
    filtered.sort((a, b) => Number(b.price) - Number(a.price));
  }

  renderProjectsList(filtered);
}

async function initExploreProjectsPage() {
  const container = document.getElementById("projectsContainer");
  if (!container) return;

  const urlParams = new URLSearchParams(window.location.search);
  const initialCat = urlParams.get("category");
  if (initialCat) {
    selectedCategoryFilter = initialCat;
  }

  const categories = await loadCategoriesAndProjects();
  renderCategoriesGrid(categories);
  populateTechFilter(allLoadedProjects);
  applyProjectFilters();

  document.getElementById("projectSearchInput")?.addEventListener("input", applyProjectFilters);
  document.getElementById("filterCategorySelect")?.addEventListener("change", (e) => {
    selectedCategoryFilter = e.target.value;
    renderCategoriesGrid(categories);
    applyProjectFilters();
  });
  document.getElementById("filterTechSelect")?.addEventListener("change", applyProjectFilters);
  document.getElementById("sortPriceSelect")?.addEventListener("change", applyProjectFilters);
  document.getElementById("resetFiltersBtn")?.addEventListener("click", () => {
    document.getElementById("projectSearchInput").value = "";
    document.getElementById("filterCategorySelect").value = "all";
    document.getElementById("filterTechSelect").value = "all";
    document.getElementById("sortPriceSelect").value = "newest";
    selectedCategoryFilter = "all";
    renderCategoriesGrid(categories);
    applyProjectFilters();
  });
}

async function initProjectDetailsPage() {
  const root = document.getElementById("projectDetailsRoot");
  if (!root) return;

  const params = new URLSearchParams(window.location.search);
  const projectId = params.get("id");
  const { supabase, escapeHtml, formatINR } = window.ProjectHub;

  let project = null;
  let isPurchased = false;

  if (projectId && supabase && isValidUuid(projectId)) {
    const { data } = await supabase
      .from("projects")
      .select("*")
      .eq("id", projectId)
      .eq("is_published", true)
      .maybeSingle();
    project = data;

    const { user } = await window.ProjectHubAuth.getCurrentSessionAndProfile();
    if (user && project) {
      const { data: orderRow } = await supabase
        .from("orders")
        .select("id")
        .eq("user_id", user.id)
        .eq("project_id", project.id)
        .eq("payment_status", "paid")
        .limit(1)
        .maybeSingle();
      isPurchased = Boolean(orderRow);
    }
  }

  if (!project && projectId && Array.isArray(window.LOCAL_PROJECTS_DATA)) {
    project = window.LOCAL_PROJECTS_DATA.find((p) => String(p.id) === String(projectId)) || null;
  }

  if (!project) {
    root.innerHTML = `
      <div class="empty-state-box">
        <div class="placeholder-icon-ring"><i class="fa-solid fa-magnifying-glass"></i></div>
        <h3>No Project Selected or Found</h3>
        <p>Explore published projects from the marketplace or return to Explore Projects.</p>
        <a href="explore-projects.html" class="btn btn-primary">Explore Projects</a>
      </div>
    `;
    return;
  }

  const features = Array.isArray(project.features) ? project.features : [];
  const screenshots = Array.isArray(project.screenshots) ? project.screenshots : [];
  const techs = String(project.technology || "").split(",").map((t) => t.trim()).filter(Boolean);

  root.innerHTML = `
    <div class="details-layout">
      <div>
        <div class="details-media-box ${project.image_url ? "has-image" : "animated-placeholder-box"}">
          ${
            project.image_url
              ? `<img src="${escapeHtml(project.image_url)}" alt="${escapeHtml(project.title)}" />`
              : `<div class="placeholder-box-content"><div class="placeholder-icon-ring"><i class="fa-regular fa-image"></i></div><span class="placeholder-label">Project Image Placeholder</span></div>`
          }
        </div>

        <div class="details-card">
          <span class="status-badge badge-purple" style="margin-bottom:10px;">${escapeHtml(project.category)}</span>
          <h1 style="font-size:2rem;margin-bottom:12px;">${escapeHtml(project.title)}</h1>
          <p style="color:var(--secondary-text);">${escapeHtml(project.full_description || project.description)}</p>
        </div>

        <div class="details-card">
          <h3 style="margin-bottom:10px;">Introduction &amp; Problem Statement</h3>
          <p style="color:var(--secondary-text);margin-bottom:14px;">${escapeHtml(project.introduction || project.description)}</p>
          ${project.problem_statement ? `<p style="color:var(--secondary-text);"><strong>Problem Statement:</strong> ${escapeHtml(project.problem_statement)}</p>` : ""}
        </div>

        <div class="details-card">
          <h3 style="margin-bottom:12px;">Objectives &amp; Key Features</h3>
          ${project.objectives ? `<p style="color:var(--secondary-text);margin-bottom:14px;">${escapeHtml(project.objectives)}</p>` : ""}
          ${
            features.length
              ? `<ul style="display:flex;flex-direction:column;gap:8px;color:var(--secondary-text);">
                  ${features.map((f) => `<li><i class="fa-solid fa-circle-check" style="color:var(--primary-purple);margin-right:8px;"></i>${escapeHtml(f)}</li>`).join("")}
                </ul>`
              : `<p style="color:var(--secondary-text);">Detailed module list included with project documentation.</p>`
          }
        </div>

        <div class="details-card">
          <h3 style="margin-bottom:12px;">Technology Stack</h3>
          <div class="tech-tags">
            ${techs.map((t) => `<span class="tech-tag">${escapeHtml(t)}</span>`).join("")}
          </div>
        </div>

        <div class="details-card">
          <h3 style="margin-bottom:14px;">Project Screenshots</h3>
          <div class="screenshots-grid">
            ${
              screenshots.length
                ? screenshots.map((url) => `<div class="screenshot-placeholder"><img src="${escapeHtml(url)}" alt="Project Screenshot" /></div>`).join("")
                : [1, 2, 3].map((i) => `<div class="screenshot-placeholder"><i class="fa-regular fa-images" style="font-size:1.3rem;margin-bottom:6px;"></i><span>Screenshot ${i}</span></div>`).join("")
            }
          </div>
        </div>

        <div class="details-card">
          <h3 style="margin-bottom:12px;">Protected Project Resources</h3>
          ${
            isPurchased
              ? `
                <div class="alert-banner alert-success"><i class="fa-solid fa-unlock"></i><span>Verified purchase! Download your private files via secure signed URLs below.</span></div>
                <div style="display:flex;flex-wrap:wrap;gap:12px;">
                  <button type="button" class="btn btn-primary btn-sm download-resource-btn" data-type="source_code"><i class="fa-solid fa-file-zipper"></i> Download Source Code</button>
                  <button type="button" class="btn btn-secondary btn-sm download-resource-btn" data-type="documentation"><i class="fa-solid fa-file-pdf"></i> Download Documentation</button>
                  <button type="button" class="btn btn-secondary btn-sm download-resource-btn" data-type="installation_guide"><i class="fa-solid fa-book"></i> Installation Guide</button>
                </div>
              `
              : `
                <div class="locked-resource-box">
                  <div>
                    <strong><i class="fa-solid fa-lock" style="color:var(--primary-purple);margin-right:8px;"></i>Source Code, Documentation &amp; Database Files Locked</strong>
                    <p style="font-size:0.86rem;color:var(--secondary-text);margin-top:4px;">Public overview and live demo are open. Complete purchase to unlock private downloads.</p>
                  </div>
                </div>
              `
          }
        </div>
      </div>

      <aside class="details-sidebar-card">
        <div class="section-badge">${escapeHtml(project.project_type || "Academic Project")}</div>
        <div style="font-size:2.1rem;font-weight:800;color:var(--primary-purple);margin-bottom:16px;">${formatProjectPrice(project.price)}</div>
        <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:20px;font-size:0.9rem;color:var(--secondary-text);">
          <div><i class="fa-solid fa-signal" style="color:var(--primary-purple);width:22px;"></i>Level: <strong>${escapeHtml(project.difficulty_level || "Intermediate")}</strong></div>
          <div><i class="fa-solid fa-code" style="color:var(--primary-purple);width:22px;"></i>Stack: <strong>${escapeHtml(project.technology)}</strong></div>
        </div>

        <div style="display:flex;flex-direction:column;gap:12px;">
          ${
            project.demo_url
              ? `<a href="${escapeHtml(project.demo_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-block"><i class="fa-solid fa-display"></i> Try Live Demo</a>`
              : `<button type="button" class="btn btn-secondary btn-block" onclick="window.ProjectHub.showToast('Live demo link will be updated shortly.', 'info')"><i class="fa-solid fa-display"></i> Try Live Demo</button>`
          }
          ${
            project.demo_video_url
              ? `<a href="${escapeHtml(project.demo_video_url)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-block"><i class="fa-solid fa-circle-play"></i> Watch Demo Video</a>`
              : ""
          }
          ${
            isPurchased
              ? `<a href="my-projects.html" class="btn btn-primary btn-block"><i class="fa-solid fa-check"></i> Purchased (View in My Projects)</a>`
              : Number(project.price || 0) <= 0
              ? `<button type="button" id="freeProjectBtn" class="btn btn-primary btn-block"><i class="fa-solid fa-rocket"></i> Free Showcase Project</button>`
              : `<button type="button" id="purchaseProjectBtn" class="btn btn-primary btn-block"><i class="fa-solid fa-cart-shopping"></i> Purchase Project</button>`
          }
        </div>
      </aside>
    </div>
  `;

  document.getElementById("purchaseProjectBtn")?.addEventListener("click", () => {
    if (!isValidUuid(project.id)) {
      window.ProjectHub.showToast("This showcase project is not yet linked to checkout.", "info");
      return;
    }
    window.ProjectHubPayment.initiateReadyMadePayment(project);
  });

  document.getElementById("freeProjectBtn")?.addEventListener("click", () => {
    if (project.demo_url) {
      window.open(project.demo_url, "_blank", "noopener,noreferrer");
    } else {
      window.ProjectHub.showToast("This free project showcase has no downloadable archive yet.", "info");
    }
  });

  root.querySelectorAll(".download-resource-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      window.ProjectHubPayment.downloadProtectedResource({
        projectId: project.id,
        resourceType: btn.dataset.type
      });
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initExploreProjectsPage();
  initProjectDetailsPage();
});
