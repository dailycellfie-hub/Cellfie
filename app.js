/*
  CELLFIE FRONT END
  Student accounts + separate admin dashboard.
  AI tutor removed. Students receive manual responses.
  Weekly biology challenges, challenge history, leaderboard,
  birthday rewards, and student message inbox.
*/

document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  // ==================================================
  // 1. CONFIGURATION
  // ==================================================

  const SUPABASE_URL = "https://dsiqvnxktwjvjedrcovn.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_5PICLM9ltxkXXBjCAsDcRw_cvrcmZQ6";
  const ADMIN_PAGE = "admin.html";

  const $ = (id) => document.getElementById(id);

  let db = null;
  let currentUser = null;
  let currentProfile = null;
  let isAdmin = false;
  let resourcesCache = [];
  let savedResourceIds = new Set();

  let sessionRefreshPromise = null;
  let authInitialized = false;
  let authChangeTimer = null;

  let activeChallenge = null;
  let activeChallengeQuestions = [];
  let challengeSubmitting = false;

  let birthdayPrizes = [];
  let birthdayRewards = [];
  let birthdaySpinInProgress = false;

  if (window.supabase) {
    try {
      db = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_ANON_KEY
      );
    } catch (error) {
      console.error("Supabase initialization failed:", error);
    }
  }

  // ==================================================
  // 2. GENERAL HELPERS
  // ==================================================

  function setMessage(id, message, isError = false) {
    const element = $(id);
    if (!element) return;

    element.textContent = message;
    element.classList.toggle("error-message", isError);
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[character]);
  }

  function slugify(value) {
    return String(value ?? "")
      .toLowerCase()
      .trim()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  }

  function showError(error, context) {
    console.error(context, error);
  }

  function requireLogin(messageId, actionName) {
   // Load published study resources for visitors, including logged-out students.
loadResources();
    if (!db) {
      setMessage(messageId, "Supabase is not connected.", true);
      return false;
    }

    if (!currentUser) {
      setMessage(
        messageId,
        "Please log in before using " + actionName + ".",
        true
      );
      return false;
    }

    return true;
  }

  function formatDate(value) {
    if (!value) return "Date unavailable";

    if (
      typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      const [year, month, day] = value.split("-").map(Number);
      const date = new Date(year, month - 1, day);

      return date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric"
      });
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return String(value);

    return date.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric"
    });
  }

  function formatTime(value) {
    if (!value) return "Time unavailable";

    const parts = String(value).split(":");

    if (parts.length < 2) return String(value);

    const date = new Date();
    date.setHours(Number(parts[0]), Number(parts[1]), 0, 0);

    return date.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit"
    });
  }

  function timeToMinutes(value) {
    const parts = String(value || "").split(":");

    if (parts.length < 2) return null;

    const hours = Number(parts[0]);
    const minutes = Number(parts[1]);

    if (
      !Number.isInteger(hours) ||
      !Number.isInteger(minutes) ||
      hours < 0 ||
      hours > 23 ||
      minutes < 0 ||
      minutes > 59
    ) {
      return null;
    }

    return hours * 60 + minutes;
  }

  function minutesToTime(totalMinutes) {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    return (
      String(hours).padStart(2, "0") +
      ":" +
      String(minutes).padStart(2, "0")
    );
  }

  function setButtonLoading(button, loading, loadingText = "Please wait...") {
    if (!button) return;

    if (loading) {
      if (!button.dataset.originalText) {
        button.dataset.originalText = button.textContent;
      }

      button.textContent = loadingText;
      button.disabled = true;
    } else {
      button.textContent =
        button.dataset.originalText || button.textContent;

      button.disabled = false;
      delete button.dataset.originalText;
    }
  }

  function getResourceTitle(card) {
    return card.querySelector("h3")?.textContent?.trim() || "";
  }

  function getLocalDateString() {
    const now = new Date();

    const localDate = new Date(
      now.getTime() - now.getTimezoneOffset() * 60000
    );

    return localDate.toISOString().slice(0, 10);
  }

  function getNewYorkDateParts() {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      year: "numeric",
      month: "numeric",
      day: "numeric"
    }).formatToParts(new Date());

    const result = {};

    parts.forEach(part => {
      if (part.type !== "literal") {
        result[part.type] = Number(part.value);
      }
    });

    return result;
  }

  function getNewYorkYear() {
    return getNewYorkDateParts().year;
  }

  function validBirthday(month, day) {
    if (
      !Number.isInteger(month) ||
      !Number.isInteger(day) ||
      month < 1 ||
      month > 12 ||
      day < 1
    ) {
      return false;
    }

    const daysInMonth = [
      31, 29, 31, 30, 31, 30,
      31, 31, 30, 31, 30, 31
    ];

    return day <= daysInMonth[month - 1];
  }

  // ==================================================
  // 3. ACCOUNT DISPLAY
  // ==================================================

  function getStudentDisplayName(profile = currentProfile) {
    const profileName = String(
      profile?.display_name || ""
    ).trim();

    const metadataName = String(
      currentUser?.user_metadata?.display_name || ""
    ).trim();

    // Use Auth metadata when the profile still has a placeholder.
    if (
      !profileName ||
      profileName.toLowerCase() === "student"
    ) {
      return metadataName || profileName || "student";
    }

    return profileName;
  }

  function updateAccountLink(displayName) {
    const accountLink = document.querySelector(".nav-account");

    if (!accountLink) return;

    accountLink.textContent =
      displayName && currentUser
        ? `Hi, ${displayName}`
        : "My account";

    accountLink.href = "#accounts";
  }

  function showLoggedOut() {
    currentUser = null;
    currentProfile = null;
    isAdmin = false;

    if ($("signupSection")) $("signupSection").hidden = false;
    if ($("loginSection")) $("loginSection").hidden = false;
    if ($("studentDashboard")) $("studentDashboard").hidden = true;
    if ($("adminPanel")) $("adminPanel").hidden = true;

    savedResourceIds.clear();

    updateAccountLink(null);
    updateSaveButtons();

    showChallengeUnavailable();
    showChallengeHistoryUnavailable();
    showBirthdayUnavailable();
    showLeaderboardUnavailable("Log in to view the leaderboard.");

    resetBookingTimeOptions("Log in and choose a date first.");
  }

  function showDashboard(profile) {
    if ($("signupSection")) $("signupSection").hidden = true;
    if ($("loginSection")) $("loginSection").hidden = true;
    if ($("studentDashboard")) $("studentDashboard").hidden = false;

    const displayName = getStudentDisplayName(profile);

    if ($("welcomeName")) {
      $("welcomeName").textContent = displayName;
    }

    if ($("editProfileName")) {
      $("editProfileName").value = displayName;
    }

    if ($("profileEmail")) {
      $("profileEmail").textContent = currentUser?.email || "";
    }

    updateAccountLink(displayName);

    if ($("adminPanel")) {
      $("adminPanel").hidden = true;
    }

    loadSavedResources();
    loadDashboardActivity();
    loadBadgeCollection();
    loadWeeklyChallenge();
    loadChallengeHistory();
    loadBirthdayRewards();
  }

  // ==================================================
  // 4. FOOTER YEAR
  // ==================================================

  if ($("currentYear")) {
    $("currentYear").textContent = new Date().getFullYear();
  }

  // ==================================================
  // 5. MOBILE NAVIGATION
  // ==================================================

  $("menuToggle")?.addEventListener("click", () => {
    const navigation = $("mainNav");
    if (!navigation) return;

    const isOpen = navigation.classList.toggle("open");

    $("menuToggle").setAttribute(
      "aria-expanded",
      String(isOpen)
    );
  });

  document.querySelectorAll("#mainNav a").forEach(link => {
    link.addEventListener("click", () => {
      $("mainNav")?.classList.remove("open");
      $("menuToggle")?.setAttribute("aria-expanded", "false");
    });
  });

  // ==================================================
  // 6. RESOURCE SEARCH AND FILTERING
  // ==================================================

  function filterResources() {
    const searchTerm =
      ($("resourceSearch")?.value || "").trim().toLowerCase();

    const selectedCategory =
      $("categoryFilter")?.value || "all";

    document.querySelectorAll(".resource-card").forEach(card => {
      const matchesText =
        card.textContent.toLowerCase().includes(searchTerm);

      const matchesCategory =
        selectedCategory === "all" ||
        card.dataset.category === selectedCategory;

      card.hidden = !(matchesText && matchesCategory);
    });
  }

  $("resourceSearch")?.addEventListener("input", filterResources);
  $("categoryFilter")?.addEventListener("change", filterResources);

  // ==================================================
  // 7. LOAD PUBLISHED RESOURCES
  // ==================================================

  async function loadResources() {
    if (!db) return;

    const { data, error } = await db
      .from("resources")
      .select("id,title,description,category,document_url")
      .eq("is_published", true)
      .order("created_at", { ascending: true });

    if (error) {
      showError(error, "Resource loading error");
      return;
    }

    resourcesCache = data || [];

    document.querySelectorAll(".resource-card").forEach(card => {
      const title = getResourceTitle(card);

      const resource = resourcesCache.find(
        item => slugify(item.title) === slugify(title)
      );

      if (!resource) return;

      card.dataset.databaseResourceId = resource.id;

      const description = card.querySelector(".resource-description");

      if (description && resource.description) {
        description.textContent = resource.description;
      }

      const link = card.querySelector(".resource-link");

      if (link && resource.document_url) {
        link.href = resource.document_url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      }

      const saveButton = card.querySelector(".save-resource-button");

      if (saveButton) {
        saveButton.dataset.resourceId = resource.id;
        saveButton.disabled = false;
      }
    });

    updateSaveButtons();
  }

  // ==================================================
  // 8. RESOURCE LINK VALIDATION
  // ==================================================

  document.querySelectorAll(".resource-link").forEach(link => {
    link.addEventListener("click", event => {
      const url = link.getAttribute("href");

      if (!url || url === "#") {
        event.preventDefault();
        alert("This study resource does not have a document link yet.");
      }
    });
  });

  // ==================================================
  // 9. DASHBOARD TABS
  // ==================================================

  const dashboardPanels = {
    overview: $("overviewPanel"),
    saved: $("savedPanel"),
    activity: $("activityPanel"),
    profile: $("profilePanel")
  };

  function switchDashboardTab(target) {
    const selectedPanel = dashboardPanels[target];

    if (!selectedPanel) {
      console.error("Dashboard panel not found:", target);
      return;
    }

    document.querySelectorAll(".dashboard-tab").forEach(tab => {
      const active = tab.dataset.tab === target;

      tab.classList.toggle("active", active);
      tab.setAttribute("aria-selected", String(active));
    });

    Object.entries(dashboardPanels).forEach(([name, panel]) => {
      if (!panel) return;

      const active = name === target;

      panel.hidden = !active;
      panel.style.display = active ? "block" : "none";
      panel.classList.toggle("active", active);
    });

    if (target === "saved") loadSavedResources();
    if (target === "activity") loadDashboardActivity();

    if (target === "overview") {
      loadBadgeCollection();
      loadBookingHistory();
    }
  }

  document.addEventListener("click", event => {
    const tab = event.target.closest(".dashboard-tab");

    if (!tab) return;

    event.preventDefault();
    switchDashboardTab(tab.dataset.tab);
  });

  Object.entries(dashboardPanels).forEach(([name, panel]) => {
    if (!panel) return;

    panel.hidden = name !== "overview";
    panel.style.display = name === "overview" ? "block" : "none";
  });

  // ==================================================
  // 10. ADMIN VERIFICATION
  // ==================================================

  async function checkAdminStatus() {
    if (!db || !currentUser) {
      isAdmin = false;
      return false;
    }

    try {
      const { data, error } = await db.rpc("is_cellfie_admin");

      if (error) throw error;

      isAdmin = data === true;

      console.log("Cellfie admin status:", isAdmin);

      return isAdmin;

    } catch (error) {
      console.error("Admin verification failed:", error);
      isAdmin = false;
      return false;
    }
  }

  // ==================================================
  // 11. SESSION INITIALIZATION AND PROFILE SYNC
  // ==================================================

  async function syncBirthdayFromMetadata(profile) {
    if (!currentUser || !db) return profile;

    const metadata = currentUser.user_metadata || {};

    const metadataName = String(
      metadata.display_name || ""
    ).trim();

    const metadataMonth = Number(metadata.birthday_month);
    const metadataDay = Number(metadata.birthday_day);

    const hasMetadataBirthday = validBirthday(
      metadataMonth,
      metadataDay
    );

    const existingName = String(
      profile?.display_name || ""
    ).trim();

    const nameNeedsUpdating =
      !existingName ||
      existingName.toLowerCase() === "student";

    const birthdayNeedsUpdating =
      hasMetadataBirthday &&
      (!profile?.birthday_month || !profile?.birthday_day);

    const profileNeedsCreating = !profile;

    if (
      !profileNeedsCreating &&
      !nameNeedsUpdating &&
      !birthdayNeedsUpdating
    ) {
      return profile;
    }

    const updates = {
      id: currentUser.id
    };

    if (nameNeedsUpdating && metadataName) {
      updates.display_name = metadataName;
    }

    if (birthdayNeedsUpdating) {
      updates.birthday_month = metadataMonth;
      updates.birthday_day = metadataDay;
    }

    try {
      let result;

      if (profileNeedsCreating) {
        result = await db
          .from("profiles")
          .insert({
            ...updates,
            display_name: metadataName || "Student"
          })
          .select("id,display_name,created_at,birthday_month,birthday_day")
          .single();
      } else {
        const changes = { ...updates };
        delete changes.id;

        if (Object.keys(changes).length === 0) {
          return profile;
        }

        result = await db
          .from("profiles")
          .update(changes)
          .eq("id", currentUser.id)
          .select("id,display_name,created_at,birthday_month,birthday_day")
          .maybeSingle();
      }

      if (result.error) throw result.error;

      return result.data || profile;

    } catch (error) {
      console.error("Profile synchronization error:", error);
      return profile;
    }
  }

  function refreshSession() {
    if (!db) return Promise.resolve();

    if (sessionRefreshPromise) {
      return sessionRefreshPromise;
    }

    sessionRefreshPromise = (async () => {
      try {
        const { data, error } = await db.auth.getSession();

        if (error) throw error;

        currentUser = data?.session?.user || null;

        if (!currentUser) {
          showLoggedOut();
          return;
        }

        const administrator = await checkAdminStatus();

        if (administrator) {
          window.location.replace(ADMIN_PAGE);
          return;
        }

        const { data: profile, error: profileError } = await db
          .from("profiles")
          .select("id,display_name,created_at,birthday_month,birthday_day")
          .eq("id", currentUser.id)
          .maybeSingle();

        if (profileError) {
          console.error("Profile loading error:", profileError);
          currentProfile = null;
        } else {
          currentProfile = await syncBirthdayFromMetadata(profile || null);
        }

        showDashboard(currentProfile);

        await loadResources();

      } catch (error) {
        showError(error, "Session refresh error");
        showLoggedOut();
      }
    })();

    return sessionRefreshPromise.finally(() => {
      sessionRefreshPromise = null;
    });
  }

  // ==================================================
  // 12. SIGN UP
  // ==================================================

  $("signupForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    if (!db) {
      return setMessage("signupMessage", "Supabase is not connected.", true);
    }

    const button = $("signupForm").querySelector('button[type="submit"]');

    const displayName = $("signupName")?.value.trim() || "";
    const email = $("signupEmail")?.value.trim() || "";
    const password = $("signupPassword")?.value || "";
    const birthdayValue = $("signupBirthday")?.value || "";

    if (displayName.length < 2) {
      return setMessage(
        "signupMessage",
        "Your display name must contain at least two characters.",
        true
      );
    }

    if (password.length < 8) {
      return setMessage(
        "signupMessage",
        "Your password must contain at least eight characters.",
        true
      );
    }

    let birthdayMetadata = {};

    if (birthdayValue) {
      const parts = birthdayValue.split("-").map(Number);

      const month = parts[1];
      const day = parts[2];

      if (!validBirthday(month, day)) {
        return setMessage(
          "signupMessage",
          "Enter a valid birthday.",
          true
        );
      }

      birthdayMetadata = {
        birthday_month: month,
        birthday_day: day
      };
    }

    setButtonLoading(button, true, "Creating account...");

    try {
      const { data, error } = await db.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: "https://dailycellfie-hub.github.io/Cellfie/",
          data: {
            display_name: displayName,
            ...birthdayMetadata
          }
        }
      });

      if (error) throw error;

      if (data.session) {
        setMessage("signupMessage", "Your account has been created.");
        await refreshSession();
      } else {
        setMessage(
          "signupMessage",
          "Account created. Check your email to confirm your account before logging in."
        );
      }

    } catch (error) {
      setMessage(
        "signupMessage",
        error.message || "Account creation failed.",
        true
      );

    } finally {
      setButtonLoading(button, false);
    }
  });

  // ==================================================
  // 13. LOGIN
  // ==================================================

  $("loginForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    if (!db) {
      return setMessage("loginMessage", "Supabase is not connected.", true);
    }

    const button = $("loginForm").querySelector('button[type="submit"]');

    setButtonLoading(button, true, "Logging in...");

    try {
      const { error } = await db.auth.signInWithPassword({
        email: $("loginEmail")?.value.trim() || "",
        password: $("loginPassword")?.value || ""
      });

      if (error) throw error;

      await refreshSession();

      setMessage("loginMessage", "Login successful.");

    } catch (error) {
      console.error("Login error:", error);

      setMessage(
        "loginMessage",
        error.message || "Login failed.",
        true
      );

    } finally {
      setButtonLoading(button, false);
    }
  });

  // ==================================================
  // 14. PASSWORD RESET
  // ==================================================

  $("showReset")?.addEventListener("click", () => {
    const panel = $("resetPasswordPanel");

    if (panel) panel.hidden = !panel.hidden;
  });

  $("sendResetButton")?.addEventListener("click", async () => {
    if (!db) {
      return setMessage("resetMessage", "Supabase is not connected.", true);
    }

    const email = $("resetEmail")?.value.trim() || "";

    if (!email) {
      return setMessage("resetMessage", "Enter your account email.", true);
    }

    try {
      const { error } = await db.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + window.location.pathname
      });

      if (error) throw error;

      setMessage(
        "resetMessage",
        "If that email belongs to an account, a password reset link has been sent."
      );

    } catch (error) {
      setMessage(
        "resetMessage",
        error.message || "Could not send reset email.",
        true
      );
    }
  });

  // ==================================================
  // 15. LOGOUT
  // ==================================================

  $("logoutButton")?.addEventListener("click", async () => {
    if (!db) return;

    try {
      const { error } = await db.auth.signOut();

      if (error) throw error;

      showLoggedOut();

    } catch (error) {
      alert(error.message || "Could not log out.");
    }
  });

  // ==================================================
  // 16. PROFILE UPDATE
  // ==================================================

  $("profileForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    if (!requireLogin("profileMessage", "profile editing")) return;

    const display_name = $("editProfileName")?.value.trim() || "";

    if (display_name.length < 2) {
      return setMessage(
        "profileMessage",
        "Your display name must contain at least two characters.",
        true
      );
    }

    const button = $("profileForm").querySelector('button[type="submit"]');

    setButtonLoading(button, true, "Saving...");

    try {
      const { error } = await db
        .from("profiles")
        .update({ display_name })
        .eq("id", currentUser.id);

      if (error) throw error;

      const { error: metadataError } = await db.auth.updateUser({
        data: {
          display_name
        }
      });

      if (metadataError) {
        console.error(
          "Display name metadata synchronization warning:",
          metadataError
        );
      }

      currentProfile = { ...currentProfile, display_name };

      if ($("welcomeName")) {
        $("welcomeName").textContent = display_name;
      }

      updateAccountLink(display_name);

      setMessage("profileMessage", "Your profile has been updated.");

    } catch (error) {
      setMessage(
        "profileMessage",
        error.message || "Could not update profile.",
        true
      );

    } finally {
      setButtonLoading(button, false);
    }
  });

  // ==================================================
  // 17. SAVED RESOURCES
  // ==================================================

  async function loadSavedResources() {
    if (!db || !currentUser) return;

    try {
      const { data, error } = await db
        .from("saved_resources")
        .select("id,resource_id")
        .eq("student_id", currentUser.id);

      if (error) throw error;

      savedResourceIds = new Set(
        (data || []).map(row => row.resource_id)
      );

      if ($("savedNotesCount")) {
        $("savedNotesCount").textContent = savedResourceIds.size;
      }

      renderSavedResources(data || []);
      updateSaveButtons();

    } catch (error) {
      showError(error, "Saved resource loading error");

      if ($("savedResourcesList")) {
        $("savedResourcesList").textContent =
          "Could not load saved resources.";
      }
    }
  }

  function renderSavedResources(rows) {
    const container = $("savedResourcesList");

    if (!container) return;

    if (!rows.length) {
      container.textContent = "No saved resources yet.";
      return;
    }

    container.innerHTML = rows.map(row => {
      const resource = resourcesCache.find(
        item => item.id === row.resource_id
      );

      return `
        <div class="saved-item">
          <span>${escapeHtml(resource?.title || "Saved study resource")}</span>
          <button class="text-button unsave-resource"
            type="button"
            data-resource-id="${escapeHtml(row.resource_id)}">
            Remove
          </button>
        </div>
      `;
    }).join("");
  }

  function updateSaveButtons() {
    document.querySelectorAll(".save-resource-button").forEach(button => {
      const resourceId = button.dataset.resourceId;

      if (!resourceId || resourceId.startsWith("YOUR_")) {
        button.disabled = true;
        button.textContent = "Unavailable";
        return;
      }

      const isSaved = savedResourceIds.has(resourceId);

      button.disabled = !currentUser || !db;
      button.textContent = isSaved ? "♥ Saved" : "♡ Save resource";
    });
  }

  async function toggleSavedResource(resourceId) {
    if (!requireLogin("questionMessage", "saved resources")) return;

    if (!resourceId) {
      alert("This resource is not connected to the resources database yet.");
      return;
    }

    try {
      if (savedResourceIds.has(resourceId)) {
        const { error } = await db
          .from("saved_resources")
          .delete()
          .eq("student_id", currentUser.id)
          .eq("resource_id", resourceId);

        if (error) throw error;

      } else {
        const { error } = await db
          .from("saved_resources")
          .insert({
            student_id: currentUser.id,
            resource_id: resourceId
          });

        if (error) throw error;
      }

      await loadSavedResources();

    } catch (error) {
      alert(error.message || "Could not update saved resources.");
    }
  }

  document.addEventListener("click", event => {
    const saveButton = event.target.closest(".save-resource-button");

    if (saveButton) {
      toggleSavedResource(saveButton.dataset.resourceId);
      return;
    }

    const removeButton = event.target.closest(".unsave-resource");

    if (removeButton) {
      toggleSavedResource(removeButton.dataset.resourceId);
    }
  });

  // ==================================================
  // 18. STUDENT QUESTIONS
  // ==================================================

  $("questionForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    if (!requireLogin("questionMessage", "private questions")) return;

    const topic = $("questionTopic")?.value.trim() || "";
    const question = $("studentQuestion")?.value.trim() || "";

    if (!topic || !question) {
      return setMessage(
        "questionMessage",
        "Complete both fields before submitting.",
        true
      );
    }

    const button = $("questionForm").querySelector('button[type="submit"]');

    setButtonLoading(button, true, "Submitting...");

    try {
      const { error } = await db
        .from("questions")
        .insert({
          student_id: currentUser.id,
          topic,
          question
        });

      if (error) throw error;

      $("questionForm").reset();

      setMessage(
        "questionMessage",
        "Your question has been submitted privately."
      );

      await loadDashboardActivity();

    } catch (error) {
      setMessage(
        "questionMessage",
        error.message || "Could not submit question.",
        true
      );

    } finally {
      setButtonLoading(button, false);
    }
  });

  async function loadQuestionHistory() {
    if (!db || !currentUser) return;

    const container = $("questionHistory");

    if (!container) return;

    const { data, error } = await db
      .from("questions")
      .select(`
        id,
        topic,
        question,
        status,
        created_at,
        answers (
          answer,
          created_at
        )
      `)
      .eq("student_id", currentUser.id)
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) {
      showError(error, "Question history error");
      container.textContent = "Could not load your question history.";
      return;
    }

    if (!data?.length) {
      container.innerHTML =
        "<h4>Your questions</h4><p>You have not submitted any questions yet.</p>";
      return;
    }

    container.innerHTML = `
      <h4>Your questions</h4>
      ${data.map(item => `
        <article class="challenge-explanation">
          <strong>${escapeHtml(item.topic)}</strong>
          <p>${escapeHtml(item.question)}</p>
          <p class="small-note">
            Status: ${escapeHtml(item.status || "pending")}
            · ${escapeHtml(formatDate(item.created_at))}
          </p>
          ${(item.answers || []).map(answer => `
            <div class="notice">
              <strong>Response</strong>
              <p>${escapeHtml(answer.answer)}</p>
              <small>${escapeHtml(formatDate(answer.created_at))}</small>
            </div>
          `).join("")}
        </article>
      `).join("")}
    `;
  }

  // ==================================================
  // 19. BOOKINGS AND STUDENT ACTIVITY
  // ==================================================

  function getBookingStatus(status) {
    const normalized = String(status || "pending").toLowerCase();

    const statuses = {
      pending: {
        label: "Pending review",
        message: "Your request is waiting for the admin to review it.",
        color: "#9a6700",
        background: "#fff4cc"
      },
      approved: {
        label: "Approved · Awaiting payment",
        message: "Your tutoring session has been approved. Please complete the Zelle payment instructions below.",
        color: "#9a6700",
        background: "#fff4cc"
      },
      confirmed: {
        label: "Approved · Awaiting payment",
        message: "Your tutoring session has been approved. Please complete the Zelle payment instructions below.",
        color: "#9a6700",
        background: "#fff4cc"
      },
      paid: {
        label: "Paid",
        message: "Your payment has been received and verified. Your tutoring booking is paid.",
        color: "#18733b",
        background: "#e3f5e9"
      },
      declined: {
        label: "Declined",
        message: "Your request was declined. You can submit another request for a different time.",
        color: "#b42318",
        background: "#fde8e7"
      },
      cancelled: {
        label: "Cancelled",
        message: "This booking has been cancelled.",
        color: "#666666",
        background: "#eeeeee"
      }
    };

    return statuses[normalized] || {
      label: normalized,
      message: "Booking status updated.",
      color: "#555555",
      background: "#eeeeee"
    };
  }

  function getBookingPrice(booking) {
    const savedAmount = Number(booking.price_amount);
    if (Number.isFinite(savedAmount) && savedAmount > 0) return savedAmount;

    const duration = Number(booking.duration_minutes);
    const priceType = String(booking.price_type || "regular").toLowerCase();

    if (duration === 90) return 60;
    if (duration === 60 && priceType === "happy_hour") return 35;
    if (duration === 60) return 45;
    return null;
  }

  function getSafeGoogleMeetLink(value) {
    if (!value) return "";

    try {
      const url = new URL(value);

      const isGoogleMeetDomain = url.hostname === "meet.google.com";

      if (url.protocol !== "https:" || !isGoogleMeetDomain) {
        return "";
      }

      return url.href;

    } catch {
      return "";
    }
  }

  async function loadBookingHistory() {
    if (!db || !currentUser) return;

    const container = $("bookingHistory");

    if (!container) return;

    try {
      const { data, error } = await db
        .from("bookings")
        .select(`
          id,
          session_date,
          session_time,
          duration_minutes,
          topic,
          status,
          price_type,
          price_amount,
          approved_at,
          paid_at,
          zoom_meeting_link,
          created_at
        `)
        .eq("student_id", currentUser.id)
        .order("created_at", { ascending: false })
        .limit(20);

      if (error) throw error;

      const bookings = data || [];

      if (!bookings.length) {
        container.innerHTML = `
          <div class="booking-history-heading">
            <h4>Your Tutoring Booking History</h4>
            <button type="button" id="refreshStudentBookings">
              Refresh history
            </button>
          </div>
          <p>You have not submitted any tutoring requests yet.</p>
        `;
      } else {
        container.innerHTML = `
          <div class="booking-history-heading">
            <h4>Your Tutoring Booking History</h4>
            <button type="button" id="refreshStudentBookings">
              Refresh history
            </button>
          </div>

          <p class="small-note">
            Review the sessions you requested and see whether they have been approved.
          </p>

          ${bookings.map(booking => {
            const status = getBookingStatus(booking.status);
            const normalizedStatus = String(
              booking.status || ""
            ).toLowerCase();

            const safeGoogleMeetLink =
              normalizedStatus === "paid"
                ? getSafeGoogleMeetLink(booking.zoom_meeting_link)
                : "";

            const googleMeetSection = normalizedStatus === "paid"
              ? safeGoogleMeetLink
                ? `
                  <div class="notice" style="margin-top: 12px;">
                    <strong>Your Google Meet session</strong>
                    <p>Your payment has been verified. Use the button below to join your tutoring session.</p>
                    <a
                      href="${escapeHtml(safeGoogleMeetLink)}"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="button"
                      style="display:inline-block; text-decoration:none; margin-top:8px;"
                    >
                      Join Google Meet
                    </a>
                  </div>
                `
                : `
                  <div class="notice" style="margin-top: 12px;">
                    <strong>Google Meet session</strong>
                    <p>Your payment is verified. Your Google Meet link has not been added yet. Please check your booking history again before your session.</p>
                  </div>
                `
              : "";

            return `
              <article class="challenge-explanation"
                style="margin-bottom: 14px;">

                <strong>
                  ${escapeHtml(booking.topic || "Tutoring session")}
                </strong>

                <p>
                  <strong>Requested date:</strong>
                  ${escapeHtml(formatDate(booking.session_date))}
                </p>

                <p>
                  <strong>Requested time:</strong>
                  ${escapeHtml(formatTime(booking.session_time))}
                </p>

                <p>
                  <strong>Session length:</strong>
                  ${escapeHtml(booking.duration_minutes)} minutes
                </p>

                <div style="
                  display: inline-block;
                  padding: 7px 12px;
                  border-radius: 8px;
                  margin: 5px 0;
                  color: ${status.color};
                  background: ${status.background};
                  font-weight: 700;
                ">
                  ${escapeHtml(status.label)}
                </div>

                <p>${escapeHtml(status.message)}</p>

                ${getBookingPrice(booking) !== null ? `
                  <p><strong>Session price:</strong> $${getBookingPrice(booking).toFixed(2)}</p>
                ` : ""}

                ${["approved", "confirmed"].includes(normalizedStatus) ? `
                  <div class="notice" style="margin-top: 12px;">
                    <strong>Zelle payment instructions</strong>
                    <p>Send the session payment using Zelle to:</p>
                    <p><strong>Recipient:</strong> Ankita Patel</p>
                    <p><strong>Zelle phone number:</strong> 8482076615</p>
                    <p><strong>Amount:</strong> $${(getBookingPrice(booking) ?? 0).toFixed(2)}</p>
                    <p>After sending payment, allow the account holder to verify receipt. Your booking will be marked as paid after the payment is manually confirmed.</p>
                    <p class="small-note">Unpaid approved bookings are automatically cancelled after 48 hours.</p>
                  </div>
                ` : ""}

                ${normalizedStatus === "paid" ? `
                  <p class="small-note">
                    Payment verified${booking.paid_at ? ` on ${escapeHtml(formatDate(booking.paid_at))}` : ""}.
                  </p>
                ` : ""}

                ${googleMeetSection}

                <p class="small-note">
                  Request submitted:
                  ${escapeHtml(formatDate(booking.created_at))}
                </p>

              </article>
            `;
          }).join("")}
        `;
      }

      $("refreshStudentBookings")?.addEventListener(
        "click",
        loadBookingHistory
      );

    } catch (error) {
      console.error("Booking history error:", error);

      container.innerHTML = `
        <h4>Your Tutoring Booking History</h4>
        <p>Could not load your booking history.</p>
        <button type="button" id="refreshStudentBookings">
          Try again
        </button>
      `;

      $("refreshStudentBookings")?.addEventListener(
        "click",
        loadBookingHistory
      );
    }
  }

  async function loadDashboardActivity() {
    await Promise.all([
      loadQuestionHistory(),
      loadBookingHistory()
    ]);
  }


  // ==================================================
  // 20. PERMANENT BADGES
  // ==================================================

  async function loadBadgeCollection() {
    if (!db || !currentUser) {
      if ($("earnedBadgesCount")) {
        $("earnedBadgesCount").textContent = "—";
      }

      if ($("badgeCollection")) {
        $("badgeCollection").textContent = "Log in to view your badges.";
      }

      if ($("studentBadges")) {
        $("studentBadges").textContent = "Log in to view your badges.";
      }

      return;
    }

    try {
      const { data, error } = await db
        .from("student_badges")
        .select(`
          id,
          awarded_at,
          badge:badge_definitions (
            id,
            name,
            description,
            icon
          )
        `)
        .eq("student_id", currentUser.id)
        .order("awarded_at", { ascending: false });

      if (error) throw error;

      const badges = (data || []).filter(row => row.badge);

      if ($("earnedBadgesCount")) {
        $("earnedBadgesCount").textContent = String(badges.length);
      }

      const badgeMarkup = badges.length
        ? badges.map(row => {
            const badge = row.badge;

            return `
              <span
                class="badge-pill"
                title="${escapeHtml(badge.description || "Permanent earned badge")}"
                style="
                  display:inline-flex;
                  align-items:center;
                  gap:6px;
                  margin:5px;
                  padding:9px 13px;
                  border-radius:20px;
                  background:#f1eafa;
                  border:1px solid #d8c6ec;
                  color:#57416f;
                  font-weight:700;
                "
              >
                ${escapeHtml(badge.icon || "🏅")}
                ${escapeHtml(badge.name)}
              </span>
            `;
          }).join("")
        : "<p>No badges earned yet. Keep learning!</p>";

      if ($("badgeCollection")) {
        $("badgeCollection").innerHTML = badgeMarkup;
      }

      if ($("studentBadges")) {
        $("studentBadges").innerHTML = badgeMarkup;
      }

    } catch (error) {
      console.error("Badge loading error:", error);

      if ($("badgeCollection")) {
        $("badgeCollection").textContent = "Could not load your badges.";
      }

      if ($("studentBadges")) {
        $("studentBadges").textContent = "Could not load your badges.";
      }

      if ($("earnedBadgesCount")) {
        $("earnedBadgesCount").textContent = "—";
      }
    }
  }

  // ==================================================
  // 21. TUTORING AVAILABILITY AND BOOKING
  // ==================================================

  function resetBookingTimeOptions(message = "Choose a date and session length first.") {
    const timeSelect = $("tutoringTime");

    if (!timeSelect) return;

    timeSelect.innerHTML = "";

    const option = document.createElement("option");
    option.value = "";
    option.textContent = message;
    option.disabled = true;
    option.selected = true;

    timeSelect.appendChild(option);
    timeSelect.disabled = true;
  }

  function setMinimumBookingDate() {
    const dateInput = $("tutoringDate");

    if (!dateInput) return;

    dateInput.min = getLocalDateString();
  }

  async function loadAvailableBookingTimes() {
    const date = $("tutoringDate")?.value || "";
    const duration = Number($("tutoringDuration")?.value);
    const timeSelect = $("tutoringTime");

    if (!timeSelect) return;

    resetBookingTimeOptions();

    if (!date) {
      setMessage("tutoringMessage", "Choose a date first.");
      return;
    }

    if (![60, 90].includes(duration)) {
      setMessage("tutoringMessage", "Choose a session length.");
      return;
    }

    if (!requireLogin("tutoringMessage", "tutoring bookings")) {
      resetBookingTimeOptions("Log in to view available times.");
      return;
    }

    const selectedDate = new Date(date + "T00:00:00");
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (selectedDate < today) {
      resetBookingTimeOptions("Choose a future date.");
      setMessage("tutoringMessage", "Choose a future date.", true);
      return;
    }

    timeSelect.disabled = true;

    const loadingOption = document.createElement("option");
    loadingOption.value = "";
    loadingOption.textContent = "Loading available times...";
    loadingOption.disabled = true;
    loadingOption.selected = true;
    timeSelect.innerHTML = "";
    timeSelect.appendChild(loadingOption);

    try {
      const { data: windows, error } = await db
        .from("tutoring_availability")
        .select("start_time,end_time,status,price_type")
        .eq("slot_date", date)
        .eq("status", "available")
        .order("start_time", { ascending: true });

      if (error) throw error;

      const availableTimes = new Map();

      (windows || []).forEach(window => {
        const start = timeToMinutes(window.start_time);
        const end = timeToMinutes(window.end_time);

        if (start === null || end === null || end <= start) {
          return;
        }

        for (
          let time = start;
          time + duration <= end;
          time += 30
        ) {
          const timeValue = minutesToTime(time);
          const existing = availableTimes.get(timeValue);

          const isHappyHour =
            window.price_type === "happy_hour" ||
            existing?.isHappyHour === true;

          availableTimes.set(timeValue, { isHappyHour });
        }
      });

      const sortedTimes = [...availableTimes.entries()]
        .sort((a, b) => a[0].localeCompare(b[0]));

      timeSelect.innerHTML = "";

      if (!sortedTimes.length) {
        resetBookingTimeOptions("No available times for this date and length.");
        setMessage(
          "tutoringMessage",
          "There are no available times for that date and session length."
        );
        return;
      }

      const prompt = document.createElement("option");
      prompt.value = "";
      prompt.textContent = "Choose an available time";
      prompt.disabled = true;
      prompt.selected = true;
      timeSelect.appendChild(prompt);

      sortedTimes.forEach(([time, details]) => {
        const option = document.createElement("option");
        option.value = time;

        const label = formatTime(time);

        option.textContent = details.isHappyHour
          ? `${label} · Happy Hour availability`
          : label;

        timeSelect.appendChild(option);
      });

      timeSelect.disabled = false;

      setMessage(
        "tutoringMessage",
        "Choose one of the available start times."
      );

    } catch (error) {
      console.error("Availability loading error:", error);

      resetBookingTimeOptions("Could not load available times.");

      setMessage(
        "tutoringMessage",
        error.message || "Could not load available times.",
        true
      );
    }
  }

  setMinimumBookingDate();
  resetBookingTimeOptions();

  $("tutoringDate")?.addEventListener(
    "change",
    loadAvailableBookingTimes
  );

  $("tutoringDuration")?.addEventListener(
    "change",
    loadAvailableBookingTimes
  );

  $("tutoringForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    if (!requireLogin("tutoringMessage", "tutoring bookings")) return;

    const sessionDate = $("tutoringDate")?.value || "";
    const sessionTime = $("tutoringTime")?.value || "";
    const durationMinutes = Number($("tutoringDuration")?.value);
    const topic = $("tutoringTopic")?.value.trim() || "";

    if (!sessionDate || !sessionTime || !topic) {
      return setMessage(
        "tutoringMessage",
        "Complete the date, available time, and tutoring topic.",
        true
      );
    }

    if (![60, 90].includes(durationMinutes)) {
      return setMessage(
        "tutoringMessage",
        "Choose a valid session length.",
        true
      );
    }

    const selectedDate = new Date(sessionDate + "T00:00:00");
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (selectedDate < today) {
      return setMessage(
        "tutoringMessage",
        "Choose a future date.",
        true
      );
    }

    const button = $("tutoringForm").querySelector(
      'button[type="submit"]'
    );

    setButtonLoading(button, true, "Sending request...");

    try {
      const { error } = await db.rpc(
        "create_booking_request",
        {
          p_session_date: sessionDate,
          p_session_time: sessionTime,
          p_duration_minutes: durationMinutes,
          p_topic: topic
        }
      );

      if (error) throw error;

      $("tutoringForm").reset();
      resetBookingTimeOptions();

      setMessage(
        "tutoringMessage",
        "Your tutoring request has been submitted. Your selected time is reserved while the request is pending review."
      );

      await loadBookingHistory();

    } catch (error) {
      console.error("Booking submission error:", error);

      setMessage(
        "tutoringMessage",
        error.message || "Could not submit booking request.",
        true
      );

      await loadAvailableBookingTimes();

    } finally {
      setButtonLoading(button, false);
    }
  });

  // ==================================================
  // 22. WEEKLY BIOLOGY CHALLENGES
  // ==================================================

  function showChallengeUnavailable(message = "Sign in to view available challenges.") {
    const container = $("weeklyChallenge");

    if (container) {
      container.innerHTML = `<p>${escapeHtml(message)}</p>`;
    }

    if ($("challengeMessage")) {
      $("challengeMessage").textContent = "";
      $("challengeMessage").classList.remove("error-message");
    }

    activeChallenge = null;
    activeChallengeQuestions = [];
  }

  function showChallengeError(message) {
    const container = $("weeklyChallenge");

    if (container) {
      container.innerHTML = `
        <p>We couldn't load the weekly challenge.</p>
        <button type="button" id="retryChallengeButton">
          Try again
        </button>
      `;
    }

    setMessage("challengeMessage", message, true);

    $("retryChallengeButton")?.addEventListener(
      "click",
      loadWeeklyChallenge
    );
  }

  async function loadWeeklyChallenge() {
    const container = $("weeklyChallenge");

    if (!container) return;

    if (!db || !currentUser) {
      showChallengeUnavailable();
      return;
    }

    container.innerHTML = "<p>Loading this week's biology challenge...</p>";
    setMessage("challengeMessage", "");

    try {
      const today = getLocalDateString();

      const { data: challenge, error: challengeError } = await db
        .from("challenges")
        .select("id,title,description,week_start,week_end,status")
        .eq("status", "published")
        .lte("week_start", today)
        .gte("week_end", today)
        .order("week_start", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (challengeError) throw challengeError;

      if (!challenge) {
        activeChallenge = null;
        activeChallengeQuestions = [];

        container.innerHTML = `
          <h4>No active challenge right now</h4>
          <p>There isn't a published biology challenge available this week. Check back soon!</p>
        `;

        showLeaderboardUnavailable(
          "There is no active challenge to rank yet."
        );

        return;
      }

      activeChallenge = challenge;

      loadChallengeLeaderboard(challenge.id);

      const { data: questions, error: questionsError } = await db
        .from("challenge_questions")
        .select(`
          id,
          question_order,
          prompt,
          option_a,
          option_b,
          option_c,
          option_d
        `)
        .eq("challenge_id", challenge.id)
        .order("question_order", { ascending: true });

      if (questionsError) throw questionsError;

      activeChallengeQuestions = questions || [];

      if (activeChallengeQuestions.length !== 10) {
        container.innerHTML = `
          <h4>${escapeHtml(challenge.title)}</h4>
          <p>This challenge is not ready yet. Please check back later.</p>
        `;
        return;
      }

      const { data: existingAttempt, error: attemptError } = await db
        .from("challenge_attempts")
        .select("id,score,total_questions,submitted_at")
        .eq("challenge_id", challenge.id)
        .eq("student_id", currentUser.id)
        .maybeSingle();

      if (attemptError) throw attemptError;

      if (existingAttempt) {
        renderCompletedChallenge(challenge, existingAttempt);
        return;
      }

      renderChallengeForm(challenge, activeChallengeQuestions);

    } catch (error) {
      console.error("Weekly challenge loading error:", error);

      showChallengeError(
        error.message || "There was a problem connecting to the challenge."
      );
    }
  }

  function renderChallengeForm(challenge, questions) {
    const container = $("weeklyChallenge");

    if (!container) return;

    const questionMarkup = questions.map((question, index) => {
      const options = [
        ["A", question.option_a],
        ["B", question.option_b],
        ["C", question.option_c],
        ["D", question.option_d]
      ];

      return `
        <fieldset class="challenge-question"
          style="border: 1px solid #e8deef; border-radius: 12px; padding: 16px; margin: 16px 0;">

          <legend style="font-weight: 700; padding: 0 6px;">
            Question ${index + 1}
          </legend>

          <p>${escapeHtml(question.prompt)}</p>

          ${options.map(([letter, option]) => `
            <label style="
              display: flex;
              align-items: flex-start;
              gap: 9px;
              padding: 9px;
              margin: 6px 0;
              border-radius: 8px;
              cursor: pointer;
            ">
              <input
                type="radio"
                name="challenge-${escapeHtml(question.id)}"
                value="${letter}"
                required
              >
              <span>
                <strong>${letter}.</strong>
                ${escapeHtml(option)}
              </span>
            </label>
          `).join("")}

        </fieldset>
      `;
    }).join("");

    container.innerHTML = `
      <div class="weekly-challenge-heading">
        <h4>${escapeHtml(challenge.title)}</h4>

        ${challenge.description
          ? `<p>${escapeHtml(challenge.description)}</p>`
          : ""
        }

        <p class="small-note">
          ${escapeHtml(formatDate(challenge.week_start))}
          – ${escapeHtml(formatDate(challenge.week_end))}
        </p>

        <p><strong>10 questions · One attempt</strong></p>
      </div>

      <form id="studentChallengeForm">
        ${questionMarkup}

        <button type="submit" id="submitChallengeButton">
          Submit challenge
        </button>
      </form>
    `;

    $("studentChallengeForm")?.addEventListener(
      "submit",
      submitWeeklyChallenge
    );

    setMessage(
      "challengeMessage",
      "Answer all 10 questions before submitting. You only get one attempt."
    );
  }

  async function submitWeeklyChallenge(event) {
    event.preventDefault();

    if (challengeSubmitting) return;
    if (!requireLogin("challengeMessage", "weekly challenges")) return;

    if (!activeChallenge || activeChallengeQuestions.length !== 10) {
      setMessage(
        "challengeMessage",
        "The challenge could not be found. Please reload the page.",
        true
      );
      return;
    }

    const form = $("studentChallengeForm");

    if (!form || !form.reportValidity()) return;

    const answers = {};

    for (const question of activeChallengeQuestions) {
      const selected = form.querySelector(
        `input[name="challenge-${CSS.escape(question.id)}"]:checked`
      );

      if (!selected) {
        setMessage(
          "challengeMessage",
          "Please answer all 10 questions before submitting.",
          true
        );
        return;
      }

      answers[question.id] = selected.value;
    }

    const button = $("submitChallengeButton");

    challengeSubmitting = true;
    setButtonLoading(button, true, "Grading your answers...");

    try {
      const { error } = await db.rpc(
        "submit_challenge_attempt",
        {
          p_challenge_id: activeChallenge.id,
          p_answers: answers
        }
      );

      if (error) throw error;

      const { data: savedAttempt, error: savedAttemptError } = await db
        .from("challenge_attempts")
        .select("id,score,total_questions,submitted_at")
        .eq("challenge_id", activeChallenge.id)
        .eq("student_id", currentUser.id)
        .maybeSingle();

      if (savedAttemptError) throw savedAttemptError;

      if (!savedAttempt) {
        throw new Error(
          "Your answers were submitted, but your saved score could not be retrieved. Refresh the page to check your result."
        );
      }

      renderCompletedChallenge(activeChallenge, savedAttempt);

      await loadChallengeLeaderboard(activeChallenge.id);
      await loadChallengeHistory();

      setMessage(
        "challengeMessage",
        "Your challenge has been submitted and graded successfully!"
      );

    } catch (error) {
      console.error("Challenge submission error:", error);

      try {
        const { data: existingAttempt } = await db
          .from("challenge_attempts")
          .select("id,score,total_questions,submitted_at")
          .eq("challenge_id", activeChallenge.id)
          .eq("student_id", currentUser.id)
          .maybeSingle();

        if (existingAttempt) {
          renderCompletedChallenge(activeChallenge, existingAttempt);

          await loadChallengeLeaderboard(activeChallenge.id);
          await loadChallengeHistory();

          setMessage(
            "challengeMessage",
            "Your challenge attempt was saved successfully."
          );

          return;
        }
      } catch (lookupError) {
        console.error("Could not verify challenge attempt:", lookupError);
      }

      setMessage(
        "challengeMessage",
        error.message || "Your challenge could not be submitted. Please try again.",
        true
      );

      if (button) {
        button.disabled = false;
        button.textContent = "Submit challenge";
      }

    } finally {
      challengeSubmitting = false;
    }
  }

  function renderCompletedChallenge(challenge, attempt) {
    const container = $("weeklyChallenge");

    if (!container) return;

    const score = Number(attempt.score);
    const total = Number(attempt.total_questions) || 10;

    container.innerHTML = `
      <div class="challenge-completed"
        style="
          border: 1px solid #e8deef;
          border-radius: 14px;
          padding: 20px;
          margin-top: 14px;
          text-align: center;
        ">

        <h4>${escapeHtml(challenge.title)}</h4>

        <p>You've completed this week's biology challenge!</p>

        <p style="font-size: 1.15rem; margin: 18px 0;">
          Your score
        </p>

        <p style="
          font-size: 2rem;
          font-weight: 800;
          color: #57416f;
          margin: 8px 0;
        ">
          ${escapeHtml(score)} / ${escapeHtml(total)}
        </p>

        <p>
          ${total > 0
            ? `${Math.round((score / total) * 100)}%`
            : ""
          }
        </p>

        <p class="small-note">
          Submitted ${escapeHtml(formatDate(attempt.submitted_at))}
        </p>

        <p>You have already used your attempt for this challenge.</p>

      </div>
    `;

    setMessage("challengeMessage", "Your score has been saved.");
  }

  // ==================================================
  // 23. CHALLENGE HISTORY
  // ==================================================

  function showChallengeHistoryUnavailable(
    message = "Sign in to view your previous challenges."
  ) {
    const container = $("challengeHistory");

    if (!container) return;

    container.innerHTML = `<p>${escapeHtml(message)}</p>`;
  }

  async function loadChallengeHistory() {
    const container = $("challengeHistory");

    if (!container) return;

    if (!db || !currentUser) {
      showChallengeHistoryUnavailable();
      return;
    }

    container.innerHTML = "<p>Loading your previous challenges...</p>";

    try {
      const today = getLocalDateString();

      const { data: challenges, error: challengeError } = await db
        .from("challenges")
        .select("id,title,week_start,week_end,status")
        .in("status", ["published", "archived"])
        .lt("week_end", today)
        .order("week_start", { ascending: false });

      if (challengeError) throw challengeError;

      if (!challenges || challenges.length === 0) {
        container.innerHTML = `
          <p>No previous challenges yet. Completed weekly challenges will appear here.</p>
        `;
        return;
      }

      const { data: attempts, error: attemptError } = await db
        .from("challenge_attempts")
        .select("challenge_id,score,total_questions,submitted_at")
        .eq("student_id", currentUser.id);

      if (attemptError) throw attemptError;

      const attemptsByChallenge = new Map(
        (attempts || []).map(attempt => [
          attempt.challenge_id,
          attempt
        ])
      );

      const historyMarkup = challenges.map(challenge => {
        const attempt = attemptsByChallenge.get(challenge.id);

        if (attempt) {
          const score = Number(attempt.score);
          const total = Number(attempt.total_questions) || 10;
          const percentage = total > 0
            ? Math.round((score / total) * 100)
            : 0;

          return `
            <article class="challenge-explanation"
              style="
                border: 1px solid #e8deef;
                border-radius: 12px;
                padding: 16px;
                margin: 12px 0;
              ">

              <h4>${escapeHtml(challenge.title)}</h4>

              <p class="small-note">
                ${escapeHtml(formatDate(challenge.week_start))}
                – ${escapeHtml(formatDate(challenge.week_end))}
              </p>

              <p><strong>Status:</strong> Completed</p>

              <p>
                <strong>Your score:</strong>
                ${escapeHtml(score)} / ${escapeHtml(total)}
                (${percentage}%)
              </p>

              <p class="small-note">
                Submitted ${escapeHtml(formatDate(attempt.submitted_at))}
              </p>

            </article>
          `;
        }

        return `
          <article class="challenge-explanation"
            style="
              border: 1px solid #e8deef;
              border-radius: 12px;
              padding: 16px;
              margin: 12px 0;
            ">

            <h4>${escapeHtml(challenge.title)}</h4>

            <p class="small-note">
              ${escapeHtml(formatDate(challenge.week_start))}
              – ${escapeHtml(formatDate(challenge.week_end))}
            </p>

            <p><strong>Status:</strong> Not completed</p>

          </article>
        `;
      }).join("");

      container.innerHTML = `
        <div class="challenge-history-heading">
          <p>Your previous challenge results are listed below.</p>
          <p class="small-note">
            Completed challenges include your score and submission date.
            Missed challenges are marked Not completed.
          </p>
        </div>

        ${historyMarkup}

        <button type="button" id="refreshChallengeHistoryButton">
          Refresh history
        </button>
      `;

      $("refreshChallengeHistoryButton")?.addEventListener(
        "click",
        loadChallengeHistory
      );

    } catch (error) {
      console.error("Challenge history loading error:", error);

      container.innerHTML = `
        <p>We couldn't load your previous challenges.</p>
        <button type="button" id="refreshChallengeHistoryButton">
          Try again
        </button>
      `;

      $("refreshChallengeHistoryButton")?.addEventListener(
        "click",
        loadChallengeHistory
      );
    }
  }

  // ==================================================
  // 24. LEADERBOARD
  // ==================================================

  function showLeaderboardUnavailable(
    message = "The leaderboard will appear when a challenge is available."
  ) {
    const container = $("leaderboard");

    if (!container) return;

    container.innerHTML = `
      <h4>Weekly Challenge Leaderboard</h4>
      <p class="small-note">${escapeHtml(message)}</p>
    `;
  }

  async function loadChallengeLeaderboard(challengeId) {
    const container = $("leaderboard");

    if (!container) return;

    if (!db || !currentUser) {
      showLeaderboardUnavailable("Log in to view the leaderboard.");
      return;
    }

    container.innerHTML = `
      <h4>Weekly Challenge Leaderboard</h4>
      <p>Loading rankings...</p>
    `;

    try {
      const { data, error } = await db.rpc(
        "get_challenge_leaderboard",
        {
          p_challenge_id: challengeId
        }
      );

      if (error) throw error;

      const rankings = data || [];

      if (!rankings.length) {
        container.innerHTML = `
          <h4>Weekly Challenge Leaderboard</h4>
          <p>No students have submitted this week's challenge yet.</p>
          <button type="button" id="refreshLeaderboardButton">
            Refresh leaderboard
          </button>
        `;

        $("refreshLeaderboardButton")?.addEventListener(
          "click",
          () => loadChallengeLeaderboard(challengeId)
        );

        return;
      }

      const topTen = rankings.filter(
        student => Number(student.rank_position) <= 10
      );

      const yourRanking = rankings.find(
        student => student.is_you === true
      );

      container.innerHTML = `
        <div class="leaderboard-heading">
          <h4>Weekly Challenge Leaderboard</h4>
          <p class="small-note">
            Rankings are based on score. Earlier submissions win ties.
          </p>
        </div>

        <ol class="leaderboard-list" style="list-style: none; padding: 0;">
          ${topTen.map(student => `
            <li class="leaderboard-item"
              style="
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 12px;
                padding: 12px;
                margin: 8px 0;
                border: 1px solid #e8deef;
                border-radius: 10px;
                ${student.is_you ? "background: #f1eafa;" : ""}
              ">

              <span>
                <strong>#${escapeHtml(student.rank_position)}</strong>
                ${escapeHtml(student.display_name)}
                ${student.is_you ? "<strong>(You)</strong>" : ""}
              </span>

              <strong>
                ${escapeHtml(student.score)} / 10
              </strong>

            </li>
          `).join("")}
        </ol>

        ${
          yourRanking && Number(yourRanking.rank_position) > 10
            ? `
              <div class="your-leaderboard-rank"
                style="
                  border: 1px solid #e8deef;
                  border-radius: 10px;
                  padding: 14px;
                  margin-top: 14px;
                  background: #f1eafa;
                ">
                <h5>Your ranking</h5>
                <p>
                  <strong>#${escapeHtml(yourRanking.rank_position)}</strong>
                  ${escapeHtml(yourRanking.display_name)}
                  (You)
                  ·
                  <strong>${escapeHtml(yourRanking.score)} / 10</strong>
                </p>
              </div>
            `
            : ""
        }

        <button type="button" id="refreshLeaderboardButton">
          Refresh leaderboard
        </button>
      `;

      $("refreshLeaderboardButton")?.addEventListener(
        "click",
        () => loadChallengeLeaderboard(challengeId)
      );

    } catch (error) {
      console.error("Leaderboard loading error:", error);

      container.innerHTML = `
        <h4>Weekly Challenge Leaderboard</h4>
        <p>We couldn't load the rankings.</p>
        <button type="button" id="refreshLeaderboardButton">
          Try again
        </button>
      `;

      $("refreshLeaderboardButton")?.addEventListener(
        "click",
        () => loadChallengeLeaderboard(challengeId)
      );
    }
  }

  showLeaderboardUnavailable();

  // ==================================================
  // 25. BIRTHDAY REWARDS AND STUDENT MESSAGE INBOX
  // ==================================================

  const birthdayColors = [
    "#f4dce9",
    "#e9def8",
    "#f8e7ef",
    "#d8c6ec",
    "#f4dce9"
  ];

  function getPrizeEmoji(type) {
    const emojis = {
      birthday_message: "💌",
      badge: "🏅",
      study_guide: "📚",
      coupon: "🎟️"
    };

    return emojis[type] || "🎁";
  }

  function getPrizeExtraDescription(prize) {
    if (prize.title === "20% Off Regular Tutoring") {
      return "Valid for regular tutoring only. It does not apply to Happy Hour sessions.";
    }

    if (prize.title === "Extra 10% Off Happy Hour") {
      return "An additional 10% off the Happy Hour tutoring price.";
    }

    if (prize.reward_type === "study_guide") {
      return "Your study guide reward has been recorded. The guide itself still needs to be added to the resource library.";
    }

    if (prize.reward_type === "birthday_message") {
      return "A special birthday message from Cellfie.";
    }

    if (prize.reward_type === "badge") {
      return "This is a permanent badge on your Cellfie student account. It does not expire.";
    }

    return prize.description || "";
  }

  function showBirthdayUnavailable() {
    const wheelContainer = $("birthdayReward");
    const rewardsContainer = $("rewardsContent");

    birthdayPrizes = [];
    birthdayRewards = [];

    if (wheelContainer) {
      wheelContainer.innerHTML = `
        <div class="reward-panel">
          <h3>🎂 Birthday Rewards</h3>
          <p>Log in to view your birthday rewards and spin eligibility.</p>
        </div>
      `;
    }

    if (rewardsContainer) {
      rewardsContainer.innerHTML = `
        <p>Log in to see rewards and messages you've received.</p>
      `;
    }
  }

  function renderBirthdayWheel(prizes) {
    const container = $("birthdayReward");

    if (!container) return;

    if (!prizes.length) {
      container.innerHTML = `
        <div class="reward-panel">
          <h3>🎂 Birthday Rewards</h3>
          <p>There are no active birthday prizes right now.</p>
        </div>
      `;
      return;
    }

    const segmentAngle = 360 / prizes.length;

    const gradientParts = prizes.map((prize, index) => {
      const start = index * segmentAngle;
      const end = (index + 1) * segmentAngle;

      return `${birthdayColors[index % birthdayColors.length]} ${start}deg ${end}deg`;
    });

    const gradient = `conic-gradient(${gradientParts.join(", ")})`;

    const shortLabels = {
      "Exclusive Birthday Badge": "Birthday Badge",
      "Bonus Biology Study Guide": "Study Guide",
      "20% Off Regular Tutoring": "Regular Tutoring",
      "Extra 10% Off Happy Hour": "Happy Hour",
      "Personalized Birthday Message": "Birthday Message"
    };

    const wheelLabels = prizes.map((prize, index) => {
      const angle =
        -90 + (index * segmentAngle) + (segmentAngle / 2);

      const radians = angle * Math.PI / 180;
      const x = 50 + Math.cos(radians) * 32;
      const y = 50 + Math.sin(radians) * 32;

      return `
        <div style="
          position:absolute;
          left:${x}%;
          top:${y}%;
          transform:translate(-50%, -50%);
          width:65px;
          text-align:center;
          color:#57416f;
          font-size:.62rem;
          font-weight:800;
          line-height:1.15;
          pointer-events:none;
          z-index:1;
        ">
          <span style="display:block;font-size:1.2rem;">
            ${getPrizeEmoji(prize.reward_type)}
          </span>
          <span>
            ${escapeHtml(shortLabels[prize.title] || prize.title)}
          </span>
        </div>
      `;
    }).join("");

    const legend = prizes.map(prize => `
      <div>
        <span>${getPrizeEmoji(prize.reward_type)}</span>
        <div>
          <strong>${escapeHtml(prize.title)}</strong>
        </div>
      </div>
    `).join("");

    container.innerHTML = `
      <div class="reward-panel">
        <h3>🎂 Your Birthday Rewards</h3>

        <p>
          Celebrate your birthday with a chance to earn one of five
          special Cellfie rewards!
        </p>

        <div id="birthdayEligibilityMessage" class="notice">
          Checking your birthday eligibility...
        </div>

        <div class="wheel-wrap">
          <div class="wheel-pointer">▼</div>

          <div
            id="birthdayWheelGraphic"
            class="birthday-wheel"
            style="
              background:${gradient};
              position:relative;
              overflow:hidden;
            "
            aria-label="Birthday rewards wheel with five prize sections"
          >
            ${wheelLabels}

            <span style="
              position:absolute;
              left:50%;
              top:50%;
              transform:translate(-50%, -50%);
              display:flex;
              align-items:center;
              justify-content:center;
              width:65px;
              height:65px;
              border-radius:50%;
              background:white;
              color:#57416f;
              font-size:.85rem;
              font-weight:900;
              box-shadow:0 2px 10px rgba(83,58,105,.15);
              z-index:2;
            ">CELLFIE</span>
          </div>
        </div>

        <div class="reward-wheel-legend">
          ${legend}
        </div>

        <button
          type="button"
          class="button primary"
          id="birthdaySpinButton"
          disabled
        >
          Checking eligibility...
        </button>

        <div id="birthdaySpinResult" aria-live="polite"></div>
      </div>
    `;
  }

  function renderBirthdayResult(prize, result) {
    const container = $("birthdaySpinResult");

    if (!container) return;

    let extraMessage = getPrizeExtraDescription(prize);

    if (prize.reward_type === "birthday_message") {
      const name = getStudentDisplayName();

      extraMessage =
        `Happy birthday, ${name}! We hope your day is full of happiness, ` +
        `new discoveries, and great biology moments.`;
    }

    if (result.coupon_code) {
      extraMessage +=
        ` Your coupon code is: ${result.coupon_code}.`;
    }

    if (prize.reward_type === "badge") {
      extraMessage =
        "Your Exclusive Birthday Badge has been permanently added to your Cellfie account. You can find it in your badge collection.";
    }

    container.innerHTML = `
      <div class="birthday-result">
        <h3>${getPrizeEmoji(prize.reward_type)} You won!</h3>
        <h4>${escapeHtml(result.prize_title || prize.title)}</h4>
        <p>${escapeHtml(extraMessage)}</p>
        <p class="small-note">
          Your birthday reward has been saved to your account.
        </p>
      </div>
    `;
  }

  async function loadBirthdayRewards() {
    const container = $("birthdayReward");

    if (!container) return;

    if (!db) {
      showBirthdayUnavailable();
      return;
    }

    container.innerHTML = `
      <div class="reward-panel">
        <h3>🎂 Birthday Rewards</h3>
        <p>Checking your account...</p>
      </div>
    `;

    try {
      const {
        data: sessionData,
        error: sessionError
      } = await db.auth.getSession();

      if (sessionError) throw sessionError;

      const sessionUser = sessionData?.session?.user || null;

      if (!sessionUser) {
        currentUser = null;
        showBirthdayUnavailable();
        return;
      }

      currentUser = sessionUser;

      const { data: profile, error: profileError } = await db
        .from("profiles")
        .select("id,display_name,created_at,birthday_month,birthday_day")
        .eq("id", currentUser.id)
        .maybeSingle();

      if (profileError) throw profileError;

      currentProfile = await syncBirthdayFromMetadata(profile || null);

      const { data: prizes, error: prizeError } = await db
        .from("birthday_prizes")
        .select(`
          id,
          title,
          description,
          reward_type,
          reward_value,
          probability_weight,
          is_active
        `)
        .eq("is_active", true)
        .order("probability_weight", { ascending: false });

      if (prizeError) throw prizeError;

      birthdayPrizes = prizes || [];

      renderBirthdayWheel(birthdayPrizes);

      const { data: rewards, error: rewardsError } = await db
        .from("student_rewards")
        .select(`
          id,
          title,
          description,
          coupon_code,
          status,
          source,
          awarded_at,
          expires_at,
          reward_type,
          reward_value,
          delivery_status,
          delivered_at
        `)
        .eq("student_id", currentUser.id)
        .order("awarded_at", { ascending: false });

      if (rewardsError) throw rewardsError;

      birthdayRewards = rewards || [];

      renderStudentRewards(birthdayRewards);

      await updateBirthdayEligibility();
      await loadBadgeCollection();

    } catch (error) {
      console.error("Birthday rewards loading error:", error);

      container.innerHTML = `
        <div class="reward-panel">
          <h3>🎂 Birthday Rewards</h3>
          <p>We couldn't load the birthday rewards.</p>
          <p class="small-note">
            ${escapeHtml(error.message || "Please refresh the page and try again.")}
          </p>
          <button type="button" id="retryBirthdayRewards">
            Try again
          </button>
        </div>
      `;

      $("retryBirthdayRewards")?.addEventListener(
        "click",
        loadBirthdayRewards
      );
    }
  }

  async function updateBirthdayEligibility() {
    const message = $("birthdayEligibilityMessage");
    const button = $("birthdaySpinButton");

    if (!message || !button || !currentUser) return;

    button.disabled = true;

    if (
      !currentProfile?.birthday_month ||
      !currentProfile?.birthday_day
    ) {
      message.innerHTML = `
        <p><strong>Your birthday hasn't been saved yet.</strong></p>
        <p>Enter your birthday below to activate your birthday rewards.</p>

        <form id="saveBirthdayForm">
          <label for="birthdayProfileDate">
            Your birthday
          </label>

          <input
            type="date"
            id="birthdayProfileDate"
            required
            style="
              display:block;
              width:100%;
              max-width:260px;
              margin:10px 0;
              padding:10px;
              border:1px solid #d8c6ec;
              border-radius:8px;
            "
          >

          <button type="submit" id="saveBirthdayButton">
            Save Birthday
          </button>

          <p id="saveBirthdayMessage" aria-live="polite"></p>
        </form>
      `;

      button.textContent = "Birthday not saved";

      $("saveBirthdayForm")?.addEventListener(
        "submit",
        async event => {
          event.preventDefault();

          const dateValue =
            $("birthdayProfileDate")?.value || "";

          const parts = dateValue.split("-").map(Number);

          const month = parts[1];
          const day = parts[2];

          if (
            parts.length !== 3 ||
            !validBirthday(month, day)
          ) {
            setMessage(
              "saveBirthdayMessage",
              "Enter a valid birthday.",
              true
            );
            return;
          }

          const saveButton = $("saveBirthdayButton");

          setButtonLoading(
            saveButton,
            true,
            "Saving birthday..."
          );

          try {
            const birthdayData = {
              birthday_month: month,
              birthday_day: day
            };

            let saveResult;

            if (currentProfile) {
              saveResult = await db
                .from("profiles")
                .update(birthdayData)
                .eq("id", currentUser.id)
                .select("id,display_name,created_at,birthday_month,birthday_day")
                .maybeSingle();
            } else {
              saveResult = await db
                .from("profiles")
                .upsert({
                  id: currentUser.id,
                  display_name:
                    currentUser.user_metadata?.display_name || "Student",
                  ...birthdayData
                }, {
                  onConflict: "id"
                })
                .select("id,display_name,created_at,birthday_month,birthday_day")
                .maybeSingle();
            }

            if (saveResult.error) throw saveResult.error;

            if (!saveResult.data) {
              throw new Error(
                "The birthday could not be confirmed as saved. Please try again."
              );
            }

            currentProfile = saveResult.data;

            await updateBirthdayEligibility();

          } catch (error) {
            console.error("Birthday saving error:", error);

            setMessage(
              "saveBirthdayMessage",
              error.message || "Could not save your birthday.",
              true
            );

          } finally {
            if ($("saveBirthdayButton")) {
              setButtonLoading(
                $("saveBirthdayButton"),
                false
              );
            }
          }
        }
      );

      return;
    }

    const month = Number(currentProfile.birthday_month);
    const day = Number(currentProfile.birthday_day);

    if (!validBirthday(month, day)) {
      message.textContent =
        "Your saved birthday information needs to be corrected.";

      button.textContent = "Birthday information needed";
      return;
    }

    const today = getNewYorkDateParts();
    const currentYear = getNewYorkYear();

    const { data: existingSpin, error } = await db
      .from("birthday_spins")
      .select("id,spin_year,spun_at")
      .eq("student_id", currentUser.id)
      .eq("spin_year", currentYear)
      .maybeSingle();

    if (error) {
      console.error("Birthday spin eligibility error:", error);

      message.textContent =
        "We couldn't verify your spin eligibility. Please refresh the page.";

      button.textContent = "Eligibility unavailable";
      return;
    }

    if (existingSpin) {
      message.textContent =
        "You've already used your birthday spin for this year. Your reward is saved below.";

      button.textContent = "Spin already used";
      return;
    }

    const isBirthday =
      today.month === month &&
      today.day === day;

    if (!isBirthday) {
      message.textContent =
        "Your birthday spin becomes available on your birthday. Come back on your special day!";

      button.textContent = "Available on your birthday";
      return;
    }

    message.textContent =
      "It's your birthday! You are eligible for one spin this year.";

    button.textContent = "🎁 Spin the Birthday Wheel";
    button.disabled = false;
  }

  // ==================================================
  // 26. STUDENT REWARDS INBOX
  // ==================================================

  function renderStudentRewards(rewards) {
    const container = $("rewardsContent");

    if (!container) return;

    const visibleRewards = (rewards || []).filter(reward => {
      if (reward.source === "admin_message") {
        return reward.delivery_status === "delivered";
      }

      return true;
    });

    if (!visibleRewards.length) {
      container.innerHTML = `
        <div class="reward-list">
          <p>You haven't received any rewards or messages yet. Check back after your birthday spin or when Cellfie sends you something!</p>
        </div>
      `;
      return;
    }

    const adminMessages = visibleRewards.filter(
      reward => reward.source === "admin_message"
    );

    const otherRewards = visibleRewards.filter(
      reward => reward.source !== "admin_message"
    );

    container.innerHTML = `
      <div class="reward-list">

        ${
          adminMessages.length
            ? `
              <h3>💌 Messages from Cellfie</h3>

              ${adminMessages.map(message => `
                <article class="reward-item">
                  <span>💌</span>
                  <div>
                    <strong>${escapeHtml(message.title || "A message from Cellfie")}</strong>
                    <p style="white-space:pre-wrap;">${escapeHtml(message.description || "")}</p>
                    <p class="small-note">
                      Received ${escapeHtml(formatDate(message.delivered_at || message.awarded_at))}
                    </p>
                  </div>
                </article>
              `).join("")}
            `
            : ""
        }

        ${
          otherRewards.length
            ? `
              <h3>🎁 Your Rewards</h3>

              ${otherRewards.map(reward => {
                const emoji = getPrizeEmoji(reward.reward_type);

                let description = reward.description || "";

                if (reward.title === "20% Off Regular Tutoring") {
                  description =
                    "20% off regular tutoring sessions only. Not valid for Happy Hour.";
                }

                if (reward.title === "Extra 10% Off Happy Hour") {
                  description =
                    "An additional 10% off the Happy Hour tutoring price.";
                }

                if (reward.reward_type === "study_guide") {
                  description =
                    "Your bonus study guide reward has been recorded. The guide itself still needs to be added to the resource library.";
                }

                if (reward.reward_type === "badge") {
                  description =
                    "This badge is permanently saved to your Cellfie account and does not expire.";
                }

                return `
                  <article class="reward-item">
                    <span>${emoji}</span>
                    <div>
                      <strong>${escapeHtml(reward.title)}</strong>
                      <p>${escapeHtml(description)}</p>

                      ${reward.coupon_code
                        ? `<p><strong>Coupon code:</strong> ${escapeHtml(reward.coupon_code)}</p>`
                        : ""
                      }

                      <p class="small-note">
                        Status: ${escapeHtml(reward.status || "unused")}
                        · Awarded ${escapeHtml(formatDate(reward.awarded_at))}
                      </p>

                      ${reward.expires_at && reward.reward_type !== "badge"
                        ? `<p class="small-note">Expires: ${escapeHtml(formatDate(reward.expires_at))}</p>`
                        : ""
                      }
                    </div>
                  </article>
                `;
              }).join("")}
            `
            : ""
        }

      </div>
    `;
  }

  // ==================================================
  // 27. BIRTHDAY WHEEL SPIN
  // ==================================================

  async function spinBirthdayWheel() {
    if (birthdaySpinInProgress) return;

    if (!requireLogin("birthdayEligibilityMessage", "birthday rewards")) {
      return;
    }

    const button = $("birthdaySpinButton");
    const wheel = $("birthdayWheelGraphic");

    if (!button || !wheel) return;

    birthdaySpinInProgress = true;
    setButtonLoading(button, true, "Spinning...");

    try {
      const { data, error } = await db.rpc("spin_birthday_wheel");

      if (error) throw error;

      const result = Array.isArray(data) ? data[0] : data;

      if (!result || !result.prize_title) {
        throw new Error("The spin completed, but no prize was returned.");
      }

      const prize = birthdayPrizes.find(
        item => item.title === result.prize_title
      );

      if (!prize) {
        throw new Error(
          "Your prize was saved, but it could not be matched to the wheel display. Refresh the page to view your reward."
        );
      }

      const prizeIndex = birthdayPrizes.findIndex(
        item => item.id === prize.id
      );

      if (prizeIndex === -1) {
        throw new Error(
          "The awarded prize could not be located on the wheel."
        );
      }

      const segmentAngle = 360 / birthdayPrizes.length;

      const prizeMiddle =
        (prizeIndex * segmentAngle) + (segmentAngle / 2);

      const finalRotation =
        360 * 5 + (360 - prizeMiddle);

      wheel.style.transform = `rotate(${finalRotation}deg)`;

      await new Promise(resolve => setTimeout(resolve, 4200));

      renderBirthdayResult(prize, result);

      await loadBadgeCollection();

      const { data: updatedRewards, error: updatedRewardsError } = await db
        .from("student_rewards")
        .select(`
          id,
          title,
          description,
          coupon_code,
          status,
          source,
          awarded_at,
          expires_at,
          reward_type,
          reward_value,
          delivery_status,
          delivered_at
        `)
        .eq("student_id", currentUser.id)
        .order("awarded_at", { ascending: false });

      if (updatedRewardsError) throw updatedRewardsError;

      birthdayRewards = updatedRewards || [];
      renderStudentRewards(birthdayRewards);

      await updateBirthdayEligibility();

    } catch (error) {
      console.error("Birthday spin error:", error);

      const message = $("birthdayEligibilityMessage");

      if (message) {
        message.textContent =
          error.message ||
          "The birthday spin could not be completed. Please refresh the page.";
        message.classList.add("error-message");
      }

      try {
        await loadBirthdayRewards();
      } catch (refreshError) {
        console.error("Birthday reward refresh error:", refreshError);
      }

    } finally {
      birthdaySpinInProgress = false;

      const currentButton = $("birthdaySpinButton");

      if (currentButton && !currentButton.disabled) {
        currentButton.textContent = "🎁 Spin the Birthday Wheel";
      }
    }
  }

  document.addEventListener("click", event => {
    const button = event.target.closest("#birthdaySpinButton");

    if (!button) return;

    spinBirthdayWheel();
  });

  showBirthdayUnavailable();

  // ==================================================
  // 28. AUTHENTICATION EVENTS
  // ==================================================

  function scheduleSessionRefresh() {
    if (authChangeTimer !== null) {
      clearTimeout(authChangeTimer);
    }

    authChangeTimer = setTimeout(() => {
      authChangeTimer = null;
      refreshSession();
    }, 0);
  }

  // ==================================================
  // 29. AUTOMATIC BOOKING HISTORY REFRESH
  // ==================================================

  setInterval(() => {
    if (
      currentUser &&
      document.visibilityState === "visible" &&
      $("studentDashboard") &&
      !$("studentDashboard").hidden
    ) {
      loadBookingHistory();
    }
  }, 30000);

  // ==================================================
  // 30. INITIALIZE APPLICATION
  // ==================================================
  // Load published study resources for logged-out visitors too.
  loadResources();
  if (!db) {
    showLoggedOut();

    setMessage(
      "signupMessage",
      "Supabase could not connect. Check the project URL and publishable key.",
      true
    );

  } else {
    db.auth.onAuthStateChange((event, session) => {
      if (!authInitialized) return;

      currentUser = session?.user || null;

      if (event === "TOKEN_REFRESHED") return;

      if (
        event === "SIGNED_IN" ||
        event === "SIGNED_OUT" ||
        event === "USER_UPDATED" ||
        event === "PASSWORD_RECOVERY"
      ) {
        scheduleSessionRefresh();
      }
    });

    refreshSession().finally(() => {
      authInitialized = true;
    });
  }
});
