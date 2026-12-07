const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || "127.0.0.1";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14;
const MAX_BODY_BYTES = 16 * 1024;
const CATEGORIES = new Set(["Produce", "Prepared", "Bakery", "Dairy", "Pantry"]);
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const DB_PATH = process.env.DATABASE_PATH || path.join(DATA_DIR, "commontable.sqlite");
const INDIAN_CITIES = [
  { name: "Agra", latitude: 27.1767, longitude: 78.0081 },
  { name: "Ahmedabad", latitude: 23.0225, longitude: 72.5714 },
  { name: "Amritsar", latitude: 31.634, longitude: 74.8723 },
  { name: "Bengaluru", latitude: 12.9716, longitude: 77.5946 },
  { name: "Bhopal", latitude: 23.2599, longitude: 77.4126 },
  { name: "Bhubaneswar", latitude: 20.2961, longitude: 85.8245 },
  { name: "Chandigarh", latitude: 30.7333, longitude: 76.7794 },
  { name: "Chennai", latitude: 13.0827, longitude: 80.2707 },
  { name: "Coimbatore", latitude: 11.0168, longitude: 76.9558 },
  { name: "Dehradun", latitude: 30.3165, longitude: 78.0322 },
  { name: "Delhi", latitude: 28.6139, longitude: 77.209 },
  { name: "Goa", latitude: 15.2993, longitude: 74.124 },
  { name: "Guwahati", latitude: 26.1445, longitude: 91.7362 },
  { name: "Hyderabad", latitude: 17.385, longitude: 78.4867 },
  { name: "Indore", latitude: 22.7196, longitude: 75.8577 },
  { name: "Jaipur", latitude: 26.9124, longitude: 75.7873 },
  { name: "Kochi", latitude: 9.9312, longitude: 76.2673 },
  { name: "Kolkata", latitude: 22.5726, longitude: 88.3639 },
  { name: "Lucknow", latitude: 26.8467, longitude: 80.9462 },
  { name: "Ludhiana", latitude: 30.901, longitude: 75.8573 },
  { name: "Mangaluru", latitude: 12.9141, longitude: 74.856 },
  { name: "Mumbai", latitude: 19.076, longitude: 72.8777 },
  { name: "Mysuru", latitude: 12.2958, longitude: 76.6394 },
  { name: "Nagpur", latitude: 21.1458, longitude: 79.0882 },
  { name: "Nashik", latitude: 19.9975, longitude: 73.7898 },
  { name: "Patna", latitude: 25.5941, longitude: 85.1376 },
  { name: "Pune", latitude: 18.5204, longitude: 73.8567 },
  { name: "Raipur", latitude: 21.2514, longitude: 81.6296 },
  { name: "Rajkot", latitude: 22.3039, longitude: 70.8022 },
  { name: "Ranchi", latitude: 23.3441, longitude: 85.3096 },
  { name: "Shimla", latitude: 31.1048, longitude: 77.1734 },
  { name: "Srinagar", latitude: 34.0837, longitude: 74.7973 },
  { name: "Surat", latitude: 21.1702, longitude: 72.8311 },
  { name: "Thiruvananthapuram", latitude: 8.5241, longitude: 76.9366 },
  { name: "Udaipur", latitude: 24.5854, longitude: 73.7125 },
  { name: "Varanasi", latitude: 25.3176, longitude: 82.9739 },
  { name: "Vijayawada", latitude: 16.5062, longitude: 80.648 },
  { name: "Visakhapatnam", latitude: 17.6868, longitude: 83.2185 }
];
const cityByName = new Map(INDIAN_CITIES.map((city) => [city.name, city]));

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('donor', 'ngo')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS donations (
    id TEXT PRIMARY KEY,
    owner_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    donor_name TEXT NOT NULL,
    donor_type TEXT NOT NULL,
    donor_email TEXT,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    quantity TEXT NOT NULL,
    location TEXT NOT NULL,
    city TEXT NOT NULL DEFAULT 'India',
    latitude REAL,
    longitude REAL,
    pickup TEXT NOT NULL,
    description TEXT NOT NULL,
    image TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'available'
      CHECK (status IN ('available', 'reserved', 'picked_up')),
    reserved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS saved_donations (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    donation_id TEXT NOT NULL REFERENCES donations(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, donation_id)
  );
  CREATE INDEX IF NOT EXISTS donations_status_idx ON donations(status);
  CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions(expires_at);
`);

const existingDonationColumns = new Set(db.prepare("PRAGMA table_info(donations)").all().map((column) => column.name));
if (!existingDonationColumns.has("city")) db.exec("ALTER TABLE donations ADD COLUMN city TEXT NOT NULL DEFAULT 'India'");
if (!existingDonationColumns.has("latitude")) db.exec("ALTER TABLE donations ADD COLUMN latitude REAL");
if (!existingDonationColumns.has("longitude")) db.exec("ALTER TABLE donations ADD COLUMN longitude REAL");

const seedDonations = [
  ["seed-1", "Aamchi Kitchen", "Restaurant", "hello@aamchi.example", "Market-fresh vegetable boxes", "Produce", "12 boxes · serves 36", "Dadar West", "Today, 4–6 PM", "Seasonal vegetables from this morning's market, packed and ready to share.", "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=900&q=80", "Mumbai"],
  ["seed-2", "The Good Grain", "Bakery", "hello@goodgrain.example", "Fresh sourdough & buns", "Bakery", "24 loaves and buns", "Indiranagar", "Today, before 7 PM", "Freshly baked bread and buns from today's service.", "https://images.unsplash.com/photo-1585478259715-876acc5be8eb?auto=format&fit=crop&w=900&q=80", "Bengaluru"],
  ["seed-3", "Seva Community Cafe", "Restaurant", "hello@sevacafe.example", "Warm lunch meal boxes", "Prepared", "20 meals · serves 20", "Lajpat Nagar", "Today, 3–5 PM", "Vegetable curry, rice, and dal packed in takeaway containers.", "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=80", "Delhi"],
  ["seed-4", "Marigold Hotel", "Hotel", "hello@marigoldhotel.example", "Breakfast fruit baskets", "Produce", "8 baskets · serves 24", "Banjara Hills", "Today, 5–7 PM", "Fresh fruit surplus from breakfast service. Stored in a cool room.", "https://images.unsplash.com/photo-1610832958506-aa56368176cf?auto=format&fit=crop&w=900&q=80", "Hyderabad"],
  ["seed-5", "Little Leaf Canteen", "Restaurant", "hello@littleleaf.example", "Hearty vegetable soup", "Prepared", "16 portions", "T. Nagar", "Today, before 6 PM", "A warming soup made with lentils and seasonal vegetables.", "https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&q=80", "Chennai"],
  ["seed-6", "Morrow House", "Hotel", "hello@morrowhouse.example", "Yogurt & breakfast sets", "Dairy", "14 sealed sets", "Park Street", "Today, 2–5 PM", "Sealed yogurt cups and granola, kept refrigerated.", "https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=900&q=80", "Kolkata"],
  ["seed-7", "Sabarmati Harvest", "Grocery store", "hello@sabarmati.example", "Farmers' market greens", "Produce", "10 bags · serves 20", "Navrangpura", "Today, 4–7 PM", "Leafy greens, tomatoes, and okra from local growers.", "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=900&q=80", "Ahmedabad"],
  ["seed-8", "Pink City Bakehouse", "Bakery", "hello@pinkcity.example", "Fresh bread & rolls", "Bakery", "30 pieces", "C-Scheme", "Today, before 8 PM", "A mix of today's breads and soft rolls, made this morning.", "https://images.unsplash.com/photo-1585478259715-876acc5be8eb?auto=format&fit=crop&w=900&q=80", "Jaipur"],
  ["seed-9", "Bengal Pantry", "Restaurant", "hello@bengalpantry.example", "Vegetable khichdi meals", "Prepared", "18 meals", "Salt Lake", "Today, 3–6 PM", "Comforting rice and lentil meals with a side of seasonal vegetables.", "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=80", "Kolkata"],
  ["seed-10", "Coastal Community Kitchen", "Restaurant", "hello@coastalkitchen.example", "Coconut vegetable curry", "Prepared", "12 portions", "Fort Kochi", "Today, 4–6 PM", "A mild coconut curry prepared fresh for today's lunch service.", "https://images.unsplash.com/photo-1547592166-23ac45744acd?auto=format&fit=crop&w=900&q=80", "Kochi"],
  ["seed-11", "Guwahati Green Basket", "Grocery store", "hello@greenbasket.example", "Fresh fruit & vegetables", "Produce", "9 baskets", "Dispur", "Today, 2–6 PM", "Bananas, seasonal greens, and fresh local vegetables.", "https://images.unsplash.com/photo-1610832958506-aa56368176cf?auto=format&fit=crop&w=900&q=80", "Guwahati"],
  ["seed-12", "Mahanadi Table", "Restaurant", "hello@mahanaditable.example", "Lunch thali boxes", "Prepared", "15 meals · serves 15", "Saheed Nagar", "Today, before 5 PM", "Vegetarian lunch thalis prepared for a community gathering.", "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=80", "Bhubaneswar"],
  ["seed-13", "City Harvest Pune", "Grocery store", "hello@cityharvest.example", "Seasonal fruit crates", "Produce", "7 crates", "Koregaon Park", "Today, 3–7 PM", "Fresh seasonal fruit from a local wholesale market.", "https://images.unsplash.com/photo-1610832958506-aa56368176cf?auto=format&fit=crop&w=900&q=80", "Pune"],
  ["seed-14", "Lakeview Bhopal", "Hotel", "hello@lakeview.example", "Bakery breakfast selection", "Bakery", "22 pastries", "Arera Colony", "Today, before 6 PM", "A selection of individually packed breakfast pastries.", "https://images.unsplash.com/photo-1585478259715-876acc5be8eb?auto=format&fit=crop&w=900&q=80", "Bhopal"],
  ["seed-15", "Ganga Meal Collective", "Restaurant", "hello@gangameals.example", "Fresh vegetarian meal packs", "Prepared", "25 meals", "Sigra", "Today, 4–7 PM", "Rice, dal, and vegetables packed for easy pickup.", "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=80", "Varanasi"],
  ["seed-16", "North Star Shimla", "Hotel", "hello@northstarshimla.example", "Apples & breakfast fruit", "Produce", "10 boxes", "Mall Road", "Today, 2–5 PM", "Fresh apples and fruit left from the breakfast service.", "https://images.unsplash.com/photo-1610832958506-aa56368176cf?auto=format&fit=crop&w=900&q=80", "Shimla"],
  ["seed-17", "Deccan Community Cafe", "Restaurant", "hello@deccancafe.example", "Veg biryani meal trays", "Prepared", "16 meals", "Shivajinagar", "Today, 3–6 PM", "Vegetable biryani packed after lunch service.", "https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=900&q=80", "Pune"],
  ["seed-18", "Brahmaputra Bakery", "Bakery", "hello@brahmaputrabakery.example", "Fresh buns & tea cakes", "Bakery", "20 pieces", "Paltan Bazaar", "Today, before 7 PM", "Surplus bakery items, wrapped and ready for pickup.", "https://images.unsplash.com/photo-1585478259715-876acc5be8eb?auto=format&fit=crop&w=900&q=80", "Guwahati"]
];
const insertSeed = db.prepare(`
  INSERT OR IGNORE INTO donations
    (id, donor_name, donor_type, donor_email, title, category, quantity, location, pickup, description, image, city, latitude, longitude)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);
