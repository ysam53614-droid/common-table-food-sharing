const API_BASE = "/api";
const STATIC_DEMO = window.COMMON_TABLE_STATIC_DEMO === true;
const DEMO_DATA = window.COMMON_TABLE_DEMO_DATA;
const grid = document.querySelector("#listing-grid");
const searchInput = document.querySelector("#search-input");
const categoryFilter = document.querySelector("#category-filter");
const availableToggle = document.querySelector("#available-toggle");
const count = document.querySelector("#listing-count");
const emptyState = document.querySelector("#empty-state");
const donationDialog = document.querySelector("#donation-dialog");
const donationForm = document.querySelector("#donation-form");
const toast = document.querySelector("#toast");
let currentUser = null;
let donations = [];
let savedIds = [];
let cities = [];
let geoOrigin = null;
let mapZoom = 1;
let toastTimer;

async function api(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    }
  });
  let data;
  try {
    data = await response.json();
  } catch (error) {
    throw new Error("The server returned an invalid response.");
  }
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3800);
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function getVisibleDonations() {
  const query = searchInput.value.trim().toLowerCase();
  const category = categoryFilter.value;
  const selectedCity = document.querySelector("#location-filter").value;
  return donations.filter((item) => {
    const matchesText = !query || [item.title, item.donor, item.location, item.description, item.category]
      .some((value) => String(value || "").toLowerCase().includes(query));
    const matchesCategory = category === "all" || item.category === category;
    const matchesAvailable = !availableToggle.matches('[aria-pressed="true"]') || item.status === "available";
    const matchesCity = selectedCity === "all" || item.city === selectedCity;
    const matchesNearby = !geoOrigin || distanceKm(geoOrigin, item) <= 150;
    return matchesText && matchesCategory && matchesAvailable && matchesCity && matchesNearby;
  });
}

function cardAction(item) {
  if (STATIC_DEMO) return { text: "Preview only — reservations are disabled", disabled: true, action: "" };
  if (item.status === "picked_up") return { text: "Picked up", disabled: true, action: "" };
  if (currentUser?.role === "ngo" && item.status === "available") {
    return { text: "Reserve this food ↗", disabled: false, action: "claim" };
  }
  if (currentUser?.role === "ngo" && item.reservedByMe) {
    return { text: "Reserved for your organization ✓", disabled: true, action: "" };
  }
  if (currentUser?.role === "ngo" && item.status === "reserved") {
    return { text: "Reserved by another organization", disabled: true, action: "" };
  }
  if (currentUser?.role === "donor" && item.ownedByMe && item.status === "reserved") {
    return { text: "Confirm pickup complete ↗", disabled: false, action: "complete" };
  }
  if (currentUser?.role === "donor" && item.ownedByMe) {
    return { text: "Waiting for an NGO", disabled: true, action: "" };
  }
  if (currentUser?.role === "donor") {
    return { text: "Listed by community", disabled: true, action: "" };
  }
  if (item.status === "reserved") return { text: "Reserved", disabled: true, action: "" };
  return { text: "Sign in to reserve", disabled: false, action: "signin" };
}

function renderListings() {
  const visible = getVisibleDonations();
  grid.innerHTML = visible.map((item) => {
    const action = cardAction(item);
    const isSaved = savedIds.includes(item.id);
    const contact = item.reservationContact;
    return `<article class="food-card">
      <div class="food-image" style="background-image:url('${escapeHTML(item.image)}')">
        <span class="food-badge">${escapeHTML(item.category === "Prepared" ? "READY TO EAT" : item.category.toUpperCase())}</span>
        <span class="distance-badge">⌖ ${escapeHTML(getLocationLabel(item))}</span>
        <button class="heart-save${isSaved ? " saved" : ""}" type="button" data-save="${escapeHTML(item.id)}" aria-label="${isSaved ? "Remove saved listing" : "Save listing"}" aria-pressed="${isSaved}">${isSaved ? "♥" : "♡"}</button>
      </div>
      <div class="food-card-body">
        <div class="food-card-topline"><span class="donor-type"><i class="donor-dot"></i>${escapeHTML(item.donorType || "Community donor")}</span><span>${escapeHTML(item.donor)}</span></div>
        <h3>${escapeHTML(item.title)}</h3>
        <p class="food-description">${escapeHTML(item.description || "Good food, ready to be shared with your community.")}</p>
        <div class="food-meta"><span>▤ <strong>${escapeHTML(item.quantity)}</strong></span><span class="pickup-time">◷ ${escapeHTML(formatPickup(item.pickup))}</span></div>
        <div class="food-meta"><span>⌖ ${escapeHTML(item.location)}</span><span>${item.status === "picked_up" ? "Picked up" : item.status === "reserved" ? "Reserved" : "Available"}</span></div>
        ${contact ? `<div class="reservation-contact">Pickup contact: <a href="mailto:${escapeHTML(contact.email)}">${escapeHTML(contact.name)} · ${escapeHTML(contact.email)}</a></div>` : ""}
        <button class="card-action" type="button" ${action.action ? `data-action="${action.action}" data-id="${escapeHTML(item.id)}"` : ""} ${action.disabled ? "disabled" : ""}>${action.text}</button>
      </div>
    </article>`;
  }).join("");

  count.textContent = String(visible.length);
  document.querySelector("#shown-count").textContent = String(visible.length);
  document.querySelector("#total-count").textContent = String(donations.length);
  emptyState.classList.toggle("hidden", visible.length > 0);
  grid.classList.toggle("hidden", visible.length === 0);
  renderMap(visible);
}

