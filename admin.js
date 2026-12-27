```javascript
document.addEventListener("DOMContentLoaded", async () => {
  "use strict";

  // ==========================================
  // 1. SUPABASE
  // ==========================================

  const SUPABASE_URL = "https://dsiqvnxktwjvjedrcovn.supabase.co";
  const SUPABASE_KEY = "sb_publishable_5PICLM9ltxkXXBjCAsDcRw_cvrcmZQ6";

  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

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

  // ==========================================
  // 3. STATE
  // ==========================================

  let currentUser = null;
  let availability = [];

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

  function showMessage(message, isError = false) {
    messageElement.textContent = message;
    messageElement.style.color = isError ? "#b42318" : "#39734a";
  }

  function showAvailabilityMessage(message, isError = false) {
    availabilityMessage.textContent = message;
    availabilityMessage.style.color = isError ? "#b42318" : "#39734a";
  }

  function showBookingMessage(message, isError = false) {
    bookingAdminMessage.textContent = message;
    bookingAdminMessage.style.color = isError ? "#b42318" : "#39734a";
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

  // ==========================================
  // 5. RECURRING WEEKLY AVAILABILITY
  // ==========================================

  /*
    Automatically creates the next 12 months of availability.

    Monday:    4–5 PM, 8–9 PM
    Tuesday:   4–5 PM, 8–9 PM
    Wednesday: 4–5 PM, 8–9 PM
    Thursday:  4–5 PM, 8–9 PM
    Friday:    4–6 PM Happy Hour, 6–9 PM regular
    Saturday:  2–9 PM regular
    Sunday:    10–11 AM Happy Hour, 11 AM–