for (const donation of seedDonations) {
  const city = cityByName.get(donation[11]);
  insertSeed.run(...donation.slice(0, 11), donation[11], city.latitude, city.longitude);
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders
  });
  res.end(JSON.stringify(data));
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

function setSecurityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Content-Security-Policy", "default-src 'self' https://images.unsplash.com https://fonts.googleapis.com https://fonts.gstatic.com; img-src 'self' https://images.unsplash.com data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");
}

function cookieOptions(maxAge) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `ct_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`;
}

function issueSession(res, userId) {
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .run(tokenHash, userId, expiresAt);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `ct_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_SECONDS}${secure}`);
}

function clearSession(res) {
  res.setHeader("Set-Cookie", cookieOptions(0));
}

function getSessionToken(req) {
  const cookie = req.headers.cookie || "";
  const pair = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith("ct_session="));
  return pair ? pair.slice("ct_session=".length) : null;
}

function getCurrentUser(req) {
  const token = getSessionToken(req);
  if (!token) return null;
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const row = db.prepare(`
    SELECT u.id, u.name, u.email, u.role
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?
  `).get(tokenHash, new Date().toISOString());
  return row || null;
}

function requireUser(user) {
  if (!user) {
    const error = new Error("Sign in to continue.");
    error.status = 401;
    throw error;
  }
  return user;
}

