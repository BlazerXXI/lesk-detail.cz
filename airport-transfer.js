(() => {
  "use strict";

  const API_URL = "https://script.google.com/macros/s/AKfycbxSXG1RVhQYMCFbKREmOlVHzxAgDe01XtoxzgYrQ-CaOnjHLrE4td18Gc5MtgrmBIC4/exec";

  // The existing 4-hour service is used only to calculate calendar availability.
  // Transfer pricing is fixed separately and written into the booking note.
  const SERVICE_IDS = ["detailed-interior"];
  const SERVICE_QUANTITIES = { "detailed-interior": 1 };
  const CAR_TYPE_ID = "small";
  const BOOKING_TYPE = "car";
  const prices = { 1: 2500, 2: 2500, 3: 3000, 4: 4000 };

  const $ = (id) => document.getElementById(id);
  const form = $("transfer-form");
  const calendar = $("calendar");
  const dateInput = $("booking-date");
  const timeSelect = $("booking-time");
  const passengerSelect = $("passengers");
  const luggageSelect = $("luggage");
  const status = $("form-status");
  const submitButton = $("submit-button");
  const cityInput = $("pickup-city");
  const addressInput = $("pickup-address");

  if (!form || !calendar || !dateInput || !timeSelect || !passengerSelect || !luggageSelect || !cityInput || !addressInput) {
    console.error("Airport transfer page: one or more required HTML elements are missing.");
    return;
  }

  const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  let currentMonth = new Date();
  currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1);
  let availableDates = new Set();
  let combinationsByDate = {};
  let monthCache = new Map();
  let requestNo = 0;

  const money = (value) => `${Number(value).toLocaleString("en-US")} CZK`;
  const localDate = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

  function maxLuggage() {
    return Number(passengerSelect.value) === 4 ? 4 : 3;
  }

  function updatePriceAndLuggage() {
    const passengers = Number(passengerSelect.value);
    const max = maxLuggage();
    const previousLuggage = Number(luggageSelect.value || 0);
    luggageSelect.replaceChildren();

    for (let count = 0; count <= max; count += 1) {
      const option = document.createElement("option");
      option.value = String(count);
      option.textContent = String(count);
      luggageSelect.appendChild(option);
    }

    luggageSelect.value = String(Math.min(previousLuggage, max));
    $("luggage-hint").textContent = `Maximum ${max} large suitcases for this passenger group.`;
    const price = prices[passengers];
    $("price-value").textContent = money(price);
    $("summary-price").textContent = money(price);
    $("summary-passengers").textContent = String(passengers);
    $("summary-luggage").textContent = luggageSelect.value;
    
    syncPriceCards();
  }
  
  function syncPriceCards() {
  const passengers = Number(passengerSelect.value);

  document.querySelectorAll(".price-card[data-passengers]").forEach((card) => {
    const selectedPassengers = Number(card.dataset.passengers);
    const selected = selectedPassengers === 1
      ? passengers <= 2
      : selectedPassengers === passengers;

    card.classList.toggle("selected", selected);
    card.setAttribute("aria-pressed", String(selected));
  });
}

  function updatePickupRoute() {
    const city = cityInput.value.trim() || "Your pickup city";
    const address = addressInput.value.trim();
    const pickup = address ? `${city}, ${address}` : city;
    $("hero-pickup-city").textContent = city;
    $("route-pickup-city").textContent = pickup;
    $("summary-route").textContent = `${pickup} → Prague Airport`;
  }

  function resetTimes(message = "Please select a date first") {
    timeSelect.replaceChildren();
    const option = document.createElement("option");
    option.value = "";
    option.textContent = message;
    timeSelect.appendChild(option);
    timeSelect.disabled = true;
  }

  function renderCalendar() {
    calendar.replaceChildren();
    const header = document.createElement("div");
    header.className = "calendar-header";

    const previous = document.createElement("button");
    previous.type = "button";
    previous.className = "month-nav";
    previous.textContent = "‹";
    previous.setAttribute("aria-label", "Previous month");

    const title = document.createElement("strong");
    title.textContent = `${monthNames[currentMonth.getMonth()]} ${currentMonth.getFullYear()}`;

    const next = document.createElement("button");
    next.type = "button";
    next.className = "month-nav";
    next.textContent = "›";
    next.setAttribute("aria-label", "Next month");

    const firstAllowedMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    previous.disabled = currentMonth <= firstAllowedMonth;
    previous.addEventListener("click", () => {
      currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1);
      loadMonth();
    });
    next.addEventListener("click", () => {
      currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1);
      loadMonth();
    });
    header.append(previous, title, next);
    calendar.appendChild(header);

    const grid = document.createElement("div");
    grid.className = "calendar-grid";
    weekdays.forEach((day) => {
      const cell = document.createElement("div");
      cell.className = "weekday";
      cell.textContent = day;
      grid.appendChild(cell);
    });

    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const offset = (new Date(year, month, 1).getDay() + 6) % 7;
    for (let i = 0; i < offset; i += 1) grid.appendChild(document.createElement("div"));

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let day = 1; day <= new Date(year, month + 1, 0).getDate(); day += 1) {
      const date = new Date(year, month, day);
      const dateString = localDate(date);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "day";
      button.textContent = String(day);
      if (!availableDates.has(dateString) || date < today) {
        button.disabled = true;
      } else {
        button.classList.add("available");
        if (dateInput.value === dateString) button.classList.add("selected");
        button.addEventListener("click", () => selectDate(dateString));
      }
      grid.appendChild(button);
    }
    calendar.appendChild(grid);
  }

  function selectDate(dateString) {
    dateInput.value = dateString;
    renderCalendar();
    const combinations = combinationsByDate[dateString] || [];
    const expected = [...SERVICE_IDS].sort().join(",");
    const matching = combinations.find((combination) => Array.isArray(combination.serviceIds) && [...combination.serviceIds].sort().join(",") === expected);

    if (!matching || !Array.isArray(matching.slots) || matching.slots.length === 0) {
      resetTimes("No available departure times");
      return;
    }

    timeSelect.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Choose departure time";
    timeSelect.appendChild(placeholder);

    matching.slots.forEach((slot) => {
      const option = document.createElement("option");
      option.value = slot.start;
      option.textContent = `${slot.start} – ${slot.end}`;
      timeSelect.appendChild(option);
    });
    timeSelect.disabled = false;
  }

  async function loadMonth() {
    const thisRequest = ++requestNo;
    const month = `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, "0")}`;
    const cacheKey = `${month}|${BOOKING_TYPE}|${CAR_TYPE_ID}|${SERVICE_IDS.join(",")}`;
    calendar.classList.add("is-loading");
    resetTimes("Loading available times…");

    try {
      let data = monthCache.get(cacheKey);
      if (!data) {
        const params = new URLSearchParams({
          action: "month",
          month,
          serviceIds: JSON.stringify(SERVICE_IDS),
          carTypeId: CAR_TYPE_ID,
          bookingType: BOOKING_TYPE,
          serviceQuantities: JSON.stringify(SERVICE_QUANTITIES)
        });
        const response = await fetch(`${API_URL}?${params.toString()}`);
        if (!response.ok) throw new Error(`Calendar request failed (HTTP ${response.status}).`);
        const result = await response.json();
        if (!result || result.success !== true || !result.data) throw new Error(result?.error || "The booking calendar returned an unexpected response.");
        data = result.data;
        monthCache.set(cacheKey, data);
      }

      if (thisRequest !== requestNo) return;
      availableDates = new Set(Array.isArray(data.dates) ? data.dates : []);
      combinationsByDate = data.combinationsByDate && typeof data.combinationsByDate === "object" ? data.combinationsByDate : {};
      if (dateInput.value && !availableDates.has(dateInput.value)) {
        dateInput.value = "";
        resetTimes();
      }
      renderCalendar();
      if (dateInput.value) selectDate(dateInput.value);
      if (availableDates.size === 0) {
        const message = document.createElement("p");
        message.className = "calendar-message";
        message.textContent = "No available dates were returned for this month. Please try another month or contact us.";
        calendar.appendChild(message);
      }
    } catch (error) {
      if (thisRequest !== requestNo) return;
      calendar.replaceChildren();
      const message = document.createElement("p");
      message.className = "calendar-message";
      message.textContent = `Could not load the calendar: ${error.message}`;
      calendar.appendChild(message);
      resetTimes("Calendar unavailable");
      console.error("Airport transfer calendar error:", error);
    } finally {
      if (thisRequest === requestNo) calendar.classList.remove("is-loading");
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.textContent = "";
    status.className = "status";

    const formData = new FormData(form);
    const name = String(formData.get("name") || "").trim();
    const phone = String(formData.get("phone") || "").trim();
    const email = String(formData.get("email") || "").trim();
    const city = String(formData.get("city") || "").trim();
    const address = String(formData.get("address") || "").trim();
    const addressExtra = String(formData.get("addressExtra") || "").trim();
    const passengers = Number(passengerSelect.value);
    const luggage = Number(luggageSelect.value);
    const price = prices[passengers];
    const date = dateInput.value;
    const time = timeSelect.value;

    if (!name || !phone || !city) return showStatus("Please enter your name, phone number and pickup city.", "error");
    if (!date || !time) return showStatus("Please select an available departure date and time.", "error");
    if (luggage > maxLuggage()) return showStatus("The selected number of suitcases exceeds the limit.", "error");

    const pickup = address ? `${city}, ${address}` : city;
    const extraMessage = String(formData.get("message") || "").trim();
    const note = [
      "PRIVATE AIRPORT TRANSFER",
      `Route: ${pickup} → Prague Airport (PRG)`,
      `Passengers: ${passengers}`,
      `Large suitcases: ${luggage}`,
      `Fixed transfer price: ${price} CZK`,
      "Reserved calendar duration: 4 hours",
      addressExtra ? `Pickup details: ${addressExtra}` : "",
      extraMessage ? `Additional information: ${extraMessage}` : ""
    ].filter(Boolean).join(" | ");

    const payload = {
      name,
      phone,
      email,
      vehicle: "Transfer to Airport",
      note,
      date,
      time,
      serviceIds: SERVICE_IDS,
      serviceQuantities: SERVICE_QUANTITIES,
      bookingType: BOOKING_TYPE,
      carTypeId: CAR_TYPE_ID,
      address: address || city,
      city,
      addressExtra
    };

    submitButton.disabled = true;
    submitButton.textContent = "Sending request…";
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error(`Request failed (HTTP ${response.status}).`);
      const result = await response.json();
      if (!result || result.success !== true) throw new Error(result?.error || "The booking request could not be sent.");

      showStatus("Your transfer request has been sent. We will contact you to confirm the details.", "success");
      form.reset();
      cityInput.value = "Vysoké Mýto";
      dateInput.value = "";
      updatePriceAndLuggage();
      updatePickupRoute();
      resetTimes();
      monthCache.clear();
      loadMonth();
    } catch (error) {
      showStatus(error.message || "Something went wrong. Please contact us by phone.", "error");
      console.error("Airport transfer submission error:", error);
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Request transfer";
    }
  });

  function showStatus(message, type) {
    status.textContent = message;
    status.className = `status ${type}`;
  }

  passengerSelect.addEventListener("change", updatePriceAndLuggage);
  document.querySelectorAll(".price-card[data-passengers]").forEach((card) => {
  card.addEventListener("click", () => {
    passengerSelect.value = card.dataset.passengers;
    updatePriceAndLuggage();
  });
});
  luggageSelect.addEventListener("change", () => { $("summary-luggage").textContent = luggageSelect.value; });
  cityInput.addEventListener("input", updatePickupRoute);
  addressInput.addEventListener("input", updatePickupRoute);

  updatePriceAndLuggage();
  updatePickupRoute();
  resetTimes();
  loadMonth();
})();
