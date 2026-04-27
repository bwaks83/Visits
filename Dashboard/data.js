// ─────────────────────────────────────────────────────────────────────────────
// CONNECT TO YOUR GOOGLE SHEET
// ─────────────────────────────────────────────────────────────────────────────
// 1. Follow the setup instructions in apps-script/Code.gs to deploy a web app.
// 2. Paste your Web app URL between the quotes below.
// 3. Save and reload the dashboard.
//
// Leave it empty ("") to use the bundled sample data instead.
// ─────────────────────────────────────────────────────────────────────────────
const SHEET_API_URL = "https://script.google.com/macros/s/AKfycbzffxdkF4nnY1iDIa8BXG3_eQRN8VQeJqxrBOfHkGnwlTTdP1pv2ZCrPAsrD2yT2mo/exec";

// ─── Date parsing ───────────────────────────────────────────────────────────
// Sheet sends MM/DD/YYYY. Dashboard works in ISO YYYY-MM-DD internally.
function parseSheetDate(s) {
  if (!s) return null;
  const str = String(s).trim();
  // Already ISO?
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  // MM/DD/YYYY or M/D/YYYY
  const m = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) {
    const mm = m[1].padStart(2, "0");
    const dd = m[2].padStart(2, "0");
    return `${m[3]}-${mm}-${dd}`;
  }
  // Fallback: let Date try
  const d = new Date(str);
  if (!isNaN(d)) return d.toISOString().slice(0, 10);
  return null;
}

function normalizeRow(r) {
  const date = parseSheetDate(r.date);
  if (!date) return null;
  return {
    date,
    client: (r.client || "").trim(),
    store: (r.store || "").trim(),
    workDone: (r.workDone || "").trim(),
    ladder: /^y(es)?$/i.test(String(r.ladder).trim()) ? "Yes" : "No"
  };
}

async function fetchFromSheet(url) {
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  if (!Array.isArray(data.rows)) throw new Error("No 'rows' array in response");
  const rows = [];
  const skipped = [];
  for (const r of data.rows) {
    const n = normalizeRow(r);
    if (n && n.client) rows.push(n);
    else skipped.push(r);
  }
  return { rows, skipped, fetchedAt: data.fetchedAt };
}

// ─── Sample / fallback data ─────────────────────────────────────────────────
// Used when SHEET_API_URL is empty, so the dashboard is visible out of the box.
const CLIENTS = [
  "Acme Logistics", "Northwind Retail", "Vertex Foods", "Bluepeak Pharma",
  "Cascadia Apparel", "Ironwood Hardware", "Solis Energy", "Marigold Hotels",
  "Tidewater Marine", "Pinnacle Auto", "Fernhill Bakery", "Granite Outdoor"
];
const STORE_MAP = {
  "Acme Logistics": ["Warehouse A", "Warehouse B", "Warehouse C"],
  "Northwind Retail": ["Downtown", "Midtown", "Eastgate", "Westfield", "Riverside"],
  "Vertex Foods": ["Plant 1", "Plant 2"],
  "Bluepeak Pharma": [],
  "Cascadia Apparel": ["Flagship", "Outlet North", "Outlet South"],
  "Ironwood Hardware": ["Store #14", "Store #22", "Store #31", "Store #47"],
  "Solis Energy": [],
  "Marigold Hotels": ["Harbor", "Skyline", "Garden Court"],
  "Tidewater Marine": ["Pier 9"],
  "Pinnacle Auto": ["Dealership E", "Dealership W", "Service Center"],
  "Fernhill Bakery": ["Main St", "5th Ave"],
  "Granite Outdoor": ["Trailhead", "Summit Plaza"]
};
const WORK_TYPES = [
  "HVAC inspection", "Electrical repair", "Lighting replacement",
  "Plumbing fix", "Routine maintenance", "Emergency callout",
  "Equipment install", "Safety audit", "Network cabling",
  "Refrigeration service", "Door & lock repair", "Sign repair"
];
function mulberry32(seed) {
  return function() {
    let t = (seed += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function generateSampleVisits() {
  const rand = mulberry32(42);
  const visits = [];
  const today = new Date(2026, 3, 27);
  const startDate = new Date(2025, 0, 1);
  const dayMs = 86400000;
  const totalDays = Math.floor((today - startDate) / dayMs);
  const weights = CLIENTS.map(() => 1 + Math.floor(rand() * 5));
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  for (let d = 0; d <= totalDays; d++) {
    const date = new Date(startDate.getTime() + d * dayMs);
    const dow = date.getDay();
    const n = (dow === 0 || dow === 6)
      ? (rand() > 0.85 ? 1 : 0)
      : 1 + Math.floor(rand() * 4);
    for (let v = 0; v < n; v++) {
      let r = rand() * totalWeight;
      let ci = 0;
      for (let i = 0; i < weights.length; i++) {
        r -= weights[i];
        if (r <= 0) { ci = i; break; }
      }
      const client = CLIENTS[ci];
      const stores = STORE_MAP[client];
      visits.push({
        date: date.toISOString().slice(0, 10),
        client,
        store: stores.length ? stores[Math.floor(rand() * stores.length)] : "",
        workDone: WORK_TYPES[Math.floor(rand() * WORK_TYPES.length)],
        ladder: rand() > 0.6 ? "Yes" : "No"
      });
    }
  }
  return visits;
}

// ─── Loader ─────────────────────────────────────────────────────────────────
window.CLIENTS = CLIENTS;
window.SHEET_API_URL = SHEET_API_URL;

window.loadVisits = async function loadVisits() {
  if (!SHEET_API_URL) {
    return {
      source: "sample",
      rows: generateSampleVisits(),
      message: "Showing sample data — paste your Apps Script URL into data.js to connect your sheet."
    };
  }
  try {
    const { rows, skipped, fetchedAt } = await fetchFromSheet(SHEET_API_URL);
    return {
      source: "sheet",
      rows,
      skipped: skipped.length,
      fetchedAt,
      message: null
    };
  } catch (err) {
    return {
      source: "error",
      rows: generateSampleVisits(),
      error: String(err.message || err),
      message: `Couldn't load from your sheet: ${err.message || err}. Showing sample data instead.`
    };
  }
};
