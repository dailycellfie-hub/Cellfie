/*
  CELLFIE FRONT END
  Student accounts + secure admin question dashboard.
  AI tutor removed. Students receive manual responses.
*/

document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  // ==================================================
  // 1. CONFIGURATION
  // ==================================================

  const SUPABASE_URL = "https://dsiqvnxktwjvjedrcovn.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_5PICLM9ltxkXXBjCAsDcRw_cvrcmZQ6";

  let db = null;

  if (
    window.supabase &&
    SUPABASE_URL.startsWith("https://") &&
    SUPABASE_ANON_KEY.startsWith("sb_publishable_")
  ) {
    try {
      db = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_ANON_KEY
      );
    } catch (error) {
      console.error("Supabase initialization failed:", error);
    }
  }

  const $ = (id) => document.getElementById(id);

  let currentUser = null;
  let currentProfile = null;
  let isAdmin = false;
  let resourcesCache = [];
  let savedResourceIds = new Set();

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
  // 3. ACCOUNT DISPLAY
  // ==================================================

  function showLoggedOut() {
    currentUser = null;
    currentProfile = null;
    isAdmin = false;

    if ($("accountForms")) $("accountForms").hidden = false;
    if ($("accountDashboard")) $("accountDashboard").hidden = true;
    if ($("adminPanel")) $("adminPanel").hidden = true;

    if ($("welcomeName")) $("welcomeName").textContent = "student";
    if ($("profileEmail")) $("profileEmail").textContent = "";

    savedResourceIds.clear();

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

    if ($("adminPanel")) {
      $("adminPanel").hidden = !isAdmin;
    }

    loadSavedResources();
    loadDashboardActivity();
    loadBadgeCollection();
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

  document.querySelectorAll("#mainNav a").forEach((link) => {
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

  // ==================================================
  // 8. GOOGLE DOCS LINK VALIDATION
  // ==================================================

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
  // 9. DASHBOARD TABS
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
  // 10. SECURE ADMIN CHECK AND AUTHENTICATION
  // ==================================================

  async function checkAdminStatus() {
    if (!db || !currentUser) {
      isAdmin = false;
      return false;
    }

    try {
      const { data, error } = await db.rpc("is_cellfie_admin");

      if (error) {
        console.error("Admin verification failed:", error);
        alert("Admin check error: " + error.message);
        isAdmin = false;
        return false;
      }

      isAdmin = data === true;

      // TEMPORARY DIAGNOSTIC POPUP
      alert("Admin check result: " + data);

      console.log("Cellfie admin status:", isAdmin);

      return isAdmin;

    } catch (error) {
      console.error("Admin verification failed:", error);
      alert("Admin check error: " + error.message);
      isAdmin = false;
      return false;
    }
  }

  async function refreshSession() {
    if (!db) {
      showLoggedOut();
      setMessage(
        "signupMessage",
        "Connect Supabase to enable student accounts.",
        true
      );
      return;
    }

    try {
      const { data, error } = await db.auth.getSession();
      if (error) throw error;

      currentUser = data?.session?.user || null;

      if (!currentUser) {
        showLoggedOut();
        return;
      }

      await checkAdminStatus();

      currentProfile = null;
      showDashboard(null);

      const { data: profile, error: profileError } = await db
        .from("profiles")
        .select("id,display_name,created_at")
        .eq("id", currentUser.id)
        .maybeSingle();

      if (profileError) {
        console.error("Profile loading error:", profileError);
      } else {
        currentProfile = profile || null;
      }

      showDashboard(currentProfile);

      if (isAdmin) {
        await loadAdminQuestions();
      }

      await loadResources();

    } catch (error) {
      showError(error, "Session refresh error");

      const { data } = await db.auth.getSession().catch(() => ({
        data: null
      }));

      currentUser = data?.session?.user || null;

      if (currentUser) {
        await checkAdminStatus();
        showDashboard(currentProfile);

        if (isAdmin) {
          await loadAdminQuestions();
        }
      } else {
        showLoggedOut();
      }
    }
  }

  // ==================================================
  // 11. SIGN UP
  // ==================================================

  $("signupForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!db) {
      return setMessage("signupMessage", "Supabase is not connected.", true);
    }

    const button = $("signupForm").querySelector('button[type="submit"]');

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
          data: { display_name: displayName }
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

  // ==================================================
  // 12. LOGIN
  // ==================================================

  $("loginForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!db) {
      return setMessage("loginMessage", "Supabase is not connected.", true);
    }

    const button = $("loginForm").querySelector('button[type="submit"]');

    setButtonLoading(button, true, "Logging in...");

    try {
      const { data, error } = await db.auth.signInWithPassword({
        email: $("loginEmail")?.value.trim() || "",
        password: $("loginPassword")?.value || ""
      });

      if (error) throw error;

      currentUser = data.user;
      currentProfile = null;

      await refreshSession();

      setMessage("loginMessage", "Login successful.");
    } catch (error) {
      console.error("Login error:", error);
      setMessage("loginMessage", error.message || "Login failed.", true);
    } finally {
      setButtonLoading(button, false);
    }
  });

  // ==================================================
  // 13. PASSWORD RESET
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
      setMessage("resetMessage", error.message || "Could not send reset email.", true);
    }
  });

  // ==================================================
  // 14. LOGOUT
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
  // 15. PROFILE UPDATE
  // ==================================================

  $("profileForm")?.addEventListener("submit", async (event) => {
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

      currentProfile = { ...currentProfile, display_name };

      if ($("welcomeName")) {
        $("welcomeName").textContent = display_name;
      }

      setMessage("profileMessage", "Your profile has been updated.");
    } catch (error) {
      setMessage("profileMessage", error.message || "Could not update profile.", true);
    } finally {
      setButtonLoading(button, false);
    }
  });

  // ==================================================
  // 16. SAVED RESOURCES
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
        $("savedResourcesList").textContent = "Could not load saved resources.";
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
  // 17. STUDENT QUESTIONS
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
      setMessage("questionMessage", error.message || "Could not submit question.", true);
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
            Status: ${escapeHtml(item.status || "pending")}
            · ${escapeHtml(formatDate(item.created_at))}
          </p>
          ${(item.answers || []).map((answer) => `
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
  // 18. ADMIN QUESTIONS DASHBOARD
  // ==================================================

  async function loadAdminQuestions() {
    const container = $("adminPanel");
    if (!container || !isAdmin || !currentUser) return;

    container.hidden = false;

    container.innerHTML = `
      <div class="admin-dashboard">
        <h2>Cellfie Admin Dashboard</h2>
        <p>Review student biology questions and send responses.</p>
        <button type="button" id="refreshAdminQuestions">
          Refresh questions
        </button>
        <p id="adminQuestionMessage" role="status"></p>
        <div id="adminQuestionsList">
          Loading questions...
        </div>
      </div>
    `;

    $("refreshAdminQuestions")?.addEventListener("click", () => {
      loadAdminQuestions();
    });

    const list = $("adminQuestionsList");

    const { data: questions, error } = await db
      .from("questions")
      .select("id,student_id,topic,question,status,created_at")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Admin question loading error:", error);
      list.textContent =
        "Could not load questions. Check the Supabase admin permissions.";
      return;
    }

    if (!questions?.length) {
      list.textContent = "No student questions have been submitted yet.";
      return;
    }

    const studentIds = [...new Set(
      questions.map((item) => item.student_id).filter(Boolean)
    )];

    let profilesById = {};

    if (studentIds.length) {
      const { data: profiles, error: profileError } = await db
        .from("profiles")
        .select("id,display_name")
        .in("id", studentIds);

      if (profileError) {
        console.error("Student name loading error:", profileError);
      } else {
        (profiles || []).forEach((profile) => {
          profilesById[profile.id] = profile.display_name;
        });
      }
    }

    const questionIds = questions.map((item) => item.id);

    const { data: answers, error: answersError } = await db
      .from("answers")
      .select("id,question_id,answer,created_at")
      .in("question_id", questionIds);

    if (answersError) {
      console.error("Admin answer loading error:", answersError);
    }

    const answersByQuestion = {};

    (answers || []).forEach((answer) => {
      if (!answersByQuestion[answer.question_id]) {
        answersByQuestion[answer.question_id] = [];
      }

      answersByQuestion[answer.question_id].push(answer);
    });

    list.innerHTML = questions.map((item) => {
      const studentName =
        profilesById[item.student_id] || "Student";

      const questionAnswers =
        answersByQuestion[item.id] || [];

      return `
        <article class="admin-question-card"
          style="background:#fff;padding:20px;margin:16px 0;border-radius:14px;border:1px solid #e5dced;">

          <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <strong>${escapeHtml(item.topic)}</strong>
            <span>${escapeHtml(item.status || "pending")}</span>
          </div>

          <p><strong>Student:</strong> ${escapeHtml(studentName)}</p>
          <p><strong>Submitted:</strong> ${escapeHtml(formatDate(item.created_at))}</p>

          <p style="white-space:pre-wrap;">${escapeHtml(item.question)}</p>

          <div class="admin-existing-answers">
            ${questionAnswers.map((answer) => `
              <div class="notice">
                <strong>Previous response</strong>
                <p style="white-space:pre-wrap;">${escapeHtml(answer.answer)}</p>
                <small>${escapeHtml(formatDate(answer.created_at))}</small>
              </div>
            `).join("")}
          </div>

          <form class="admin-answer-form" data-question-id="${escapeHtml(item.id)}">
            <label for="admin-answer-${escapeHtml(item.id)}">
              Write your response
            </label>

            <textarea
              id="admin-answer-${escapeHtml(item.id)}"
              name="answer"
              rows="4"
              required
              maxlength="10000"
              placeholder="Write a helpful biology explanation..."
              style="width:100%;margin:10px 0;padding:12px;border:1px solid #d8cce5;border-radius:10px;"
            ></textarea>

            <button type="submit">Send response</button>
          </form>

        </article>
      `;
    }).join("");

    list.querySelectorAll(".admin-answer-form").forEach((form) => {
      form.addEventListener("submit", submitAdminAnswer);
    });
  }

  async function submitAdminAnswer(event) {
    event.preventDefault();

    if (!isAdmin || !currentUser) {
      return setMessage(
        "adminQuestionMessage",
        "Admin permission is required to send responses.",
        true
      );
    }

    const form = event.currentTarget;
    const questionId = form.dataset.questionId;
    const answerText = form.elements.answer.value.trim();

    if (!answerText) return;

    const button = form.querySelector('button[type="submit"]');
    setButtonLoading(button, true, "Sending...");

    try {
      const { error: answerError } = await db
        .from("answers")
        .insert({
          question_id: questionId,
          answer: answerText
        });

      if (answerError) throw answerError;

      const { error: statusError } = await db
        .from("questions")
        .update({ status: "answered" })
        .eq("id", questionId);

      if (statusError) {
        throw new Error(
          "Your answer was saved, but the question status could not be updated: " +
          statusError.message
        );
      }

      setMessage(
        "adminQuestionMessage",
        "Response successfully saved!"
      );

      await loadAdminQuestions();
      await loadQuestionHistory();

    } catch (error) {
      console.error("Admin answer submission error:", error);

      setMessage(
        "adminQuestionMessage",
        error.message || "Could not save your response.",
        true
      );

      setButtonLoading(button, false);
    }
  }

  // ==================================================
  // 19. BOOKINGS AND STUDENT ACTIVITY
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
  // 20. BADGES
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
  // 21. TUTORING BOOKING REQUESTS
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
      return setMessage("bookingMessage", "Choose a future date.", true);
    }

    const button = $("bookingForm").querySelector('button[type="submit"]');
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
      setMessage("bookingMessage", error.message || "Could not submit booking request.", true);
    } finally {
      setButtonLoading(button, false);
    }
  });

  // ==================================================
  // 22. WEEKLY CHALLENGES
  // ==================================================

  function showChallengeUnavailable() {
    if ($("challengeArea")) $("challengeArea").innerHTML = "";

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

  // ==================================================
  // 23. LEADERBOARD
  // ==================================================

  function showLeaderboardUnavailable() {
    if ($("leaderboardList")) {
      $("leaderboardList").innerHTML =
        "<li>The leaderboard will appear after challenge scoring is connected.</li>";
    }

    if ($("myRank")) {
      $("myRank").textContent = "Personal rankings are not available yet.";
    }
  }

  showLeaderboardUnavailable();

  // ==================================================
  // 24. BIRTHDAY REWARDS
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
  // 25. INITIALIZE APPLICATION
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
    refreshSession();

    db.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user || null;

      setTimeout(() => {
        refreshSession();
      }, 0);
    });
  }

  filterResources();

});
