
document.addEventListener("DOMContentLoaded", async () => {
  "use strict";

  const SUPABASE_URL = "https://dsiqvnxktwjvjedrcovn.supabase.co";
  const SUPABASE_KEY = "sb_publishable_5PICLM9ltxkXXBjCAsDcRw_cvrcmZQ6";

  const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
  );

  const emailElement = document.getElementById("adminEmail");
  const messageElement = document.getElementById("adminMessage");
  const questionsElement = document.getElementById("adminQuestionsList");
  const logoutButton = document.getElementById("adminLogoutButton");
  const refreshButton = document.getElementById("refreshAdminQuestions");

  let currentUser = null;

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

  async function verifyAdmin() {
    const { data: sessionData, error: sessionError } =
      await db.auth.getSession();

    if (sessionError || !sessionData.session) {
      showMessage(
        "You are not logged in. Please return to the main website and log in.",
        true
      );
      questionsElement.textContent = "Login required.";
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

      return false;
    }

    console.log("Cellfie admin verification successful.");

    showMessage("Administrator verified successfully.");

    return true;
  }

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
      const { data } = await db
        .from("profiles")
        .select("id, display_name")
        .in("id", studentIds);

      profiles = data || [];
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

  refreshButton.addEventListener("click", loadQuestions);

  logoutButton.addEventListener("click", async () => {
    await db.auth.signOut();
    window.location.replace("./index.html");
  });

  try {
    const allowed = await verifyAdmin();

    if (allowed) {
      await loadQuestions();
    }
  } catch (error) {
    console.error("Admin dashboard initialization failed:", error);

    showMessage(
      "The dashboard encountered an error: " + error.message,
      true
    );
  }
});
