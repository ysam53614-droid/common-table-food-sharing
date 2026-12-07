const accountForm = document.querySelector("#account-form");
const accountPanel = document.querySelector(".form-wrap");
const nameField = document.querySelector("#name-field");
const roleField = document.querySelector("#role-field");
const message = document.querySelector("#form-message");
const submitButton = document.querySelector("#submit-button");
let mode = "login";

async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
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
  } catch {
    throw new Error("The server returned an invalid response.");
  }
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}

function showMessage(text) {
  message.textContent = text;
  message.classList.remove("hidden");
}

function setMode(nextMode) {
  mode = nextMode;
  const registering = mode === "register";
  document.querySelector("#login-tab").classList.toggle("active", !registering);
  document.querySelector("#register-tab").classList.toggle("active", registering);
  document.querySelector("#login-tab").setAttribute("aria-selected", String(!registering));
  document.querySelector("#register-tab").setAttribute("aria-selected", String(registering));
  document.querySelector("#account-heading").textContent = registering ? "Join the table." : "Welcome back.";
  document.querySelector("#account-subtitle").textContent = registering
    ? "Create your account with the email address you use for pickups."
    : "Sign in with the email address on your account.";
  nameField.classList.toggle("hidden", !registering);
  roleField.classList.toggle("hidden", !registering);
  accountForm.elements.name.required = registering;
  accountForm.elements.password.autocomplete = registering ? "new-password" : "current-password";
  submitButton.innerHTML = registering ? 'Create account <span aria-hidden="true">↗</span>' : 'Sign in <span aria-hidden="true">↗</span>';
  message.classList.add("hidden");
}

function showSignedIn(user) {
  accountForm.classList.add("hidden");
  document.querySelector(".account-tabs").classList.add("hidden");
  document.querySelector(".form-intro").classList.add("hidden");
  document.querySelector(".account-footer").classList.add("hidden");
  const panel = document.querySelector("#signed-in-panel");
  panel.classList.remove("hidden");
  document.querySelector("#signed-in-description").textContent =
    `Signed in as ${user.name} (${user.email}) with a ${user.role === "ngo" ? "NGO / community organization" : "donor"} account.`;
}

document.querySelector("#login-tab").addEventListener("click", () => setMode("login"));
document.querySelector("#register-tab").addEventListener("click", () => setMode("register"));
document.querySelector("#signout-button").addEventListener("click", async () => {
  try {
    await request("/auth/logout", { method: "POST", body: "{}" });
    window.location.replace("/account.html?mode=login");
  } catch (error) {
    showMessage(error.message);
  }
});

accountForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  message.classList.add("hidden");
  submitButton.disabled = true;
  const data = new FormData(accountForm);
  const payload = {
    email: String(data.get("email")).trim(),
    password: String(data.get("password"))
  };
  if (mode === "register") {
    payload.name = String(data.get("name")).trim();
    payload.role = String(data.get("role"));
  }
  try {
    await request(mode === "register" ? "/auth/register" : "/auth/login", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    window.location.replace("/");
  } catch (error) {
    showMessage(error.message);
    submitButton.disabled = false;
  }
});

async function initialize() {
  const params = new URLSearchParams(window.location.search);
  const requestedMode = params.get("mode") === "register" ? "register" : "login";
  setMode(requestedMode);
  const requestedRole = params.get("role");
  if (requestedRole === "donor" || requestedRole === "ngo") {
    accountForm.elements.role.value = requestedRole;
  }
  const notice = params.get("message");
  if (notice) showMessage(notice);
  try {
    const result = await request("/me");
    if (result.user) showSignedIn(result.user);
  } catch (error) {
    showMessage(`Couldn't connect to Common Table: ${error.message}`);
  }
}

initialize();