function formatPickup(value) {
  if (!value) return "Pickup time to be confirmed";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const day = date.toDateString() === new Date().toDateString()
    ? "Today"
    : date.toLocaleDateString(undefined, { weekday: "short" });
  return `${day}, ${date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
}

function distanceKm(origin, destination) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const latitudeDifference = radians(destination.latitude - origin.latitude);
  const longitudeDifference = radians(destination.longitude - origin.longitude);
  const a = Math.sin(latitudeDifference / 2) ** 2
    + Math.cos(radians(origin.latitude)) * Math.cos(radians(destination.latitude))
    * Math.sin(longitudeDifference / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getLocationLabel(item) {
  if (geoOrigin) return `${Math.round(distanceKm(geoOrigin, item))} km away`;
  return `${item.city}, India`;
}

function renderMap(visible) {
  const cityCounts = new Map();
  for (const donation of visible) {
    const entry = cityCounts.get(donation.city) || { total: 0, available: 0 };
    entry.total += 1;
    if (donation.status === "available") entry.available += 1;
    cityCounts.set(donation.city, entry);
  }
  const selectedCity = document.querySelector("#location-filter").value;
  const region = geoOrigin
    ? `Near ${nearestCity(geoOrigin)?.name || "you"}`
    : selectedCity === "all" ? "All India" : selectedCity;
  document.querySelector("#selected-region").textContent = region;
  const cityCount = cityCounts.size;
  const nearbyText = geoOrigin ? " within 150 km" : "";
  document.querySelector("#map-result-summary").textContent =
    `${visible.length} ${visible.length === 1 ? "donation" : "donations"} across ${cityCount} ${cityCount === 1 ? "city" : "cities"}${nearbyText}. Select a pin to view a city.`;

  const markerContainer = document.querySelector("#map-markers");
  markerContainer.innerHTML = [...cityCounts.entries()].map(([cityName, cityCount]) => {
    const city = cities.find((entry) => entry.name === cityName);
    if (!city) return "";
    const x = 56 + (city.longitude - 68) * 20;
    const y = 45 + (38 - city.latitude) * 17;
    const left = (x / 760 * 100).toFixed(2);
    const top = (y / 660 * 100).toFixed(2);
    const isSelected = selectedCity === cityName;
    const reserved = cityCount.available < cityCount.total;
    return `<button class="map-marker${isSelected ? " selected" : ""}${reserved ? " reserved" : ""}" type="button" data-map-city="${escapeHTML(cityName)}" style="left:${left}%;top:${top}%" aria-label="${escapeHTML(cityName)}: ${cityCount.total} ${cityCount.total === 1 ? "donation" : "donations"}">
      <span class="map-marker-pin"><span class="map-marker-count">${cityCount.total}</span></span><span class="map-marker-label">${escapeHTML(cityName)}</span>
    </button>`;
  }).join("");

  const chips = document.querySelector("#map-city-chips");
  chips.innerHTML = [...cityCounts.keys()].sort().map((cityName) =>
    `<button class="map-city-chip${selectedCity === cityName ? " selected" : ""}" type="button" data-map-city="${escapeHTML(cityName)}">${escapeHTML(cityName)} · ${cityCounts.get(cityName).total}</button>`
  ).join("");
  chips.classList.toggle("hidden", cityCounts.size === 0);
  document.querySelector("#map-surface").style.transform = `scale(${mapZoom})`;
}

function nearestCity(position) {
  if (!cities.length) return null;
  return cities.reduce((nearest, city) => {
    const distance = distanceKm(position, city);
    return !nearest || distance < nearest.distance ? { ...city, distance } : nearest;
  }, null);
}

function setCategory(category) {
  categoryFilter.value = category;
  document.querySelectorAll(".category-chip").forEach((chip) => {
    chip.classList.toggle("selected", chip.dataset.category === category);
  });
  renderListings();
}

async function loadDonations() {
  const result = await api("/donations");
  donations = result.donations;
  renderListings();
}

function populateCityOptions() {
  const locationFilter = document.querySelector("#location-filter");
  const donationCity = document.querySelector("#donation-city");
  for (const city of cities) {
    const locationOption = document.createElement("option");
    locationOption.value = city.name;
    locationOption.textContent = city.name;
    locationFilter.append(locationOption);

    const donationOption = document.createElement("option");
    donationOption.value = city.name;
    donationOption.textContent = city.name;
    donationCity.append(donationOption);
  }
}

async function loadSaved() {
  if (!currentUser) {
    savedIds = [];
    return;
  }
  const result = await api("/saved");
  savedIds = result.ids;
}

function renderStats(stats) {
  document.querySelector("#impact-meals").textContent = Number(stats.available).toLocaleString();
  document.querySelector("#impact-partners").textContent = Number(stats.members).toLocaleString();
  document.querySelector("#impact-co2").textContent = Number(stats.pickups).toLocaleString();
}

function updateAccountUI() {
  const accountButton = document.querySelector("#auth-button");
  const roleBadge = document.querySelector("#account-role");
  if (!currentUser) {
    accountButton.textContent = "Sign in";
    accountButton.classList.remove("signed-in");
    roleBadge.textContent = "Guest";
    roleBadge.classList.remove("logged-in");
    document.querySelector("#header-cta").disabled = false;
    return;
  }
  accountButton.textContent = "Sign out";
  accountButton.classList.add("signed-in");
  roleBadge.textContent = `${currentUser.role === "ngo" ? "NGO" : "Donor"} · ${currentUser.name}`;
  roleBadge.classList.add("logged-in");
  document.querySelector("#header-cta").disabled = currentUser.role !== "donor";
}

async function refreshApp() {
  try {
    const [donationResult, savedResult, statsResult] = await Promise.all([
      api("/donations"),
      currentUser ? api("/saved") : Promise.resolve({ ids: [] }),
      api("/stats")
    ]);
    donations = donationResult.donations;
    savedIds = savedResult.ids;
    renderStats(statsResult.stats);
    renderListings();
  } catch (error) {
    console.error("Could not load platform data:", error);
    showToast(`Could not load live data: ${error.message}`);
  }
}

function createLocalDateTime() {
  const date = new Date(Date.now() + 4 * 60 * 60 * 1000);
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

function goToAccount(mode = "login", role, message) {
  if (STATIC_DEMO) {
    showToast("This public preview is read-only. Sign-in and account features need the full app server.");
    return;
  }
  const params = new URLSearchParams({ mode });
  if (role) params.set("role", role);
  if (message) params.set("message", message);
  window.location.assign(`/account.html?${params}`);
}

function openDonationDialog() {
  if (!currentUser) {
    goToAccount("register", "donor", "Create a donor account to share food.");
    return;
  }
  if (currentUser.role !== "donor") {
    showToast("Only donor accounts can post food. Sign out to create a donor account.");
    return;
  }
  document.querySelector("#form-error").classList.add("hidden");
  donationDialog.showModal();
}

function localDateTimeToISO(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString();
}

document.querySelector("#header-cta").addEventListener("click", openDonationDialog);
document.querySelector("#hero-share").addEventListener("click", openDonationDialog);
document.querySelector(".dialog-close").addEventListener("click", () => donationDialog.close());
document.querySelector(".dialog-cancel").addEventListener("click", () => donationDialog.close());
document.querySelector("#auth-button").addEventListener("click", async () => {
  if (STATIC_DEMO) {
    showToast("This public preview does not support accounts. Listings shown here are examples.");
    return;
  }
  if (!currentUser) {
    goToAccount("login");
    return;
  }
  try {
    await api("/auth/logout", { method: "POST", body: "{}" });
    currentUser = null;
    savedIds = [];
    updateAccountUI();
    renderListings();
    showToast("You have been signed out.");
  } catch (error) {
    showToast(error.message);
  }
});
searchInput.addEventListener("input", renderListings);
categoryFilter.addEventListener("change", () => setCategory(categoryFilter.value));
availableToggle.addEventListener("click", () => {
  const pressed = availableToggle.getAttribute("aria-pressed") !== "true";
  availableToggle.setAttribute("aria-pressed", String(pressed));
  renderListings();
});
document.querySelectorAll(".category-chip").forEach((chip) => {
  chip.addEventListener("click", () => setCategory(chip.dataset.category));
});
document.querySelector("#clear-filters").addEventListener("click", () => {
  searchInput.value = "";
  availableToggle.setAttribute("aria-pressed", "false");
  setCategory("all");
});
document.querySelector("#location-filter").addEventListener("change", (event) => {
  geoOrigin = null;
  document.querySelector("#locate-button").classList.remove("geolocation-active");
  renderListings();
});
document.querySelector("#map-city-chips").addEventListener("click", (event) => {
  const cityButton = event.target.closest("[data-map-city]");
  if (!cityButton) return;
  geoOrigin = null;
  document.querySelector("#location-filter").value = cityButton.dataset.mapCity;
  document.querySelector("#locate-button").classList.remove("geolocation-active");
  renderListings();
});
document.querySelector("#map-markers").addEventListener("click", (event) => {
  const marker = event.target.closest("[data-map-city]");
  if (!marker) return;
  geoOrigin = null;
  document.querySelector("#location-filter").value = marker.dataset.mapCity;
  document.querySelector("#locate-button").classList.remove("geolocation-active");
  renderListings();
});
document.querySelector("#zoom-in").addEventListener("click", () => {
  mapZoom = Math.min(1.7, mapZoom + 0.15);
  renderMap(getVisibleDonations());
});
document.querySelector("#zoom-out").addEventListener("click", () => {
  mapZoom = Math.max(1, mapZoom - 0.15);
  renderMap(getVisibleDonations());
});
document.querySelector("#zoom-reset").addEventListener("click", () => {
  mapZoom = 1;
  renderMap(getVisibleDonations());
});
document.querySelector("#locate-button").addEventListener("click", (event) => {
  if (!navigator.geolocation) {
    showToast("Location is not available in this browser. Choose a city to see nearby food.");
    return;
  }
  const button = event.currentTarget;
  button.disabled = true;
  navigator.geolocation.getCurrentPosition((position) => {
    const location = { latitude: position.coords.latitude, longitude: position.coords.longitude };
    if (location.latitude < 6 || location.latitude > 38.8 || location.longitude < 68 || location.longitude > 98.5) {
      button.disabled = false;
      showToast("Your location appears to be outside India. Choose All India or a city instead.");
      return;
    }
    geoOrigin = location;
    document.querySelector("#location-filter").value = "all";
    button.classList.add("geolocation-active");
    button.disabled = false;
    const nearby = getVisibleDonations();
    if (!nearby.length) {
      geoOrigin = null;
      button.classList.remove("geolocation-active");
      renderListings();
      showToast("No listings within 150 km yet. Showing food from across India.");
      return;
    }
    renderListings();
    showToast(`Showing ${nearby.length} donation${nearby.length === 1 ? "" : "s"} within 150 km of your location.`);
  }, (error) => {
    button.disabled = false;
    const reason = error.code === error.PERMISSION_DENIED
      ? "Allow location access in your browser, or choose a city from the map."
      : "Could not determine your location. Choose a city from the map.";
    showToast(reason);
  }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 });
});
document.querySelector("#clear-filters").addEventListener("click", () => {
  searchInput.value = "";
  availableToggle.setAttribute("aria-pressed", "false");
  geoOrigin = null;
  document.querySelector("#location-filter").value = "all";
  document.querySelector("#locate-button").classList.remove("geolocation-active");
  setCategory("all");
});
document.querySelector(".mobile-menu").addEventListener("click", (event) => {
  const menu = document.querySelector(".main-nav");
  const open = menu.classList.toggle("open");
  event.currentTarget.setAttribute("aria-expanded", String(open));
});
document.querySelectorAll(".nav-link").forEach((link) => {
  link.addEventListener("click", () => {
    document.querySelector(".main-nav").classList.remove("open");
    document.querySelector(".mobile-menu").setAttribute("aria-expanded", "false");
  });
});

grid.addEventListener("click", async (event) => {
  const saveButton = event.target.closest("[data-save]");
  if (saveButton) {
    if (STATIC_DEMO) {
      showToast("Saving listings is unavailable in this read-only preview.");
      return;
    }
    if (!currentUser) {
      goToAccount("login", undefined, "Sign in to save food listings.");
      return;
    }
    const id = saveButton.dataset.save;
    const isSaved = savedIds.includes(id);
    try {
      await api(`/saved/${encodeURIComponent(id)}`, { method: isSaved ? "DELETE" : "POST", body: "{}" });
      savedIds = isSaved ? savedIds.filter((savedId) => savedId !== id) : [...savedIds, id];
      renderListings();
    } catch (error) {
      showToast(error.message);
    }
    return;
  }

  const actionButton = event.target.closest("[data-action]");
  if (!actionButton || actionButton.disabled) return;
  const { action, id } = actionButton.dataset;
  if (action === "signin") {
    goToAccount("login", undefined, "Sign in to reserve food.");
    return;
  }
  actionButton.disabled = true;
  try {
    if (action === "claim") {
      const { contact } = await api(`/donations/${encodeURIComponent(id)}/claim`, { method: "POST", body: "{}" });
      await refreshApp();
      showToast(`Reserved! Contact ${contact.name} at ${contact.email} to arrange pickup.`);
    } else if (action === "complete") {
      await api(`/donations/${encodeURIComponent(id)}/complete`, { method: "POST", body: "{}" });
      await refreshApp();
      showToast("Pickup complete. Thanks for getting good food to your community!");
    }
  } catch (error) {
    await refreshApp();
    showToast(error.message);
  }
});

donationForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(donationForm);
  const error = document.querySelector("#form-error");
  const pickup = localDateTimeToISO(String(formData.get("pickup")));
  if (!pickup || new Date(pickup) <= new Date()) {
    error.textContent = "Choose a pickup time in the future so your neighbors know when to collect the food.";
    error.classList.remove("hidden");
    return;
  }

  const submit = donationForm.querySelector('[type="submit"]');
  submit.disabled = true;
  error.classList.add("hidden");
  try {
    await api("/donations", {
      method: "POST",
      body: JSON.stringify({
        title: String(formData.get("title")).trim(),
        category: String(formData.get("category")),
        quantity: String(formData.get("quantity")).trim(),
        city: String(formData.get("city")),
        location: String(formData.get("location")).trim(),
        pickup,
        description: String(formData.get("description")).trim()
      })
    });
    donationForm.reset();
    document.querySelector('[name="pickup"]').min = createLocalDateTime();
    donationDialog.close();
    searchInput.value = "";
    availableToggle.setAttribute("aria-pressed", "false");
    geoOrigin = null;
    document.querySelector("#location-filter").value = "all";
    document.querySelector("#locate-button").classList.remove("geolocation-active");
    setCategory("all");
    document.querySelector("#discover").scrollIntoView({ behavior: "smooth" });
    showToast("Your donation is live and visible to local organizations.");
  } catch (requestError) {
    error.textContent = requestError.message;
    error.classList.remove("hidden");
  } finally {
    submit.disabled = false;
  }
});

async function initialize() {
  document.querySelector('[name="pickup"]').min = createLocalDateTime();
  if (STATIC_DEMO) {
    currentUser = null;
    cities = DEMO_DATA.cities;
    donations = DEMO_DATA.donations;
    populateCityOptions();
    renderStats({
      available: donations.filter((donation) => donation.status === "available").length,
      members: cities.length,
      pickups: 0
    });
    updateAccountUI();
    renderListings();
    return;
  }
  try {
    const [{ user }, cityResult] = await Promise.all([api("/me"), api("/cities")]);
    currentUser = user;
    cities = cityResult.cities;
    populateCityOptions();
  } catch (error) {
    console.error("Could not restore your sign-in:", error);
    showToast(`Could not connect to the website: ${error.message}`);
  }
  updateAccountUI();
  await refreshApp();
}

initialize();
