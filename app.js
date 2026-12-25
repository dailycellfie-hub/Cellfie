
/*
  CELLFIE FRONT END
  1. Replace the two Supabase placeholders below with your project URL and anon/publishable key.
  2. Never put a Supabase service-role key or an AI provider secret in this file.
  3. Secure AI, payment, challenge scoring, birthday rewards, and booking confirmation need server functions.
*/
document.addEventListener("DOMContentLoaded", () => {
  const SUPABASE_URL = "YOUR_SUPABASE_PROJECT_URL";
  const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY";
  const hasSupabaseConfig = window.supabase && SUPABASE_URL.startsWith("https://") &&
    !SUPABASE_URL.includes("YOUR_") && !SUPABASE_ANON_KEY.includes("YOUR_");
  const db = hasSupabaseConfig ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

  const $ = (id) => document.getElementById(id);
  const setMessage = (id, message, isError = false) => {
    const node = $(id);
    if (!node) return;
    node.textContent = message;
    node.classList.toggle("error-message", isError);
  };
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[char]);
  const resourceNames = {
    "life-cellular":"Life Is Cellular", "membrane-transport":"Membrane Transport",
    "genetics":"DNA & Inheritance", "photosynthesis":"Photosynthesis",
    "respiration":"Cellular Respiration", "evolution":"Evolution",
    "ecology":"Ecology", "scientific-process":"Scientific Process"
  };
  let currentUser = null;
  let currentProfile = null;

  $("currentYear").textContent = new Date().getFullYear();

  // Mobile navigation
  $("menuToggle")?.addEventListener("click", () => {
    const open = $("mainNav").classList.toggle("open");
    $("menuToggle").setAttribute("aria-expanded", String(open));
  });
  document.querySelectorAll("#mainNav a").forEach((link) => link.addEventListener("click", () => {
    $("mainNav").classList.remove("open");
    $("menuToggle")?.setAttribute("aria-expanded", "false");
  }));

  // Resource search and category filtering
  function filterResources() {
    const term = ($("resourceSearch")?.value || "").trim().toLowerCase();
    const category = $("categoryFilter")?.value || "all";
    document.querySelectorAll(".resource-card").forEach((card) => {
      const matchesText = card.textContent.toLowerCase().includes(term);
      const matchesCategory = category === "all" || card.dataset.category === category;
      card.hidden = !(matchesText && matchesCategory);
    });
  }
  $("resourceSearch")?.addEventListener("input", filterResources);
  $("categoryFilter")?.addEventListener("change", filterResources);

  document.querySelectorAll(".resource-link").forEach((link) => link.addEventListener("click", (event) => {
    if (link.getAttribute("href") === "#") {
      event.preventDefault();
      alert("Add the matching Google Docs URL to this resource link before publishing it.");
    }
  }));

  // Dashboard navigation
  document.querySelectorAll("[data-dashboard-tab]").forEach((tab) => tab.addEventListener("click", () => {
    const target = tab.dataset.dashboardTab;
    document.querySelectorAll("[data-dashboard-tab]").forEach((item) => item.classList.toggle("active", item === tab));
    document.querySelectorAll("[data-dashboard-panel]").forEach((panel) => {
      panel.hidden = panel.dataset.dashboardPanel !== target;
    });
  }));

  function showLoggedOut() {
    $("accountForms").hidden = false;
    $("accountDashboard").hidden = true;
    $("welcomeName").textContent = "student";
  }
  function showDashboard(profile) {
    $("accountForms").hidden = true;
    $("accountDashboard").hidden = false;
    const displayName = profile?.display_name || currentUser?.user_metadata?.display_name || "student";
    $("welcomeName").textContent = displayName;
    $("editProfileName").value = displayName;
    $("editProfileGrade").value = profile?.school_grade || "10";
    $("profileEmail").textContent = currentUser?.email || "";
    loadSavedResources();
    loadDashboardActivity();
    loadBadgeCollection();
  }

  async function refreshSession() {
    if (!db) {
      showLoggedOut();
      setMessage("signupMessage", "Connect Supabase to enable student accounts.");
      return;
    }
    const { data, error } = await db.auth.getSession();
    if (error) console.error(error);
    currentUser = data?.session?.user || null;
    if (currentUser) {
      const { data: profile } = await db.from("profiles").select("*").eq("id", currentUser.id).maybeSingle();
      currentProfile = profile;
      showDashboard(profile);
    } else {
      currentProfile = null;
      showLoggedOut();
    }
  }

  // Signup: only month/day are retained; full birth year is not stored.
  $("signupForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!db) return setMessage("signupMessage", "Supabase is not connected yet. Add your project URL and anon key in app.js.", true);
    const displayName = $("signupName").value.trim();
    const email = $("signupEmail").value.trim();
    const password = $("signupPassword").value;
    const birthdayValue = $("signupBirthday").value;
    const grade = $("signupGrade").value;
    if (!birthdayValue || !grade) return setMessage("signupMessage", "Complete the birthday and grade fields.", true);
    const [, month, day] = birthdayValue.split("-").map(Number);
    const { data, error } = await db.auth.signUp({
      email, password,
      options: { data: { display_name: displayName, birthday_month: month, birthday_day: day, school_grade: grade } }
    });
    if (error) return setMessage("signupMessage", error.message, true);
    setMessage("signupMessage", data.session ? "Account created. You are signed in." : "Account created. Check your email to confirm your account.");
    if (data.user && data.session) await refreshSession();
  });

  $("loginForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!db) return setMessage("loginMessage", "Supabase is not connected yet. Add your project URL and anon key in app.js.", true);
    const { error } = await db.auth.signInWithPassword({
      email: $("loginEmail").value.trim(), password: $("loginPassword").value
    });
    if (error) return setMessage("loginMessage", error.message, true);
    setMessage("loginMessage", "Logged in.");
    await refreshSession();
  });

  $("showReset")?.addEventListener("click", () => { $("resetPasswordPanel").hidden = !$("resetPasswordPanel").hidden; });
  $("sendResetButton")?.addEventListener("click", async () => {
    if (!db) return setMessage("resetMessage", "Supabase is not connected.", true);
    const { error } = await db.auth.resetPasswordForEmail($("resetEmail").value.trim(), {
      redirectTo: window.location.origin + window.location.pathname
    });
    setMessage("resetMessage", error ? error.message : "If that email belongs to an account, a reset link has been sent.", !!error);
  });

  $("logoutButton")?.addEventListener("click", async () => {
    if (!db) return;
    const { error } = await db.auth.signOut();
    if (error) return alert(error.message);
    currentUser = null; currentProfile = null; showLoggedOut();
  });

  $("profileForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!db || !currentUser) return setMessage("profileMessage", "Log in first.", true);
    const display_name = $("editProfileName").value.trim();
    const school_grade = $("editProfileGrade").value;
    const { error } = await db.from("profiles").update({ display_name, school_grade }).eq("id", currentUser.id);
    if (error) return setMessage("profileMessage", error.message, true);
    currentProfile = { ...currentProfile, display_name, school_grade };
    $("welcomeName").textContent = display_name;
    setMessage("profileMessage", "Profile updated.");
  });

  // Saved resources
  async function loadSavedResources() {
    if (!db || !currentUser) return;
    const { data, error } = await db.from("saved_resources").select("resource_key").eq("student_id", currentUser.id);
    if (error) return console.warn("Could not load saved resources:", error.message);
    const keys = (data || []).map((row) => row.resource_key);
    $("savedNotesCount").textContent = keys.length;
    $("savedResourcesList").innerHTML = keys.length ? keys.map((key) =>
      `<div class="saved-item"><span>${escapeHtml(resourceNames[key] || key)}</span><button class="text-button unsave-resource" data-key="${escapeHtml(key)}">Remove</button></div>`
    ).join("") : "No saved resources yet.";
    document.querySelectorAll(".save-resource-button").forEach((button) => {
      const saved = keys.includes(button.dataset.resourceId);
      button.textContent = saved ? "♥ Saved" : "♡ Save resource";
    });
  }

  document.querySelectorAll(".save-resource-button").forEach((button) => button.addEventListener("click", async () => {
    if (!db || !currentUser) return alert("Log in to save resources.");
    const resource_key = button.dataset.resourceId;
    const { data: existing, error: findError } = await db.from("saved_resources").select("id").eq("student_id", currentUser.id).eq("resource_key", resource_key).maybeSingle();
    if (findError) return alert(findError.message);
    const result = existing
      ? await db.from("saved_resources").delete().eq("id", existing.id)
      : await db.from("saved_resources").insert({ student_id: currentUser.id, resource_key });
    if (result.error) return alert(result.error.message);
    await loadSavedResources();
  }));

  $("savedResourcesList")?.addEventListener("click", async (event) => {
    const button = event.target.closest(".unsave-resource");
    if (!button || !db || !currentUser) return;
    const { error } = await db.from("saved_resources").delete().eq("student_id", currentUser.id).eq("resource_key", button.dataset.key);
    if (error) return alert(error.message);
    await loadSavedResources();
  });

  // Private Q&A
  $("questionForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!db || !currentUser) return setMessage("questionMessage", "Log in before submitting a private question.", true);
    const topic = $("questionTopic").value.trim();
    const question = $("questionText").value.trim();
    const { error } = await db.from("questions").insert({ student_id: currentUser.id, topic, question });
    if (error) return setMessage("questionMessage", error.message, true);
    $("questionForm").reset();
    setMessage("questionMessage", "Your question was submitted privately.");
    loadDashboardActivity();
  });

  async function loadDashboardActivity() {
    if (!db || !currentUser) return;
    const { data: questions } = await db.from("questions").select("topic,status,created_at").eq("student_id", currentUser.id).order("created_at", { ascending: false }).limit(10);
    $("questionHistory").innerHTML = "<h4>Your questions</h4>" + ((questions || []).length
      ? questions.map((q) => `<p>${escapeHtml(q.topic)} · ${escapeHtml(q.status)}</p>`).join("")
      : "<p>No questions submitted yet.</p>");
    const { data: bookings } = await db.from("bookings").select("session_date,start_time,duration_minutes,status").eq("student_id", currentUser.id).order("created_at", { ascending: false }).limit(10);
    $("bookingHistory").innerHTML = "<h4>Tutoring bookings</h4>" + ((bookings || []).length
      ? bookings.map((b) => `<p>${escapeHtml(b.session_date)} · ${escapeHtml(b.start_time)} · ${b.duration_minutes} min · ${escapeHtml(b.status)}</p>`).join("")
      : "<p>No tutoring bookings yet.</p>");
  }

  async function loadBadgeCollection() {
    if (!db || !currentUser) return;
    const { data } = await db.from("student_badges").select("badges(name,description)").eq("student_id", currentUser.id);
    const badges = (data || []).map((row) => row.badges).filter(Boolean);
    $("earnedBadgesCount").textContent = badges.length;
    $("badgeCollection").innerHTML = badges.length
      ? badges.map((badge) => `<span class="badge-pill" title="${escapeHtml(badge.description)}">${escapeHtml(badge.name)}</span>`).join("")
      : "No badges earned yet.";
  }

  // Availability is read-only for students. Admins create slots in the protected database/admin workflow.
  async function loadAvailableSlots() {
    const date = $("sessionDate").value;
    const duration = Number($("sessionLength").value);
    const select = $("sessionTime");
    select.innerHTML = '<option value="">Loading available times...</option>';
    if (!db || !date) {
      select.innerHTML = '<option value="">Choose a date first</option>';
      return;
    }
    const { data, error } = await db.from("availability_slots")
      .select("id,start_time,duration_minutes,is_happy_hour,price_cents")
      .eq("session_date", date).eq("duration_minutes", duration)
      .eq("is_available", true).order("start_time");
    if (error) {
      select.innerHTML = '<option value="">Availability unavailable</option>';
      return setMessage("bookingMessage", "Could not load availability: " + error.message, true);
    }
    select.innerHTML = '<option value="">Choose an available time</option>';
    (data || []).forEach((slot) => {
      const option = document.createElement("option");
      option.value = slot.id;
      const price = (slot.price_cents / 100).toFixed(2);
      option.textContent = `${slot.start_time.slice(0,5)}${slot.is_happy_hour ? " · Happy Hour" : ""} · $${price}`;
      select.appendChild(option);
    });
    if (!data?.length) select.innerHTML = '<option value="">No available times for this date and length</option>';
  }
  $("sessionDate")?.addEventListener("change", loadAvailableSlots);
  $("sessionLength")?.addEventListener("change", loadAvailableSlots);
  if ($("sessionDate")) $("sessionDate").min = new Date().toISOString().slice(0, 10);

  $("bookingForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!db || !currentUser) return setMessage("bookingMessage", "Log in before requesting a tutoring session.", true);
    const slot_id = $("sessionTime").value;
    if (!slot_id) return setMessage("bookingMessage", "Choose an available time.", true);
    const { data, error } = await db.rpc("request_booking", {
      p_slot_id: slot_id,
      p_topic: $("sessionType").value.trim(),
      p_student_grade: $("sessionGrade").value,
      p_notes: $("sessionNotes").value.trim()
    });
    if (error) return setMessage("bookingMessage", error.message, true);
    setMessage("bookingMessage", "Your booking request was recorded. Payment is not connected, so this is not a paid or final confirmed reservation.");
    $("bookingForm").reset();
    $("sessionTime").innerHTML = '<option value="">Choose a date and length first</option>';
    loadDashboardActivity();
  });

  // Challenge/reward controls are intentionally not simulated.
  $("loadChallengeButton")?.addEventListener("click", () => {
    setMessage("challengeMessage", db ? "No published challenge is available, or the challenge backend has not been configured." : "Connect Supabase before loading published challenges.", true);
  });
  $("birthdaySpinButton")?.addEventListener("click", () => {
    setMessage("birthdayMessage", db ? "Birthday reward claiming requires the secure reward function, which has not been deployed yet." : "Connect Supabase before checking eligibility.", true);
  });

  if (db) {
    db.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user || null;
      setTimeout(refreshSession, 0);
    });
  }
  refreshSession();
});

