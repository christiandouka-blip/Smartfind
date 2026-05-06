"use strict";

/**
 * Smartfind — Electron main process (Phase 1).
 * Provides three sandboxed IPC handlers:
 *   smartfind:select-folder
 *   smartfind:read-files
 *   smartfind:open-file
 *
 * The renderer feature-detects window.smartfindAPI; if Electron isn't
 * running, the existing demo (mock data) continues to work.
 */

const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");

const SUPPORTED_EXTENSIONS = new Set([".pdf", ".docx", ".doc", ".txt"]);
const MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB safety cap (Phase 1)
const MAX_FILES_PER_SCAN = 500;

/* Phase 2 — invoice intelligence */
const EXTRACT_SUPPORTED = new Set([".pdf", ".docx"]);
const EXTRACT_TIMEOUT_MS = 8000;
const EXTRACT_TEXT_STORE_CAP = 8000; // chars persisted per file
const EXTRACT_CACHE_VERSION = "v2";
const EXTRACT_CACHE_MAX_ENTRIES = 512;
const EXTRACT_CACHE = new Map();

let pdfParseLib = null;
let mammothLib = null;
let extractCachePath = null;
let extractCacheSaveTimer = null;
let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 880,
    backgroundColor: "#0a0a0a",
    title: "Smartfind",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.loadFile("index.html");

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("smartfind:select-folder", async () => {
  try {
    const focused = BrowserWindow.getFocusedWindow() || mainWindow;
    const opts = {
      properties: ["openDirectory"],
      title: "Connect a folder for Smartfind",
    };
    const result = focused
      ? await dialog.showOpenDialog(focused, opts)
      : await dialog.showOpenDialog(opts);
    if (result.canceled || !Array.isArray(result.filePaths) || !result.filePaths.length) {
      return { ok: true, canceled: true, path: null };
    }
    return { ok: true, canceled: false, path: result.filePaths[0] };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

ipcMain.handle("smartfind:read-files", async (_event, folderPath) => {
  try {
    if (typeof folderPath !== "string" || !folderPath) {
      return { ok: false, error: "invalid folder path" };
    }
    let entries;
    try {
      entries = await fs.readdir(folderPath, { withFileTypes: true });
    } catch (err) {
      return {
        ok: false,
        error: String(err && err.message ? err.message : err),
        folder: folderPath,
      };
    }

    const results = [];
    for (const entry of entries) {
      if (results.length >= MAX_FILES_PER_SCAN) break;
      const name = entry && entry.name ? String(entry.name) : "";
      if (!name) continue;
      if (name.startsWith(".")) continue; // hidden / system
      if (!entry.isFile()) continue; // skip folders + symlinks for Phase 1
      const ext = path.extname(name).toLowerCase();
      if (!SUPPORTED_EXTENSIONS.has(ext)) continue;
      const realPath = path.join(folderPath, name);
      let stat;
      try {
        stat = await fs.stat(realPath);
      } catch {
        continue;
      }
      if (!stat.isFile()) continue;
      if (stat.size > MAX_FILE_BYTES) continue;
      results.push({
        file_name: name,
        real_path: realPath,
        folder_path: folderPath,
        extension: ext.replace(/^\./, ""),
        file_type: ext.replace(/^\./, "").toUpperCase(),
        modified_date: stat.mtime ? stat.mtime.toISOString() : null,
        created_date: stat.birthtime ? stat.birthtime.toISOString() : null,
        file_size: typeof stat.size === "number" ? stat.size : null,
      });
    }
    return { ok: true, files: results, folder: folderPath };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

ipcMain.handle("smartfind:open-file", async (_event, filePath) => {
  try {
    if (typeof filePath !== "string" || !filePath) {
      return { ok: false, error: "invalid file path" };
    }
    const result = await shell.openPath(filePath);
    if (result) {
      return { ok: false, error: result };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
});

/* =========================================================================
 * Phase 2 — Invoice extraction (PDF + DOCX), cached and async
 * ========================================================================= */

function getExtractCachePath() {
  if (extractCachePath) return extractCachePath;
  try {
    const dir = app.getPath("userData");
    extractCachePath = path.join(
      dir,
      `smartfind-extract-cache-${EXTRACT_CACHE_VERSION}.json`,
    );
    return extractCachePath;
  } catch {
    return null;
  }
}

async function loadExtractCacheFromDisk() {
  const p = getExtractCachePath();
  if (!p) return;
  try {
    const buf = await fs.readFile(p, "utf8");
    const parsed = JSON.parse(buf);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const entries = Object.entries(parsed).slice(-EXTRACT_CACHE_MAX_ENTRIES);
      for (const [k, v] of entries) {
        if (k && v && typeof v === "object") EXTRACT_CACHE.set(k, v);
      }
    }
  } catch {
    /* missing or unreadable — start with empty cache */
  }
}

function scheduleExtractCacheSave() {
  if (extractCacheSaveTimer) return;
  extractCacheSaveTimer = setTimeout(async () => {
    extractCacheSaveTimer = null;
    const p = getExtractCachePath();
    if (!p) return;
    try {
      const all = [...EXTRACT_CACHE.entries()];
      const trimmed = all.slice(-EXTRACT_CACHE_MAX_ENTRIES);
      const obj = Object.fromEntries(trimmed);
      await fs.writeFile(p, JSON.stringify(obj), "utf8");
    } catch {
      /* ignore quota / permission */
    }
  }, 1500);
}

app.whenReady().then(() => {
  loadExtractCacheFromDisk().catch(() => {
    /* ignore */
  });
});

async function extractPdfText(buf) {
  if (!pdfParseLib) pdfParseLib = require("pdf-parse");
  const result = await pdfParseLib(buf);
  return typeof result.text === "string" ? result.text : "";
}

async function extractDocxText(buf) {
  if (!mammothLib) mammothLib = require("mammoth");
  const result = await mammothLib.extractRawText({ buffer: buf });
  return typeof result.value === "string" ? result.value : "";
}

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(label || "timeout")), ms),
    ),
  ]);
}

function safeTrim(s, max) {
  if (typeof s !== "string") return "";
  if (max && s.length > max) return s.slice(0, max);
  return s;
}

function findInvoiceNumber(text) {
  const patterns = [
    /invoice\s*(?:#|no\.?|num(?:ber)?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-_\/]{2,})/i,
    /\binv\s*(?:#|no\.?|num(?:ber)?)\s*[:\-]?\s*([A-Z0-9][A-Z0-9\-_\/]{2,})/i,
    /(?:^|\n)\s*(?:invoice|inv)\s*[\-:#]+\s*([A-Z0-9][A-Z0-9\-_\/]{2,})/im,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const v = m[1].trim();
      if (!/^date$|^number$|^no$/i.test(v)) return v;
    }
  }
  return null;
}

const DATE_FRAGMENT =
  "(?:\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}\\/\\d{1,2}\\/\\d{2,4}|\\d{1,2}\\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?\\s+\\d{2,4}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?\\s+\\d{1,2}(?:,)?\\s*\\d{2,4})";

function findDateNear(text, labelRe) {
  const re = new RegExp(`${labelRe.source}\\s*[:\\-]?\\s*(${DATE_FRAGMENT})`, "i");
  const m = text.match(re);
  return m ? m[1].trim() : null;
}

function findInvoiceDate(text) {
  return (
    findDateNear(text, /invoice\s+date/i) ||
    findDateNear(text, /date\s+issued/i) ||
    findDateNear(text, /issue\s+date/i) ||
    findDateNear(text, /(?:^|[\n\r])\s*date/i) ||
    null
  );
}

function findDueDate(text) {
  return (
    findDateNear(text, /due\s+date/i) ||
    findDateNear(text, /payment\s+due/i) ||
    findDateNear(text, /\bdue\b/i) ||
    null
  );
}

function looksLikeNoise(value) {
  if (!value) return true;
  const v = String(value).trim();
  if (v.length < 2 || v.length > 80) return true;
  if (/^(total|invoice|amount|date|due|payment|balance|paid|tax|subtotal)$/i.test(v))
    return true;
  return false;
}

function findClient(text) {
  const patterns = [
    /(?:bill\s*to|billed\s*to|bill\-to|client|customer)\s*[:\-]?\s*\n?\s*([A-Z][A-Za-z][^\n\r]{1,80})/i,
    /(?:^|\n)\s*to\s*[:\-]\s*([A-Z][A-Za-z][^\n\r]{1,80})/im,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const v = m[1].trim().replace(/[\s,;.]+$/, "");
      if (!looksLikeNoise(v)) return v;
    }
  }
  return null;
}

function findVendor(text) {
  const patterns = [
    /(?:from|vendor|company|sold\s*by|payable\s*to)\s*[:\-]?\s*\n?\s*([A-Z][A-Za-z][^\n\r]{1,80})/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const v = m[1].trim().replace(/[\s,;.]+$/, "");
      if (!looksLikeNoise(v)) return v;
    }
  }
  return null;
}

function normalizeAmount(raw) {
  if (!raw) return null;
  let v = String(raw).trim();
  if (!/[\d]/.test(v)) return null;
  if (!v.startsWith("$") && !/[€£¥]/.test(v)) v = `$${v}`;
  return v;
}

function findTotalAmount(text) {
  const labelPatterns = [
    /(?:total\s+due|amount\s+due|balance\s+due|grand\s+total|total\s+payable)\s*[:\-]?\s*\$?\s*([\d][\d,]*(?:\.\d{1,2})?)/i,
    /\btotal\s*[:\-]?\s*\$?\s*([\d][\d,]*\.\d{2})/i,
    /(?:^|\n)\s*total\s*[:\-]?\s*\$?\s*([\d][\d,]*(?:\.\d{1,2})?)/im,
  ];
  for (const re of labelPatterns) {
    const m = text.match(re);
    if (m && m[1]) return normalizeAmount(m[1]);
  }
  return null;
}

function findSubtotal(text) {
  const m = text.match(/\bsubtotal\s*[:\-]?\s*\$?\s*([\d][\d,]*(?:\.\d{1,2})?)/i);
  return m ? normalizeAmount(m[1]) : null;
}

function findTax(text) {
  const m = text.match(
    /\b(?:tax|vat|gst|hst|sales\s+tax)\s*[:\-]?\s*\$?\s*([\d][\d,]*(?:\.\d{1,2})?)/i,
  );
  return m ? normalizeAmount(m[1]) : null;
}

// Evidence-based signature detection.
// A bare label ("Signature:", "Authorized signature") is NOT enough — those appear
// in every blank invoice template. We require an actual signer name to follow a
// connector phrase. When in doubt we return false (prefer "missing" over a false
// positive, per Smartfind trust rules).
function detectSignature(text) {
  if (!text || typeof text !== "string") return false;
  // <Name> = at least one capitalized word, optionally followed by 1-3 more
  // capitalized words. Allows initials like "Alex T. Smith".
  const namePattern = "[A-Z][a-zA-Z'`\\-]{1,}(?:\\s+(?:[A-Z]\\.|[A-Z][a-zA-Z'`\\-]{1,})){0,3}";

  // 1) "Signed by: Alex Smith" / "Approved by Jordan Lee" / "Authorized by - Sam Doe"
  const byRe = new RegExp(
    `\\b(?:signed|approved|authorized|executed)\\s+by\\b\\s*[:\\-\\u2013\\u2014]?\\s*(${namePattern})`,
    "im",
  );

  // 2) "/s/ Alex Smith" — common e-signature marker (must have a name following)
  const slashSRe = new RegExp(`/s/\\s+(${namePattern})`, "im");

  // 3) "Signature: Alex Smith" — only counts when a real-looking name follows
  //    on the same line. Avoids matching "Signature:" alone or "Signature: ____".
  const signatureColonRe = new RegExp(
    `\\bsignature\\s*[:\\-\\u2013\\u2014]\\s*(${namePattern})`,
    "im",
  );

  for (const re of [byRe, slashSRe, signatureColonRe]) {
    const m = text.match(re);
    if (!m) continue;
    const candidate = (m[1] || "").trim();
    if (!candidate) continue;
    // Reject obvious non-names that the regex might catch.
    if (/^(Date|Name|Signature|Title|Page|Total|Amount|Invoice|Number)\b/i.test(candidate)) {
      continue;
    }
    return true;
  }
  return false;
}

function detectLineItems(text) {
  const dollarMatches = text.match(/\$\s*[\d,]+\.\d{2}/g) || [];
  if (dollarMatches.length >= 2) return true;
  if (/\b(qty|quantity|description)\b[\s\S]{0,40}\b(price|rate|amount|unit)\b/i.test(text))
    return true;
  return false;
}

function extractInvoiceFields(text) {
  if (!text || typeof text !== "string") {
    return {
      invoice_number: null,
      invoice_date: null,
      due_date: null,
      client: null,
      vendor: null,
      total_amount_detected: null,
      subtotal: null,
      tax: null,
      has_signature: false,
      has_line_items: false,
    };
  }
  return {
    invoice_number: findInvoiceNumber(text),
    invoice_date: findInvoiceDate(text),
    due_date: findDueDate(text),
    client: findClient(text),
    vendor: findVendor(text),
    total_amount_detected: findTotalAmount(text),
    subtotal: findSubtotal(text),
    tax: findTax(text),
    has_signature: detectSignature(text),
    has_line_items: detectLineItems(text),
  };
}

const REQUIRED_FIELDS_FOR_COMPLETENESS = [
  ["total_amount_detected", "Total amount"],
  ["invoice_number", "Invoice number"],
  ["invoice_date", "Invoice date"],
  ["client", "Client"],
  ["vendor", "Vendor"],
  ["due_date", "Due date"],
];

function buildInvoiceSignals(fields) {
  const f = fields || {};
  const present = REQUIRED_FIELDS_FOR_COMPLETENESS.filter(([k]) => f[k]).length;
  const total = REQUIRED_FIELDS_FOR_COMPLETENESS.length;
  const completeness = Math.round((present / total) * 100);
  const missing_elements = REQUIRED_FIELDS_FOR_COMPLETENESS
    .filter(([k]) => !f[k])
    .map(([, label]) => label);
  return {
    has_signature: Boolean(f.has_signature),
    total_amount_detected: f.total_amount_detected || null,
    completeness,
    missing_elements,
    has_total: !!f.total_amount_detected,
    has_client: !!f.client,
    has_invoice_number: !!f.invoice_number,
    has_date: !!f.invoice_date,
    has_due_date: !!f.due_date,
    has_vendor: !!f.vendor,
    has_line_items: !!f.has_line_items,
  };
}

ipcMain.handle("smartfind:extract-invoice", async (_event, payload) => {
  try {
    if (!payload || typeof payload !== "object") {
      return { ok: false, error: "invalid payload" };
    }
    const filePath = typeof payload.filePath === "string" ? payload.filePath : "";
    const modifiedDate = payload.modified_date || "";
    const fileSize = typeof payload.file_size === "number" ? payload.file_size : "";
    if (!filePath) return { ok: false, error: "invalid file path" };

    const fingerprint = `${filePath}::${modifiedDate}::${fileSize}`;
    const cached = EXTRACT_CACHE.get(fingerprint);
    if (cached) {
      return {
        ok: true,
        cached: true,
        fingerprint,
        text: cached.text || "",
        fields: cached.fields || {},
        signals: cached.signals || {},
      };
    }

    const ext = path.extname(filePath).toLowerCase();
    if (!EXTRACT_SUPPORTED.has(ext)) {
      return { ok: false, error: "unsupported extension", fingerprint };
    }

    let buf;
    try {
      buf = await fs.readFile(filePath);
    } catch (err) {
      return {
        ok: false,
        error: String(err && err.message ? err.message : err),
        fingerprint,
      };
    }
    if (!buf || buf.length === 0) {
      return { ok: false, error: "empty file", fingerprint };
    }
    if (buf.length > MAX_FILE_BYTES) {
      return { ok: false, error: "file too large", fingerprint };
    }

    let text = "";
    try {
      const extractor = ext === ".pdf" ? extractPdfText(buf) : extractDocxText(buf);
      text = await withTimeout(extractor, EXTRACT_TIMEOUT_MS, "extraction timeout");
    } catch (err) {
      return {
        ok: false,
        error: String(err && err.message ? err.message : err),
        partial: true,
        fingerprint,
      };
    }
    text = typeof text === "string" ? text : "";
    const fields = extractInvoiceFields(text);
    const signals = buildInvoiceSignals(fields);
    const storedText = safeTrim(text, EXTRACT_TEXT_STORE_CAP);

    const stored = { text: storedText, fields, signals };
    EXTRACT_CACHE.set(fingerprint, stored);
    if (EXTRACT_CACHE.size > EXTRACT_CACHE_MAX_ENTRIES + 64) {
      const overflow = EXTRACT_CACHE.size - EXTRACT_CACHE_MAX_ENTRIES;
      const it = EXTRACT_CACHE.keys();
      for (let i = 0; i < overflow; i += 1) {
        const k = it.next().value;
        if (k !== undefined) EXTRACT_CACHE.delete(k);
      }
    }
    scheduleExtractCacheSave();

    return {
      ok: true,
      cached: false,
      fingerprint,
      text: storedText,
      fields,
      signals,
    };
  } catch (err) {
    return {
      ok: false,
      error: String(err && err.message ? err.message : err),
    };
  }
});
