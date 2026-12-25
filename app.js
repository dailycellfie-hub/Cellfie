
document.addEventListener("DOMContentLoaded", () => {
  // ==========================================
  // CELLFIE APP CONFIGURATION
  // ==========================================

  // Add your Supabase project information here
  // ONLY use your Project URL and anon/public key.
  // NEVER put your service-role key in this file.

  const SUPABASE_URL = "YOUR_SUPABASE_PROJECT_URL";
  const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";

  let supabaseClient = null;

  if (
    window.supabase &&
    SUPABASE_URL !== "YOUR_SUPABASE_PROJECT_URL" &&
    SUPABASE_ANON_KEY !== "YOUR_SUPABASE_ANON_KEY"
  ) {
    supabaseClient = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_ANON_KEY
    );
  }

  // ==========================================
  // GENERAL HELPERS
  // ==========================================

  const getElement = (id) => document.getElementById(id);

  function showMessage(element, message, isError = false) {
    if (!element) return;

    element.textContent = message;
    element.hidden = false;
    element.classList.toggle("error-message", isError);
    element.classList.toggle("success-message", !isError);
  }

  function hideMessage(element) {
    if (element) {
      element.hidden = true;
      element.textContent = "";
    }
  }

  function showAlert(message) {
    alert(message);
  }

  function requireSupabase() {
    if (!supabaseClient) {
      showAlert(
        "Student accounts are not connected yet. Supabase setup is still required."
      );
      return false;
    }

    return true;
  }

  // ==========================================
  // MOBILE NAVIGATION
  // ==========================================

  const menuToggle = getElement("menuToggle");
  const mainNav = getElement("mainNav");

  if (menuToggle && mainNav) {
    menuToggle.addEventListener("click", () => {
      const isOpen = mainNav.classList.toggle("open");

      menuToggle.setAttribute("aria-expanded", String(isOpen));
    });

    mainNav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        mainNav.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  // ==========================================
  // STUDY LIBRARY SEARCH AND FILTERS
  // ==========================================

  const searchInput = getElement("resourceSearch");
  const filterButtons = document.querySelectorAll(".filter-button");
  const resourceCards = document.querySelectorAll(".resource-card");
  const noResources = getElement("noResources");

  let selectedCategory = "all";

  function filterResources() {
    const searchTerm = searchInput
      ? searchInput.value.toLowerCase().trim()
      : "";

    let visibleCount = 0;

    resourceCards.forEach((card) => {
      const category = (card.dataset.category || "").toLowerCase();
      const text = card.textContent.toLowerCase();

      const matchesCategory =
        selectedCategory === "all" ||
        category === selectedCategory;

      const matchesSearch = text.includes(searchTerm);
      const shouldShow = matchesCategory && matchesSearch;

      card.hidden = !shouldShow;

      if (shouldShow) visibleCount++;
    });

    if (noResources) {
      noResources.hidden = visibleCount !== 0;
    }
  }

  if (searchInput) {
    searchInput.addEventListener("input", filterResources);
  }

  filterButtons.forEach((button) => {
    button.addEventListener("click", () => {
      filterButtons.forEach((item) => {
        item.classList.remove("active");
      });

      button.classList.add("active");
      selectedCategory = button.dataset.category || "all";

      filterResources();
    });
  });

  // ==========================================
  // STUDY RESOURCE LINKS
  // ==========================================

  document.querySelectorAll(".resource-link").forEach((link) => {
    link.addEventListener("click", (event) => {
      if (link.getAttribute("href") === "#") {
        event.preventDefault();
        showAlert("This study resource has not been added yet.");
      }
    });
  });

  // ==========================================
  // STUDENT ACCOUNT ELEMENTS
  // ==========================================

  const signupForm = getElement("signupForm");
  const loginForm = getElement("loginForm");
  const resetForm = getElement("resetPasswordForm");

  const signupMessage = getElement("signupMessage");
  const loginMessage = getElement("loginMessage");
  const resetMessage = getElement("resetMessage");

  const accountDashboard = getElement("accountDashboard");
  const accountForms = getElement("accountForms");
  const logoutButton = getElement("logoutButton");

  const welcomeName = getElement("welcomeName");
  const profileName = getElement("profileName");
  const profileEmail = getElement("profileEmail");

  // ==========================================
  // ACCOUNT DISPLAY
  // ==========================================

  function showLoggedInDashboard(user) {
    if (accountDashboard) {
      accountDashboard.hidden = false;
    }

    if (accountForms) {
      accountForms.hidden = true;
    }

    const displayName =
      user.user_metadata?.display_name ||
      user.email?.split("@")[0] ||
      "Student";

    if (welcomeName) {
      welcomeName.textContent = displayName;
    }

    if (profileName) {
      profileName.textContent = displayName;
    }

    if (profileEmail) {
      profileEmail.textContent = user.email || "";
    }

    loadSavedResources();
  }

  function showLoggedOutForms() {
    if (accountDashboard) {
      accountDashboard.hidden = true;
    }

    if (accountForms) {
      accountForms.hidden = false;
    }
  }

  // ==========================================
  // STUDENT SIGNUP
  // ==========================================

  if (signupForm) {
    signupForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      hideMessage(signupMessage);

      if (!requireSupabase()) return;

      const name = getElement("signupName")?.value.trim();
      const email = getElement("signupEmail")?.value.trim();
      const password = getElement("signupPassword")?.value;

      if (!name || !email || !password) {
        showMessage(
          signupMessage,
          "Please complete all fields.",
          true
        );
        return;
      }

      if (password.length < 8) {
        showMessage(
          signupMessage,
          "Your password must be at least 8 characters.",
          true
        );
        return;
      }

      const submitButton = signupForm.querySelector(
        'button[type="submit"]'
      );

      if (submitButton) submitButton.disabled = true;

      try {
        const { data, error } =
          await supabaseClient.auth.signUp({
            email,
            password,
            options: {
              data: {
                display_name: name
              }
            }
          });

        if (error) throw error;

        if (data.session && data.user) {
          showLoggedInDashboard(data.user);

          showMessage(
            signupMessage,
            "Your account was created successfully!"
          );
        } else {
          showMessage(
            signupMessage,
            "Check your email for a confirmation link before logging in."
          );
        }

        signupForm.reset();

      } catch (error) {
        showMessage(
          signupMessage,
          error.message || "Account creation failed.",
          true
        );

      } finally {
        if (submitButton) submitButton.disabled = false;
      }
    });
  }

  // ==========================================
  // STUDENT LOGIN
  // ==========================================

  if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      hideMessage(loginMessage);

      if (!requireSupabase()) return;

      const email = getElement("loginEmail")?.value.trim();
      const password = getElement("loginPassword")?.value;

      if (!email || !password) {
        showMessage(
          loginMessage,
          "Enter your email and password.",
          true
        );
        return;
      }

      const submitButton = loginForm.querySelector(
        'button[type="submit"]'
      );

      if (submitButton) submitButton.disabled = true;

      try {
        const { data, error } =
          await supabaseClient.auth.signInWithPassword({
            email,
            password
          });

        if (error) throw error;

        showLoggedInDashboard(data.user);
        loginForm.reset();

      } catch (error) {
        showMessage(
          loginMessage,
          error.message || "Login failed. Check your information.",
          true
        );

      } finally {
        if (submitButton) submitButton.disabled = false;
      }
    });
  }

  // ==========================================
  // PASSWORD RESET
  // ==========================================

  if (resetForm) {
    resetForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      hideMessage(resetMessage);

      if (!requireSupabase()) return;

      const email = getElement("resetEmail")?.value.trim();

      if (!email) {
        showMessage(
          resetMessage,
          "Enter the email connected to your account.",
          true
        );
        return;
      }

      try {
        const { error } =
          await supabaseClient.auth.resetPasswordForEmail(
            email,
            {
              redirectTo: `${window.location.origin}${window.location.pathname}#account`
            }
          );

        if (error) throw error;

        showMessage(
          resetMessage,
          "If an account exists for that email, a password reset link will be sent."
        );

      } catch (error) {
        showMessage(
          resetMessage,
          error.message || "Password reset could not be started.",
          true
        );
      }
    });
  }

  // ==========================================
  // LOGOUT
  // ==========================================

  if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
      if (!requireSupabase()) return;

      const { error } = await supabaseClient.auth.signOut();

      if (error) {
        showAlert("Unable to log out. Please try again.");
        return;
      }

      showLoggedOutForms();
      showAlert("You have been logged out.");
    });
  }

  // ==========================================
  // SAVE AND UNSAVE STUDY RESOURCES
  // ==========================================

  async function loadSavedResources() {
    if (!supabaseClient) return;

    const { data: userData } =
      await supabaseClient.auth.getUser();

    const user = userData.user;

    if (!user) return;

    const { data, error } = await supabaseClient
      .from("saved_resources")
      .select("resource_id")
      .eq("student_id", user.id);

    if (error) {
      console.error("Could not load saved resources:", error);
      return;
    }

    const savedIds = new Set(
      (data || []).map((item) => String(item.resource_id))
    );

    document.querySelectorAll(".save-resource-button").forEach(
      (button) => {
        const resourceId = String(button.dataset.resourceId);
        const isSaved = savedIds.has(resourceId);

        button.textContent = isSaved
          ? "Saved"
          : "Save note";

        button.setAttribute("aria-pressed", String(isSaved));
      }
    );

    updateSavedCount(savedIds.size);
  }

  function updateSavedCount(count) {
    const savedCount = getElement("savedNotesCount");

    if (savedCount) {
      savedCount.textContent = String(count);
    }
  }

  document.querySelectorAll(".save-resource-button").forEach(
    (button) => {
      button.addEventListener("click", async () => {
        if (!requireSupabase()) return;

        const { data: userData } =
          await supabaseClient.auth.getUser();

        const user = userData.user;

        if (!user) {
          showAlert("Please log in before saving study notes.");
          return;
        }

        const resourceId = button.dataset.resourceId;

        if (!resourceId) {
          showAlert("This resource does not have an ID yet.");
          return;
        }

        const isSaved =
          button.getAttribute("aria-pressed") === "true";

        let result;

        if (isSaved) {
          result = await supabaseClient
            .from("saved_resources")
            .delete()
            .eq("student_id", user.id)
            .eq("resource_id", resourceId);
        } else {
          result = await supabaseClient
            .from("saved_resources")
            .insert({
              student_id: user.id,
              resource_id: resourceId
            });
        }

        if (result.error) {
          showAlert("Your saved notes could not be updated.");
          return;
        }

        await loadSavedResources();
      });
    }
  );

  // ==========================================
  // DASHBOARD NAVIGATION
  // ==========================================

  document.querySelectorAll("[data-dashboard-tab]").forEach(
    (button) => {
      button.addEventListener("click", () => {
        const selectedTab = button.dataset.dashboardTab;

        document.querySelectorAll("[data-dashboard-panel]").forEach(
          (panel) => {
            panel.hidden =
              panel.dataset.dashboardPanel !== selectedTab;
          }
        );

        document.querySelectorAll("[data-dashboard-tab]").forEach(
          (tab) => {
            tab.classList.toggle("active", tab === button);
          }
        );
      });
    }
  );

  // ==========================================
  // PROFILE NAME UPDATE
  // ==========================================

  const profileForm = getElement("profileForm");

  if (profileForm) {
    profileForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      if (!requireSupabase()) return;

      const name = getElement("editProfileName")?.value.trim();

      if (!name) {
        showAlert("Enter a display name.");
        return;
      }

      const { data, error } =
        await supabaseClient.auth.updateUser({
          data: {
            display_name: name
          }
        });

      if (error) {
        showAlert("Your profile could not be updated.");
        return;
      }

      showLoggedInDashboard(data.user);
      showAlert("Your profile was updated.");
    });
  }

  // ==========================================
  // Q&A FORM
  // ==========================================

  const questionForm = getElement("questionForm");

  if (questionForm) {
    questionForm.addEventListener("submit", async (event) => {
      event.preventDefault();

      if (!requireSupabase()) return;

      const { data: userData } =
        await supabaseClient.auth.getUser();

      const user = userData.user;

      if (!user) {
        showAlert("Please log in before submitting a question.");
        return;
      }

      const topic = getElement("questionTopic")?.value;
      const question = getElement("questionText")?.value.trim();

      if (!topic || !question) {
        showAlert("Please complete both question fields.");
        return;
      }

      const { error } = await supabaseClient
        .from("questions")
        .insert({
          student_id: user.id,
          topic,
          question
        });

      if (error) {
        showAlert("Your question could not be submitted.");
        return;
      }

      questionForm.reset();
      showAlert("Your question was submitted successfully.");
    });
  }

  // ==========================================
  // TUTORING PRICE PREVIEW
  // ==========================================

  const durationSelect = getElement("sessionLength");
  const timeSelect = getElement("sessionTime");
  const bookingSummary = getElement("bookingSummary");

  const regularPrices = {
    60: 45,
    90: 60
  };

  // Temporary Happy Hour schedule.
  // Confirm the actual times before accepting bookings.
  const happyHourTimes = ["3:00 PM", "4:00 PM"];

  function updateBookingPrice() {
    if (!durationSelect || !bookingSummary) return;

    const duration = Number(durationSelect.value);
    const selectedTime = timeSelect ? timeSelect.value : "";

    let price = regularPrices[duration];

    if (!price) {
      bookingSummary.textContent =
        "Select a session length to see its price.";
      return;
    }

    if (
      duration === 60 &&
      happyHourTimes.includes(selectedTime)
    ) {
      bookingSummary.textContent =
        "Happy Hour price: $35 for 60 minutes. You save $10.";
    } else if (duration === 60) {
      bookingSummary.textContent =
        "Regular price: $45 for 60 minutes. Happy Hour slots are $35.";
    } else {
      bookingSummary.textContent =
        "Estimated session price: $60 for 90 minutes.";
    }
  }

  if (durationSelect) {
    durationSelect.addEventListener("change", updateBookingPrice);
  }

  if (timeSelect) {
    timeSelect.addEventListener("change", updateBookingPrice);
  }

  updateBookingPrice();

  // ==========================================
  // TUTORING BOOKING FORM
  // ==========================================

  const bookingForm = getElement("bookingForm");

  if (bookingForm) {
    bookingForm.addEventListener("submit", (event) => {
      event.preventDefault();

      showAlert(
        "Online booking is not connected yet. Your session has NOT been reserved."
      );
    });
  }

  // ==========================================
  // SET DATE PICKER MINIMUM TO TODAY
  // ==========================================

  const dateInput = getElement("sessionDate");

  if (dateInput) {
    const today = new Date();

    const localDate = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0")
    ].join("-");

    dateInput.min = localDate;
  }

  // ==========================================
  // CHECK FOR AN EXISTING LOGIN SESSION
  // ==========================================

  async function checkExistingSession() {
    if (!supabaseClient) {
      showLoggedOutForms();
      return;
    }

    const {
      data: { session },
      error
    } = await supabaseClient.auth.getSession();

    if (error) {
      console.error("Session check failed:", error);
      return;
    }

    if (session?.user) {
      showLoggedInDashboard(session.user);
    } else {
      showLoggedOutForms();
    }

    supabaseClient.auth.onAuthStateChange(
      (_event, session) => {
        if (session?.user) {
          showLoggedInDashboard(session.user);
        } else {
          showLoggedOutForms();
        }
      }
    );
  }

  checkExistingSession();

});
