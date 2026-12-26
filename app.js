
/*
  CELLFIE FRONT END

  - Supabase authentication
  - Student dashboard
  - Study resources and saved resources
  - Private biology questions
  - Tutoring booking requests
  - Student question history

  AI tutor has been removed.
  Admin controls remain protected until secure
  server-side admin permissions are configured.
*/

document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  // ==================================================
  // 1. CONFIGURATION
  // ==================================================

  const SUPABASE_URL =
    "https://dsiqvnxktwjvjedrcovn.supabase.co";

  const SUPABASE_ANON_KEY =
    "sb_publishable_5PICLM9ltxkXXBjCAsDcRw_cvrcmZQ6";

  const db = window.supabase?.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
  ) || null;

  const $ = (id) => document.getElementById(id);

  let currentUser = null;
  let currentProfile = null;
  let resourcesCache = [];
  let savedResourceIds = new Set();
  let authRefreshRunning = false;
  let authInitialized = false;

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
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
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

    const date = new Date(value + "T00:00:00");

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

  function setButtonLoading(button, loading, loadingText = "Please wait...") {
    if (!button) return;

    if (loading) {
      button.dataset.originalText = button.textContent;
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

  // ==================================================
  // 3. ACCOUNT SCREEN DISPLAY
  // ==================================================

  function showLoggedOut() {
    const forms = $("accountForms");
    const dashboard = $("accountDashboard");

    if (forms) {
      forms.hidden = false;
      forms.style.display = "";
    }

    if (dashboard) {
      dashboard.hidden = true;
      dashboard.style.display = "none";
    }

    if ($("welcomeName")) {
      $("welcomeName").textContent = "student";
    }

    if ($("profileEmail")) {
      $("profileEmail").textContent = "";
    }

    if ($("adminPanel")) {
      $("adminPanel").hidden = true;
    }

    savedResourceIds.clear();
    updateSaveButtons();

    showChallengeUnavailable();
    showBirthdayUnavailable();
    showLeaderboardUnavailable();
  }

  function showDashboard(profile) {
    const forms = $("accountForms");
    const dashboard = $("accountDashboard");

    if (forms) {
      forms.hidden = true;
      forms.style.display = "none";
    }

    if (dashboard) {
      dashboard.hidden = false;
      dashboard.style.display = "block";
    }

    const displayName =
      profile?.display_name ||
      currentUser?.user_metadata?.display_name ||
      currentUser?.email?.split("@")[0] ||
      "student";

    if ($("welcomeName")) {
      $("welcomeName").textContent = displayName;
    }

    if ($("editProfileName")) {
      $("editProfileName").value = displayName;
    }

    if ($("profileEmail")) {
      $("profileEmail").textContent = currentUser?.email || "";
    }

    if ($("adminPanel")) {
      $("adminPanel").hidden = true;
    }

    loadSavedResources();
    loadDashboardActivity();
    loadBadgeCollection();
  }

  // ==================================================
  // 4. FOOTER AND NAVIGATION
  // ==================================================

  if ($("currentYear")) {
    $("currentYear").textContent = new Date().getFullYear();
  }

  $("menuToggle")?.addEventListener("click", () => {
    const navigation = $("mainNav");
    if (!navigation) return;

    const isOpen = navigation.classList.toggle("open");

    $("menuToggle").setAttribute(
      "aria-expanded",
      String(isOpen)
    );
  });

  document.querySelectorAll("#mainNav a").forEach((link) => {
    link.addEventListener("click", () => {
      $("mainNav")?.classList.remove("open");
      $("menuToggle")?.setAttribute("aria-expanded", "false");
    });
  });

  // ==================================================
  // 5. DASHBOARD TABS
  // ==================================================

  document.querySelectorAll("[data-dashboard-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.dashboardTab;

      document.querySelectorAll("[data-dashboard-tab]").forEach((item) => {
        item.classList.toggle("active", item === tab);
      });

      document.querySelectorAll("[data-dashboard-panel]").forEach((panel) => {
        panel.hidden = panel.dataset.dashboardPanel !== target;
      });
    });
  });

  // ==================================================
  // 6. RESOURCE SEARCH
  // ==================================================

  function filterResources() {
    const searchTerm =
      ($("resourceSearch")?.value || "").trim().toLowerCase();

    const selectedCategory =
      $("categoryFilter")?.value || "all";

    document.querySelectorAll(".resource-card").forEach((card) => {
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
  // 7. LOAD RESOURCES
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

    document.querySelectorAll(".resource-card").forEach((card) => {
      const title = getResourceTitle(card);

      const resource = resourcesCache.find(
        (item) => slugify(item.title) === slugify(title)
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
        link.removeAttribute("aria-disabled");
      }

      const saveButton = card.querySelector(".save-resource-button");

      if (saveButton) {
        saveButton.dataset.resourceId = resource.id;
        saveButton.disabled = false;
      }
    });

    updateSaveButtons();
  }

  document.querySelectorAll(".resource-link").forEach((link) => {
    link.addEventListener("click", (event) => {
      const url = link.getAttribute("href");

      if (!url || url === "#") {
        event.preventDefault();
        alert("This study resource does not have a document link yet.");
      }
    });
  });

  // ==================================================
  // 8. AUTHENTICATION AND SESSION
  // ==================================================

  async function refreshSession() {
    if (!db || authRefreshRunning) return;

    authRefreshRunning = true;

    try {
      const { data, error } = await db.auth.getSession();

      if (error) throw error;

      currentUser = data?.session?.user || null;

      if (!currentUser) {
        currentProfile = null;
        showLoggedOut();
        return;
      }

      /*
        IMPORTANT:
        Profile loading is optional for login.
        A profile permission error must not log out
        a user whose Supabase authentication succeeded.
      */

      currentProfile = {
        display_name:
          currentUser.user_metadata?.display_name ||
          currentUser.email?.split("@")[0] ||
          "student"
      };

      try {
        const { data: profile, error: profileError } = await db
          .from("profiles")
          .select("id,display_name,created_at")
          .eq("id", currentUser.id)
          .maybeSingle();

        if (profileError) {
          showError(profileError, "Profile loading error");
        } else if (profile) {
          currentProfile = profile;
        }
      } catch (profileError) {
        showError(profileError, "Profile loading error");
      }

      // Always show the dashboard after successful authentication.
      showDashboard(currentProfile);

      await loadResources();

    } catch (error) {
      showError(error, "Session refresh error");

      setMessage(
        "loginMessage",
        "Your session could not be loaded. Please refresh and try again.",
        true
      );

      currentUser = null;
      currentProfile = null;
      showLoggedOut();

    } finally {
      authRefreshRunning = false;
    }
  }

  // ==================================================
  // 9. SIGN UP
  // ==================================================

  $("signupForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!db) {
      return setMessage(
        "signupMessage",
        "Supabase is not connected.",
        true
      );
    }

    const button = $("signupForm").querySelector(
      'button[type="submit"]'
    );

    const displayName = $("signupName")?.value.trim() || "";
    const email = $("signupEmail")?.value.trim() || "";
    const password = $("signupPassword")?.value || "";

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

    setButtonLoading(button, true, "Creating account...");

    try {
      const { data, error } = await db.auth.signUp({
        email,
        password,
        options: {
          data: {
            display_name: displayName
          }
        }
      });

      if (error) throw error;

      if (data.session) {
        currentUser = data.user;
        await refreshSession();

        setMessage(
          "signupMessage",
          "Your account has been created successfully."
        );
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
  // 10. LOGIN
  // ==================================================

  $("loginForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!db) {
      return setMessage(
        "loginMessage",
        "Supabase is not connected.",
        true
      );
    }

    const button = $("loginForm").querySelector(
      'button[type="submit"]'
    );

    setButtonLoading(button, true, "Logging in...");

    try {
      const { data, error } = await db.auth.signInWithPassword({
        email: $("loginEmail")?.value.trim() || "",
        password: $("loginPassword")?.value || ""
      });

      if (error) throw error;

      currentUser = data.user;

      setMessage("loginMessage", "Login successful. Loading your dashboard...");

      await refreshSession();

      if (currentUser && $("accountDashboard")) {
        setMessage("loginMessage", "Your dashboard is ready.");

        $("accountDashboard").scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      }

    } catch (error) {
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
  // 11. PASSWORD RESET
  // ==================================================

  $("showReset")?.addEventListener("click", () => {
    const panel = $("resetPasswordPanel");
    if (!panel) return;

    panel.hidden = !panel.hidden;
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
        error.message || "Could not send the reset email.",
        true
      );
    }
  });

  // ==================================================
  // 12. LOGOUT
  // ==================================================

  $("logoutButton")?.addEventListener("click", async () => {
    if (!db) return;

    try {
      const { error } = await db.auth.signOut();

      if (error) throw error;

      currentUser = null;
      currentProfile = null;

      showLoggedOut();

      window.scrollTo({
        top: 0,
        behavior: "smooth"
      });

    } catch (error) {
      alert(error.message || "Could not log out.");
    }
  });

  // ==================================================
  // 13. PROFILE UPDATE
  // ==================================================

  $("profileForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!requireLogin("profileMessage", "profile editing")) return;

    const display_name =
      $("editProfileName")?.value.trim() || "";

    if (display_name.length < 2) {
      return setMessage(
        "profileMessage",
        "Your display name must contain at least two characters.",
        true
      );
    }

    const button = $("profileForm").querySelector(
      'button[type="submit"]'
    );

    setButtonLoading(button, true, "Saving...");

    try {
      const { error } = await db
        .from("profiles")
        .update({ display_name })
        .eq("id", currentUser.id);

      if (error) throw error;

      currentProfile = {
        ...currentProfile,
        display_name
      };

      if ($("welcomeName")) {
        $("welcomeName").textContent = display_name;
      }

      setMessage("profileMessage", "Your profile has been updated.");

    } catch (error) {
      setMessage(
        "profileMessage",
        error.message || "Could not update your profile.",
        true
      );
    } finally {
      setButtonLoading(button, false);
    }
  });

  // ==================================================
  // 14. SAVED RESOURCES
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
        (data || []).map((row) => row.resource_id)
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

    container.innerHTML = rows.map((row) => {
      const resource = resourcesCache.find(
        (item) => item.id === row.resource_id
      );

      return `
        <div class="saved-item">
          <span>${escapeHtml(resource?.title || "Saved study resource")}</span>
          <button
            class="text-button unsave-resource"
            type="button"
            data-resource-id="${escapeHtml(row.resource_id)}"
          >
            Remove
          </button>
        </div>
      `;
    }).join("");
  }

  function updateSaveButtons() {
    document.querySelectorAll(".save-resource-button").forEach((button) => {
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

  document.addEventListener("click", (event) => {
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
  // 15. PRIVATE QUESTIONS
  // ==================================================

  $("questionForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!requireLogin("questionMessage", "private questions")) return;

    const topic = $("questionTopic")?.value.trim() || "";
    const question = $("questionText")?.value.trim() || "";

    if (!topic || !question) {
      return setMessage(
        "questionMessage",
        "Complete both fields before submitting.",
        true
      );
    }

    const button = $("questionForm").querySelector(
      'button[type="submit"]'
    );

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
        error.message || "Could not submit your question.",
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
      ${data.map((item) => `
        <article class="challenge-explanation">
          <strong>${escapeHtml(item.topic)}</strong>
          <p>${escapeHtml(item.question)}</p>
          <p class="small-note">
            Status: ${escapeHtml(item.status)}
            · ${escapeHtml(formatDate(item.created_at?.slice(0, 10)))}
          </p>
          ${(item.answers || []).map((answer) => `
            <div class="notice">
              <strong>Response</strong>
              <p>${escapeHtml(answer.answer)}</p>
            </div>
          `).join("")}
        </article>
      `).join("")}
    `;
  }

  // ==================================================
  // 16. BOOKINGS
  // ==================================================

  async function loadBookingHistory() {
    if (!db || !currentUser) return;

    const container = $("bookingHistory");
    if (!container) return;

    const { data, error } = await db
      .from("bookings")
      .select(`
        id,
        session_date,
        session_time,
        duration_minutes,
        topic,
        status,
        created_at
      `)
      .eq("student_id", currentUser.id)
      .order("created_at", { ascending: false })
      .limit(20);

    if (error) {
      showError(error, "Booking history error");
      container.textContent = "Could not load booking history.";
      return;
    }

    if (!data?.length) {
      container.innerHTML =
        "<h4>Tutoring bookings</h4><p>You do not have any booking requests yet.</p>";
      return;
    }

    container.innerHTML = `
      <h4>Tutoring bookings</h4>
      ${data.map((booking) => `
        <article class="challenge-explanation">
          <strong>${escapeHtml(booking.topic || "Tutoring session")}</strong>
          <p>
            ${escapeHtml(formatDate(booking.session_date))}
            · ${escapeHtml(formatTime(booking.session_time))}
          </p>
          <p>
            ${escapeHtml(booking.duration_minutes)} minutes
            · Status: ${escapeHtml(booking.status)}
          </p>
        </article>
      `).join("")}
    `;
  }

  async function loadDashboardActivity() {
    await Promise.all([
      loadQuestionHistory(),
      loadBookingHistory()
    ]);
  }

  // ==================================================
  // 17. BADGES
  // ==================================================

  async function loadBadgeCollection() {
    if ($("earnedBadgesCount")) {
      $("earnedBadgesCount").textContent = "—";
    }

    if ($("badgeCollection")) {
      $("badgeCollection").textContent =
        "Badge tracking will be available after the badge tables are added to the database.";
    }
  }

  // ==================================================
  // 18. TUTORING REQUEST FORM
  // ==================================================

  function setMinimumBookingDate() {
    const dateInput = $("sessionDate");
    if (!dateInput) return;

    const now = new Date();

    dateInput.min = new Date(
      now.getTime() - now.getTimezoneOffset() * 60000
    ).toISOString().slice(0, 10);
  }

  setMinimumBookingDate();

  $("sessionDate")?.addEventListener("change", () => {
    setMessage(
      "bookingMessage",
      "Choose a preferred time. Your request will remain pending until reviewed."
    );
  });

  $("sessionLength")?.addEventListener("change", () => {
    setMessage(
      "bookingMessage",
      "Your selected session length will be included in the request."
    );
  });

  $("bookingForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!requireLogin("bookingMessage", "tutoring bookings")) return;

    const sessionDate = $("sessionDate")?.value || "";
    const sessionTime = $("sessionTime")?.value || "";
    const durationMinutes = Number($("sessionLength")?.value);
    const topic = $("sessionType")?.value.trim() || "";

    if (!sessionDate || !sessionTime || !topic) {
      return setMessage(
        "bookingMessage",
        "Complete the date, preferred time, and tutoring topic.",
        true
      );
    }

    if (![60, 90].includes(durationMinutes)) {
      return setMessage(
        "bookingMessage",
        "Choose a valid session length.",
        true
      );
    }

    const selectedDate = new Date(sessionDate + "T00:00:00");
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (selectedDate < today) {
      return setMessage(
        "bookingMessage",
        "Choose a future date.",
        true
      );
    }

    const button = $("bookingForm").querySelector(
      'button[type="submit"]'
    );

    setButtonLoading(button, true, "Sending request...");

    try {
      const { error } = await db
        .from("bookings")
        .insert({
          student_id: currentUser.id,
          session_date: sessionDate,
          session_time: sessionTime,
          duration_minutes: durationMinutes,
          topic
        });

      if (error) throw error;

      $("bookingForm").reset();

      setMessage(
        "bookingMessage",
        "Your tutoring request has been submitted and is pending review. This does not confirm a booking or process payment."
      );

      await loadBookingHistory();

    } catch (error) {
      setMessage(
        "bookingMessage",
        error.message || "Could not submit your booking request.",
        true
      );
    } finally {
      setButtonLoading(button, false);
    }
  });

  // ==================================================
  // 19. UNFINISHED FEATURES
  // ==================================================

  function showChallengeUnavailable() {
    if ($("challengeArea")) {
      $("challengeArea").innerHTML = "";
    }

    setMessage(
      "challengeMessage",
      "Weekly challenges are not connected yet."
    );

    if ($("loadChallengeButton")) {
      $("loadChallengeButton").disabled = true;
      $("loadChallengeButton").textContent = "Coming soon";
    }
  }

  function showLeaderboardUnavailable() {
    if ($("leaderboardList")) {
      $("leaderboardList").innerHTML =
        "<li>The leaderboard will appear after challenge scoring is connected.</li>";
    }

    if ($("myRank")) {
      $("myRank").textContent =
        "Personal rankings are not available yet.";
    }
  }

  function showBirthdayUnavailable() {
    setMessage(
      "birthdayMessage",
      "Birthday rewards are not connected yet."
    );

    if ($("birthdaySpinButton")) {
      $("birthdaySpinButton").disabled = true;
      $("birthdaySpinButton").textContent = "Coming soon";
    }
  }

  $("loadChallengeButton")?.addEventListener("click", () => {
    showChallengeUnavailable();
  });

  // ==================================================
  // 20. ADMIN PANEL
  // ==================================================

  /*
    The admin panel stays hidden until secure admin
    authorization is implemented on the server.

    A successful student login does not automatically
    grant administrative privileges.
  */

  function protectAdminDashboard() {
    if ($("adminPanel")) {
      $("adminPanel").hidden = true;
    }
  }

  protectAdminDashboard();

  // ==================================================
  // 21. INITIALIZE
  // ==================================================

  if (!db) {
    showLoggedOut();

    setMessage(
      "signupMessage",
      "Supabase could not connect. Check the project URL and publishable key.",
      true
    );

    showChallengeUnavailable();
    showBirthdayUnavailable();
    showLeaderboardUnavailable();

  } else {
    showLoggedOut();

    // Restore an existing login when the page opens.
    refreshSession();

    // React to login, logout, and token refresh events.
    db.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user || null;

      // Run outside the authentication callback to avoid
      // blocking Supabase's internal auth processing.
      setTimeout(() => {
        if (authInitialized) {
          refreshSession();
        } else {
          authInitialized = true;
          refreshSession();
        }
      }, 0);
    });
  }

  filterResources();

});