function requireRole(user, role) {
  requireUser(user);
  if (user.role !== role) {
    const error = new Error(`This action is only available to ${role === "ngo" ? "NGO" : "donor"} accounts.`);
    error.status = 403;
    throw error;
  }
}

async function readJson(req) {
  const contentType = req.headers["content-type"] || "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    const error = new Error("Send this request as JSON.");
    error.status = 415;
    throw error;
  }

  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error("Request body is too large.");
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!value || Array.isArray(value) || typeof value !== "object") throw new Error("Invalid JSON object");
    return value;
  } catch {
    const error = new Error("Request body must be a valid JSON object.");
    error.status = 400;
    throw error;
  }
}

function text(value, field, maxLength, required = true) {
  if (typeof value !== "string") {
    if (!required && (value === undefined || value === null)) return "";
    throw Object.assign(new Error(`${field} must be text.`), { status: 400 });
  }
  const result = value.trim();
  if ((required && !result) || result.length > maxLength) {
    throw Object.assign(new Error(`${field} is required and must be ${maxLength} characters or fewer.`), { status: 400 });
  }
  return result;
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

function formatDonation(row, user) {
  const ownReservation = row.reserved_by === user?.id;
  const ownsDonation = row.owner_id === user?.id;
  let contact = null;
  if (row.status === "reserved" && (ownReservation || ownsDonation)) {
    contact = {
      name: ownReservation ? row.donor_name : row.reserved_name,
      email: ownReservation ? row.donor_email : row.reserved_email
    };
  }
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    donor: row.donor_name,
    donorType: row.donor_type,
    quantity: row.quantity,
    location: row.location,
    city: row.city,
    latitude: row.latitude,
    longitude: row.longitude,
    distance: row.city ? `${row.city}, India` : "India",
    pickup: row.pickup,
    description: row.description,
    image: row.image,
    status: row.status,
    ownedByMe: ownsDonation,
    reservedByMe: ownReservation,
    reservationContact: contact
  };
}

