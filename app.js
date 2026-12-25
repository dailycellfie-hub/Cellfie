
document.addEventListener("DOMContentLoaded", () => {
  // MOBILE NAVIGATION
  const menuToggle = document.getElementById("menuToggle");
  const mainNav = document.getElementById("mainNav");

  if (menuToggle && mainNav) {
    menuToggle.addEventListener("click", () => {
      mainNav.classList.toggle("active");
    });
  }

  // STUDY LIBRARY SEARCH AND FILTERS
  const searchInput = document.getElementById("resourceSearch");
  const filterButtons = document.querySelectorAll(".filter-btn");
  const resourceCards = document.querySelectorAll(".resource-card");
  const noResources = document.getElementById("noResources");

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
        selectedCategory === "all" || category === selectedCategory;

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
      filterButtons.forEach((item) => item.classList.remove("active"));
      button.classList.add("active");

      selectedCategory = button.dataset.filter || "all";
      filterResources();
    });
  });

  // STUDY RESOURCE PLACEHOLDER LINKS
  document.querySelectorAll(".resource-link").forEach((link) => {
    link.addEventListener("click", (event) => {
      if (link.getAttribute("href") === "#") {
        event.preventDefault();
        alert("Study notes will be added here soon!");
      }
    });
  });

  // Q&A FORM PREVIEW
  const questionForm = document.getElementById("questionForm");

  if (questionForm) {
    questionForm.addEventListener("submit", (event) => {
      event.preventDefault();

      alert(
        "The Q&A system is not connected yet. Please check back when submissions are enabled. Do not enter personal information."
      );
    });
  }

  // TUTORING PRICE PREVIEW
  const durationSelect = document.getElementById("sessionDuration");
  const bookingSummary = document.getElementById("bookingSummary");

  const sessionPrices = {
    30: 15,
    60: 25,
    90: 35
  };

  function updateBookingPrice() {
    if (!durationSelect || !bookingSummary) return;

    const duration = Number(durationSelect.value);
    const price = sessionPrices[duration];

    if (!price) {
      bookingSummary.textContent = "Select a session length to see its price.";
      return;
    }

    bookingSummary.textContent =
      `Estimated session price: $${price}. Happy Hour discounts are not active yet.`;
  }

  if (durationSelect) {
    durationSelect.addEventListener("change", updateBookingPrice);
    updateBookingPrice();
  }

  // TUTORING BOOKING FORM PREVIEW
  const bookingForm = document.getElementById("bookingForm");

  if (bookingForm) {
    bookingForm.addEventListener("submit", (event) => {
      event.preventDefault();

      alert(
        "Online booking is not connected yet. Your session has NOT been reserved."
      );
    });
  }

  // SET DATE PICKER MINIMUM TO TODAY
  const dateInput = document.getElementById("bookingDate");

  if (dateInput) {
    const today = new Date();
    const localDate = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, "0"),
      String(today.getDate()).padStart(2, "0")
    ].join("-");

    dateInput.min = localDate;
  }
});
