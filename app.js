/*
  CELLFIE FRONT END

  Before launch:
  1. Add your Supabase project URL and anon/publishable key.
  2. Deploy the matching Supabase schema and secure functions.
  3. Never place service-role keys, AI secrets, or payment secrets here.

  Expected secure RPC functions:
  - get_published_weekly_challenge()
  - submit_weekly_challenge(p_challenge_id, p_answers, p_elapsed_seconds)
  - get_weekly_leaderboard()
  - claim_birthday_reward()

  These functions must validate identity, permissions, attempts, scoring,
  timing, rewards, and ranking on the server.
*/

document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  // --------------------------------------------------
  // CONFIGURATION
  // --------------------------------------------------

  const SUPABASE_URL = "YOUR_SUPABASE_PROJECT_URL";
  const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY";

  const hasSupabaseConfig =
    window.supabase &&
    SUPABASE_URL.startsWith("https://") &&
    !SUPABASE_URL.includes("YOUR_") &&
    !SUPABASE_ANON_KEY.includes("YOUR_");

  const db = hasSupabaseConfig
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

  const $ = (id) => document.getElementById(id);

  const setMessage = (id, message, isError = false) => {
    const node = $(id);
    if (!node) return;
    node.textContent = message;
    node.classList.toggle("error-message", isError);
  };

  const escapeHtml = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);

  const resourceNames = {
    "life-cellular": "Life Is Cellular",
    "membrane-transport": "Membrane Transport",
    "genetics": "DNA & Inheritance",
    "photosynthesis": "Photosynthesis",
    "respiration": "Cellular Respiration",
    "evolution": "Evolution",
    "ecology": "Ecology",
    "scientific-process": "Scientific Process"
  };

  let currentUser = null;
  let currentProfile = null;

  $("currentYear").textContent = new Date().getFullYear();

  // --------------------------------------------------
  // GENERAL HELPERS
  // --------------------------------------------------

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remaining = seconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
  }

  function requireLogin(messageId, actionName) {
    if (!db) {
      setMessage(messageId, "Connect Supabase before using " + actionName + ".", true);
      return false;
    }

    if (!currentUser) {
      setMessage(messageId, "Log in before using " + actionName + ".", true);
      return false;
    }

    return true;
  }

  function showLoggedOut() {
    if ($("accountForms")) $("accountForms").hidden = false;
    if ($("accountDashboard")) $("accountDashboard").hidden = true;
    if ($("welcomeName")) $("welcomeName").textContent = "student";
    if ($("adminPanel")) $("adminPanel").hidden = true;
  }

  function showDashboard(profile) {
    if ($("accountForms")) $("accountForms").hidden = true;
    if ($("accountDashboard")) $("accountDashboard").hidden = false;

    const displayName =
      profile?.display_name ||
      currentUser?.user_metadata?.display_name ||
      "student";

    if ($("welcomeName")) $("welcomeName").textContent = displayName;
    if ($("editProfileName")) $("editProfileName").value = displayName;
    if ($("editProfileGrade")) {
      $("editProfileGrade").value = profile?.school_grade || "10";
    }
    if ($("profileEmail")) $("profileEmail").textContent = currentUser?.email || "";

    loadSavedResources();
    loadDashboardActivity();
    loadBadgeCollection();
  }

  // --------------------------------------------------
  // MOBILE NAVIGATION
  // --------------------------------------------------

  $("menuToggle")?.addEventListener("click", () => {
    const open = $("mainNav")?.classList.toggle("open");
    $("menuToggle").setAttribute("aria-expanded", String(!!open));
  });

  document.querySelectorAll("#mainNav a").forEach((link) => {
    link.addEventListener("click", () => {
      $("mainNav")?.classList.remove("open");
      $("menuToggle")?.setAttribute("aria-expanded", "false");
    });
  });

  // --------------------------------------------------
  // RESOURCE SEARCH AND FILTERING
  // --------------------------------------------------

  function filterResources() {
    const term = ($("resourceSearch")?.value || "").trim().toLowerCase();
    const category = $("categoryFilter")?.value || "all";

    document.querySelectorAll(".resource-card").forEach((card) => {
      const matchesText = card.textContent.toLowerCase().includes(term);
      const matchesCategory =
        category === "all" || card.dataset.category === category;

      card.hidden = !(matchesText && matchesCategory);
    });
  }

  $("resourceSearch")?.addEventListener("input", filterResources);
  $("categoryFilter")?.addEventListener("change", filterResources);

  document.querySelectorAll(".resource-link").forEach((link) => {
    link.addEventListener("click", (event) => {
      if (!link.getAttribute("href") || link.getAttribute("href") === "#") {
        event.preventDefault();
        alert("Add the matching Google Docs URL to this resource before publishing it.");
      }
    });
  });

  // --------------------------------------------------
  // DASHBOARD NAVIGATION
  // --------------------------------------------------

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

  // --------------------------------------------------
  // SUPABASE SESSION AND ACCOUNTS
  // --------------------------------------------------

  async function refreshSession() {
    if (!db) {
      showLoggedOut();
      setMessage("signupMessage", "Connect Supabase to enable student accounts.");
      return;
    }

    const { data, error } = await db.auth.getSession();

    if (error) console.error("Session error:", error.message);

    currentUser = data?.session?.user || null;

    if (currentUser) {
      const { data: profile, error: profileError } = await db
        .from("profiles")
        .select("*")
        .eq("id", currentUser.id)
        .maybeSingle();

      if (profileError) console.error("Profile error:", profileError.message);

      currentProfile = profile || null;
      showDashboard(currentProfile);
      await checkAdminAccess();
    } else {
      currentProfile = null;
      showLoggedOut();
    }
  }

  $("signupForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!db) {
      return setMessage(
        "signupMessage",
        "Supabase is not connected. Add your project URL and anon key in app.js.",
        true
      );
    }

    const displayName = $("signupName").value.trim();
    const email = $("signupEmail").value.trim();
    const password = $("signupPassword").value;
    const birthdayValue = $("signupBirthday").value;
    const grade = $("signupGrade").value;

    if (!birthdayValue || !grade) {
      return setMessage("signupMessage", "Complete the birthday and grade fields.", true);
    }

    if (displayName.length < 2) {
      return setMessage("signupMessage", "Choose a display name with at least two characters.", true);
    }

    const [, month, day] = birthdayValue.split("-").map(Number);

    const { data, error } = await db.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: displayName,
          birthday_month: month,
          birthday_day: day,
          school_grade: grade
        }
      }
    });

    if (error) {
      return setMessage("signupMessage", error.message, true);
    }

    setMessage(
      "signupMessage",
      data.session
        ? "Account created. You are signed in."
        : "Account created. Check your email to confirm your account."
    );

    if (data.user && data.session) await refreshSession();
  });

  $("loginForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!db) {
      return setMessage("loginMessage", "Supabase is not connected.", true);
    }

    const { error } = await db.auth.signInWithPassword({
      email: $("loginEmail").value.trim(),
      password: $("loginPassword").value
    });

    if (error) return setMessage("loginMessage", error.message, true);

    setMessage("loginMessage", "Logged in.");
    await refreshSession();
  });

  $("showReset")?.addEventListener("click", () => {
    if ($("resetPasswordPanel")) {
      $("resetPasswordPanel").hidden = !$("resetPasswordPanel").hidden;
    }
  });

  $("sendResetButton")?.addEventListener("click", async () => {
    if (!db) {
      return setMessage("resetMessage", "Supabase is not connected.", true);
    }

    const email = $("resetEmail").value.trim();

    if (!email) {
      return setMessage("resetMessage", "Enter your account email.", true);
    }

    const { error } = await db.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin + window.location.pathname
    });

    setMessage(
      "resetMessage",
      error
        ? error.message
        : "If that email belongs to an account, a reset link has been sent.",
      !!error
    );
  });

  $("logoutButton")?.addEventListener("click", async () => {
    if (!db) return;

    const { error } = await db.auth.signOut();

    if (error) return alert(error.message);

    currentUser = null;
    currentProfile = null;
    showLoggedOut();
  });

  $("profileForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!db || !currentUser) {
      return setMessage("profileMessage", "Log in first.", true);
    }

    const display_name = $("editProfileName").value.trim();
    const school_grade = $("editProfileGrade").value;

    const { error } = await db
      .from("profiles")
      .update({ display_name, school_grade })
      .eq("id", currentUser.id);

    if (error) return setMessage("profileMessage", error.message, true);

    currentProfile = { ...currentProfile, display_name, school_grade };

    $("welcomeName").textContent = display_name;
    setMessage("profileMessage", "Profile updated.");
  });

  // --------------------------------------------------
  // SAVED RESOURCES
  // --------------------------------------------------

  async function loadSavedResources() {
    if (!db || !currentUser) return;

    const { data, error } = await db
      .from("saved_resources")
      .select("resource_key")
      .eq("student_id", currentUser.id);

    if (error) {
      console.warn("Could not load saved resources:", error.message);
      return;
    }

    const keys = (data || []).map((row) => row.resource_key);

    if ($("savedNotesCount")) {
      $("savedNotesCount").textContent = keys.length;
    }

    if ($("savedResourcesList")) {
      $("savedResourcesList").innerHTML = keys.length
        ? keys.map((key) => `
          <div class="saved-item">
            <span>${escapeHtml(resourceNames[key] || key)}</span>
            <button class="text-button unsave-resource" data-key="${escapeHtml(key)}" type="button">Remove</button>
          </div>
        `).join("")
        : "No saved resources yet.";
    }

    document.querySelectorAll(".save-resource-button").forEach((button) => {
      const saved = keys.includes(button.dataset.resourceId);
      button.textContent = saved ? "♥ Saved" : "♡ Save resource";
    });
  }

  document.querySelectorAll(".save-resource-button").forEach((button) => {
    button.addEventListener("click", async () => {
      if (!db || !currentUser) {
        return alert("Log in to save resources.");
      }

      const resource_key = button.dataset.resourceId;

      const { data: existing, error: findError } = await db
        .from("saved_resources")
        .select("id")
        .eq("student_id", currentUser.id)
        .eq("resource_key", resource_key)
        .maybeSingle();

      if (findError) return alert(findError.message);

      const result = existing
        ? await db.from("saved_resources").delete().eq("id", existing.id)
        : await db.from("saved_resources").insert({
            student_id: currentUser.id,
            resource_key
          });

      if (result.error) return alert(result.error.message);

      await loadSavedResources();
    });
  });

  $("savedResourcesList")?.addEventListener("click", async (event) => {
    const button = event.target.closest(".unsave-resource");

    if (!button || !db || !currentUser) return;

    const { error } = await db
      .from("saved_resources")
      .delete()
      .eq("student_id", currentUser.id)
      .eq("resource_key", button.dataset.key);

    if (error) return alert(error.message);

    await loadSavedResources();
  });

  // --------------------------------------------------
  // PRIVATE QUESTIONS
  // --------------------------------------------------

  $("questionForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!db || !currentUser) {
      return setMessage(
        "questionMessage",
        "Log in before submitting a private question.",
        true
      );
    }

    const topic = $("questionTopic").value.trim();
    const question = $("questionText").value.trim();

    if (!topic || !question) {
      return setMessage("questionMessage", "Complete both fields.", true);
    }

    const { error } = await db.from("questions").insert({
      student_id: currentUser.id,
      topic,
      question
    });

    if (error) {
      return setMessage("questionMessage", error.message, true);
    }

    $("questionForm").reset();
    setMessage("questionMessage", "Your question was submitted privately.");
    loadDashboardActivity();
  });

  // --------------------------------------------------
  // STUDENT ACTIVITY
  // --------------------------------------------------

  async function loadDashboardActivity() {
    if (!db || !currentUser) return;

    const { data: questions, error: questionError } = await db
      .from("questions")
      .select("topic,status,created_at")
      .eq("student_id", currentUser.id)
      .order("created_at", { ascending: false })
      .limit(10);

    if (questionError) console.warn(questionError.message);

    if ($("questionHistory")) {
      $("questionHistory").innerHTML =
        "<h4>Your questions</h4>" +
        ((questions || []).length
          ? questions.map((question) =>
              `<p>${escapeHtml(question.topic)} · ${escapeHtml(question.status)}</p>`
            ).join("")
          : "<p>No questions submitted yet.</p>");
    }

    const { data: bookings, error: bookingError } = await db
      .from("bookings")
      .select("session_date,start_time,duration_minutes,status")
      .eq("student_id", currentUser.id)
      .order("created_at", { ascending: false })
      .limit(10);

    if (bookingError) console.warn(bookingError.message);

    if ($("bookingHistory")) {
      $("bookingHistory").innerHTML =
        "<h4>Tutoring bookings</h4>" +
        ((bookings || []).length
          ? bookings.map((booking) =>
              `<p>${escapeHtml(booking.session_date)} · ${escapeHtml(booking.start_time)} · ${booking.duration_minutes} min · ${escapeHtml(booking.status)}</p>`
            ).join("")
          : "<p>No tutoring bookings yet.</p>");
    }
  }

  // --------------------------------------------------
  // BADGES
  // --------------------------------------------------

  async function loadBadgeCollection() {
    if (!db || !currentUser) return;

    const { data, error } = await db
      .from("student_badges")
      .select("badges(name,description)")
      .eq("student_id", currentUser.id);

    if (error) {
      console.warn("Could not load badges:", error.message);
      return;
    }

    const badges = (data || [])
      .map((row) => row.badges)
      .filter(Boolean);

    if ($("earnedBadgesCount")) {
      $("earnedBadgesCount").textContent = badges.length;
    }

    if ($("badgeCollection")) {
      $("badgeCollection").innerHTML = badges.length
        ? badges.map((badge) => `
            <span class="badge-pill" title="${escapeHtml(badge.description)}">
              ${escapeHtml(badge.name)}
            </span>
          `).join("")
        : "No badges earned yet.";
    }
  }

  // --------------------------------------------------
  // TUTORING AVAILABILITY
  // --------------------------------------------------

  async function loadAvailableSlots() {
    const date = $("sessionDate")?.value;
    const duration = Number($("sessionLength")?.value);
    const select = $("sessionTime");

    if (!select) return;

    select.innerHTML = '<option value="">Loading available times...</option>';

    if (!db || !date) {
      select.innerHTML = '<option value="">Choose a date first</option>';
      return;
    }

    const { data, error } = await db
      .from("availability_slots")
      .select("id,start_time,duration_minutes,is_happy_hour,price_cents")
      .eq("session_date", date)
      .eq("duration_minutes", duration)
      .eq("is_available", true)
      .order("start_time");

    if (error) {
      select.innerHTML = '<option value="">Availability unavailable</option>';
      return setMessage(
        "bookingMessage",
        "Could not load availability: " + error.message,
        true
      );
    }

    select.innerHTML = '<option value="">Choose an available time</option>';

    (data || []).forEach((slot) => {
      const option = document.createElement("option");
      option.value = slot.id;

      const price = (Number(slot.price_cents) / 100).toFixed(2);
      const time = String(slot.start_time).slice(0, 5);

      option.textContent =
        `${time}${slot.is_happy_hour ? " · Happy Hour" : ""} · $${price}`;

      select.appendChild(option);
    });

    if (!data?.length) {
      select.innerHTML =
        '<option value="">No available times for this date and length</option>';
    }
  }

  $("sessionDate")?.addEventListener("change", loadAvailableSlots);
  $("sessionLength")?.addEventListener("change", loadAvailableSlots);

  if ($("sessionDate")) {
    $("sessionDate").min = new Date().toISOString().slice(0, 10);
  }

  $("bookingForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!db || !currentUser) {
      return setMessage(
        "bookingMessage",
        "Log in before requesting a tutoring session.",
        true
      );
    }

    const slot_id = $("sessionTime").value;

    if (!slot_id) {
      return setMessage("bookingMessage", "Choose an available time.", true);
    }

    const { error } = await db.rpc("request_booking", {
      p_slot_id: slot_id,
      p_topic: $("sessionType").value.trim(),
      p_student_grade: $("sessionGrade").value,
      p_notes: $("sessionNotes").value.trim()
    });

    if (error) {
      return setMessage("bookingMessage", error.message, true);
    }

    setMessage(
      "bookingMessage",
      "Your booking request was recorded. Payment is not connected, so this is not a paid or final confirmed reservation."
    );

    $("bookingForm").reset();

    if ($("sessionTime")) {
      $("sessionTime").innerHTML =
        '<option value="">Choose a date and length first</option>';
    }

    loadDashboardActivity();
  });

  // --------------------------------------------------
  // WEEKLY CHALLENGE
  // --------------------------------------------------

  let activeChallenge = null;
  let challengeQuestions = [];
  let challengeAnswers = {};
  let challengeIndex = 0;
  let challengeStartTime = null;
  let challengeTimerInterval = null;
  let challengeElapsedSeconds = 0;
  let challengeSubmitted = false;

  function stopChallengeTimer() {
    if (challengeTimerInterval) {
      clearInterval(challengeTimerInterval);
      challengeTimerInterval = null;
    }
  }

  function startChallengeTimer() {
    stopChallengeTimer();
    challengeStartTime = Date.now();

    challengeTimerInterval = setInterval(() => {
      if (!challengeStartTime || challengeSubmitted) return;

      challengeElapsedSeconds = Math.floor(
        (Date.now() - challengeStartTime) / 1000
      );

      const timer = $("challengeTimer");
      if (timer) timer.textContent = formatTime(challengeElapsedSeconds);
    }, 1000);
  }

  function getQuestionOptions(question) {
    if (Array.isArray(question.options)) return question.options;

    return [
      question.option_a,
      question.option_b,
      question.option_c,
      question.option_d
    ].filter(Boolean);
  }

  function renderChallengeQuestion() {
    const area = $("challengeArea");
    if (!area || !challengeQuestions.length) return;

    const question = challengeQuestions[challengeIndex];
    const total = challengeQuestions.length;
    const progress = ((challengeIndex + 1) / total) * 100;
    const selectedAnswer = challengeAnswers[question.id] ?? "";

    const options = getQuestionOptions(question);

    area.innerHTML = `
      <div class="challenge-card">
        <div class="challenge-topline">
          <span>Question ${challengeIndex + 1} of ${total}</span>
          <span class="challenge-timer" id="challengeTimer">${formatTime(challengeElapsedSeconds)}</span>
        </div>

        <div class="challenge-progress">
          <div class="challenge-progress-fill" style="width:${progress}%"></div>
        </div>

        <p class="challenge-question-type">${escapeHtml(question.type || "Biology question")}</p>
        <div class="challenge-question">${escapeHtml(question.prompt || question.question || "")}</div>

        ${question.data_text ? `
          <div class="notice">${escapeHtml(question.data_text)}</div>
        ` : ""}

        <div class="challenge-options">
          ${options.map((option, index) => {
            const value = String(index);
            const selected = String(selectedAnswer) === value;

            return `
              <label class="challenge-option ${selected ? "selected" : ""}">
                <input
                  type="radio"
                  name="challengeAnswer"
                  value="${value}"
                  ${selected ? "checked" : ""}
                >
                <span>${escapeHtml(option)}</span>
              </label>
            `;
          }).join("")}
        </div>

        <div class="challenge-navigation">
          <button class="button secondary" id="challengePrevious" type="button"
            ${challengeIndex === 0 ? "disabled" : ""}>Previous</button>
          <button class="button primary" id="challengeNext" type="button">
            ${challengeIndex === total - 1 ? "Review answers" : "Next question"}
          </button>
        </div>
      </div>
    `;

    area.querySelectorAll('input[name="challengeAnswer"]').forEach((input) => {
      input.addEventListener("change", () => {
        challengeAnswers[question.id] = input.value;

        area.querySelectorAll(".challenge-option").forEach((label) => {
          label.classList.toggle(
            "selected",
            label.querySelector("input")?.checked || false
          );
        });
      });
    });

    $("challengePrevious")?.addEventListener("click", () => {
      if (challengeIndex > 0) {
        challengeIndex--;
        renderChallengeQuestion();
      }
    });

    $("challengeNext")?.addEventListener("click", () => {
      if (challengeIndex < total - 1) {
        challengeIndex++;
        renderChallengeQuestion();
      } else {
        renderChallengeReview();
      }
    });
  }

  function renderChallengeReview() {
    stopChallengeTimer();

    const area = $("challengeArea");
    if (!area) return;

    const unanswered = challengeQuestions.filter(
      (question) => challengeAnswers[question.id] === undefined
    ).length;

    area.innerHTML = `
      <div class="challenge-card">
        <h3>Review your answers</h3>
        <p>You have answered ${challengeQuestions.length - unanswered} of ${challengeQuestions.length} questions.</p>
        ${unanswered
          ? `<p class="notice">${unanswered} question(s) are unanswered. You can return to them before submitting.</p>`
          : `<p class="notice">All questions have an answer. Review them before submitting.</p>`
        }
        <div class="challenge-review-list">
          ${challengeQuestions.map((question, index) => `
            <div class="challenge-review-item">
              <span>Question ${index + 1}</span>
              <strong>${challengeAnswers[question.id] === undefined ? "Not answered" : "Answered"}</strong>
            </div>
          `).join("")}
        </div>
        <div class="challenge-navigation">
          <button class="button secondary" id="returnToChallenge" type="button">Return to questions</button>
          <button class="button primary" id="submitChallenge" type="button">Submit challenge</button>
        </div>
        <p class="small-note">Your scored attempt is final. The server enforces the weekly attempt limit.</p>
      </div>
    `;

    $("returnToChallenge")?.addEventListener("click", () => {
      challengeIndex = 0;
      startChallengeTimer();
      renderChallengeQuestion();
    });

    $("submitChallenge")?.addEventListener("click", submitChallenge);
  }

  async function loadWeeklyChallenge() {
    if (!requireLogin("challengeMessage", "weekly challenges")) return;

    const button = $("loadChallengeButton");
    if (button) button.disabled = true;

    setMessage("challengeMessage", "Checking for this week's published challenge...");

    const { data, error } = await db.rpc("get_published_weekly_challenge");

    if (button) button.disabled = false;

    if (error) {
      return setMessage(
        "challengeMessage",
        "The challenge service is not ready. The secure challenge function must be deployed first.",
        true
      );
    }

    const challenge = Array.isArray(data) ? data[0] : data;

    if (!challenge) {
      return setMessage(
        "challengeMessage",
        "There is no published challenge available right now."
      );
    }

    if (challenge.already_attempted) {
      setMessage(
        "challengeMessage",
        "You have already used your scored attempt for this week's challenge."
      );

      if (challenge.result) renderChallengeResults(challenge.result);
      return;
    }

    const questions = challenge.questions || challenge.challenge_questions || [];

    if (!questions.length) {
      return setMessage(
        "challengeMessage",
        "The published challenge does not contain any questions yet.",
        true
      );
    }

    activeChallenge = challenge;
    challengeQuestions = questions;
    challengeAnswers = {};
    challengeIndex = 0;
    challengeElapsedSeconds = 0;
    challengeSubmitted = false;

    setMessage("challengeMessage", "Challenge loaded. Your timer starts now.");
    startChallengeTimer();
    renderChallengeQuestion();
  }

  async function submitChallenge() {
    if (!activeChallenge || challengeSubmitted) return;

    if (!requireLogin("challengeMessage", "challenge submission")) return;

    const button = $("submitChallenge");
    if (button) button.disabled = true;

    challengeSubmitted = true;
    stopChallengeTimer();

    challengeElapsedSeconds = challengeStartTime
      ? Math.floor((Date.now() - challengeStartTime) / 1000)
      : challengeElapsedSeconds;

    const answers = challengeQuestions.map((question) => ({
      question_id: question.id,
      answer: challengeAnswers[question.id] ?? null
    }));

    setMessage("challengeMessage", "Submitting your answers securely...");

    const { data, error } = await db.rpc("submit_weekly_challenge", {
      p_challenge_id: activeChallenge.id,
      p_answers: answers,
      p_elapsed_seconds: challengeElapsedSeconds
    });

    if (error) {
      challengeSubmitted = false;

      if (button) button.disabled = false;

      return setMessage(
        "challengeMessage",
        "Your challenge could not be submitted: " + error.message,
        true
      );
    }

    const result = Array.isArray(data) ? data[0] : data;

    if (!result) {
      return setMessage(
        "challengeMessage",
        "The server did not return a challenge result.",
        true
      );
    }

    setMessage("challengeMessage", "Your challenge has been submitted.");
    renderChallengeResults(result);
    loadBadgeCollection();
    loadLeaderboard();
  }

  function renderChallengeResults(result) {
    stopChallengeTimer();

    const area = $("challengeArea");
    if (!area) return;

    const score = result.score ?? result.percentage ?? "—";
    const correct = result.correct_count ?? result.correct ?? "—";
    const total = result.total_questions ?? challengeQuestions.length;
    const rank = result.rank ?? "Not ranked";
    const time = result.elapsed_seconds != null
      ? formatTime(Number(result.elapsed_seconds))
      : "—";

    const explanations = result.explanations || result.answers || [];

    area.innerHTML = `
      <div class="challenge-card">
        <p class="eyebrow">CHALLENGE RESULTS</p>
        <h3>Your results</h3>
        <div class="challenge-result-score">${escapeHtml(score)}${typeof score === "number" ? "%" : ""}</div>
        <div class="stat-grid">
          <article><strong>${escapeHtml(correct)} / ${escapeHtml(total)}</strong><span>Correct answers</span></article>
          <article><strong>${escapeHtml(rank)}</strong><span>Your rank</span></article>
          <article><strong>${escapeHtml(time)}</strong><span>Completion time</span></article>
        </div>
        <h4>Answer explanations</h4>
        <div id="challengeExplanations"></div>
      </div>
    `;

    const explanationArea = $("challengeExplanations");

    if (explanationArea) {
      explanationArea.innerHTML = explanations.length
        ? explanations.map((item, index) => `
          <div class="challenge-explanation">
            <strong>Question ${index + 1}: ${item.is_correct ? "Correct" : "Review this one"}</strong>
            <p>${escapeHtml(item.explanation || item.feedback || "No explanation was provided.")}</p>
          </div>
        `).join("")
        : "<p>Explanations will appear here when returned by the challenge service.</p>";
    }

    loadLeaderboard();
  }

  $("loadChallengeButton")?.addEventListener("click", loadWeeklyChallenge);

  // --------------------------------------------------
  // LEADERBOARD
  // --------------------------------------------------

  async function loadLeaderboard() {
    const list = $("leaderboardList");
    if (!list) return;

    if (!db) {
      list.innerHTML = "<li>Connect Supabase to load the leaderboard.</li>";
      return;
    }

    const { data, error } = await db.rpc("get_weekly_leaderboard");

    if (error) {
      list.innerHTML = "<li>Leaderboard service is not configured yet.</li>";
      if ($("myRank")) $("myRank").textContent = "";
      return;
    }

    const rows = Array.isArray(data) ? data : data?.entries || [];

    if (!rows.length) {
      list.innerHTML = "<li>No scored attempts yet.</li>";
      if ($("myRank")) $("myRank").textContent = "";
      return;
    }

    list.innerHTML = rows.slice(0, 10).map((entry, index) => `
      <li>
        <span>${index + 1}. ${escapeHtml(entry.display_name || "Student")}</span>
        <span class="leaderboard-score">
          ${escapeHtml(entry.score ?? "—")}% · ${escapeHtml(
            entry.elapsed_seconds != null
              ? formatTime(Number(entry.elapsed_seconds))
              : "—"
          )}
        </span>
      </li>
    `).join("");

    const ownEntry = rows.find((entry) => entry.student_id === currentUser?.id);

    if ($("myRank")) {
      $("myRank").textContent = ownEntry
        ? `Your rank: #${ownEntry.rank || rows.indexOf(ownEntry) + 1}`
        : currentUser
          ? "Your rank will appear after you complete a scored challenge."
          : "Log in to see your own rank.";
    }
  }

  // --------------------------------------------------
  // BIRTHDAY REWARDS
  // --------------------------------------------------

  let birthdaySpinInProgress = false;

  $("birthdaySpinButton")?.addEventListener("click", async () => {
    if (birthdaySpinInProgress) return;

    if (!requireLogin("birthdayMessage", "birthday rewards")) return;

    birthdaySpinInProgress = true;

    const button = $("birthdaySpinButton");
    if (button) button.disabled = true;

    setMessage("birthdayMessage", "Checking your birthday eligibility...");

    const { data, error } = await db.rpc("claim_birthday_reward");

    birthdaySpinInProgress = false;

    if (error) {
      if (button) button.disabled = false;

      return setMessage(
        "birthdayMessage",
        "The birthday reward service is not configured yet. Your spin has not been completed.",
        true
      );
    }

    const reward = Array.isArray(data) ? data[0] : data;

    if (!reward) {
      if (button) button.disabled = false;
      return setMessage(
        "birthdayMessage",
        "The reward service did not return an eligibility result.",
        true
      );
    }

    if (reward.eligible === false || reward.already_claimed) {
      if (button) button.disabled = false;

      return setMessage(
        "birthdayMessage",
        reward.message || "You are not currently eligible for another birthday spin."
      );
    }

    const wheel = $("birthdayWheel");

    if (wheel) {
      const rotation = 1800 + Math.floor(Math.random() * 720);
      wheel.style.transform = `rotate(${rotation}deg)`;
    }

    setMessage(
      "birthdayMessage",
      "Your reward: " + (reward.reward_name || reward.reward || "Reward recorded") +
      ". " + (reward.message || "")
    );

    if (button) {
      button.textContent = "Birthday reward claimed";
      button.disabled = true;
    }

    loadBadgeCollection();
  });

  // --------------------------------------------------
  // ADMIN ACCESS
  // --------------------------------------------------

  async function checkAdminAccess() {
    if (!db || !currentUser || !currentProfile) {
      if ($("adminPanel")) $("adminPanel").hidden = true;
      return;
    }

    const isAdmin = currentProfile.role === "admin";

    if ($("adminPanel")) {
      $("adminPanel").hidden = !isAdmin;
    }

    if (isAdmin) {
      loadAdminOverview();
    }
  }

  async function loadAdminOverview() {
    if (!db || currentProfile?.role !== "admin") return;

    // Admin data must be protected by database policies.
    // These containers are placeholders until the admin RPCs and forms
    // are deployed with the database schema.
    const adminMessages = {
      adminResources: "Resource management requires the protected admin resource tools.",
      adminChallenges: "Challenge creation and publishing require the protected admin challenge tools.",
      adminQuestions: "Private question review requires the protected admin question tools.",
      adminAvailability: "Availability management requires the protected admin scheduling tools.",
      adminBookings: "Booking management requires the protected admin booking tools.",
      adminRewards: "Reward settings require the protected admin reward tools."
    };

    Object.entries(adminMessages).forEach(([id, message]) => {
      if ($(id)) $(id).textContent = message;
    });
  }

  // --------------------------------------------------
  // OPTIONAL AI TUTOR INTERFACE
  // --------------------------------------------------

  function addTutorInterface() {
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
        <p>Ask a biology question, request an explanation, or practice a concept.</p>
      </div>
      <div class="panel">
        <div id="aiTutorConversation" aria-live="polite">
          <div class="challenge-explanation">
            <strong>Cellfie tutor</strong>
            <p>The AI tutor will be available after its secure server connection is configured.</p>
          </div>
        </div>
        <form id="aiTutorForm" class="form-stack">
          <label for="aiTutorInput">Your biology question</label>
          <textarea id="aiTutorInput" rows="3" maxlength="2000" placeholder="Example: Explain how the sodium-potassium pump works." required></textarea>
          <button class="button primary" type="submit">Ask the tutor</button>
          <p class="form-message" id="aiTutorMessage" role="status"></p>
        </form>
        <p class="small-note">AI requests must be sent through a protected server function. No AI provider secret belongs in this website's JavaScript.</p>
      </div>
    `;

    questionsSection.insertAdjacentElement("afterend", section);

    $("aiTutorForm")?.addEventListener("submit", async (event) => {
      event.preventDefault();

      if (!db || !currentUser) {
        return setMessage("aiTutorMessage", "Log in to use the study tutor.", true);
      }

      const prompt = $("aiTutorInput").value.trim();

      if (!prompt) {
        return setMessage("aiTutorMessage", "Enter a biology question.", true);
      }

      setMessage("aiTutorMessage", "Sending your question...");

      const { data, error } = await db.functions.invoke("biology-tutor", {
        body: { message: prompt }
      });

      if (error) {
        return setMessage(
          "aiTutorMessage",
          "The AI tutor server function is not configured yet.",
          true
        );
      }

      const conversation = $("aiTutorConversation");

      const userMessage = document.createElement("div");
      userMessage.className = "challenge-explanation";
      const userHeading = document.createElement("strong");
      userHeading.textContent = "You";
      const userText = document.createElement("p");
      userText.textContent = prompt;
      userMessage.append(userHeading, userText);

      const tutorMessage = document.createElement("div");
      tutorMessage.className = "challenge-explanation";
      const tutorHeading = document.createElement("strong");
      tutorHeading.textContent = "Cellfie tutor";
      const tutorText = document.createElement("p");
      tutorText.textContent = data?.reply || "No response was returned.";

      tutorMessage.append(tutorHeading, tutorText);
      conversation.append(userMessage, tutorMessage);

      $("aiTutorInput").value = "";
      setMessage("aiTutorMessage", "Response received.");
    });
  }

  addTutorInterface();

  // --------------------------------------------------
  // AUTH STATE
  // --------------------------------------------------

  if (db) {
    db.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user || null;
      setTimeout(refreshSession, 0);
    });
  }

  refreshSession();
  loadLeaderboard();
});