const DONATION_SELECT = `
  SELECT d.*, reserver.name AS reserved_name, reserver.email AS reserved_email
  FROM donations d LEFT JOIN users reserver ON reserver.id = d.reserved_by
`;

function formatPickup(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw Object.assign(new Error("Enter a valid pickup time."), { status: 400 });
  }
  if (date.getTime() <= Date.now()) {
    throw Object.assign(new Error("Pickup time must be in the future."), { status: 400 });
  }
  return date.toISOString();
}

function securePassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `${salt.toString("base64url")}:${hash.toString("base64url")}`;
}

function verifyPassword(password, savedHash) {
  const [saltText, hashText] = savedHash.split(":");
  if (!saltText || !hashText) return false;
  const salt = Buffer.from(saltText, "base64url");
  const expected = Buffer.from(hashText, "base64url");
  const actual = crypto.scryptSync(password, salt, expected.length);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function serveStatic(req, res, pathname) {
  const files = {
    "/": ["index.html", "text/html; charset=utf-8"],
    "/index.html": ["index.html", "text/html; charset=utf-8"],
    "/account.html": ["account.html", "text/html; charset=utf-8"],
    "/styles.css": ["styles.css", "text/css; charset=utf-8"],
    "/app.js": ["app.js", "text/javascript; charset=utf-8"],
    "/account.css": ["account.css", "text/css; charset=utf-8"],
    "/account.js": ["account.js", "text/javascript; charset=utf-8"]
  };
  const file = files[pathname];
  if (!file) return false;
  const filePath = path.join(ROOT, file[0]);
  if (req.method !== "GET" && req.method !== "HEAD") {
    sendError(res, 405, "Method not allowed.");
    return true;
  }
  if (!fs.existsSync(filePath)) {
    sendError(res, 404, "File not found.");
    return true;
  }
  res.writeHead(200, {
    "Content-Type": file[1],
    "Cache-Control": "no-cache",
    "Content-Security-Policy": "default-src 'self' https://images.unsplash.com https://fonts.googleapis.com https://fonts.gstatic.com; img-src 'self' https://images.unsplash.com data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
  });
  if (req.method === "HEAD") res.end();
  else fs.createReadStream(filePath).pipe(res);
  return true;
}

function originIsTrusted(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

function handleAuth(req, res, pathname, user) {
  if (pathname === "/api/auth/register" && req.method === "POST") {
    const body = req.body;
    const name = text(body.name, "Name", 80);
    const email = text(body.email, "Email", 254).toLowerCase();
    const password = text(body.password, "Password", 128);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return sendError(res, 400, "Enter a valid email address.");
    }
    if (password.length < 8) return sendError(res, 400, "Password must be at least 8 characters.");
    if (!["donor", "ngo"].includes(body.role)) return sendError(res, 400, "Choose a donor or NGO account.");

    try {
      const result = db.prepare("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)")
        .run(name, email, securePassword(password), body.role);
      const newUser = { id: Number(result.lastInsertRowid), name, email, role: body.role };
      issueSession(res, newUser.id);
      return sendJson(res, 201, { user: publicUser(newUser) });
    } catch (error) {
      if (String(error.message).includes("UNIQUE constraint failed: users.email")) {
        return sendError(res, 409, "An account with that email already exists. Sign in instead.");
      }
      throw error;
    }
  }

  if (pathname === "/api/auth/login" && req.method === "POST") {
    const email = text(req.body.email, "Email", 254).toLowerCase();
    const password = text(req.body.password, "Password", 128);
    const row = db.prepare("SELECT id, name, email, password_hash, role FROM users WHERE email = ?").get(email);
    if (!row || !verifyPassword(password, row.password_hash)) {
      return sendError(res, 401, "Email or password is incorrect.");
    }
    issueSession(res, row.id);
    return sendJson(res, 200, { user: publicUser(row) });
  }

  if (pathname === "/api/auth/logout" && req.method === "POST") {
    const token = getSessionToken(req);
    if (token) {
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    }
    clearSession(res);
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === "/api/me" && req.method === "GET") {
    return sendJson(res, 200, { user: user ? publicUser(user) : null });
  }
  return null;
}

function handleDonationRoute(req, res, pathname, user) {
  if (pathname === "/api/cities" && req.method === "GET") {
    return sendJson(res, 200, { cities: INDIAN_CITIES });
  }

  if (pathname === "/api/donations" && req.method === "GET") {
    const rows = db.prepare(`${DONATION_SELECT} ORDER BY CASE d.status WHEN 'available' THEN 0 WHEN 'reserved' THEN 1 ELSE 2 END, d.created_at DESC`).all();
    return sendJson(res, 200, { donations: rows.map((row) => formatDonation(row, user)) });
  }

  if (pathname === "/api/donations" && req.method === "POST") {
    requireRole(user, "donor");
    const body = req.body;
    const title = text(body.title, "Food name", 70);
    const category = text(body.category, "Food type", 20);
    if (!CATEGORIES.has(category)) throw Object.assign(new Error("Choose a supported food type."), { status: 400 });
    const quantity = text(body.quantity, "Quantity", 40);
    const location = text(body.location, "Pickup location", 100);
    const cityName = text(body.city, "City", 60);
    const city = cityByName.get(cityName);
    if (!city) throw Object.assign(new Error("Choose a supported city in India."), { status: 400 });
    const description = text(body.description ?? "", "Description", 220, false);
    const pickup = formatPickup(body.pickup);
    const id = crypto.randomUUID();
    db.prepare(`
      INSERT INTO donations
        (id, owner_id, donor_name, donor_type, donor_email, title, category, quantity, location, city, latitude, longitude, pickup, description, image)
      VALUES (?, ?, ?, 'Community donor', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, user.id, user.name, user.email, title, category, quantity, location, city.name, city.latitude, city.longitude, pickup,
      description || "Fresh surplus food, ready to be shared.",
      "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=900&q=80");
    const row = db.prepare(`${DONATION_SELECT} WHERE d.id = ?`).get(id);
    return sendJson(res, 201, { donation: formatDonation(row, user) });
  }

  const claimMatch = pathname.match(/^\/api\/donations\/([a-zA-Z0-9-]+)\/claim$/);
  if (claimMatch && req.method === "POST") {
    requireRole(user, "ngo");
    db.exec("BEGIN IMMEDIATE");
    try {
      const donation = db.prepare(`${DONATION_SELECT} WHERE d.id = ?`).get(claimMatch[1]);
      if (!donation) {
        db.exec("ROLLBACK");
        return sendError(res, 404, "Donation not found.");
      }
      if (donation.status !== "available") {
        db.exec("ROLLBACK");
        return sendError(res, 409, "This food has already been reserved or picked up.");
      }
      db.prepare("UPDATE donations SET status = 'reserved', reserved_by = ? WHERE id = ? AND status = 'available'")
        .run(user.id, claimMatch[1]);
      db.exec("COMMIT");
      const updated = db.prepare(`${DONATION_SELECT} WHERE d.id = ?`).get(claimMatch[1]);
      return sendJson(res, 200, {
        donation: formatDonation(updated, user),
        contact: { name: updated.donor_name, email: updated.donor_email }
      });
    } catch (error) {
      try { db.exec("ROLLBACK"); } catch {}
      throw error;
    }
  }

  const completeMatch = pathname.match(/^\/api\/donations\/([a-zA-Z0-9-]+)\/complete$/);
  if (completeMatch && req.method === "POST") {
    requireRole(user, "donor");
    const result = db.prepare(`
      UPDATE donations SET status = 'picked_up'
      WHERE id = ? AND owner_id = ? AND status = 'reserved'
    `).run(completeMatch[1], user.id);
    if (Number(result.changes) !== 1) {
      return sendError(res, 409, "Only the donor can confirm pickup after an NGO reserves this listing.");
    }
    const row = db.prepare(`${DONATION_SELECT} WHERE d.id = ?`).get(completeMatch[1]);
    return sendJson(res, 200, { donation: formatDonation(row, user) });
  }

  const saveMatch = pathname.match(/^\/api\/saved\/([a-zA-Z0-9-]+)$/);
  if (saveMatch && (req.method === "POST" || req.method === "DELETE")) {
    requireUser(user);
    const donation = db.prepare("SELECT id FROM donations WHERE id = ?").get(saveMatch[1]);
    if (!donation) return sendError(res, 404, "Donation not found.");
    if (req.method === "POST") {
      db.prepare("INSERT OR IGNORE INTO saved_donations (user_id, donation_id) VALUES (?, ?)")
        .run(user.id, saveMatch[1]);
    } else {
      db.prepare("DELETE FROM saved_donations WHERE user_id = ? AND donation_id = ?")
        .run(user.id, saveMatch[1]);
    }
    return sendJson(res, 200, { saved: req.method === "POST" });
  }

  if (pathname === "/api/saved" && req.method === "GET") {
    requireUser(user);
    const rows = db.prepare("SELECT donation_id FROM saved_donations WHERE user_id = ?").all(user.id);
    return sendJson(res, 200, { ids: rows.map((row) => row.donation_id) });
  }

  if (pathname === "/api/stats" && req.method === "GET") {
    const stats = db.prepare(`
      SELECT
        (SELECT COUNT(*) FROM donations WHERE status = 'available') AS available,
        (SELECT COUNT(*) FROM users) AS members,
        (SELECT COUNT(*) FROM donations WHERE status = 'picked_up') AS pickups
    `).get();
    return sendJson(res, 200, { stats });
  }
  return null;
}

async function handleRequest(req, res) {
  setSecurityHeaders(res);
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  } catch {
    return sendError(res, 400, "Invalid request URL.");
  }
  const pathname = url.pathname;
  const isApi = pathname.startsWith("/api/");

  if (pathname === "/healthz" && req.method === "GET") {
    db.prepare("SELECT 1").get();
    return sendJson(res, 200, { status: "ok" });
  }

  if (isApi && req.method !== "GET" && req.method !== "HEAD") {
    if (!originIsTrusted(req)) return sendError(res, 403, "Cross-origin requests are not allowed.");
    try {
      req.body = await readJson(req);
    } catch (error) {
      return sendError(res, error.status || 400, error.message);
    }
  }

  if (isApi) {
    const user = getCurrentUser(req);
    try {
      const authResult = handleAuth(req, res, pathname, user);
      if (authResult !== null) return authResult;
      const result = handleDonationRoute(req, res, pathname, user);
      if (result !== null) return result;
      return sendError(res, 404, "API route not found.");
    } catch (error) {
      if (error.status) return sendError(res, error.status, error.message);
      console.error("API request failed:", error);
      return sendError(res, 500, "The server could not complete this request.");
    }
  }

  if (serveStatic(req, res, pathname)) return;
  return sendError(res, 404, "Page not found.");
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((error) => {
    console.error("Request failed:", error);
    if (!res.headersSent) sendError(res, 500, "The server could not complete this request.");
    else res.destroy(error);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Common Table is running at http://${HOST}:${PORT}`);
  console.log(`SQLite database: ${DB_PATH}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
