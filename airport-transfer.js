(() => {
	"use strict";

	const API_URL =
		"https://script.google.com/macros/s/AKfycbxSXG1RVhQYMCFbKREmOlVHzxAgDe01XtoxzgYrQ-CaOnjHLrE4td18Gc5MtgrmBIC4/exec";

	// The existing 2-hour service is used only to calculate calendar availability.
	// Transfer pricing is fixed separately and written into the booking note.
	const SERVICE_IDS = ["headlight-polishing"];
	const SERVICE_QUANTITIES = { "headlight-polishing": 1 };
	const CAR_TYPE_ID = "small";
	const BOOKING_TYPE = "transfer";
const prices = {
  1: 2500,
  2: 2500,
  3: 3000,
  4: 3600,
  5: 5000,
  6: 5700,
  7: 6300,
  8: 7200,
};

	const $ = (id) => document.getElementById(id);
	const form = $("transfer-form");
	const calendar = $("calendar");
	const dateInput = $("booking-date");
	const timeSelect = $("booking-time");
	const passengerSelect = $("passengers");
	const largeLuggageSelect = $("large-luggage");
	const smallLuggageSelect = $("small-luggage");
	const handLuggageSelect = $("hand-luggage");
	const luggageDimensions = $("luggage-dimensions");
	const status = $("form-status");
	const submitButton = $("submit-button");
	const cityInput = $("pickup-city");
	const addressInput = $("pickup-address");

	const requiredElements = {
		"transfer-form": form,
		calendar: calendar,
		"booking-date": dateInput,
		"booking-time": timeSelect,
		passengers: passengerSelect,
		"large-luggage": largeLuggageSelect,
		"small-luggage": smallLuggageSelect,
		"hand-luggage": handLuggageSelect,
		"luggage-dimensions": luggageDimensions,
		"pickup-city": cityInput,
		"pickup-address": addressInput,
		"luggage-capacity-hint": $("luggage-capacity-hint"),
		"summary-car": $("summary-car"),
		"summary-large-luggage": $("summary-large-luggage"),
		"summary-small-luggage": $("summary-small-luggage"),
		"summary-hand-luggage": $("summary-hand-luggage"),
	};

	const routeFrom = $("route-from");
	const routeTo = $("route-to");
	const routeFromBottom = $("route-from-bottom");
	const routeToBottom = $("route-to-bottom");

	const routeInputs = [
		{ element: routeFrom, source: "top" },
		{ element: routeTo, source: "top" },
		{ element: routeFromBottom, source: "bottom" },
		{ element: routeToBottom, source: "bottom" },
	];

	
function updateRouteDisplay(source = "top") {
  if (!routeFrom || !routeTo) return;

  if (source === "bottom") {
    routeFrom.value = routeFromBottom.value;
    routeTo.value = routeToBottom.value;
  } else {
    if (source === "city") {
      routeFrom.value = cityInput.value;
    }

    if (routeFromBottom) routeFromBottom.value = routeFrom.value;
    if (routeToBottom) routeToBottom.value = routeTo.value;
  }

  const from = routeFrom.value.trim();
  const to = routeTo.value.trim();
  const routeText = `${from} → ${to}`;

  document.querySelectorAll("[data-route-display]").forEach((element) => {
    element.textContent = routeText;
  });

  const summaryRoute = $("summary-route");
  if (summaryRoute) summaryRoute.textContent = routeText;

  if (cityInput && source !== "city") {
    cityInput.value = from;
  }
}

// Изменение любого поля маршрута
routeInputs.forEach(({ element, source }) => {
  if (!element) return;

  element.addEventListener("input", () => {
    updateRouteDisplay(source);
  });
});

// Изменение города непосредственно в форме бронирования
if (cityInput) {
  cityInput.addEventListener("input", () => {
    updateRouteDisplay("city");
  });
}

	// Перестановка маршрута из любой кнопки
	document.querySelectorAll("[data-swap-route]").forEach((button) => {
		button.addEventListener("click", () => {
			const previousFrom = routeFrom.value;

			routeFrom.value = routeTo.value;
			routeTo.value = previousFrom;

			updateRouteDisplay("top");
		});
	});

	// Начальная синхронизация
	updateRouteDisplay("top");

	const missingElements = Object.entries(requiredElements)
		.filter(([id, element]) => !element)
		.map(([id]) => id);

	if (missingElements.length > 0) {
		console.error("Missing HTML elements:", missingElements);
		return;
	}

	const monthNames = [
		"January",
		"February",
		"March",
		"April",
		"May",
		"June",
		"July",
		"August",
		"September",
		"October",
		"November",
		"December",
	];
	const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
	let currentMonth = new Date();
	currentMonth = new Date(
		currentMonth.getFullYear(),
		currentMonth.getMonth(),
		1,
	);
	let availableDates = new Set();
	let combinationsByDate = {};
	let monthCache = new Map();
	let requestNo = 0;

	const money = (value) => `${Number(value).toLocaleString("en-US")} CZK`;
	const localDate = (date) =>
		`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;


function getSelectedCar() {
  const passengers = Number(passengerSelect.value);
  const largeLuggage = Number(largeLuggageSelect.value);

  if (passengers >= 5) return "both";

  return largeLuggage > 3 ? "skoda" : "bmw";
}

function getMaximumLargeLuggage() {
  const passengers = Number(passengerSelect.value);
  const car = getSelectedCar();

  if (passengers === 5) return 11;
  if (passengers >= 6) return 7;

  if (car === "skoda" && passengers === 1) return 8;
  if (car === "skoda") return 4;

  return 3;
}

function calculateTransferPrice() {
  const passengers = Number(passengerSelect.value);

  return prices[passengers] || prices[1];
}



function updateCarImage() {
  const selectedCar = getSelectedCar();

  const labels = {
    bmw: "BMW 3 Series Touring",
    skoda: "Škoda Octavia Scout",
    both: "BMW E91 + Škoda Octavia Scout",
  };

  $("summary-car").textContent = labels[selectedCar];
}



function syncPriceCards() {
  const passengers = Number(passengerSelect.value);

  document.querySelectorAll(".price-card[data-passengers]").forEach((card) => {
    const selected = Number(card.dataset.passengers) === passengers;
    const total = Number(card.dataset.basePrice);
    const perPerson = total / Number(card.dataset.passengers);

    card.classList.toggle("selected", selected);
    card.setAttribute("aria-pressed", String(selected));

    const priceElement = card.querySelector(".card-price-value");
    const totalElement = card.querySelector(".card-trip-total");

    if (priceElement) {
      priceElement.textContent = perPerson.toLocaleString("en-US");
    }

    if (totalElement) {
      totalElement.textContent = total.toLocaleString("en-US") + " CZK";
    }
  });
}



function updateLuggageSummary() {
  $("summary-large-luggage").textContent = largeLuggageSelect.value;
  $("summary-small-luggage").textContent = smallLuggageSelect.value;
  $("summary-hand-luggage").textContent = handLuggageSelect.value;

  const large = Number(largeLuggageSelect.value);
  const maxLarge = getMaximumLargeLuggage();

  const needsConfirmation = large > maxLarge;

  let hint =
    `Estimated allowance: up to ${maxLarge} large XL suitcases. ` +
    "Please provide exact dimensions for XL luggage.";

  if (needsConfirmation) {
    hint =
      `Your luggage exceeds the estimated capacity of ${maxLarge} XL suitcases. ` +
      "Please contact us to confirm the loading plan before booking.";
  }

  $("luggage-capacity-hint").textContent = hint;

  $("luggage-capacity-hint").classList.toggle(
    "capacity-warning",
    needsConfirmation
  );
}



function updatePriceAndLuggage() {
  const passengers = Number(passengerSelect.value);
  const totalPrice = calculateTransferPrice();
  const perPersonPrice = totalPrice / passengers;

  $("price-value").textContent = money(perPersonPrice);
  $("trip-total-value").textContent = `Total trip: ${money(totalPrice)}`;

  $("summary-price").textContent = money(perPersonPrice);
  $("summary-trip-total").textContent = money(totalPrice);

  $("summary-passengers").textContent = String(passengers);

  updateLuggageSummary();
  updateCarImage();
  syncPriceCards();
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

		const firstAllowedMonth = new Date(
			new Date().getFullYear(),
			new Date().getMonth(),
			1,
		);
		previous.disabled = currentMonth <= firstAllowedMonth;
		previous.addEventListener("click", () => {
			currentMonth = new Date(
				currentMonth.getFullYear(),
				currentMonth.getMonth() - 1,
				1,
			);
			loadMonth();
		});
		next.addEventListener("click", () => {
			currentMonth = new Date(
				currentMonth.getFullYear(),
				currentMonth.getMonth() + 1,
				1,
			);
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
		for (let i = 0; i < offset; i += 1)
			grid.appendChild(document.createElement("div"));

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
		const matching = combinations.find(
			(combination) =>
				Array.isArray(combination.serviceIds) &&
				[...combination.serviceIds].sort().join(",") === expected,
		);

		if (
			!matching ||
			!Array.isArray(matching.slots) ||
			matching.slots.length === 0
		) {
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
					serviceQuantities: JSON.stringify(SERVICE_QUANTITIES),
				});
				const response = await fetch(`${API_URL}?${params.toString()}`);
				if (!response.ok)
					throw new Error(`Calendar request failed (HTTP ${response.status}).`);
				const result = await response.json();
				if (!result || result.success !== true || !result.data)
					throw new Error(
						result?.error ||
							"The booking calendar returned an unexpected response.",
					);
				data = result.data;
				monthCache.set(cacheKey, data);
			}

			if (thisRequest !== requestNo) return;
			availableDates = new Set(Array.isArray(data.dates) ? data.dates : []);
			combinationsByDate =
				data.combinationsByDate && typeof data.combinationsByDate === "object"
					? data.combinationsByDate
					: {};
			if (dateInput.value && !availableDates.has(dateInput.value)) {
				dateInput.value = "";
				resetTimes();
			}
			renderCalendar();
			if (dateInput.value) selectDate(dateInput.value);
			if (availableDates.size === 0) {
				const message = document.createElement("p");
				message.className = "calendar-message";
				message.textContent =
					"No available dates were returned for this month. Please try another month or contact us.";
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
		const largeLuggage = Number(largeLuggageSelect.value);
		const smallLuggage = Number(smallLuggageSelect.value);
		const handLuggage = Number(handLuggageSelect.value);
		const dimensions = luggageDimensions.value.trim();
		const price = calculateTransferPrice();
		const date = dateInput.value;
		const time = timeSelect.value;

		if (!name || !phone || !city)
			return showStatus(
				"Please enter your name, phone number and pickup city.",
				"error",
			);
		if (!date || !time)
			return showStatus(
				"Please select an available departure date and time.",
				"error",
			);

		const routeFromValue = routeFrom.value.trim();
		const routeToValue = routeTo.value.trim();

		if (!routeFromValue || !routeToValue) {
			return showStatus(
				"Please enter both departure and destination locations.",
				"error",
			);
		}

		const pickup = address ? `${city}, ${address}` : city;
		const extraMessage = String(formData.get("message") || "").trim();
		const note = [
			"PRIVATE AIRPORT TRANSFER",
			`Route: ${routeFromValue} → ${routeToValue}`,
			`Passengers: ${passengers}`,
`Vehicles: ${
  getSelectedCar() === "both"
    ? "BMW E91 + Skoda Octavia Scout"
    : getSelectedCar() === "skoda"
      ? "Skoda Octavia Scout"
      : "BMW 3 Series Touring"
}`,

			`Large suitcases: ${largeLuggage}`,
			`Small suitcases: ${smallLuggage}`,
			`Hand luggage / Bags: ${handLuggage}`,
			dimensions ? `Largest suitcase dimensions: ${dimensions}` : "",
`Price per person: ${Math.round(price / passengers)} CZK`,
`Total trip price: ${price} CZK`,
			"Reserved calendar duration: 4 hours",
			addressExtra ? `Pickup details: ${addressExtra}` : "",
			extraMessage ? `Additional information: ${extraMessage}` : "",
		]
			.filter(Boolean)
			.join(" | ");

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
			addressExtra,
		};

		submitButton.disabled = true;
		submitButton.textContent = "Sending request…";
		try {
			const response = await fetch(API_URL, {
				method: "POST",
				headers: { "Content-Type": "text/plain;charset=utf-8" },
				body: JSON.stringify(payload),
			});
			if (!response.ok)
				throw new Error(`Request failed (HTTP ${response.status}).`);
			const result = await response.json();
			if (!result || result.success !== true)
				throw new Error(
					result?.error || "The booking request could not be sent.",
				);

			showStatus(
				"Your transfer request has been sent. We will contact you to confirm the details.",
				"success",
			);
			form.reset();
			cityInput.value = routeFrom.value.trim();
			dateInput.value = "";

			updatePriceAndLuggage();
			updateRouteDisplay();
			resetTimes();
			monthCache.clear();
			loadMonth();
		} catch (error) {
			showStatus(
				error.message || "Something went wrong. Please contact us by phone.",
				"error",
			);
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
	largeLuggageSelect.addEventListener("change", updatePriceAndLuggage);
	smallLuggageSelect.addEventListener("change", updatePriceAndLuggage);
	handLuggageSelect.addEventListener("change", updatePriceAndLuggage);


const priceCards = document.querySelectorAll(".price-card");

priceCards.forEach((card) => {
  card.addEventListener("click", () => {
    const passengers = Number(card.dataset.passengers);
    const luggage = Number(card.dataset.luggage);

    passengerSelect.value = String(passengers);
    largeLuggageSelect.value = String(luggage);

    updatePriceAndLuggage();
  });
});

	[largeLuggageSelect, smallLuggageSelect, handLuggageSelect].forEach(
		(select) => {
			select.addEventListener("change", updateLuggageSummary);
		},
	);

	updatePriceAndLuggage();
	updateRouteDisplay();
	resetTimes();
	loadMonth();
})();
