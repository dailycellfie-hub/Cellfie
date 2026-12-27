
document.addEventListener("DOMContentLoaded", async () => {
  "use strict";

  // ==========================================
  // 1. SUPABASE CONFIGURATION
  // ==========================================

  const SUPABASE_URL = "https://dsiqvnxktwjvjedrcovn.supabase.co";
  const SUPABASE_KEY = "sb_publishable_5PICLM9ltxkXXBjCAsDcRw_cvrcmZQ6";

  const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
  );

  // ==========================================
  // 2. PAGE ELEMENTS
  // ==========================================

  const emailElement = document.getElementById("adminEmail");
  const messageElement = document.getElementById("adminMessage");
  const questionsElement = document.getElementById("adminQuestionsList");
  const logoutButton = document.getElementById("adminLogoutButton");
  const refreshButton = document.getElementById("refreshAdminQuestions");

  const availabilityForm = document.getElementById("availabilityForm");
  const availabilityDate = document.getElementById("availabilityDate");
  const availabilityStart = document.getElementById("availabilityStart");
  const availabilityEnd = document.getElementById("availabilityEnd");
  const availabilityStatus = document.getElementById("availabilityStatus");
  const availabilityPrice = document.getElementById("availabilityPrice");
  const availabilityMessage = document.getElementById("availabilityMessage");
  const availabilityList = document.getElementById("availabilityList");
  const refreshAvailabilityButton = document.getElementById("refreshAvailability");

  let currentUser = null;
  let editingAvailabilityId = null;

  // ==========================================
  // 3. GENERAL HELPERS
  // ==========================================

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[character]);
  }

  function showMessage(message, isError = false) {
    messageElement.textContent = message;
    messageElement.style.color = isError ? "#b42318" : "#39734a";
  }

  function showAvailabilityMessage(message, isError = false) {
    availabilityMessage.textContent = message;
    availabilityMessage.style.color = isError ? "#b42318" : "#39734a";
  }

  function getLocalDateString() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  }

  function formatTime(time) {
    if (!time) return "";

    const parts = time.split(":");
    const hour = Number(parts[0]);
    const minute = parts[1];

    const date = new Date();
    date.setHours(hour, Number(minute), 0, 0);

    return date.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit"
    });
  }

  function formatDate(dateString) {
    const [year, month, day] = dateString.split("-").map(Number);

    return new Date(year, month - 1, day).toLocaleDateString([], {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric"
    });
  }

  function resetAvailabilityForm() {
    editingAvailabilityId = null;
    availabilityForm.reset();

    availabilityDate.min = getLocalDateString();

    availabilityForm.querySelector('button[type="submit"]').textContent =
      "Add Availability";
  }

  // ==========================================
  // 4. ADMIN VERIFICATION
  // ==========================================

  async function verifyAdmin() {
    const { data: sessionData, error: sessionError } =
      await db.auth.getSession();

    if (sessionError || !sessionData.session) {
      showMessage(
        "You are not logged in. Please return to the main website and log in.",
        true
      );

      questionsElement.textContent = "Login required.";
      availabilityList.textContent = "Login required.";

      return false;
    }

    currentUser = sessionData.session.user;

    emailElement.textContent =
      `Signed in as ${currentUser.email}`;

    const { data, error } = await db.rpc("is_cellfie_admin");

    if (error || data !== true) {
      console.error("Admin verification failed:", {
        error,
        data,
        userId: currentUser.id
      });

      showMessage(
        "Admin verification failed. Your account was not recognized as an administrator.",
        true
      );

      questionsElement.textContent =
        "The dashboard could not verify administrator permissions.";

      availabilityList.textContent =
        "Administrator permissions required.";

      return false;
    }

    console.log("Cellfie admin verification successful.");

    showMessage("Administrator verified successfully.");

    return true;
  }

  // ==========================================
  // 5. STUDENT QUESTIONS
  // ==========================================

  async function loadQuestions() {
    questionsElement.textContent = "Loading questions...";
    showMessage("");

    const { data: questions, error } = await db
      .from("questions")
      .select("id, student_id, topic, question, status, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      questionsElement.textContent = "Could not load questions.";
      showMessage(error.message, true);
      return;
    }

    if (!questions || questions.length === 0) {
      questionsElement.innerHTML =
        '<div class="admin-empty">No student questions have been submitted yet.</div>';
      return;
    }

    const studentIds = [...new Set(questions.map(q => q.student_id))];

    let profiles = [];

    if (studentIds.length > 0) {
      const { data, error: profileError } = await db
        .from("profiles")
        .select("id, display_name")
        .in("id", studentIds);

      if (profileError) {
        console.error("Could not load student profiles:", profileError);
      } else {
        profiles = data || [];
      }
    }

    const { data: answers, error: answerError } = await db
      .from("answers")
      .select("id, question_id, answer, created_at")
      .order("created_at", { ascending: true });

    if (answerError) {
      showMessage(
        "Questions loaded, but existing answers could not be loaded.",
        true
      );
    }

    questionsElement.innerHTML = questions.map(question => {
      const profile = profiles.find(
        p => p.id === question.student_id
      );

      const studentName = profile?.display_name || "Student";

      const questionAnswers = (answers || []).filter(
        answer => answer.question_id === question.id
      );

      const answerHTML = questionAnswers.map(answer => `
        <div class="admin-answer">
          <strong>Your response:</strong>
          <p>${escapeHTML(answer.answer)}</p>
          <small>${new Date(answer.created_at).toLocaleString()}</small>
        </div>
      `).join("");

      const isAnswered = question.status === "answered";

      return `
        <article class="admin-question">
          <div class="admin-meta">
            <strong>${escapeHTML(studentName)}</strong>
            · ${new Date(question.created_at).toLocaleString()}
          </div>

          <span class="admin-status">
            ${escapeHTML(question.status || "pending")}
          </span>

          <h3>${escapeHTML(question.topic || "General Biology")}</h3>

          <p>${escapeHTML(question.question)}</p>

          ${answerHTML}

          <form class="admin-answer-form"
            data-question-id="${escapeHTML(question.id)}">

            <label>
              <strong>
                ${isAnswered ? "Add another response" : "Write your response"}
              </strong>
            </label>

            <textarea
              name="answer"
              placeholder="Type your biology explanation here..."
              required
            ></textarea>

            <button type="submit" class="button primary">
              Send Answer
            </button>
          </form>
        </article>
      `;
    }).join("");
  }

  questionsElement.addEventListener("submit", async event => {
    const form = event.target.closest(".admin-answer-form");

    if (!form) return;

    event.preventDefault();

    const questionId = form.dataset.questionId;
    const answer = form.elements.answer.value.trim();
    const submitButton = form.querySelector('button[type="submit"]');

    if (!answer) {
      showMessage("Please write an answer first.", true);
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Sending...";

    const { error: insertError } = await db
      .from("answers")
      .insert({
        question_id: questionId,
        answer
      });

    if (insertError) {
      showMessage(
        "Could not submit answer: " + insertError.message,
        true
      );

      submitButton.disabled = false;
      submitButton.textContent = "Send Answer";
      return;
    }

    const { error: updateError } = await db
      .from("questions")
      .update({ status: "answered" })
      .eq("id", questionId);

    if (updateError) {
      showMessage(
        "Your answer was saved, but the question status could not be updated: " +
        updateError.message,
        true
      );
    } else {
      showMessage("Answer submitted successfully!");
    }

    await loadQuestions();
  });

  // ==========================================
  // 6. LOAD AVAILABILITY
  // ==========================================

  async function loadAvailability() {
    availabilityList.textContent = "Loading availability...";
    showAvailabilityMessage("");

    const { data, error } = await db
      .from("tutoring_availability")
      .select("*")
      .order("slot_date", { ascending: true })
      .order("start_time", { ascending: true });

    if (error) {
      availabilityList.textContent = "Could not load availability.";
      showAvailabilityMessage(error.message, true);
      return;
    }

    if (!data || data.length === 0) {
      availabilityList.innerHTML =
        '<div class="admin-empty">No availability has been added yet.</div>';
      return;
    }

    availabilityList.innerHTML = data.map(slot => {
      const statusLabel = {
        available: "Available",
        unavailable: "Unavailable / Blocked",
        booked: "Booked"
      }[slot.status] || slot.status;

      const priceLabel = slot.price_type === "happy_hour"
        ? "Happy Hour pricing"
        : "Regular pricing";

      return `
        <article class="availability-item"
          data-availability-id="${escapeHTML(slot.id)}">

          <h3>${escapeHTML(formatDate(slot.slot_date))}</h3>

          <p>
            <strong>Time:</strong>
            ${escapeHTML(formatTime(slot.start_time))}
            – ${escapeHTML(formatTime(slot.end_time))}
          </p>

          <p>
            <strong>Status:</strong>
            <span class="admin-status">${escapeHTML(statusLabel)}</span>
          </p>

          <p>
            <strong>Pricing:</strong>
            ${escapeHTML(priceLabel)}
          </p>

          <div class="availability-actions">
            <button
              type="button"
              class="button secondary edit-availability"
              data-id="${escapeHTML(slot.id)}">
              Edit
            </button>

            <button
              type="button"
              class="button danger delete-availability"
              data-id="${escapeHTML(slot.id)}">
              Delete
            </button>
          </div>
        </article>
      `;
    }).join("");
  }

  // ==========================================
  // 7. ADD OR EDIT AVAILABILITY
  // ==========================================

  availabilityDate.min = getLocalDateString();

  availabilityForm.addEventListener("submit", async event => {
    event.preventDefault();

    const date = availabilityDate.value;
    const start = availabilityStart.value;
    const end = availabilityEnd.value;
    const status = availabilityStatus.value;
    const priceType = availabilityPrice.value;

    if (!date || !start || !end) {
      showAvailabilityMessage(
        "Please complete the date and both times.",
        true
      );
      return;
    }

    if (date < getLocalDateString()) {
      showAvailabilityMessage(
        "Please choose today or a future date.",
        true
      );
      return;
    }

    if (end <= start) {
      showAvailabilityMessage(
        "The end time must be later than the start time.",
        true
      );
      return;
    }

    const submitButton = availabilityForm.querySelector(
      'button[type="submit"]'
    );

    submitButton.disabled = true;
    submitButton.textContent = editingAvailabilityId
      ? "Saving Changes..."
      : "Adding...";

    const slotData = {
      slot_date: date,
      start_time: start,
      end_time: end,
      status,
      price_type: priceType
    };

    let result;

    if (editingAvailabilityId) {
      result = await db
        .from("tutoring_availability")
        .update(slotData)
        .eq("id", editingAvailabilityId);
    } else {
      result = await db
        .from("tutoring_availability")
        .insert(slotData);
    }

    if (result.error) {
      showAvailabilityMessage(
        "Could not save availability: " + result.error.message,
        true
      );

      submitButton.disabled = false;
      submitButton.textContent = editingAvailabilityId
        ? "Save Changes"
        : "Add Availability";

      return;
    }

    showAvailabilityMessage(
      editingAvailabilityId
        ? "Availability updated successfully!"
        : "Availability added successfully!"
    );

    resetAvailabilityForm();
    await loadAvailability();
  });

  // ==========================================
  // 8. EDIT AND DELETE AVAILABILITY
  // ==========================================

  availabilityList.addEventListener("click", async event => {
    const editButton = event.target.closest(".edit-availability");
    const deleteButton = event.target.closest(".delete-availability");

    if (editButton) {
      const slotId = editButton.dataset.id;

      const { data: slot, error } = await db
        .from("tutoring_availability")
        .select("*")
        .eq("id", slotId)
        .single();

      if (error || !slot) {
        showAvailabilityMessage(
          "Could not load this availability entry.",
          true
        );
        return;
      }

      editingAvailabilityId = slot.id;

      availabilityDate.value = slot.slot_date;
      availabilityStart.value = slot.start_time.slice(0, 5);
      availabilityEnd.value = slot.end_time.slice(0, 5);
      availabilityStatus.value = slot.status;
      availabilityPrice.value = slot.price_type;

      availabilityDate.min = getLocalDateString();

      availabilityForm.querySelector('button[type="submit"]').textContent =
        "Save Changes";

      showAvailabilityMessage(
        "Editing availability. Change the fields above and save."
      );

      availabilityForm.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });

      return;
    }

    if (deleteButton) {
      const slotId = deleteButton.dataset.id;

      if (!window.confirm("Delete this availability entry?")) {
        return;
      }

      deleteButton.disabled = true;
      deleteButton.textContent = "Deleting...";

      const { error } = await db
        .from("tutoring_availability")
        .delete()
        .eq("id", slotId);

      if (error) {
        showAvailabilityMessage(
          "Could not delete availability: " + error.message,
          true
        );

        deleteButton.disabled = false;
        deleteButton.textContent = "Delete";
        return;
      }

      if (editingAvailabilityId === slotId) {
        resetAvailabilityForm();
      }

      showAvailabilityMessage("Availability deleted successfully.");

      await loadAvailability();
    }
  });

  // ==========================================
  // 9. REFRESH BUTTONS
  // ==========================================

  refreshButton.addEventListener("click", loadQuestions);

  refreshAvailabilityButton.addEventListener(
    "click",
    loadAvailability
  );

  // ==========================================
  // 10. LOG OUT
  // ==========================================

  logoutButton.addEventListener("click", async () => {
    await db.auth.signOut();
    window.location.replace("./index.html");
  });

  // ==========================================
  // 11. START DASHBOARD
  // ==========================================

  try {
    const allowed = await verifyAdmin();

    if (allowed) {
      await Promise.all([
        loadQuestions(),
        loadAvailability()
      ]);
    }
  } catch (error) {
    console.error("Admin dashboard initialization failed:", error);

    showMessage(
      "The dashboard encountered an error: " + error.message,
      true
    );

    showAvailabilityMessage(
      "The dashboard encountered an error: " + error.message,
      true
    );
  }
});
