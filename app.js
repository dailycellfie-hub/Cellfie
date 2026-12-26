
/*
  CELLFIE FRONT END

  SUPABASE SETUP:
  1. Add your Supabase project URL.
  2. Add your Supabase anon/publishable key.
  3. Run the current Cellfie schema.sql.
  4. Configure and test Row Level Security.

  SECURITY:
  - Never place a service-role key here.
  - Never put AI provider or payment secrets here.
  - Admin access must be enforced by the database/server.
  - Challenge scoring and birthday rewards must be server-side.

  CURRENT DATABASE TABLES:
  profiles
  resources
  questions
  answers
  saved_resources
  chat_sessions
  chat_messages
  bookings

  FUTURE SERVER FUNCTIONS:
  biology-tutor
  get_published_weekly_challenge
  submit_weekly_challenge
  get_weekly_leaderboard
  claim_birthday_reward
*/

document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  // ==================================================
  // 1. CONFIGURATION
  // ==================================================

  const SUPABASE_URL = "https://dsiqvnxktwjvjedrcovn.supabase.co";
const SUPABASE_ANON_KEY = sb_publishable_5PICLM9ltxkXXBjCAsDcRw_cvrcmZQ6;

  const hasSupabaseConfig =
    !!window.supabase &&
    SUPABASE_URL.startsWith("https://") &&
    !SUPABASE_URL.includes("YOUR_") &&
    !SUPABASE_ANON_KEY.includes("YOUR_");

  const db = hasSupabaseConfig
    ? window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_ANON_KEY
      )
    : null;

  const $ = (id) => document.getElementById(id);

  let currentUser = null;
  let currentProfile = null;
  let resourcesCache = [];
  let savedResourceIds = new Set();
  let activeChatSession = null;
  let authRefreshRunning = false;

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
      setMessage(
        messageId,
        "Connect Supabase before using " + actionName + ".",
        true
      );
      return false;
    }

    if (!currentUser) {
      setMessage(
        messageId,
        "Log in before using " + actionName + ".",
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

  function showLoggedOut() {
    if ($("accountForms")) $("accountForms").hidden = false;
    if ($("accountDashboard")) $("accountDashboard").hidden = true;
    if ($("welcomeName")) $("welcomeName").textContent = "student";
    if ($("profileEmail")) $("profileEmail").textContent = "";

    if ($("adminPanel")) $("adminPanel").hidden = true;

    savedResourceIds.clear();
    activeChatSession = null;

    updateSaveButtons();
    showChallengeUnavailable();
    showBirthdayUnavailable();
    showLeaderboardUnavailable();
  }

  function showDashboard(profile) {
    if ($("accountForms")) $("accountForms").hidden = true;
    if ($("accountDashboard")) $("accountDashboard").hidden = false;

    const displayName =
      profile?.display_name ||
      currentUser?.user_metadata?.display_name ||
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

    // The current profiles table only stores display_name.
    // Do not try to write grade or birthday columns that do not exist.

    loadSavedResources();
    loadDashboardActivity();
    loadBadgeCollection();
  }

  // ==================================================
  // 3. FOOTER YEAR
  // ==================================================

  if ($("currentYear")) {
    $("currentYear").textContent = new Date().getFullYear();
  }

  // ==================================================
  // 4. MOBILE NAVIGATION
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

  document.querySelectorAll("#mainNav a").forEach((link) => {
    link.addEventListener("click", () => {
      $("mainNav")?.classList.remove("open");
      $("menuToggle")?.setAttribute("aria-expanded", "false");
    });
  });

  // ==================================================
  // 5. RESOURCE SEARCH AND FILTERING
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
  // 6. LOAD PUBLISHED RESOURCES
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

      const description = card.querySelector(
        ".resource-description"
      );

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

      const saveButton = card.querySelector(
        ".save-resource-button"
      );

      if (saveButton) {
        saveButton.dataset.resourceId = resource.id;
        saveButton.disabled = false;
      }
    });

    updateSaveButtons();
  }

  // ==================================================
  // 7. GOOGLE DOCS LINK VALIDATION
  // ==================================================

  document.querySelectorAll(".resource-link").forEach((link) => {
    link.addEventListener("click", (event) => {
      const url = link.getAttribute("href");

      if (!url || url === "#") {
        event.preventDefault();

        alert(
          "This study resource does not have a document link yet."
        );
      }
    });
  });

  // ==================================================
  // 8. DASHBOARD TABS
  // ==================================================

  document.querySelectorAll("[data-dashboard-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.dashboardTab;

      document.querySelectorAll("[data-dashboard-tab]").forEach((item) => {
        item.classList.toggle("active", item === tab);
      });

      document.querySelectorAll("[data-dashboard-panel]").forEach((panel) => {
        panel.hidden =
          panel.dataset.dashboardPanel !== target;
      });
    });
  });

  // ==================================================
  // 9. AUTHENTICATION AND STUDENT ACCOUNTS
  // ==================================================

  async function refreshSession() {
    if (!db) {
      currentUser = null;
      currentProfile = null;
      showLoggedOut();

      setMessage(
        "signupMessage",
        "Connect Supabase to enable student accounts."
      );

      return;
    }

    if (authRefreshRunning) return;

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

      const { data: profile, error: profileError } = await db
        .from("profiles")
        .select("id,display_name,created_at")
        .eq("id", currentUser.id)
        .maybeSingle();

      if (profileError) throw profileError;

      currentProfile = profile || null;

      showDashboard(currentProfile);

      // The current schema has no admin role column.
      // Therefore, the admin interface stays hidden.
      if ($("adminPanel")) {
        $("adminPanel").hidden = true;
      }

      await loadResources();
    } catch (error) {
      showError(error, "Session refresh error");
      showLoggedOut();
    } finally {
      authRefreshRunning = false;
    }
  }

  // SIGN UP

  $("signupForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!db) {
      return setMessage(
        "signupMessage",
        "Supabase is not connected. Add your project URL and public key.",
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
        setMessage("signupMessage", "Your account has been created.");

        currentUser = data.user;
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

  // LOGIN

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
      const { error } = await db.auth.signInWithPassword({
        email: $("loginEmail")?.value.trim() || "",
        password: $("loginPassword")?.value || ""
      });

      if (error) throw error;

      setMessage("loginMessage", "Login successful.");
      await refreshSession();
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

  // PASSWORD RESET

  $("showReset")?.addEventListener("click", () => {
    const panel = $("resetPasswordPanel");
    if (!panel) return;

    panel.hidden = !panel.hidden;
  });

  $("sendResetButton")?.addEventListener("click", async () => {
    if (!db) {
      return setMessage(
        "resetMessage",
        "Supabase is not connected.",
        true
      );
    }

    const email = $("resetEmail")?.value.trim() || "";

    if (!email) {
      return setMessage(
        "resetMessage",
        "Enter your account email.",
        true
      );
    }

    try {
      const { error } = await db.auth.resetPasswordForEmail(
        email,
        {
          redirectTo:
            window.location.origin + window.location.pathname
        }
      );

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

  // LOGOUT

  $("logoutButton")?.addEventListener("click", async () => {
    if (!db) return;

    try {
      const { error } = await db.auth.signOut();

      if (error) throw error;

      currentUser = null;
      currentProfile = null;

      showLoggedOut();
    } catch (error) {
      alert(error.message || "Could not log out.");
    }
  });

  // PROFILE UPDATE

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
  // 10. SAVED RESOURCES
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
        $("savedNotesCount").textContent =
          savedResourceIds.size;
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

      const title = resource?.title || "Saved study resource";

      return `
        <div class="saved-item">
          <span>${escapeHtml(title)}</span>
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
      button.textContent = isSaved
        ? "♥ Saved"
        : "♡ Save resource";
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
  // 11. PRIVATE QUESTIONS AND ANSWERS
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
            · ${escapeHtml(formatDate(item.created_at.slice(0, 10)))}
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
  // 12. BOOKINGS AND STUDENT ACTIVITY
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
        duration,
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
            ${escapeHtml(booking.duration)} minutes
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
  // 13. BADGES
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
  // 14. TUTORING BOOKING REQUESTS
  // ==================================================

  function setMinimumBookingDate() {
    const dateInput = $("sessionDate");
    if (!dateInput) return;

    const now = new Date();
    const localDate = new Date(
      now.getTime() - now.getTimezoneOffset() * 60000
    ).toISOString().slice(0, 10);

    dateInput.min = localDate;
  }

  setMinimumBookingDate();

  // The current schema does not contain availability_slots.
  // This is a booking request form, not a live availability calendar.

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
    const duration = Number($("sessionLength")?.value);
    const topic = $("sessionType")?.value.trim() || "";

    if (!sessionDate || !sessionTime || !topic) {
      return setMessage(
        "bookingMessage",
        "Complete the date, preferred time, and tutoring topic.",
        true
      );
    }

    if (![30, 60, 90].includes(duration)) {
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
          duration,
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
  // 15. WEEKLY CHALLENGES
  // ==================================================

  function showChallengeUnavailable() {
    if ($("challengeArea")) {
      $("challengeArea").innerHTML = "";
    }

    if ($("challengeMessage")) {
      setMessage(
        "challengeMessage",
        "Weekly challenges are not connected yet. The challenge database tables and secure scoring functions still need to be created."
      );
    }

    if ($("loadChallengeButton")) {
      $("loadChallengeButton").disabled = true;
      $("loadChallengeButton").textContent = "Coming soon";
    }
  }

  $("loadChallengeButton")?.addEventListener("click", () => {
    showChallengeUnavailable();
  });

  // Do not calculate scores or accept attempts in browser code.
  // A secure server function must enforce the weekly attempt limit.

  // ==================================================
  // 16. LEADERBOARD
  // ==================================================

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

  showLeaderboardUnavailable();

  // ==================================================
  // 17. BIRTHDAY REWARDS
  // ==================================================

  function showBirthdayUnavailable() {
    if ($("birthdayMessage")) {
      setMessage(
        "birthdayMessage",
        "Birthday rewards are not connected yet. Eligibility, annual limits, and reward records need secure database functions."
      );
    }

    if ($("birthdaySpinButton")) {
      $("birthdaySpinButton").disabled = true;
      $("birthdaySpinButton").textContent = "Coming soon";
    }
  }

  showBirthdayUnavailable();

  // ==================================================
  // 18. ADMIN DASHBOARD
  // ==================================================

  function protectAdminDashboard() {
    // The current profiles schema has no role column.
    // Never reveal admin controls based on a browser-side flag.
    // Admin authorization must be added to the database and server.

    if ($("adminPanel")) {
      $("adminPanel").hidden = true;
    }
  }

  protectAdminDashboard();

  // ==================================================
  // 19. AI BIOLOGY TUTOR
  // ==================================================

  function createTutorInterface() {
    if ($("aiTutorSection")) return;

    const questionsSection = $("questions");
    if (!questionsSection) return;

    const section = document.createElement("section");

    section.className = "section";
    section.id = "aiTutorSection";

    section.innerHTML = `
      <div class="section-heading">
        <p class="eyebrow">CELLFIE STUDY SUPPORT</p>
        <h2>Biology study tutor</h2>
        <p>Ask a biology question and get help understanding the concept.</p>
      </div>

      <div class="panel">
        <div
          id="aiTutorConversation"
          aria-live="polite"
          aria-label="Tutor conversation"
        >
          <div class="challenge-explanation">
            <strong>Cellfie tutor</strong>
            <p>
              Your biology study tutor will be available after
              its secure AI server connection is configured.
            </p>
          </div>
        </div>

        <form id="aiTutorForm" class="form-stack">
          <label for="aiTutorInput">Your biology question</label>

          <textarea
            id="aiTutorInput"
            rows="3"
            maxlength="2000"
            placeholder="Ask a biology question..."
            required
          ></textarea>

          <button class="button primary" type="submit">
            Ask the tutor
          </button>

          <p
            class="form-message"
            id="aiTutorMessage"
            role="status"
          ></p>
        </form>

        <p class="small-note">
          AI responses require a protected server function.
          Never put an AI provider secret in this website's JavaScript.
        </p>
      </div>
    `;

    questionsSection.insertAdjacentElement("afterend", section);

    $("aiTutorForm")?.addEventListener("submit", sendTutorMessage);
  }

  async function loadChatHistory(sessionId) {
    if (!db || !currentUser || !sessionId) return;

    const conversation = $("aiTutorConversation");
    if (!conversation) return;

    const { data, error } = await db
      .from("chat_messages")
      .select("sender,message,created_at")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true });

    if (error) {
      showError(error, "Chat history error");
      return;
    }

    conversation.innerHTML = "";

    (data || []).forEach((message) => {
      appendChatMessage(
        message.sender === "student" ? "You" : "Cellfie tutor",
        message.message
      );
    });
  }

  function appendChatMessage(label, message) {
    const conversation = $("aiTutorConversation");
    if (!conversation) return;

    const wrapper = document.createElement("div");
    wrapper.className = "challenge-explanation";

    const heading = document.createElement("strong");
    heading.textContent = label;

    const paragraph = document.createElement("p");
    paragraph.textContent = message;

    wrapper.append(heading, paragraph);
    conversation.appendChild(wrapper);
  }

  async function createChatSession(firstMessage) {
    const title = firstMessage.slice(0, 70);

    const { data, error } = await db
      .from("chat_sessions")
      .insert({
        student_id: currentUser.id,
        title
      })
      .select("id")
      .single();

    if (error) throw error;

    activeChatSession = data.id;
    return data.id;
  }

  async function saveChatMessage(sessionId, sender, message) {
    const { error } = await db
      .from("chat_messages")
      .insert({
        session_id: sessionId,
        sender,
        message
      });

    if (error) throw error;
  }

  async function sendTutorMessage(event) {
    event.preventDefault();

    if (!requireLogin("aiTutorMessage", "the biology tutor")) return;

    const input = $("aiTutorInput");
    const prompt = input?.value.trim() || "";

    if (!prompt) {
      return setMessage(
        "aiTutorMessage",
        "Enter a biology question first.",
        true
      );
    }

    const button = $("aiTutorForm").querySelector(
      'button[type="submit"]'
    );

    setButtonLoading(button, true, "Thinking...");

    try {
      if (!activeChatSession) {
        await createChatSession(prompt);
      }

      await saveChatMessage(
        activeChatSession,
        "student",
        prompt
      );

      appendChatMessage("You", prompt);

      const { data, error } = await db.functions.invoke(
        "biology-tutor",
        {
          body: {
            message: prompt,
            session_id: activeChatSession
          }
        }
      );

      if (error) {
        throw new Error(
          "The secure AI tutor service is not configured yet."
        );
      }

      const reply = data?.reply;

      if (!reply || typeof reply !== "string") {
        throw new Error(
          "The AI tutor did not return a valid response."
        );
      }

      await saveChatMessage(
        activeChatSession,
        "assistant",
        reply
      );

      appendChatMessage("Cellfie tutor", reply);

      input.value = "";

      setMessage(
        "aiTutorMessage",
        "Response received."
      );
    } catch (error) {
      setMessage(
        "aiTutorMessage",
        error.message || "The tutor could not respond.",
        true
      );
    } finally {
      setButtonLoading(button, false);
    }
  }

  createTutorInterface();

  // ==================================================
  // 20. INITIALIZE APPLICATION
  // ==================================================

  if (!db) {
    showLoggedOut();

    setMessage(
      "signupMessage",
      "Supabase is not connected. Student accounts and saved data are unavailable."
    );

    showChallengeUnavailable();
    showBirthdayUnavailable();
    showLeaderboardUnavailable();
  } else {
    refreshSession();

    db.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user || null;

      // Delay avoids running database work inside the auth callback.
      setTimeout(() => {
        refreshSession();
      }, 0);
    });
  }

  // Load static page filtering even before Supabase is connected.
  filterResources();

});
