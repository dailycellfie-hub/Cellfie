
document.addEventListener("DOMContentLoaded", async () => {
  "use strict";

  // ==========================================
  // 1. SUPABASE
  // ==========================================

  const SUPABASE_URL = "https://dsiqvnxktwjvjedrcovn.supabase.co";
  const SUPABASE_KEY = "sb_publishable_5PICLM9ltxkXXBjCAsDcRw_cvrcmZQ6";

  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  const EXCLUSIVE_BIRTHDAY_BADGE_ID =
    "887793bc-7e5e-4843-b6bf-eabd59a51c13";

  // ==========================================
  // 2. ELEMENTS
  // ==========================================

  const emailElement = document.getElementById("adminEmail");
  const messageElement = document.getElementById("adminMessage");
  const questionsElement = document.getElementById("adminQuestionsList");
  const logoutButton = document.getElementById("adminLogoutButton");
  const refreshButton = document.getElementById("refreshAdminQuestions");

  const calendarGrid = document.getElementById("calendarGrid");
  const calendarMonth = document.getElementById("calendarMonth");
  const previousMonthButton = document.getElementById("previousMonth");
  const nextMonthButton = document.getElementById("nextMonth");

  const selectedDateHeading = document.getElementById("selectedDateHeading");
  const selectedDaySlots = document.getElementById("selectedDaySlots");

  const availabilityForm = document.getElementById("availabilityForm");
  const availabilityId = document.getElementById("availabilityId");
  const availabilityDate = document.getElementById("availabilityDate");
  const availabilityStart = document.getElementById("availabilityStart");
  const availabilityEnd = document.getElementById("availabilityEnd");
  const availabilityStatus = document.getElementById("availabilityStatus");
  const availabilityPrice = document.getElementById("availabilityPrice");
  const availabilityMessage = document.getElementById("availabilityMessage");
  const saveAvailabilityButton = document.getElementById("saveAvailabilityButton");
  const cancelEditButton = document.getElementById("cancelAvailabilityEdit");
  const availabilityFormHeading = document.getElementById("availabilityFormHeading");

  const bookingsList = document.getElementById("adminBookingsList");
  const bookingAdminMessage = document.getElementById("bookingAdminMessage");
  const refreshBookingsButton = document.getElementById("refreshBookings");

  const birthdayRewardsList = document.getElementById("adminBirthdayRewardsList");
  const birthdayRewardsMessage = document.getElementById("birthdayRewardsMessage");
  const refreshBirthdayRewardsButton = document.getElementById("refreshBirthdayRewards");

  const birthdayMessageForm = document.getElementById("birthdayMessageForm");
  const birthdayMessageStudent = document.getElementById("birthdayMessageStudent");
  const birthdayMessageText = document.getElementById("birthdayMessageText");
  const saveBirthdayMessageButton = document.getElementById("saveBirthdayMessageButton");

  const birthdayBadgeForm = document.getElementById("birthdayBadgeForm");
  const birthdayBadgeStudent = document.getElementById("birthdayBadgeStudent");
  const awardBirthdayBadgeButton = document.getElementById("awardBirthdayBadgeButton");
  const birthdayBadgeStatus = document.getElementById("birthdayBadgeStatus");

  const challengesList = document.getElementById("adminChallengesList");
  const challengeMessage = document.getElementById("challengeAdminMessage");
  const refreshChallengesButton = document.getElementById("refreshChallenges");

  const challengeForm = document.getElementById("challengeForm");
  const challengeFormHeading = document.getElementById("challengeFormHeading");
  const challengeId = document.getElementById("challengeId");
  const challengeTitle = document.getElementById("challengeTitle");
  const challengeDescription = document.getElementById("challengeDescription");
  const challengeWeekStart = document.getElementById("challengeWeekStart");
  const challengeWeekEnd = document.getElementById("challengeWeekEnd");
  const challengeQuestionsEditor = document.getElementById("challengeQuestionsEditor");

  const cancelChallengeEditButton = document.getElementById("cancelChallengeEdit");
  const saveChallengeDraftButton = document.getElementById("saveChallengeDraftButton");
  const publishChallengeButton = document.getElementById("publishChallengeButton");

  // ==========================================
  // 3. STATE
  // ==========================================

  let currentUser = null;
  let availability = [];
  let cachedStudents = [];

  const today = new Date();

  let displayedMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  let selectedDate = dateToString(today);

  // ==========================================
  // 4. HELPERS
  // ==========================================

  function dateToString(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function stringToDate(value) {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(year, month - 1, day);
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[character]);
  }

  function formatDate(value) {
    return stringToDate(value).toLocaleDateString([], {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric"
    });
  }

  function formatTime(value) {
    if (!value) return "";

    const [hour, minute] = value.slice(0, 5).split(":").map(Number);
    const date = new Date();

    date.setHours(hour, minute, 0, 0);

    return date.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit"
    });
  }

  function formatDateTime(value) {
    if (!value) return "Not recorded";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "Not recorded";

    return date.toLocaleString([], {
      dateStyle: "medium",
      timeStyle: "short"
    });
  }

  function showMessage(message, isError = false) {
    if (!messageElement) return;

    messageElement.textContent = message;
    messageElement.style.color = isError ? "#b42318" : "#39734a";
  }

  function showAvailabilityMessage(message, isError = false) {
    if (!availabilityMessage) return;

    availabilityMessage.textContent = message;
    availabilityMessage.style.color = isError ? "#b42318" : "#39734a";
  }

  function showBookingMessage(message, isError = false) {
    if (!bookingAdminMessage) return;

    bookingAdminMessage.textContent = message;
    bookingAdminMessage.style.color = isError ? "#b42318" : "#39734a";
  }

  function showChallengeMessage(message, isError = false) {
    if (!challengeMessage) return;

    challengeMessage.textContent = message;
    challengeMessage.style.color = isError ? "#b42318" : "#39734a";
  }

  function showBirthdayRewardsMessage(message, isError = false) {
    if (!birthdayRewardsMessage) return;

    birthdayRewardsMessage.textContent = message;
    birthdayRewardsMessage.style.color = isError ? "#b42318" : "#39734a";
  }

  function showBirthdayBadgeMessage(message, isError = false) {
    if (!birthdayBadgeStatus) return;

    birthdayBadgeStatus.textContent = message;
    birthdayBadgeStatus.style.color = isError ? "#b42318" : "#39734a";
  }

  function resetAvailabilityForm() {
    availabilityForm.reset();
    availabilityId.value = "";
    availabilityDate.value = selectedDate;
    availabilityDate.min = dateToString(today);

    saveAvailabilityButton.textContent = "Add time slot";
    availabilityFormHeading.textContent = "Add a time slot";
    cancelEditButton.hidden = true;
  }

  function statusClass(status) {
    if (status === "approved") return "status-approved";
    if (status === "declined") return "status-declined";
    return "status-pending";
  }

  function withTimeout(promise, label, milliseconds = 12000) {
    let timer;

    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`${label} did not respond within 12 seconds.`));
      }, milliseconds);
    });

    return Promise.race([promise, timeout]).finally(() => {
      clearTimeout(timer);
    });
  }

  // Validate a Google Meet meeting link.
  function isValidGoogleMeetLink(value) {
    try {
      const url = new URL(value);

      return (
        url.protocol === "https:" &&
        url.hostname === "meet.google.com"
      );
    } catch {
      return false;
    }
  }

  // ==========================================
  // 5. ADMIN VERIFICATION
  // ==========================================

  async function verifyAdmin() {
    const { data: sessionData, error: sessionError } =
      await db.auth.getSession();

    if (sessionError || !sessionData.session) {
      showMessage("You are not logged in. Return to the main website and log in.", true);

      if (questionsElement) questionsElement.textContent = "Login required.";
      if (calendarGrid) calendarGrid.textContent = "Login required.";
      if (bookingsList) bookingsList.textContent = "Login required.";
      if (challengesList) challengesList.textContent = "Login required.";
      if (birthdayRewardsList) birthdayRewardsList.textContent = "Login required.";

      return false;
    }

    currentUser = sessionData.session.user;

    if (emailElement) {
      emailElement.textContent = `Signed in as ${currentUser.email}`;
    }

    const { data, error } = await db.rpc("is_cellfie_admin");

    if (error || data !== true) {
      console.error("Admin verification failed:", error, data);

      showMessage("Your account could not be verified as an administrator.", true);

      if (questionsElement) questionsElement.textContent = "Administrator permissions required.";
      if (calendarGrid) calendarGrid.textContent = "Administrator permissions required.";
      if (bookingsList) bookingsList.textContent = "Administrator permissions required.";
      if (challengesList) challengesList.textContent = "Administrator permissions required.";
      if (birthdayRewardsList) birthdayRewardsList.textContent = "Administrator permissions required.";

      return false;
    }

    showMessage("Administrator verified successfully.");
    return true;
  }

  // ==========================================
  // 6. LOAD AVAILABILITY
  // ==========================================

  async function loadAvailability() {
    selectedDaySlots.textContent = "Loading availability...";

    const { data, error } = await db
      .from("tutoring_availability")
      .select("*")
      .order("slot_date", { ascending: true })
      .order("start_time", { ascending: true });

    if (error) {
      console.error("Availability loading error:", error);
      selectedDaySlots.textContent = "Could not load availability.";
      showAvailabilityMessage(error.message, true);
      return;
    }

    availability = data || [];
    renderCalendar();
    renderSelectedDay();
  }

  // ==========================================
  // 7. CALENDAR DISPLAY
  // ==========================================

  function renderCalendar() {
    const year = displayedMonth.getFullYear();
    const month = displayedMonth.getMonth();

    calendarMonth.textContent = displayedMonth.toLocaleDateString([], {
      month: "long",
      year: "numeric"
    });

    calendarGrid.innerHTML = "";

    ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach(day => {
      const heading = document.createElement("div");
      heading.className = "weekday";
      heading.textContent = day;
      calendarGrid.appendChild(heading);
    });

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;

    for (let cell = 0; cell < totalCells; cell++) {
      const dayNumber = cell - firstDay + 1;
      const cellDate = new Date(year, month, dayNumber);
      const dateString = dateToString(cellDate);
      const inMonth = cellDate.getMonth() === month;

      const daySlots = availability.filter(slot => slot.slot_date === dateString);

      const button = document.createElement("button");
      button.type = "button";
      button.className = "calendar-day";

      if (!inMonth) button.classList.add("other-month");
      if (dateString === selectedDate) button.classList.add("selected");
      if (dateString === dateToString(today)) button.classList.add("today");

      const number = document.createElement("span");
      number.className = "day-number";
      number.textContent = cellDate.getDate();
      button.appendChild(number);

      const indicators = document.createElement("span");
      indicators.className = "day-indicators";

      const statuses = [...new Set(daySlots.map(slot => slot.status))];

      if (daySlots.some(slot => slot.price_type === "happy_hour" && slot.status === "available")) {
        const dot = document.createElement("i");
        dot.className = "day-dot dot-happy";
        dot.title = "Happy Hour";
        indicators.appendChild(dot);
      }

      statuses.forEach(status => {
        if (status === "booked") return;

        const dot = document.createElement("i");
        dot.className = status === "available"
          ? "day-dot dot-available"
          : "day-dot dot-unavailable";

        dot.title = status;
        indicators.appendChild(dot);
      });

      if (daySlots.some(slot => slot.status === "booked")) {
        const dot = document.createElement("i");
        dot.className = "day-dot dot-booked";
        dot.title = "Booked";
        indicators.appendChild(dot);
      }

      button.appendChild(indicators);

      button.addEventListener("click", () => {
        selectedDate = dateString;
        availabilityDate.value = selectedDate;
        renderCalendar();
        renderSelectedDay();
        resetAvailabilityForm();
      });

      calendarGrid.appendChild(button);
    }
  }

  // ==========================================
  // 8. SELECTED DATE DETAILS
  // ==========================================

  function renderSelectedDay() {
    selectedDateHeading.textContent = formatDate(selectedDate);

    const daySlots = availability
      .filter(slot => slot.slot_date === selectedDate)
      .sort((a, b) => a.start_time.localeCompare(b.start_time));

    if (daySlots.length === 0) {
      selectedDaySlots.innerHTML =
        '<div class="admin-empty">No time slots added for this date.</div>';
      return;
    }

    const statusLabels = {
      available: "Available",
      unavailable: "Unavailable / Blocked",
      booked: "Booked"
    };

    const slotStatusClass = {
      available: "status-available",
      unavailable: "status-unavailable",
      booked: "status-booked"
    };

    selectedDaySlots.innerHTML = daySlots.map(slot => `
      <article class="availability-item">
        <p><strong>${escapeHTML(formatTime(slot.start_time))} – ${escapeHTML(formatTime(slot.end_time))}</strong></p>
        <p>
          <span class="status-pill ${slotStatusClass[slot.status] || "status-unavailable"}">
            ${escapeHTML(statusLabels[slot.status] || slot.status)}
          </span>
        </p>
        <p>${slot.price_type === "happy_hour" ? "💜 Happy Hour pricing" : "Regular pricing"}</p>
        <div class="availability-actions">
          <button type="button" class="secondary edit-slot" data-id="${escapeHTML(slot.id)}">Edit</button>
          <button type="button" class="danger delete-slot" data-id="${escapeHTML(slot.id)}">Delete</button>
        </div>
      </article>
    `).join("");
  }

  // ==========================================
  // 9. MONTH NAVIGATION
  // ==========================================

  previousMonthButton.addEventListener("click", () => {
    displayedMonth = new Date(
      displayedMonth.getFullYear(),
      displayedMonth.getMonth() - 1,
      1
    );
    renderCalendar();
  });

  nextMonthButton.addEventListener("click", () => {
    displayedMonth = new Date(
      displayedMonth.getFullYear(),
      displayedMonth.getMonth() + 1,
      1
    );
    renderCalendar();
  });

  // ==========================================
  // 10. ADD OR EDIT A TIME SLOT
  // ==========================================

  availabilityDate.min = dateToString(today);
  availabilityDate.value = selectedDate;

  availabilityForm.addEventListener("submit", async event => {
    event.preventDefault();

    const date = availabilityDate.value;
    const start = availabilityStart.value;
    const end = availabilityEnd.value;
    const status = availabilityStatus.value;
    const priceType = availabilityPrice.value;

    if (!date || !start || !end) {
      showAvailabilityMessage("Complete all required fields.", true);
      return;
    }

    if (date < dateToString(today)) {
      showAvailabilityMessage("Choose today or a future date.", true);
      return;
    }

    if (end <= start) {
      showAvailabilityMessage("End time must be later than start time.", true);
      return;
    }

    const id = availabilityId.value;
    saveAvailabilityButton.disabled = true;
    saveAvailabilityButton.textContent = id ? "Saving..." : "Adding...";

    const slotData = {
      slot_date: date,
      start_time: start,
      end_time: end,
      status,
      price_type: priceType
    };

    let result;

    if (id) {
      result = await db.from("tutoring_availability").update(slotData).eq("id", id);
    } else {
      result = await db.from("tutoring_availability").insert(slotData);
    }

    saveAvailabilityButton.disabled = false;

    if (result.error) {
      showAvailabilityMessage("Could not save time slot: " + result.error.message, true);
      saveAvailabilityButton.textContent = id ? "Save changes" : "Add time slot";
      return;
    }

    selectedDate = date;
    const chosenDate = stringToDate(date);
    displayedMonth = new Date(chosenDate.getFullYear(), chosenDate.getMonth(), 1);

    resetAvailabilityForm();
    showAvailabilityMessage(id ? "Time slot updated successfully!" : "Time slot added successfully!");
    await loadAvailability();
  });

  // ==========================================
  // 11. EDIT OR DELETE SLOTS
  // ==========================================

  selectedDaySlots.addEventListener("click", async event => {
    const editButton = event.target.closest(".edit-slot");
    const deleteButton = event.target.closest(".delete-slot");

    if (editButton) {
      const slot = availability.find(item => item.id === editButton.dataset.id);
      if (!slot) return;

      availabilityId.value = slot.id;
      availabilityDate.value = slot.slot_date;
      availabilityStart.value = slot.start_time.slice(0, 5);
      availabilityEnd.value = slot.end_time.slice(0, 5);
      availabilityStatus.value = slot.status;
      availabilityPrice.value = slot.price_type;

      saveAvailabilityButton.textContent = "Save changes";
      availabilityFormHeading.textContent = "Edit time slot";
      cancelEditButton.hidden = false;

      showAvailabilityMessage("Edit the information and save your changes.");
      availabilityForm.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    if (deleteButton) {
      const id = deleteButton.dataset.id;

      if (!window.confirm("Are you sure you want to delete this time slot?")) return;

      deleteButton.disabled = true;
      deleteButton.textContent = "Deleting...";

      const { error } = await db.from("tutoring_availability").delete().eq("id", id);

      if (error) {
        showAvailabilityMessage("Could not delete time slot: " + error.message, true);
        deleteButton.disabled = false;
        deleteButton.textContent = "Delete";
        return;
      }

      if (availabilityId.value === id) resetAvailabilityForm();

      showAvailabilityMessage("Time slot deleted.");
      await loadAvailability();
    }
  });

  cancelEditButton.addEventListener("click", () => {
    resetAvailabilityForm();
    showAvailabilityMessage("Editing cancelled.");
  });

  // ==========================================
  // 12. TUTORING REQUESTS
  // ==========================================

  async function loadBookings() {
    bookingsList.textContent = "Loading tutoring requests...";
    showBookingMessage("Step 1 of 2: Retrieving booking records...");

    try {
      const bookingResult = await withTimeout(
        db.from("bookings")
          .select("id, student_id, session_date, session_time, duration_minutes, topic, status, created_at, approved_at, paid_at, price_type, price_amount, zoom_meeting_link")
          .order("created_at", { ascending: false }),
        "The bookings database query"
      );

      if (bookingResult.error) {
        throw new Error("Bookings query: " + bookingResult.error.message);
      }

      const bookings = bookingResult.data || [];

      if (bookings.length === 0) {
        bookingsList.innerHTML =
          '<div class="admin-empty">No tutoring requests have been submitted yet.</div>';
        showBookingMessage("The bookings query worked. No requests were found.");
        return;
      }

      showBookingMessage("Step 2 of 2: Retrieving student names...");

      const studentIds = [...new Set(
        bookings.map(item => item.student_id).filter(Boolean)
      )];

      let profiles = [];

      if (studentIds.length > 0) {
        const profileResult = await withTimeout(
          db.from("profiles")
            .select("id, display_name")
            .in("id", studentIds),
          "The student profiles query"
        );

        if (profileResult.error) {
          throw new Error("Profiles query: " + profileResult.error.message);
        }

        profiles = profileResult.data || [];
      }

      bookingsList.innerHTML = bookings.map(booking => {
        const profile = profiles.find(
          item => item.id === booking.student_id
        );

        const studentName = profile?.display_name || "Student";
        const status = String(booking.status || "pending").toLowerCase();

        return `
          <article class="booking-item">

            <div class="admin-meta">
              <strong>${escapeHTML(studentName)}</strong>
              · Requested ${escapeHTML(
                new Date(booking.created_at).toLocaleString()
              )}
            </div>

            <p>
              <span class="status-pill ${statusClass(status)}">
                ${escapeHTML(status)}
              </span>
            </p>

            <h3>${escapeHTML(booking.topic || "Tutoring session")}</h3>

            <p>
              <strong>Date:</strong>
              ${escapeHTML(formatDate(booking.session_date))}
            </p>

            <p>
              <strong>Time:</strong>
              ${escapeHTML(formatTime(booking.session_time))}
            </p>

            <p>
              <strong>Length:</strong>
              ${escapeHTML(booking.duration_minutes)} minutes
            </p>

            ${
              status === "pending"
                ? `
                  <div class="availability-actions">
                    <button
                      type="button"
                      class="approve-booking"
                      data-id="${escapeHTML(booking.id)}"
                    >Approve</button>

                    <button
                      type="button"
                      class="danger decline-booking"
                      data-id="${escapeHTML(booking.id)}"
                    >Decline</button>
                  </div>
                `
                : status === "approved"
                  ? `
                    <p>
                      <strong>Payment:</strong>
                      Awaiting Zelle payment
                    </p>

                    <p>
                      <strong>Amount:</strong>
                      $${escapeHTML(booking.price_amount ?? "Not set")}
                    </p>

                    <div class="availability-actions">
                      <button
                        type="button"
                        class="mark-paid-booking"
                        data-id="${escapeHTML(booking.id)}"
                      >Mark as Paid</button>
                    </div>
                  `
                  : status === "paid"
                    ? `
                      <p>
                        <strong>Payment:</strong> Paid
                      </p>

                      <p>
                        <strong>Amount:</strong>
                        $${escapeHTML(booking.price_amount ?? "Not set")}
                      </p>

                      <div class="meet-link-editor">
                        <label>
                          <strong>Google Meet Link</strong>
                          <input
                            type="url"
                            class="meet-link-input"
                            data-id="${escapeHTML(booking.id)}"
                            value="${escapeHTML(booking.zoom_meeting_link || "")}"
                            placeholder="Paste the Google Meet invitation link"
                          >
                        </label>

                        <button
                          type="button"
                          class="save-meet-link"
                          data-id="${escapeHTML(booking.id)}"
                        >Save Google Meet Link</button>

                        ${
                          booking.zoom_meeting_link
                            ? `<p class="meet-link-saved">A Google Meet link is saved for this booking.</p>`
                            : `<p class="meet-link-saved">No Google Meet link has been added yet.</p>`
                        }
                      </div>
                    `
                    : ""
            }

          </article>
        `;
      }).join("");

      showBookingMessage(
        `${bookings.length} booking request(s) loaded successfully.`
      );

    } catch (error) {
      console.error("Booking loading error:", error);

      bookingsList.textContent =
        "Could not finish loading tutoring requests.";

      showBookingMessage(
        error.message || "An unknown booking-loading error occurred.",
        true
      );
    }
  }

  // APPROVE OR DECLINE A BOOKING

  async function updateBookingStatus(bookingId, newStatus, button) {
    const actionLabel =
      newStatus === "approved" ? "Approve" : "Decline";

    if (!window.confirm(`${actionLabel} this tutoring request?`)) {
      return;
    }

    button.disabled = true;
    button.textContent = "Updating...";

    try {
      const updateData = {
        status: newStatus
      };

      if (newStatus === "approved") {
        updateData.approved_at = new Date().toISOString();
      }

      const { data, error } = await db
        .from("bookings")
        .update(updateData)
        .eq("id", bookingId)
        .eq("status", "pending")
        .select("id, status, approved_at");

      if (error) throw error;

      if (!data || data.length === 0) {
        throw new Error(
          "This request is no longer pending. Refresh the list."
        );
      }

      showBookingMessage(
        newStatus === "approved"
          ? "Booking approved successfully. The 48-hour payment deadline has started."
          : "Booking declined. Its time is released for new requests."
      );

      await Promise.all([
        loadBookings(),
        loadAvailability()
      ]);

    } catch (error) {
      console.error("Booking status update error:", error);

      showBookingMessage(
        "Could not update booking: " + error.message,
        true
      );

      button.disabled = false;
      button.textContent = actionLabel;
    }
  }

  // MARK AN APPROVED BOOKING AS PAID

  async function markBookingPaid(bookingId, button) {
    if (!window.confirm("Confirm that this tutoring booking has been paid?")) {
      return;
    }

    button.disabled = true;
    button.textContent = "Updating...";

    try {
      const { data, error } = await db
        .from("bookings")
        .update({
          status: "paid",
          paid_at: new Date().toISOString()
        })
        .eq("id", bookingId)
        .eq("status", "approved")
        .is("paid_at", null)
        .select("id, status, paid_at");

      if (error) throw error;

      if (!data || data.length === 0) {
        throw new Error(
          "This booking could not be marked as paid. It may already have been updated."
        );
      }

      showBookingMessage(
        "Payment successfully recorded. This booking is now marked as paid."
      );

      await loadBookings();

    } catch (error) {
      console.error("Mark booking paid error:", error);

      showBookingMessage(
        "Could not record payment: " + error.message,
        true
      );

      button.disabled = false;
      button.textContent = "Mark as Paid";
    }
  }

  // SAVE A GOOGLE MEET LINK

  async function saveGoogleMeetLink(bookingId, button) {
    const bookingCard = button.closest(".booking-item");
    const input = bookingCard?.querySelector(".meet-link-input");

    if (!input) {
      showBookingMessage("Could not find the Google Meet link field.", true);
      return;
    }

    const meetLink = input.value.trim();

    if (meetLink && !isValidGoogleMeetLink(meetLink)) {
      showBookingMessage(
        "Enter a valid HTTPS Google Meet link, such as https://meet.google.com/abc-defg-hij",
        true
      );
      input.focus();
      return;
    }

    const confirmed = window.confirm(
      meetLink
        ? "Save this Google Meet link for the paid booking?"
        : "Remove the saved Google Meet link from this booking?"
    );

    if (!confirmed) return;

    button.disabled = true;
    button.textContent = "Saving...";

    try {
      const { data, error } = await db
        .from("bookings")
        .update({
          zoom_meeting_link: meetLink || null
        })
        .eq("id", bookingId)
        .eq("status", "paid")
        .select("id, zoom_meeting_link");

      if (error) throw error;

      if (!data || data.length === 0) {
        throw new Error(
          "The Google Meet link was not saved. Confirm that this booking is still marked as paid, then refresh the list."
        );
      }

      showBookingMessage(
        meetLink
          ? "Google Meet link saved successfully."
          : "Google Meet link removed."
      );

      await loadBookings();

    } catch (error) {
      console.error("Google Meet link save error:", error);

      showBookingMessage(
        "Could not save Google Meet link: " + error.message,
        true
      );

      button.disabled = false;
      button.textContent = "Save Google Meet Link";
    }
  }

  // BOOKING BUTTON EVENTS

  bookingsList.addEventListener("click", async event => {
    const approveButton = event.target.closest(".approve-booking");
    const declineButton = event.target.closest(".decline-booking");
    const paidButton = event.target.closest(".mark-paid-booking");
    const meetButton = event.target.closest(".save-meet-link");

    if (approveButton) {
      await updateBookingStatus(
        approveButton.dataset.id,
        "approved",
        approveButton
      );
      return;
    }

    if (declineButton) {
      await updateBookingStatus(
        declineButton.dataset.id,
        "declined",
        declineButton
      );
      return;
    }

    if (paidButton) {
      await markBookingPaid(
        paidButton.dataset.id,
        paidButton
      );
      return;
    }

    if (meetButton) {
      await saveGoogleMeetLink(
        meetButton.dataset.id,
        meetButton
      );
    }
  });

  refreshBookingsButton.addEventListener("click", loadBookings);

  // ==========================================
  // 13. STUDENT LIST FOR BIRTHDAY FEATURES
  // ==========================================

  async function loadMessageStudents() {
    if (birthdayMessageStudent) {
      birthdayMessageStudent.innerHTML =
        '<option value="">Loading students...</option>';
    }

    if (birthdayBadgeStudent) {
      birthdayBadgeStudent.innerHTML =
        '<option value="">Loading students...</option>';
    }

    try {
      const { data, error } = await withTimeout(
        db
          .from("profiles")
          .select("id, display_name"),
        "The student list query"
      );

      if (error) throw error;

      cachedStudents = data || [];

      cachedStudents.sort((a, b) =>
        (a.display_name || "Student").localeCompare(b.display_name || "Student")
      );

      if (cachedStudents.length === 0) {
        const emptyOption = '<option value="">No student accounts found</option>';

        if (birthdayMessageStudent) birthdayMessageStudent.innerHTML = emptyOption;
        if (birthdayBadgeStudent) birthdayBadgeStudent.innerHTML = emptyOption;

        return;
      }

      const options =
        '<option value="">Choose a student</option>' +
        cachedStudents.map(student => `
          <option value="${escapeHTML(student.id)}">
            ${escapeHTML(student.display_name || "Student")}
          </option>
        `).join("");

      if (birthdayMessageStudent) {
        birthdayMessageStudent.innerHTML = options;
      }

      if (birthdayBadgeStudent) {
        birthdayBadgeStudent.innerHTML = options;
      }

    } catch (error) {
      console.error("Student list loading error:", error);

      const errorOption =
        '<option value="">Could not load students</option>';

      if (birthdayMessageStudent) {
        birthdayMessageStudent.innerHTML = errorOption;
      }

      if (birthdayBadgeStudent) {
        birthdayBadgeStudent.innerHTML = errorOption;
      }

      showBirthdayRewardsMessage(
        "Could not load students: " + error.message,
        true
      );
    }
  }

  // ==========================================
  // 14. SEND / SAVE BIRTHDAY MESSAGE
  // ==========================================

  if (birthdayMessageForm) {
    birthdayMessageForm.addEventListener("submit", async event => {
      event.preventDefault();

      const studentId = birthdayMessageStudent.value;
      const message = birthdayMessageText.value.trim();

      if (!studentId || !message) {
        showBirthdayRewardsMessage(
          "Choose a student and write a message.",
          true
        );
        return;
      }

      if (message.length > 2000) {
        showBirthdayRewardsMessage(
          "The message must be 2,000 characters or fewer.",
          true
        );
        return;
      }

      saveBirthdayMessageButton.disabled = true;
      saveBirthdayMessageButton.textContent = "Saving...";

      try {
        const { error } = await db
          .from("student_rewards")
          .insert({
            student_id: studentId,
            title: "Personalized Birthday Message",
            description: message,
            reward_type: "birthday_message",
            source: "admin_message",
            status: "unused",
            delivery_status: "pending"
          });

        if (error) throw error;

        birthdayMessageText.value = "";
        birthdayMessageStudent.value = "";

        showBirthdayRewardsMessage(
          "Message saved! Find it in the rewards list below and click Mark as Delivered when ready."
        );

        await loadBirthdayRewards();

      } catch (error) {
        console.error("Birthday message error:", error);

        showBirthdayRewardsMessage(
          "Could not save message: " + error.message,
          true
        );

      } finally {
        saveBirthdayMessageButton.disabled = false;
        saveBirthdayMessageButton.textContent = "Save Birthday Message";
      }
    });
  }

  // ==========================================
  // 15. EXCLUSIVE BIRTHDAY BADGE
  // ==========================================

  function ensureBirthdayBadgeList() {
    let list = document.getElementById("adminBirthdayBadgeList");

    if (!list && birthdayBadgeForm) {
      list = document.createElement("div");
      list.id = "adminBirthdayBadgeList";
      list.style.marginTop = "20px";

      const heading = document.createElement("h3");
      heading.textContent = "Students with the Exclusive Birthday Badge";

      const refresh = document.createElement("button");
      refresh.type = "button";
      refresh.className = "secondary";
      refresh.id = "refreshBirthdayBadges";
      refresh.textContent = "Refresh Badge List";

      birthdayBadgeForm.insertAdjacentElement("afterend", heading);
      heading.insertAdjacentElement("afterend", refresh);
      refresh.insertAdjacentElement("afterend", list);

      refresh.addEventListener("click", loadBirthdayBadges);
    }

    return list;
  }

  async function loadBirthdayBadges() {
    const list = ensureBirthdayBadgeList();

    if (!list) return;

    list.textContent = "Loading awarded badges...";

    try {
      const badgeResult = await withTimeout(
        db
          .from("student_badges")
          .select("id, student_id, badge_id, awarded_at")
          .eq("badge_id", EXCLUSIVE_BIRTHDAY_BADGE_ID)
          .order("awarded_at", { ascending: false }),
        "The student badges query"
      );

      if (badgeResult.error) throw badgeResult.error;

      const awards = badgeResult.data || [];

      if (awards.length === 0) {
        list.innerHTML =
          '<div class="admin-empty">No students have earned this badge yet.</div>';
        return;
      }

      const studentIds = [...new Set(
        awards.map(award => award.student_id).filter(Boolean)
      )];

      const profileResult = await withTimeout(
        db
          .from("profiles")
          .select("id, display_name")
          .in("id", studentIds),
        "The badge student profiles query"
      );

      if (profileResult.error) throw profileResult.error;

      const profiles = profileResult.data || [];

      list.innerHTML = awards.map(award => {
        const student = profiles.find(
          profile => profile.id === award.student_id
        );

        return `
          <article class="birthday-reward-card">
            <h3>🎁 Exclusive Birthday Badge</h3>
            <p><strong>Student:</strong> ${escapeHTML(student?.display_name || "Student")}</p>
            <p><strong>Awarded:</strong> ${escapeHTML(formatDateTime(award.awarded_at))}</p>
            <span class="status-pill reward-delivery-delivered">Permanently awarded</span>
          </article>
        `;
      }).join("");

    } catch (error) {
      console.error("Birthday badge loading error:", error);

      list.innerHTML =
        `<div class="admin-empty">Could not load badges: ${escapeHTML(error.message)}</div>`;
    }
  }

  async function awardBirthdayBadge(studentId) {
    const student = cachedStudents.find(item => item.id === studentId);
    const studentName = student?.display_name || "this student";

    showBirthdayBadgeMessage("Checking the student's badge collection...");

    const existingResult = await db
      .from("student_badges")
      .select("id")
      .eq("student_id", studentId)
      .eq("badge_id", EXCLUSIVE_BIRTHDAY_BADGE_ID)
      .maybeSingle();

    if (existingResult.error) {
      throw existingResult.error;
    }

    if (existingResult.data) {
      showBirthdayBadgeMessage(
        `${studentName} already has the Exclusive Birthday Badge. No duplicate was created.`,
        true
      );
      return;
    }

    const { error } = await db
      .from("student_badges")
      .insert({
        student_id: studentId,
        badge_id: EXCLUSIVE_BIRTHDAY_BADGE_ID
      });

    if (error) {
      if (error.code === "23505") {
        showBirthdayBadgeMessage(
          `${studentName} already has this badge. No duplicate was created.`,
          true
        );
        return;
      }

      throw error;
    }

    showBirthdayBadgeMessage(
      `Success! The Exclusive Birthday Badge was awarded to ${studentName}.`
    );

    if (birthdayBadgeStudent) {
      birthdayBadgeStudent.value = "";
    }

    await loadBirthdayBadges();
  }

  if (birthdayBadgeForm) {
    birthdayBadgeForm.addEventListener("submit", async event => {
      event.preventDefault();

      const studentId = birthdayBadgeStudent?.value;

      if (!studentId) {
        showBirthdayBadgeMessage("Please select a student.", true);
        return;
      }

      const student = cachedStudents.find(item => item.id === studentId);
      const studentName = student?.display_name || "this student";

      if (!window.confirm(
        `Award the permanent Exclusive Birthday Badge to ${studentName}?`
      )) {
        return;
      }

      if (awardBirthdayBadgeButton) {
        awardBirthdayBadgeButton.disabled = true;
        awardBirthdayBadgeButton.textContent = "Awarding...";
      }

      try {
        await awardBirthdayBadge(studentId);
      } catch (error) {
        console.error("Birthday badge award error:", error);

        showBirthdayBadgeMessage(
          "Could not award badge: " + error.message,
          true
        );
      } finally {
        if (awardBirthdayBadgeButton) {
          awardBirthdayBadgeButton.disabled = false;
          awardBirthdayBadgeButton.textContent = "Award Exclusive Birthday Badge";
        }
      }
    });
  }

  // ==========================================
  // 16. BIRTHDAY REWARDS
  // ==========================================

  async function loadBirthdayRewards() {
    if (!birthdayRewardsList) return;

    birthdayRewardsList.textContent = "Loading birthday rewards...";
    showBirthdayRewardsMessage("Retrieving reward records...");

    try {
      const rewardResult = await withTimeout(
        db
          .from("student_rewards")
          .select("id, student_id, title, description, coupon_code, status, source, awarded_at, expires_at, reward_type, reward_value, delivery_status, delivered_at")
          .order("awarded_at", { ascending: false }),
        "The birthday rewards database query"
      );

      if (rewardResult.error) {
        throw new Error("Rewards query: " + rewardResult.error.message);
      }

      const rewards = rewardResult.data || [];

      if (rewards.length === 0) {
        birthdayRewardsList.innerHTML =
          '<div class="admin-empty">No birthday rewards have been awarded yet.</div>';

        showBirthdayRewardsMessage(
          "Connected successfully. No rewards have been awarded yet."
        );
        return;
      }

      const studentIds = [...new Set(
        rewards.map(reward => reward.student_id).filter(Boolean)
      )];

      let profiles = [];

      if (studentIds.length > 0) {
        const profileResult = await withTimeout(
          db
            .from("profiles")
            .select("id, display_name")
            .in("id", studentIds),
          "The reward student profiles query"
        );

        if (profileResult.error) {
          throw new Error("Student profiles query: " + profileResult.error.message);
        }

        profiles = profileResult.data || [];
      }

      birthdayRewardsList.innerHTML = rewards.map(reward => {
        const profile = profiles.find(item => item.id === reward.student_id);
        const studentName = profile?.display_name || "Student";

        const deliveryStatus = String(
          reward.delivery_status || "pending"
        ).toLowerCase();

        const redemptionStatus = String(
          reward.status || "unused"
        ).toLowerCase();

        const deliveryClass = deliveryStatus === "delivered"
          ? "reward-delivery-delivered"
          : "reward-delivery-pending";

        const redemptionClass = redemptionStatus === "redeemed"
          ? "reward-redemption-redeemed"
          : "reward-redemption-unused";

        const couponHTML = reward.coupon_code
          ? `<p><strong>Coupon code:</strong> <code>${escapeHTML(reward.coupon_code)}</code></p>`
          : "";

        const descriptionHTML = reward.description
          ? `<p>${escapeHTML(reward.description)}</p>`
          : "";

        const valueHTML = reward.reward_value
          ? `<p><strong>Reward value:</strong> ${escapeHTML(reward.reward_value)}</p>`
          : "";

        const expirationHTML = reward.expires_at
          ? `<p><strong>Expires:</strong> ${escapeHTML(formatDateTime(reward.expires_at))}</p>`
          : "";

        const deliveredHTML = deliveryStatus === "delivered"
          ? `<p><strong>Delivered on:</strong> ${escapeHTML(formatDateTime(reward.delivered_at))}</p>`
          : "";

        const deliveryButtonHTML = deliveryStatus !== "delivered"
          ? `
            <div class="birthday-reward-actions">
              <button
                type="button"
                class="mark-reward-delivered"
                data-id="${escapeHTML(reward.id)}"
              >
                Mark as Delivered
              </button>
            </div>
          `
          : "";

        return `
          <article class="birthday-reward-card">
            <h3>${escapeHTML(reward.title || "Birthday Reward")}</h3>

            <p><strong>Student:</strong> ${escapeHTML(studentName)}</p>

            <div class="reward-details">
              ${descriptionHTML}
              ${couponHTML}
              ${valueHTML}

              <p>
                <strong>Delivery:</strong>
                <span class="status-pill ${deliveryClass}">
                  ${escapeHTML(deliveryStatus)}
                </span>
              </p>

              <p>
                <strong>Coupon status:</strong>
                <span class="status-pill ${redemptionClass}">
                  ${escapeHTML(redemptionStatus)}
                </span>
              </p>

              <p><strong>Awarded:</strong> ${escapeHTML(formatDateTime(reward.awarded_at))}</p>
              ${expirationHTML}
              ${deliveredHTML}
            </div>

            ${deliveryButtonHTML}
          </article>
        `;
      }).join("");

      showBirthdayRewardsMessage(`${rewards.length} reward(s) loaded successfully.`);

    } catch (error) {
      console.error("Birthday rewards loading error:", error);

      birthdayRewardsList.textContent = "Could not load birthday rewards.";

      showBirthdayRewardsMessage(
        "Reward loading failed: " + error.message,
        true
      );
    }
  }

  async function markRewardDelivered(rewardId, button) {
    const confirmed = window.confirm(
      "Mark this birthday reward as delivered? This will not redeem its coupon."
    );

    if (!confirmed) return;

    button.disabled = true;
    button.textContent = "Updating...";

    try {
      const { data, error } = await db
        .from("student_rewards")
        .update({
          delivery_status: "delivered",
          delivered_at: new Date().toISOString()
        })
        .eq("id", rewardId)
        .eq("delivery_status", "pending")
        .select("id, delivery_status, delivered_at");

      if (error) throw error;

      if (!data || data.length === 0) {
        throw new Error(
          "This reward may already be marked as delivered. Refresh the list."
        );
      }

      showBirthdayRewardsMessage("Reward marked as delivered successfully.");
      await loadBirthdayRewards();

    } catch (error) {
      console.error("Reward delivery update error:", error);

      showBirthdayRewardsMessage(
        "Could not update reward: " + error.message,
        true
      );

      button.disabled = false;
      button.textContent = "Mark as Delivered";
    }
  }

  if (birthdayRewardsList) {
    birthdayRewardsList.addEventListener("click", async event => {
      const button = event.target.closest(".mark-reward-delivered");

      if (!button) return;

      await markRewardDelivered(button.dataset.id, button);
    });
  }

  if (refreshBirthdayRewardsButton) {
    refreshBirthdayRewardsButton.addEventListener("click", loadBirthdayRewards);
  }

  // ==========================================
  // 17. STUDENT QUESTIONS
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
        console.error("Profile loading error:", profileError);
      } else {
        profiles = data || [];
      }
    }

    const { data: answers, error: answerError } = await db
      .from("answers")
      .select("id, question_id, answer, created_at")
      .order("created_at", { ascending: true });

    if (answerError) {
      showMessage("Questions loaded, but answers could not be loaded.", true);
    }

    questionsElement.innerHTML = questions.map(question => {
      const profile = profiles.find(p => p.id === question.student_id);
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

          <span class="status-pill status-available">
            ${escapeHTML(question.status || "pending")}
          </span>

          <h3>${escapeHTML(question.topic || "General Biology")}</h3>
          <p>${escapeHTML(question.question)}</p>
          ${answerHTML}

          <form class="admin-answer-form" data-question-id="${escapeHTML(question.id)}">
            <label>
              <strong>${isAnswered ? "Add another response" : "Write your response"}</strong>
            </label>

            <textarea name="answer" placeholder="Type your biology explanation here..." required></textarea>
            <button type="submit">Send Answer</button>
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

    const { error: insertError } = await db.from("answers").insert({
      question_id: questionId,
      answer
    });

    if (insertError) {
      showMessage("Could not submit answer: " + insertError.message, true);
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
  // 18. WEEKLY BIOLOGY CHALLENGES
  // ==========================================

  function buildChallengeQuestionEditor() {
    challengeQuestionsEditor.innerHTML = "";

    for (let number = 1; number <= 10; number++) {
      const card = document.createElement("div");
      card.className = "challenge-question-card";
      card.dataset.questionNumber = String(number);

      card.innerHTML = `
        <h4>Question ${number}</h4>

        <div>
          <label for="challengePrompt${number}">Question prompt</label>
          <textarea
            id="challengePrompt${number}"
            name="prompt"
            required
            placeholder="Write question ${number} here..."
          ></textarea>
        </div>

        <div class="challenge-options-grid">
          <div>
            <label for="challengeOptionA${number}">Option A</label>
            <input id="challengeOptionA${number}" name="option_a" type="text" required placeholder="Answer choice A">
          </div>

          <div>
            <label for="challengeOptionB${number}">Option B</label>
            <input id="challengeOptionB${number}" name="option_b" type="text" required placeholder="Answer choice B">
          </div>

          <div>
            <label for="challengeOptionC${number}">Option C</label>
            <input id="challengeOptionC${number}" name="option_c" type="text" required placeholder="Answer choice C">
          </div>

          <div>
            <label for="challengeOptionD${number}">Option D</label>
            <input id="challengeOptionD${number}" name="option_d" type="text" required placeholder="Answer choice D">
          </div>
        </div>

        <div>
          <label for="challengeCorrect${number}">Correct answer</label>
          <select id="challengeCorrect${number}" name="correct_option" required>
            <option value="">Choose the correct answer</option>
            <option value="A">A</option>
            <option value="B">B</option>
            <option value="C">C</option>
            <option value="D">D</option>
          </select>
        </div>

        <div>
          <label for="challengeExplanation${number}">Explanation (optional)</label>
          <textarea
            id="challengeExplanation${number}"
            name="explanation"
            placeholder="Explain why this answer is correct..."
          ></textarea>
        </div>
      `;

      challengeQuestionsEditor.appendChild(card);
    }
  }

  function getChallengeQuestionData() {
    const cards = [
      ...challengeQuestionsEditor.querySelectorAll(".challenge-question-card")
    ];

    if (cards.length !== 10) {
      throw new Error("The challenge must contain exactly 10 questions.");
    }

    return cards.map((card, index) => {
      const value = name => card.querySelector(`[name="${name}"]`).value.trim();

      const question = {
        question_order: index + 1,
        prompt: value("prompt"),
        option_a: value("option_a"),
        option_b: value("option_b"),
        option_c: value("option_c"),
        option_d: value("option_d"),
        correct_option: value("correct_option"),
        explanation: value("explanation")
      };

      if (
        !question.prompt ||
        !question.option_a ||
        !question.option_b ||
        !question.option_c ||
        !question.option_d ||
        !["A", "B", "C", "D"].includes(question.correct_option)
      ) {
        throw new Error(`Please complete all required fields for Question ${index + 1}.`);
      }

      return question;
    });
  }

  function fillChallengeQuestionEditor(questions, answerKeys) {
    buildChallengeQuestionEditor();

    for (const question of questions) {
      const number = question.question_order;
      const card = challengeQuestionsEditor.querySelector(
        `[data-question-number="${number}"]`
      );

      if (!card) continue;

      const answerKey = answerKeys.find(
        item => item.question_id === question.id
      );

      card.querySelector('[name="prompt"]').value = question.prompt || "";
      card.querySelector('[name="option_a"]').value = question.option_a || "";
      card.querySelector('[name="option_b"]').value = question.option_b || "";
      card.querySelector('[name="option_c"]').value = question.option_c || "";
      card.querySelector('[name="option_d"]').value = question.option_d || "";
      card.querySelector('[name="correct_option"]').value =
        answerKey?.correct_option || "";
      card.querySelector('[name="explanation"]').value =
        answerKey?.explanation || "";
    }
  }

  function getDefaultChallengeDates() {
    const current = new Date();
    const monday = new Date(
      current.getFullYear(),
      current.getMonth(),
      current.getDate()
    );

    const day = monday.getDay();
    const difference = day === 0 ? -6 : 1 - day;

    monday.setDate(monday.getDate() + difference);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    return {
      start: dateToString(monday),
      end: dateToString(sunday)
    };
  }

  function resetChallengeForm() {
    challengeForm.reset();
    challengeId.value = "";
    challengeFormHeading.textContent = "Create a New Challenge";

    const dates = getDefaultChallengeDates();
    challengeWeekStart.value = dates.start;
    challengeWeekEnd.value = dates.end;

    cancelChallengeEditButton.hidden = true;
    saveChallengeDraftButton.disabled = false;
    publishChallengeButton.disabled = false;
    saveChallengeDraftButton.textContent = "Save as Draft";
    publishChallengeButton.textContent = "Publish Challenge";

    buildChallengeQuestionEditor();
  }

  // ==========================================
  // 19. LOAD CHALLENGES
  // ==========================================

  async function loadChallenges() {
    challengesList.textContent = "Loading challenges...";
    showChallengeMessage("Connecting to the challenges database...");

    try {
      const result = await withTimeout(
        db
          .from("challenges")
          .select("id, title, description, week_start, week_end, status, created_at")
          .order("week_start", { ascending: false }),
        "The challenges database query"
      );

      if (result.error) {
        throw new Error(result.error.message);
      }

      const data = result.data || [];

      if (data.length === 0) {
        challengesList.innerHTML =
          '<div class="admin-empty">No challenges have been created yet. Use the form below to create your first challenge.</div>';

        showChallengeMessage("Connected successfully. No challenges have been created yet.");
        return;
      }

      challengesList.innerHTML = data.map(challenge => {
        const status = String(challenge.status || "draft").toLowerCase();

        const statusStyle = {
          draft: "status-draft",
          published: "status-published",
          archived: "status-archived"
        }[status] || "status-draft";

        return `
          <article class="challenge-card">
            <h3>${escapeHTML(challenge.title)}</h3>

            <p>
              <span class="status-pill ${statusStyle}">
                ${escapeHTML(status)}
              </span>
            </p>

            <p>${escapeHTML(challenge.description || "No description provided.")}</p>

            <p>
              <strong>Start:</strong>
              ${escapeHTML(formatDate(challenge.week_start))}
            </p>

            <p>
              <strong>End:</strong>
              ${escapeHTML(formatDate(challenge.week_end))}
            </p>

            <div class="challenge-card-actions">
              <button type="button" class="secondary edit-challenge" data-id="${escapeHTML(challenge.id)}">
                Edit
              </button>

              ${
                status !== "archived"
                  ? `
                    <button type="button" class="danger archive-challenge" data-id="${escapeHTML(challenge.id)}">
                      Archive
                    </button>
                  `
                  : ""
              }
            </div>
          </article>
        `;
      }).join("");

      showChallengeMessage(`${data.length} challenge(s) loaded successfully.`);

    } catch (error) {
      console.error("Challenge loading error:", error);

      challengesList.textContent = "Could not load challenges.";

      showChallengeMessage(
        "Challenge loading failed: " + error.message,
        true
      );
    }
  }

  // ==========================================
  // 20. EDIT CHALLENGE
  // ==========================================

  async function editChallenge(id) {
    showChallengeMessage("Loading challenge...");

    const { data: challenge, error: challengeError } = await db
      .from("challenges")
      .select("id, title, description, week_start, week_end, status")
      .eq("id", id)
      .single();

    if (challengeError || !challenge) {
      showChallengeMessage(
        "Could not load challenge: " + (challengeError?.message || "Challenge not found."),
        true
      );
      return;
    }

    const { data: questions, error: questionsError } = await db
      .from("challenge_questions")
      .select("id, challenge_id, question_order, prompt, option_a, option_b, option_c, option_d")
      .eq("challenge_id", id)
      .order("question_order", { ascending: true });

    if (questionsError) {
      showChallengeMessage("Could not load challenge questions: " + questionsError.message, true);
      return;
    }

    const questionIds = (questions || []).map(question => question.id);

    let answerKeys = [];

    if (questionIds.length > 0) {
      const { data, error } = await db
        .from("challenge_answer_keys")
        .select("question_id, correct_option, explanation")
        .in("question_id", questionIds);

      if (error) {
        showChallengeMessage("Could not load correct answers: " + error.message, true);
        return;
      }

      answerKeys = data || [];
    }

    challengeId.value = challenge.id;
    challengeTitle.value = challenge.title || "";
    challengeDescription.value = challenge.description || "";
    challengeWeekStart.value = challenge.week_start;
    challengeWeekEnd.value = challenge.week_end;

    challengeFormHeading.textContent = "Edit Challenge";

    fillChallengeQuestionEditor(questions || [], answerKeys);

    cancelChallengeEditButton.hidden = false;

    showChallengeMessage("Challenge loaded. Make your changes and save them.");

    challengeForm.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  // ==========================================
  // 21. SAVE CHALLENGE
  // ==========================================

  async function saveChallenge(action) {
    const title = challengeTitle.value.trim();
    const description = challengeDescription.value.trim();
    const weekStart = challengeWeekStart.value;
    const weekEnd = challengeWeekEnd.value;
    const existingId = challengeId.value;

    if (!title) {
      showChallengeMessage("Enter a challenge title.", true);
      return;
    }

    if (!weekStart || !weekEnd) {
      showChallengeMessage("Choose both the start and end dates.", true);
      return;
    }

    if (weekEnd < weekStart) {
      showChallengeMessage("The end date cannot be before the start date.", true);
      return;
    }

    let questions;

    try {
      questions = getChallengeQuestionData();
    } catch (error) {
      showChallengeMessage(error.message, true);
      return;
    }

    const isPublishing = action === "publish";

    saveChallengeDraftButton.disabled = true;
    publishChallengeButton.disabled = true;

    saveChallengeDraftButton.textContent = "Saving...";
    publishChallengeButton.textContent = "Saving...";

    showChallengeMessage("Saving challenge and questions...");

    try {
      let savedChallengeId = existingId;

      const challengeData = {
        title,
        description,
        week_start: weekStart,
        week_end: weekEnd,
        status: "draft"
      };

      if (existingId) {
        const { error } = await db
          .from("challenges")
          .update(challengeData)
          .eq("id", existingId);

        if (error) throw error;

        const { error: deleteError } = await db
          .from("challenge_questions")
          .delete()
          .eq("challenge_id", existingId);

        if (deleteError) throw deleteError;

      } else {
        const { data, error } = await db
          .from("challenges")
          .insert({
            ...challengeData,
            created_by: currentUser.id
          })
          .select("id")
          .single();

        if (error) throw error;

        savedChallengeId = data.id;
      }

      const questionRows = questions.map(question => ({
        challenge_id: savedChallengeId,
        question_order: question.question_order,
        prompt: question.prompt,
        option_a: question.option_a,
        option_b: question.option_b,
        option_c: question.option_c,
        option_d: question.option_d
      }));

      const { data: savedQuestions, error: questionInsertError } = await db
        .from("challenge_questions")
        .insert(questionRows)
        .select("id, question_order");

      if (questionInsertError) throw questionInsertError;

      if (!savedQuestions || savedQuestions.length !== 10) {
        throw new Error("The database did not save all ten questions.");
      }

      const answerKeyRows = questions.map(question => {
        const savedQuestion = savedQuestions.find(
          item => item.question_order === question.question_order
        );

        if (!savedQuestion) {
          throw new Error(`Could not match the saved question ${question.question_order}.`);
        }

        return {
          question_id: savedQuestion.id,
          correct_option: question.correct_option,
          explanation: question.explanation
        };
      });

      const { error: answerKeyError } = await db
        .from("challenge_answer_keys")
        .insert(answerKeyRows);

      if (answerKeyError) throw answerKeyError;

      if (isPublishing) {
        const { error: publishError } = await db
          .from("challenges")
          .update({ status: "published" })
          .eq("id", savedChallengeId);

        if (publishError) throw publishError;
      }

      showChallengeMessage(
        isPublishing
          ? "Challenge published successfully!"
          : "Challenge saved as a draft successfully!"
      );

      resetChallengeForm();
      await loadChallenges();

    } catch (error) {
      console.error("Challenge save error:", error);

      showChallengeMessage(
        "Could not completely save the challenge. It has not been published. Details: " +
        error.message,
        true
      );

    } finally {
      saveChallengeDraftButton.disabled = false;
      publishChallengeButton.disabled = false;

      saveChallengeDraftButton.textContent = "Save as Draft";
      publishChallengeButton.textContent = "Publish Challenge";
    }
  }

  // ==========================================
  // 22. ARCHIVE CHALLENGE
  // ==========================================

  async function archiveChallenge(id, button) {
    const confirmed = window.confirm(
      "Archive this challenge? It will no longer be available as an active challenge."
    );

    if (!confirmed) return;

    button.disabled = true;
    button.textContent = "Archiving...";

    const { error } = await db
      .from("challenges")
      .update({ status: "archived" })
      .eq("id", id);

    if (error) {
      console.error("Challenge archive error:", error);
      showChallengeMessage("Could not archive challenge: " + error.message, true);
      button.disabled = false;
      button.textContent = "Archive";
      return;
    }

    showChallengeMessage("Challenge archived.");
    await loadChallenges();
  }

  // ==========================================
  // 23. CHALLENGE BUTTONS AND FORMS
  // ==========================================

  challengesList.addEventListener("click", async event => {
    const editButton = event.target.closest(".edit-challenge");
    const archiveButton = event.target.closest(".archive-challenge");

    if (editButton) {
      await editChallenge(editButton.dataset.id);
      return;
    }

    if (archiveButton) {
      await archiveChallenge(archiveButton.dataset.id, archiveButton);
    }
  });

  challengeForm.addEventListener("submit", async event => {
    event.preventDefault();

    const action = event.submitter?.value || "draft";

    if (!["draft", "publish"].includes(action)) {
      showChallengeMessage("Choose whether to save or publish the challenge.", true);
      return;
    }

    await saveChallenge(action);
  });

  cancelChallengeEditButton.addEventListener("click", () => {
    resetChallengeForm();
    showChallengeMessage("Editing cancelled. The existing challenge was not changed.");
  });

  refreshChallengesButton.addEventListener("click", loadChallenges);

  // ==========================================
  // 24. REFRESH AND LOGOUT
  // ==========================================

  refreshButton.addEventListener("click", loadQuestions);

  logoutButton.addEventListener("click", async () => {
    await db.auth.signOut();
    window.location.replace("./index.html");
  });

  // ==========================================
  // 25. START DASHBOARD
  // ==========================================

  try {
    const allowed = await verifyAdmin();

    if (allowed) {
      resetChallengeForm();

      await Promise.all([
        loadQuestions(),
        loadAvailability(),
        loadBookings(),
        loadBirthdayRewards(),
        loadMessageStudents(),
        loadBirthdayBadges(),
        loadChallenges()
      ]);
    }
  } catch (error) {
    console.error("Dashboard initialization failed:", error);
    showMessage("Dashboard error: " + error.message, true);
    showAvailabilityMessage("Dashboard error: " + error.message, true);
    showBookingMessage("Dashboard error: " + error.message, true);
    showBirthdayRewardsMessage("Dashboard error: " + error.message, true);
    showBirthdayBadgeMessage("Dashboard error: " + error.message, true);
    showChallengeMessage("Dashboard error: " + error.message, true);
  }
});
