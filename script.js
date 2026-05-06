/**
 * Smartfind — trust-first file retrieval demo (compare, confidence, multi-intent)
 */

const STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "for",
  "or",
  "of",
  "in",
  "to",
  "file",
  "files",
  "my",
  "show",
  "find",
]);

/** Note: "and" is not a stopword — removed so multi-intent splitting can use it */

const SUGGESTED_CHIPS = [
  { label: "Invoice johnson", query: "invoice johnson" },
  { label: "Latest invoice", query: "latest invoice" },
  { label: "Contract John", query: "contract john" },
  { label: "Contract & invoice", query: "contract & invoice" },
  { label: "Client presentation", query: "client presentation" },
  { label: "Screenshot today", query: "screenshot today" },
  { label: "Finance report", query: "finance report" },
  { label: "Final board pack", query: "final board pack" },
];

/**
 * Legacy demo rows (source for formal intel records).
 * @type {Array<Record<string, unknown>>}
 */
const MOCK_FILES_LEGACY = [
  {
    id: "demo-inv-final",
    name: "Invoice_Johnson_April_2026_Final.pdf",
    location:
      "Shared Drive / Finance / AP / Johnson Supply / 2026 / April / Final",
    type: "PDF",
    modified: "2026-04-07",
    tags: ["invoice", "johnson", "april", "2026", "accounts payable", "vendor"],
    isLikelyLatest: true,
    versionGroup: "grp-johnson-invoice-apr2026",
    versionKind: "final",
    hint: "Most recent invoice version · Recommended result · Supersedes draft version.",
    matchWhy:
      "Smartfind ranks this highest because it is the newest Johnson invoice, labeled Final, and lives on Shared Drive finance finals (not Desktop scratch).",
    mockDocumentType: "invoice",
    mockPreviewId: "pv-inv-johnson-final",
    confidenceScore: 94,
    signals: {
      has_signature: true,
      total_amount_detected: "$18,420.00",
      completeness: 100,
      missing_elements: [],
    },
  },
  {
    id: "demo-inv-draft",
    name: "Invoice_Johnson_April_2026_Draft.pdf",
    location: "Desktop / Finance / Scratch / Johnson Supply / April / Drafts",
    type: "PDF",
    modified: "2026-04-05",
    tags: ["invoice", "johnson", "april", "2026", "draft", "working"],
    isLikelyLatest: false,
    versionGroup: "grp-johnson-invoice-apr2026",
    versionKind: "draft",
    hint: "Earlier draft — do not pay from this copy. Open Final for approvals.",
    matchWhy:
      "Still relevant when you search “invoice”, but down-ranked: older modified date, Draft in the filename, and a Desktop working path.",
    mockDocumentType: "invoice",
    mockPreviewId: "pv-inv-johnson-draft",
    confidenceScore: 63,
    signals: {
      has_signature: false,
      total_amount_detected: null,
      completeness: 68,
      missing_elements: ["Signature", "Final total", "PO reference"],
    },
  },
  {
    id: "demo-contract-final",
    name: "Contract_John_Consulting_Final.docx",
    location: "Documents / Legal / John Consulting / Executed / Final",
    type: "DOCX",
    modified: "2026-04-04",
    tags: ["contract", "john", "consulting", "msa", "executed", "final"],
    isLikelyLatest: true,
    versionGroup: "grp-john-contract",
    versionKind: "final",
    hint: "Likely final contract · Recommended result — use for signatures and filings.",
    matchWhy:
      "Filename + Documents/Executed path signal the post-negotiation artifact — stronger trust than Downloads working copies.",
    mockDocumentType: "contract",
    mockPreviewId: "pv-con-john-final",
    confidenceScore: 93,
    signals: {
      has_signature: true,
      total_amount_detected: "$42,000.00 / quarter",
      completeness: 100,
      missing_elements: [],
    },
  },
  {
    id: "demo-contract-v2",
    name: "Contract_John_Consulting_v2.docx",
    location: "Downloads / Legal / John Consulting / Working notes / Negotiation",
    type: "DOCX",
    modified: "2026-03-30",
    tags: ["contract", "john", "consulting", "v2", "redlines", "negotiation"],
    isLikelyLatest: false,
    versionGroup: "grp-john-contract",
    versionKind: "working",
    hint: "Negotiation copy — compare against Final before you rely on language.",
    matchWhy:
      "Matches “contract” and “john”, but v2 + Downloads implies pre-signature churn — lower confidence than Executed/Final.",
    mockDocumentType: "contract",
    mockPreviewId: "pv-con-john-v2",
    confidenceScore: 66,
    signals: {
      has_signature: false,
      total_amount_detected: "$42,000.00 / quarter",
      completeness: 74,
      missing_elements: ["Counter-signature", "Effective date", "Exhibit B"],
    },
  },
  {
    id: "demo-deck",
    name: "Client_Presentation_Q2_Final.pptx",
    location: "Shared Drive / Client Success / Meridian / Q2 / Deliverables / Approved",
    type: "PPTX",
    modified: "2026-04-06",
    tags: ["presentation", "client", "q2", "deck", "pitch", "approved"],
    isLikelyLatest: true,
    versionKind: "final",
    hint: "Recommended result — client-ready Q2 storyline (approved Apr 6).",
    matchWhy:
      "Combines client + presentation intent with an Approved path on Shared Drive — the version you want in-room.",
    mockDocumentType: "presentation",
    mockPreviewId: "pv-deck-q2-final",
    confidenceScore: 91,
    signals: {
      has_signature: false,
      total_amount_detected: null,
      completeness: 96,
      missing_elements: ["Appendix slide"],
    },
  },
  {
    id: "demo-finance",
    name: "Finance_Close_Report_March.xlsx",
    location: "Documents / Finance / Month-end / 2026 / March / Close binder",
    type: "XLSX",
    modified: "2026-04-02",
    tags: ["finance", "close", "report", "march", "reconciliation", "month end"],
    isLikelyLatest: true,
    versionKind: "final",
    hint: "Finance close artifact — ties to March books and reconciliations.",
    matchWhy:
      "Matches finance/report language and sits in a Documents close binder with a stable month-end anchor.",
    mockDocumentType: "finance",
    mockPreviewId: "pv-fin-close-mar",
    confidenceScore: 89,
    signals: {
      has_signature: false,
      total_amount_detected: "$2,184,902.14",
      completeness: 98,
      missing_elements: ["Auditor initial"],
    },
  },
  {
    id: "demo-board-final",
    name: "Board_Pack_April_2026_Final.pdf",
    location: "Shared Drive / Executive / Board / 2026 / April / Final distribution",
    type: "PDF",
    modified: "2026-04-06",
    tags: ["board", "pack", "april", "2026", "executive", "final", "governance"],
    isLikelyLatest: true,
    versionGroup: "grp-board-apr2026",
    versionKind: "final",
    hint: "Final board pack for April — recommended for directors and observers.",
    matchWhy:
      "Final in both name and folder, with a distribution path meant for the board — favored when you add “final”.",
    mockDocumentType: "board_pack",
    mockPreviewId: "pv-board-apr-final",
    confidenceScore: 92,
    signals: {
      has_signature: true,
      total_amount_detected: null,
      completeness: 100,
      missing_elements: [],
    },
  },
  {
    id: "demo-board-working",
    name: "Board_Pack_April_2026_Working.pdf",
    location: "Archive / Executive / Board / 2026 / April / Working / Prep",
    type: "PDF",
    modified: "2026-04-03",
    tags: ["board", "pack", "april", "2026", "working", "internal"],
    isLikelyLatest: false,
    versionGroup: "grp-board-apr2026",
    versionKind: "working",
    hint: "Working papers — not the circulated Final pack; use for prep only.",
    matchWhy:
      "Useful when exploring “board pack”, but Archive + Working signals prep—not director distribution.",
    mockDocumentType: "board_pack",
    mockPreviewId: "pv-board-apr-working",
    confidenceScore: 64,
    signals: {
      has_signature: false,
      total_amount_detected: null,
      completeness: 72,
      missing_elements: ["Chair approval", "Q2 risk appendix", "Committee sign-off"],
    },
  },
  {
    id: "demo-screenshot",
    name: "Screenshot_2026-04-07.png",
    location: "Screenshots / Captures / Support tickets / This week",
    type: "PNG",
    modified: "2026-04-07",
    tags: ["screenshot", "capture", "png", "support", "evidence"],
    isLikelyLatest: true,
    versionKind: "final",
    hint: "Updated today — capture tied to an active support thread.",
    matchWhy:
      "When you add “today”, Smartfind narrows to files modified today so evidence timing is unambiguous.",
    syncModifiedToToday: true,
    mockDocumentType: "screenshot",
    mockPreviewId: "pv-screenshot-today",
    confidenceScore: 82,
    signals: {
      has_signature: false,
      total_amount_detected: null,
      completeness: 95,
      missing_elements: ["Ticket reference"],
    },
  },
];

const SEARCH_HISTORY_KEY = "smartfind_search_history_v1";
const SEARCH_HISTORY_MAX = 5;

function loadSearchHistory() {
  try {
    const raw = localStorage.getItem(SEARCH_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((e) => e && typeof e.query === "string" && typeof e.ts === "number")
      .map((e) => ({
        query: e.query,
        ts: e.ts,
        resultCount: typeof e.resultCount === "number" ? e.resultCount : 0,
        selectedFileId: e.selectedFileId ?? null,
      }));
  } catch {
    return [];
  }
}

function saveSearchHistory(entries) {
  try {
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(entries));
  } catch (_) {
    /* ignore quota / private mode */
  }
}

/** Records a completed search (query, result count, optional selection). Does not touch UI confidence. */
function appendSearchHistoryEntry(query, resultCount, selectedFileId) {
  const q = (query || "").trim();
  if (!q) return;
  const prev = loadSearchHistory();
  const entry = {
    query: q,
    ts: Date.now(),
    resultCount: typeof resultCount === "number" ? resultCount : 0,
    selectedFileId: selectedFileId || null,
  };
  const lower = q.toLowerCase();
  const deduped = prev.filter((e) => String(e.query).trim().toLowerCase() !== lower);
  deduped.unshift(entry);
  saveSearchHistory(deduped.slice(0, SEARCH_HISTORY_MAX));
}

function isSearchHistoryPopoverOpen() {
  const pop = document.getElementById("searchHistoryPopover");
  return Boolean(pop && !pop.hidden);
}

function closeSearchHistoryPopover() {
  const pop = document.getElementById("searchHistoryPopover");
  const toggle = document.getElementById("searchHistoryToggle");
  if (pop) {
    pop.hidden = true;
    pop.innerHTML = "";
  }
  if (toggle) toggle.setAttribute("aria-expanded", "false");
}

function renderSearchHistoryPopoverContent() {
  const root = document.getElementById("searchHistoryPopover");
  if (!root) return;
  const items = loadSearchHistory();
  root.innerHTML = "";
  if (!items.length) {
    const p = document.createElement("p");
    p.className = "search-history-empty";
    p.textContent = "No recent searches yet.";
    root.appendChild(p);
    return;
  }
  items.forEach((entry) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "search-history-item";
    const qEl = document.createElement("div");
    qEl.className = "search-history-item-query";
    qEl.textContent = entry.query;
    const meta = document.createElement("div");
    meta.className = "search-history-item-meta";
    const when = new Date(entry.ts).toLocaleString(undefined, {
      dateStyle: "short",
      timeStyle: "short",
    });
    meta.textContent = `${when} · ${entry.resultCount} result${entry.resultCount === 1 ? "" : "s"}`;
    btn.append(qEl, meta);
    btn.addEventListener("click", () => {
      const input = document.getElementById("searchInput");
      if (input) input.value = entry.query;
      closeSearchHistoryPopover();
      runSearch();
    });
    root.appendChild(btn);
  });
}

function openSearchHistoryPopover() {
  const pop = document.getElementById("searchHistoryPopover");
  const toggle = document.getElementById("searchHistoryToggle");
  if (!pop || !toggle) return;
  renderSearchHistoryPopoverContent();
  pop.hidden = false;
  toggle.setAttribute("aria-expanded", "true");
}

function initSearchHistoryPopover() {
  const toggle = document.getElementById("searchHistoryToggle");
  const pop = document.getElementById("searchHistoryPopover");
  if (!toggle || !pop) return;

  toggle.addEventListener("click", (e) => {
    e.stopPropagation();
    if (isSearchHistoryPopoverOpen()) closeSearchHistoryPopover();
    else openSearchHistoryPopover();
  });

  document.addEventListener(
    "click",
    (e) => {
      if (!isSearchHistoryPopoverOpen()) return;
      const t = e.target;
      if (toggle.contains(t) || pop.contains(t)) return;
      closeSearchHistoryPopover();
    },
    true,
  );

  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || !isSearchHistoryPopoverOpen()) return;
      e.stopPropagation();
      closeSearchHistoryPopover();
      toggle.focus();
    },
    true,
  );
}

/**
 * Formal file intelligence row (metadata). UI + ranking still use workspaceFileFromRecord().
 * confidence_score is reserved metadata only — computeConfidence() drives visible confidence.
 */
function inferDemoCategory(tags) {
  const t = new Set((tags || []).map((x) => String(x).toLowerCase()));
  if (t.has("invoice")) return "invoice";
  if (t.has("contract")) return "contract";
  if (t.has("board") || t.has("pack")) return "board_pack";
  if (t.has("finance") || t.has("close")) return "finance";
  if (t.has("presentation") || t.has("client") || t.has("deck")) return "presentation";
  if (t.has("screenshot")) return "screenshot";
  return "general";
}

function inferDemoOwner(location) {
  const l = (location || "").toLowerCase();
  if (l.includes("johnson")) return "Johnson Supply";
  if (l.includes("john consulting") || l.includes("/ legal /")) return "John Consulting";
  if (l.includes("meridian")) return "Meridian";
  if (l.includes("board")) return "Executive Office";
  if (l.includes("support")) return "Support";
  return "Workspace";
}

function legacyRowToIntelRecord(legacy) {
  const tags = legacy.tags || [];
  const clusterKey = legacy.versionGroup || null;
  const keywords = [...tags];
  const category = inferDemoCategory(tags);
  return {
    id: legacy.id,
    file_name: legacy.name,
    category,
    version: legacy.versionKind || "unknown",
    status: legacy.isLikelyLatest ? "primary" : "secondary",
    modified_date: legacy.modified,
    confidence_score:
      typeof legacy.confidenceScore === "number" ? legacy.confidenceScore : null,
    owner: inferDemoOwner(legacy.location),
    location: legacy.location,
    keywords,
    relationship_group: clusterKey || legacy.id,
    parent_document_id: clusterKey || legacy.id,
    cluster_key: clusterKey,
    media_type: legacy.type,
    version_kind: legacy.versionKind,
    hint: legacy.hint,
    match_why: legacy.matchWhy,
    is_primary: Boolean(legacy.isLikelyLatest),
    sync_modified_to_today: Boolean(legacy.syncModifiedToToday),
    mock_document_type: legacy.mockDocumentType || category,
    mock_preview_id: legacy.mockPreviewId || `pv-${legacy.id}`,
    signals: legacy.signals
      ? {
          has_signature: Boolean(legacy.signals.has_signature),
          total_amount_detected: legacy.signals.total_amount_detected ?? null,
          completeness:
            typeof legacy.signals.completeness === "number"
              ? legacy.signals.completeness
              : 0,
          missing_elements: Array.isArray(legacy.signals.missing_elements)
            ? [...legacy.signals.missing_elements]
            : [],
        }
      : {
          has_signature: false,
          total_amount_detected: null,
          completeness: 0,
          missing_elements: [],
        },
  };
}

const MOCK_FILE_RECORDS = MOCK_FILES_LEGACY.map(legacyRowToIntelRecord);

function workspaceFileFromRecord(rec) {
  const f = {
    id: rec.id,
    source: "mock",
    name: rec.file_name,
    location: rec.location,
    type: rec.media_type,
    modified: rec.modified_date,
    tags: [...rec.keywords],
    isLikelyLatest: rec.is_primary,
    versionGroup: rec.cluster_key || undefined,
    versionKind: rec.version_kind,
    hint: rec.hint,
    matchWhy: rec.match_why,
    category: rec.category,
    owner: rec.owner,
    relationshipGroup: rec.relationship_group,
    mockDocumentType: rec.mock_document_type,
    mockPreviewId: rec.mock_preview_id,
    signals: rec.signals
      ? {
          has_signature: rec.signals.has_signature,
          total_amount_detected: rec.signals.total_amount_detected,
          completeness: rec.signals.completeness,
          missing_elements: [...rec.signals.missing_elements],
        }
      : null,
    confidenceHint: rec.confidence_score,
    real_path: null,
    extension: null,
    file_size: null,
  };
  return f;
}

const uiState = { selectedId: null };
let paintContext = null;

function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getMockWorkspaceFiles() {
  const t = todayISO();
  return MOCK_FILE_RECORDS.map((rec) => {
    const base = workspaceFileFromRecord(rec);
    if (!rec.sync_modified_to_today) return { ...base };
    return { ...base, modified: t };
  });
}

/* =========================================================================
 * Phase 1 — Real file pipeline (Electron-backed; mock fallback when absent)
 * ========================================================================= */

const CONNECTED_FOLDERS_KEY = "smartfind_connected_folders_v1";

let REAL_FILE_RECORDS = [];

function hasSmartfindAPI() {
  return typeof window !== "undefined" && !!window.smartfindAPI;
}

function loadConnectedFolders() {
  try {
    const raw = localStorage.getItem(CONNECTED_FOLDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((p) => typeof p === "string" && p.length > 0);
  } catch {
    return [];
  }
}

function saveConnectedFolders(list) {
  try {
    localStorage.setItem(CONNECTED_FOLDERS_KEY, JSON.stringify(list));
  } catch (_) {
    /* ignore quota / private mode */
  }
}

function appendConnectedFolder(folderPath) {
  if (!folderPath) return loadConnectedFolders();
  const prev = loadConnectedFolders().filter((p) => p !== folderPath);
  prev.unshift(folderPath);
  const capped = prev.slice(0, 4);
  saveConnectedFolders(capped);
  return capped;
}

function removeConnectedFolder(folderPath) {
  const next = loadConnectedFolders().filter((p) => p !== folderPath);
  saveConnectedFolders(next);
  return next;
}

/** Stable, short hash of a string (FNV-1a 32-bit, base36). */
function shortHash(str) {
  let h = 0x811c9dc5;
  const s = String(str || "");
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h.toString(36);
}

const VERSION_NOISE_TOKENS = new Set([
  "final",
  "draft",
  "copy",
  "v1",
  "v2",
  "v3",
  "v4",
  "v5",
  "updated",
  "revised",
  "signed",
  "executed",
  "old",
  "archived",
  "archive",
  "current",
  "master",
  "latest",
  "new",
  "working",
  "pdf",
  "docx",
  "doc",
  "txt",
]);

function detectCategoryFromName(fileName) {
  const n = String(fileName || "").toLowerCase();
  if (/(?:^|[\s_\-.\/])inv(?:oice)?(?:[\s_\-.\/]|$)/.test(n)) return "invoice";
  if (n.includes("invoice")) return "invoice";
  return "general";
}

/** Returns one of: signed, executed, final, updated, revised, v3, v2, v1, draft, copy, archived, old, unknown. */
function detectVersionFromName(fileName) {
  const n = String(fileName || "").toLowerCase();
  if (/\bsigned\b/.test(n)) return "signed";
  if (/\bexecuted\b/.test(n)) return "executed";
  if (/\bfinal\b/.test(n)) return "final";
  if (/\bupdated\b/.test(n)) return "updated";
  if (/\brevised\b/.test(n)) return "revised";
  const vMatch = n.match(/\bv(\d+)\b/);
  if (vMatch) {
    const num = parseInt(vMatch[1], 10);
    if (num >= 3) return "v3";
    if (num === 2) return "v2";
    if (num === 1) return "v1";
  }
  if (/\bdraft\b/.test(n)) return "draft";
  if (/\bcopy\b/.test(n)) return "copy";
  if (/\barchived\b|\barchive\b/.test(n)) return "archived";
  if (/\bold\b/.test(n)) return "old";
  return "unknown";
}

/** Maps the detection above to the existing versionKind taxonomy. */
function versionKindFromTag(tag) {
  switch (tag) {
    case "signed":
    case "executed":
    case "final":
    case "updated":
    case "revised":
      return "final";
    case "v3":
    case "v2":
    case "v1":
      return "working";
    case "draft":
      return "draft";
    case "copy":
      return "working";
    case "archived":
    case "old":
      return "archive";
    default:
      return "previous";
  }
}

function normalizeRelationshipGroup(fileName) {
  const base = String(fileName || "")
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/, "");
  const tokens = base
    .split(/[\s_\-.()\[\]]+/g)
    .map((t) => t.replace(/^v\d+$/, ""))
    .filter((t) => t && t.length >= 2)
    .filter((t) => !VERSION_NOISE_TOKENS.has(t))
    .filter((t) => !/^\d{4}$/.test(t));
  if (!tokens.length) return base || "untitled";
  return tokens.join("_");
}

/** Phase 1.11 — metadata-only confidence; visible confidence still goes through computeConfidence(). */
function computeMetadataConfidence({ versionTag, category, isLikelyLatest }) {
  let c = 50;
  switch (versionTag) {
    case "signed":
    case "executed":
      c += 20;
      break;
    case "final":
      c += 25;
      break;
    case "updated":
    case "revised":
      c += 10;
      break;
    case "v3":
      c += 4;
      break;
    case "v2":
      c += 2;
      break;
    case "v1":
      c -= 2;
      break;
    case "draft":
      c -= 20;
      break;
    case "copy":
      c -= 15;
      break;
    case "archived":
    case "old":
      c -= 10;
      break;
    case "unknown":
    default:
      c -= 5;
      break;
  }
  if (category === "invoice") c += 5;
  if (isLikelyLatest) c += 8;
  return Math.max(10, Math.min(99, Math.round(c)));
}

function isoDateOnly(isoString) {
  if (!isoString || typeof isoString !== "string") return todayISO();
  const m = isoString.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : todayISO();
}

function realFileToWorkspaceFile(meta, ctx = {}) {
  const versionTag = detectVersionFromName(meta.file_name);
  const category = detectCategoryFromName(meta.file_name);
  const versionKind = versionKindFromTag(versionTag);
  const relGroup = normalizeRelationshipGroup(meta.file_name);
  const isLikelyLatest = versionKind === "final";
  const id = `real_${shortHash(meta.real_path || meta.file_name)}`;
  const tags = [
    ...new Set(
      [
        category,
        versionTag,
        meta.extension || "",
        ...String(meta.file_name || "")
          .toLowerCase()
          .split(/[\s_\-.()\[\]]+/g)
          .filter((t) => t && t.length >= 2 && !VERSION_NOISE_TOKENS.has(t)),
      ].filter(Boolean),
    ),
  ];
  const metadataConfidence = computeMetadataConfidence({
    versionTag,
    category,
    isLikelyLatest,
  });
  return {
    id,
    source: "real",
    name: meta.file_name,
    location: meta.folder_path || "",
    type: meta.file_type || (meta.extension ? meta.extension.toUpperCase() : "FILE"),
    modified: isoDateOnly(meta.modified_date),
    tags,
    isLikelyLatest,
    versionGroup: relGroup,
    versionKind,
    hint:
      category === "invoice"
        ? `Local invoice candidate · version: ${versionTag}.`
        : `Local file · version: ${versionTag}.`,
    matchWhy:
      "Smartfind detected this from your connected folder using filename signals (Phase 1 — content extraction comes next).",
    category,
    owner: ctx.owner || "Local User",
    relationshipGroup: relGroup,
    mockDocumentType: null,
    mockPreviewId: null,
    signals: {
      has_signature: null,
      total_amount_detected: null,
      completeness: null,
      missing_elements: [],
    },
    confidenceHint: metadataConfidence,
    real_path: meta.real_path,
    extension: meta.extension || null,
    file_size: typeof meta.file_size === "number" ? meta.file_size : null,
    extracted_text: null,
    extracted_fields: {},
  };
}

function rerunActiveView() {
  const input = document.getElementById("searchInput");
  const trimmed = input && typeof input.value === "string" ? input.value.trim() : "";
  if (trimmed) {
    try {
      runSearch();
      return;
    } catch (_) {
      /* fall through */
    }
  }
  renderDefaultWorkspace(getWorkspaceFiles());
}

function setRealFileRecords(records) {
  REAL_FILE_RECORDS = Array.isArray(records) ? records : [];
  if (typeof renderTrustedStrip === "function") {
    try {
      renderTrustedStrip();
    } catch (_) {
      /* ignore */
    }
  }
  rerunActiveView();
  try {
    runInvoiceExtractionQueue(REAL_FILE_RECORDS);
  } catch (_) {
    /* extraction is best-effort */
  }
}

/* =========================================================================
 * Phase 2 — Invoice extraction queue (renderer-side; main does the work)
 * ========================================================================= */

const TRUSTED_META_KEY = "smartfind_trusted_files_meta_v1";
const EXTRACTION_QUEUE = { pending: [], active: 0, max: 2 };
let extractionRepaintTimer = null;

function loadTrustedMeta() {
  try {
    const raw = localStorage.getItem(TRUSTED_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    return {};
  } catch {
    return {};
  }
}

function saveTrustedMeta(meta) {
  try {
    localStorage.setItem(TRUSTED_META_KEY, JSON.stringify(meta || {}));
  } catch (_) {
    /* ignore quota / private mode */
  }
}

function setTrustedMeta(id, snapshot) {
  if (!id) return;
  const meta = loadTrustedMeta();
  if (snapshot && typeof snapshot === "object") meta[id] = snapshot;
  else delete meta[id];
  saveTrustedMeta(meta);
}

function getTrustedMeta(id) {
  if (!id) return null;
  const meta = loadTrustedMeta();
  return meta[id] || null;
}

function setRealFileTrusted(file, on) {
  if (!file || !file.id) return;
  setFileTrusted(file.id, !!on);
  if (on) {
    setTrustedMeta(file.id, {
      id: file.id,
      file_name: file.name || null,
      real_path: file.real_path || null,
      category: file.category || null,
      version_kind: file.versionKind || null,
      confidence_score:
        typeof file.confidenceHint === "number" ? file.confidenceHint : null,
      signals_snapshot: file.signals
        ? JSON.parse(JSON.stringify(file.signals))
        : null,
      extracted_fields: file.extracted_fields
        ? JSON.parse(JSON.stringify(file.extracted_fields))
        : null,
      ts: Date.now(),
    });
  } else {
    setTrustedMeta(file.id, null);
  }
}

function isInvoiceCandidate(file) {
  if (!file || file.source !== "real") return false;
  if (file.category === "invoice") return true;
  return /(?:^|[\s_\-.\/])(?:invoice|inv)(?:[\s_\-.\/]|$)/i.test(file.name || "");
}

function scheduleExtractionRepaint() {
  if (extractionRepaintTimer) return;
  extractionRepaintTimer = setTimeout(() => {
    extractionRepaintTimer = null;
    requestAnimationFrame(() => {
      try {
        rerunActiveView();
      } catch (_) {
        /* ignore */
      }
      try {
        renderTrustedStrip();
      } catch (_) {
        /* ignore */
      }
      try {
        if (
          activeInsights &&
          activeInsights.fileId &&
          typeof activeInsights.repaint === "function"
        ) {
          activeInsights.repaint();
        }
      } catch (_) {
        /* ignore */
      }
    });
  }, 150);
}

function clientSlugFromName(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
}

function applyExtractionResult(fileId, result) {
  const idx = REAL_FILE_RECORDS.findIndex((r) => r.id === fileId);
  if (idx < 0) return;
  const rec = REAL_FILE_RECORDS[idx];
  if (!result || result.ok !== true) {
    rec.extraction_error =
      (result && result.error) || "extraction failed";
    rec.extraction_status = "error";
    return;
  }
  rec.extracted_text = typeof result.text === "string" ? result.text : "";
  rec.extracted_fields =
    result.fields && typeof result.fields === "object" ? result.fields : {};
  if (result.signals && typeof result.signals === "object") {
    rec.signals = { ...(rec.signals || {}), ...result.signals };
  }
  rec.extraction_error = null;
  rec.extraction_status = "ok";

  const detectedClient =
    rec.extracted_fields && rec.extracted_fields.client
      ? clientSlugFromName(rec.extracted_fields.client)
      : "";
  if (detectedClient) {
    const baseGroup = normalizeRelationshipGroup(rec.name);
    const newGroup = `${baseGroup}__${detectedClient}`;
    rec.relationshipGroup = newGroup;
    rec.versionGroup = newGroup;
  }

  if (isFileTrusted(rec.id) && rec.source === "real") {
    setRealFileTrusted(rec, true);
  }
}

async function extractOne(file) {
  if (!file || !file.real_path) return;
  if (!hasSmartfindAPI() || !window.smartfindAPI.extractInvoiceData) return;
  let res;
  try {
    res = await window.smartfindAPI.extractInvoiceData({
      filePath: file.real_path,
      modified_date: file.modified || null,
      file_size: typeof file.file_size === "number" ? file.file_size : null,
    });
  } catch (err) {
    res = { ok: false, error: String(err && err.message ? err.message : err) };
  }
  applyExtractionResult(file.id, res);
}

function drainExtractionQueue() {
  while (
    EXTRACTION_QUEUE.active < EXTRACTION_QUEUE.max &&
    EXTRACTION_QUEUE.pending.length
  ) {
    const next = EXTRACTION_QUEUE.pending.shift();
    EXTRACTION_QUEUE.active += 1;
    extractOne(next)
      .catch(() => {
        /* swallowed in extractOne */
      })
      .finally(() => {
        EXTRACTION_QUEUE.active -= 1;
        scheduleExtractionRepaint();
        drainExtractionQueue();
      });
  }
}

function runInvoiceExtractionQueue(records) {
  if (!hasSmartfindAPI() || !window.smartfindAPI.extractInvoiceData) return;
  const candidates = (records || []).filter(isInvoiceCandidate);
  if (!candidates.length) return;
  for (const file of candidates) {
    if (!EXTRACTION_QUEUE.pending.some((p) => p.id === file.id)) {
      EXTRACTION_QUEUE.pending.push(file);
    }
  }
  drainExtractionQueue();
}

async function scanConnectedFolder(folderPath) {
  if (!hasSmartfindAPI()) return [];
  if (!folderPath) return [];
  let res;
  try {
    res = await window.smartfindAPI.readFiles(folderPath);
  } catch (err) {
    return { error: String(err && err.message ? err.message : err), records: [] };
  }
  if (!res || res.ok === false) {
    return { error: (res && res.error) || "Folder read failed", records: [] };
  }
  const files = Array.isArray(res.files) ? res.files : [];
  const records = files.map((meta) => realFileToWorkspaceFile(meta));
  return { error: null, records };
}

function setConnectFolderStatus(html, tone) {
  const el = document.getElementById("connectedFolderStatus");
  if (!el) return;
  el.innerHTML = html || "";
  el.dataset.tone = tone || "";
}

function renderConnectFolderUi() {
  const root = document.getElementById("connectFolderRoot");
  const btn = document.getElementById("connectFolderBtn");
  const label = btn?.querySelector(".connect-folder__label");
  if (!root || !btn || !label) return;
  if (!hasSmartfindAPI()) {
    root.hidden = true;
    return;
  }
  root.hidden = false;
  const folders = loadConnectedFolders();
  const realCount = REAL_FILE_RECORDS.length;
  if (folders.length > 0) {
    btn.setAttribute("data-connected", "true");
    btn.setAttribute("title", "Re-scan or change connected folder");
    btn.setAttribute("aria-label", "Connected folder — click to change");
    label.textContent = "Folder connected";
    const folder = folders[0];
    const short = folder.length > 38 ? `…${folder.slice(-37)}` : folder;
    setConnectFolderStatus(
      `<span class="connect-folder__status-strong">${escapeHtml(short)}</span> · ${realCount} file${realCount === 1 ? "" : "s"} indexed <button type="button" class="connect-folder__disconnect" data-disconnect="${escapeHtml(folder)}">disconnect</button><span class="connect-folder__note">Scanning selected folder only — subfolders aren't included yet.</span>`,
      "ok",
    );
    const disc = document.querySelector("[data-disconnect]");
    disc?.addEventListener("click", async (e) => {
      e.preventDefault();
      const path = disc.getAttribute("data-disconnect") || "";
      removeConnectedFolder(path);
      setRealFileRecords([]);
      renderConnectFolderUi();
    });
  } else {
    btn.removeAttribute("data-connected");
    btn.setAttribute("title", "Connect a real folder to search local files");
    btn.setAttribute("aria-label", "Connect a folder");
    label.textContent = "Connect Folder";
    setConnectFolderStatus(
      `Demo mode · click to add real files from a folder.`,
      "neutral",
    );
  }
}

async function handleConnectFolderClick() {
  if (!hasSmartfindAPI()) return;
  const btn = document.getElementById("connectFolderBtn");
  if (btn) btn.disabled = true;
  setConnectFolderStatus(`Opening folder picker…`, "neutral");
  try {
    const sel = await window.smartfindAPI.selectFolder();
    if (!sel || sel.ok === false) {
      setConnectFolderStatus(
        `<span class="connect-folder__status-warn">Could not open folder picker.</span>`,
        "warn",
      );
      return;
    }
    if (sel.canceled || !sel.path) {
      renderConnectFolderUi();
      return;
    }
    setConnectFolderStatus(`Reading <strong>${escapeHtml(sel.path)}</strong>…`, "neutral");
    const scan = await scanConnectedFolder(sel.path);
    if (scan && scan.error) {
      setConnectFolderStatus(
        `<span class="connect-folder__status-warn">${escapeHtml(scan.error)}</span>`,
        "warn",
      );
      return;
    }
    const records = (scan && scan.records) || [];
    appendConnectedFolder(sel.path);
    setRealFileRecords(records);
    renderConnectFolderUi();
    if (records.length === 0) {
      setConnectFolderStatus(
        `<span class="connect-folder__status-strong">${escapeHtml(sel.path)}</span> · no supported files found (PDF, DOCX, DOC, TXT).`,
        "warn",
      );
    }
  } catch (err) {
    setConnectFolderStatus(
      `<span class="connect-folder__status-warn">${escapeHtml(String(err && err.message ? err.message : err))}</span>`,
      "warn",
    );
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function rehydrateConnectedFoldersOnBoot() {
  if (!hasSmartfindAPI()) {
    renderConnectFolderUi();
    return;
  }
  const folders = loadConnectedFolders();
  if (!folders.length) {
    renderConnectFolderUi();
    return;
  }
  const folder = folders[0];
  const scan = await scanConnectedFolder(folder);
  if (scan && scan.error) {
    /* keep persisted reference but show warn; user can disconnect or re-pick */
    renderConnectFolderUi();
    setConnectFolderStatus(
      `<span class="connect-folder__status-warn">Could not re-read ${escapeHtml(folder)} — ${escapeHtml(scan.error)}</span>`,
      "warn",
    );
    return;
  }
  setRealFileRecords((scan && scan.records) || []);
  renderConnectFolderUi();
}

function initConnectFolderUi() {
  renderConnectFolderUi();
  const btn = document.getElementById("connectFolderBtn");
  btn?.addEventListener("click", handleConnectFolderClick);
}

/**
 * Single funnel for the rest of the app.
 * Real files are placed FIRST so they aren't buried behind mocks; mocks remain
 * present as fallback / demo content alongside real results.
 */
function getWorkspaceFiles() {
  const mocks = getMockWorkspaceFiles();
  const merged = REAL_FILE_RECORDS.length
    ? [...REAL_FILE_RECORDS, ...mocks]
    : mocks;
  return annotateDuplicates(merged);
}

/* =========================================================================
 * Duplicate annotation — display-only, returns shallow copies. Never mutates
 * source records, REAL_FILE_RECORDS, mock data, extraction output, or storage.
 * ========================================================================= */

function annotateDuplicates(files) {
  if (!Array.isArray(files) || files.length === 0) return files;

  const annotations = new Map();
  const ANCHOR_FLAGS = { wantsLatest: false, wantsToday: false, wantsFinal: false };

  // Pass 1 — exact content duplicates across the whole list (no group constraint).
  // Requires real file with full content signature: client + invoice # + total + date.
  const exactBuckets = new Map();
  for (const f of files) {
    const ef = f.extracted_fields || {};
    const hasFullContent =
      f.source === "real" &&
      ef.client &&
      ef.invoice_number &&
      ef.total_amount_detected &&
      ef.invoice_date;
    if (!hasFullContent) continue;
    const sig = [
      normalizeEntityString(ef.client || ""),
      String(ef.invoice_number || "").trim().toLowerCase(),
      String(ef.total_amount_detected || "").trim(),
      String(ef.invoice_date || "").trim(),
    ].join("||");
    if (!exactBuckets.has(sig)) exactBuckets.set(sig, []);
    exactBuckets.get(sig).push(f);
  }
  for (const [sig, bucket] of exactBuckets.entries()) {
    if (bucket.length < 2) continue;
    const anchor = pickWinner(bucket, [], ANCHOR_FLAGS);
    const dupGroupId = `dg_exact_${shortHash(sig)}`;
    for (const f of bucket) {
      if (anchor && f.id === anchor.id) {
        annotations.set(f.id, {
          duplicate_status: "exact_duplicate",
          duplicate_group_id: dupGroupId,
          duplicate_role: "anchor",
          duplicate_reason:
            "Same invoice details detected in multiple files — this version is the recommended copy.",
          duplicate_of: null,
        });
      } else {
        annotations.set(f.id, {
          duplicate_status: "exact_duplicate",
          duplicate_group_id: dupGroupId,
          duplicate_role: "follower",
          duplicate_reason:
            "Same invoice number, total, client, and date as the recommended version.",
          duplicate_of: anchor ? anchor.id : null,
        });
      }
    }
  }

  // Pass 2 — near content duplicates across the whole list:
  // same client AND (same invoice # OR same total). Real files only.
  const nearPool = files.filter((f) => f.source === "real" && !annotations.has(f.id));
  const contentClusters = unionFindByPredicate(nearPool, (a, b) => {
    const efa = a.extracted_fields || {};
    const efb = b.extracted_fields || {};
    const sameClient =
      efa.client &&
      efb.client &&
      normalizeEntityString(efa.client) === normalizeEntityString(efb.client);
    if (!sameClient) return false;
    const sameInv =
      efa.invoice_number &&
      efb.invoice_number &&
      String(efa.invoice_number).trim() === String(efb.invoice_number).trim();
    const sameTotal =
      efa.total_amount_detected &&
      efb.total_amount_detected &&
      String(efa.total_amount_detected).trim() ===
        String(efb.total_amount_detected).trim();
    return sameInv || sameTotal;
  });
  for (const cluster of contentClusters) {
    if (cluster.length < 2) continue;
    const anchor = pickWinner(cluster, [], ANCHOR_FLAGS);
    const dupGroupId = `dg_near_${shortHash(cluster.map((f) => f.id).sort().join(","))}`;
    for (const f of cluster) {
      if (anchor && f.id === anchor.id) {
        annotations.set(f.id, {
          duplicate_status: "near_duplicate",
          duplicate_group_id: dupGroupId,
          duplicate_role: "anchor",
          duplicate_reason:
            "Same client and overlapping invoice details — recommended copy of this near-duplicate cluster.",
          duplicate_of: null,
        });
      } else {
        annotations.set(f.id, {
          duplicate_status: "near_duplicate",
          duplicate_group_id: dupGroupId,
          duplicate_role: "follower",
          duplicate_reason:
            "Same client and overlapping invoice details — likely duplicate of the recommended version.",
          duplicate_of: anchor ? anchor.id : null,
        });
      }
    }
  }

  // Pass 3 — filename/size/date metadata fallback, scoped to versionGroup only
  // (no content evidence, so group-bound is the safe choice).
  const groups = new Map();
  for (const f of files) {
    const key = f.versionGroup || f.relationshipGroup || `solo:${f.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  for (const [groupKey, members] of groups.entries()) {
    const fallbackPool = members.filter(
      (f) => f.source === "real" && !annotations.has(f.id),
    );
    if (fallbackPool.length < 2) continue;
    const fallbackClusters = unionFindByPredicate(fallbackPool, (a, b) => {
      if ((a.versionKind || "") !== (b.versionKind || "")) return false;
      const sa = typeof a.file_size === "number" ? a.file_size : null;
      const sb = typeof b.file_size === "number" ? b.file_size : null;
      if (sa === null || sb === null || sa <= 0 || sb <= 0) return false;
      const sizeDeltaPct = Math.abs(sa - sb) / Math.max(sa, sb);
      if (sizeDeltaPct > 0.05) return false;
      const da = new Date(a.modified || todayISO()).getTime();
      const db = new Date(b.modified || todayISO()).getTime();
      if (Number.isNaN(da) || Number.isNaN(db)) return false;
      if (Math.abs(da - db) > 1.5 * 24 * 60 * 60 * 1000) return false;
      return true;
    });
    for (const cluster of fallbackClusters) {
      if (cluster.length < 2) continue;
      const anchor = pickWinner(cluster, [], ANCHOR_FLAGS);
      const dupGroupId = `dg_meta_${shortHash(`${groupKey}::${cluster.map((f) => f.id).sort().join(",")}`)}`;
      for (const f of cluster) {
        if (anchor && f.id === anchor.id) {
          annotations.set(f.id, {
            duplicate_status: "near_duplicate",
            duplicate_group_id: dupGroupId,
            duplicate_role: "anchor",
            duplicate_reason:
              "Similar metadata in cluster — duplicate status pending content analysis.",
            duplicate_of: null,
          });
        } else {
          annotations.set(f.id, {
            duplicate_status: "near_duplicate",
            duplicate_group_id: dupGroupId,
            duplicate_role: "follower",
            duplicate_reason:
              "Similar filename and size — possible copy, pending content analysis.",
            duplicate_of: anchor ? anchor.id : null,
          });
        }
      }
    }
  }

  return files.map((f) => {
    const a = annotations.get(f.id);
    return {
      ...f,
      duplicate_status: a ? a.duplicate_status : "not_duplicate",
      duplicate_group_id: a ? a.duplicate_group_id : null,
      duplicate_role: a ? a.duplicate_role : null,
      duplicate_reason: a ? a.duplicate_reason : null,
      duplicate_of: a ? a.duplicate_of : null,
    };
  });
}

function unionFindByPredicate(items, pairPredicate) {
  if (!Array.isArray(items) || items.length < 2) {
    return items.map((it) => [it]);
  }
  const parent = new Map();
  items.forEach((it) => parent.set(it.id, it.id));
  const find = (id) => {
    let cur = id;
    while (parent.get(cur) !== cur) {
      const p = parent.get(cur);
      parent.set(cur, parent.get(p));
      cur = parent.get(cur);
    }
    return cur;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      if (pairPredicate(items[i], items[j])) union(items[i].id, items[j].id);
    }
  }
  const buckets = new Map();
  items.forEach((it) => {
    const root = find(it.id);
    if (!buckets.has(root)) buckets.set(root, []);
    buckets.get(root).push(it);
  });
  return [...buckets.values()];
}

function splitMultiIntent(raw) {
  const q = raw.trim();
  if (!q) return null;
  const normalized = q.replace(/\s*&\s*/g, " and ");
  const parts = normalized
    .split(/\s+and\s+/i)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length < 2) return null;
  return parts;
}

function parseTokens(raw) {
  return raw
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function tokenizeQuery(query) {
  const tokens = parseTokens(query);
  let wantsLatest = false;
  let wantsToday = false;
  let wantsFinal = false;
  const matchTokens = [];

  for (const t of tokens) {
    if (t === "latest" || t === "newest" || t === "recent") {
      wantsLatest = true;
      continue;
    }
    if (t === "today" || t === "now") {
      wantsToday = true;
      continue;
    }
    if (t === "final") {
      wantsFinal = true;
      continue;
    }
    if (STOPWORDS.has(t)) continue;
    matchTokens.push(t);
  }

  return { matchTokens, wantsLatest, wantsToday, wantsFinal };
}

function realContentSlice(file) {
  if (!file || file.source !== "real") return "";
  const ef = file.extracted_fields || {};
  const parts = [
    ef.client || "",
    ef.vendor || "",
    ef.invoice_number || "",
    ef.invoice_date || "",
    ef.due_date || "",
  ];
  const text = typeof file.extracted_text === "string" ? file.extracted_text : "";
  if (text) parts.push(text.slice(0, 1500));
  const joined = parts.filter(Boolean).join(" ");
  return joined ? joined.toLowerCase() : "";
}

function buildHaystack(file) {
  const base = [
    file.name,
    file.location,
    file.type,
    ...(file.tags || []),
    file.hint || "",
    file.matchWhy || "",
    file.versionKind || "",
    file.versionGroup || "",
    file.isLikelyLatest ? "recommended latest primary canonical" : "",
    file.versionKind === "final" ? "definitive signed" : "",
  ]
    .join(" ")
    .toLowerCase();
  const content = realContentSlice(file);
  return content ? `${base} ${content}` : base;
}

/* =========================================================================
 * Entity normalization + name-like token predicate (precision matching)
 * ========================================================================= */

const ENTITY_STOPWORDS = new Set([
  "the", "a", "an", "and", "of", "for", "to", "in", "on", "by",
  "ltd", "llc", "inc", "co", "company", "corp", "corporation",
  "gmbh", "sa", "sarl", "plc", "group", "holdings", "limited",
]);

const DOCUMENT_TYPE_TOKENS = new Set([
  "invoice", "invoices", "contract", "contracts", "receipt", "receipts",
  "report", "reports", "statement", "statements", "deck", "binder",
  "memo", "memos", "agreement", "agreements", "presentation", "presentations",
  "screenshot", "screenshots", "msa", "po", "purchase", "order", "orders",
  "draft", "final", "signed", "executed", "approved", "v1", "v2", "v3", "v4",
  "pdf", "docx", "doc", "txt", "xlsx", "pptx", "png", "jpg", "jpeg",
  "ticket", "tickets", "support", "case", "thread", "helpdesk",
  "screen", "capture", "pitch", "slides", "ppt", "pack", "papers", "close",
  "bill", "consulting",
]);

const SEARCH_SYNONYMS = {
  ticket: ["support", "case", "thread", "helpdesk"],
  tickets: ["support", "case", "thread"],
  screen: ["screenshot", "capture", "png"],
  deck: ["presentation", "pitch", "slides", "ppt"],
  binder: ["pack", "papers", "close"],
  statement: ["invoice", "bill"],
  msa: ["contract", "consulting"],
};

function isNameLikeToken(token) {
  if (typeof token !== "string") return false;
  if (!/^[a-z]+$/.test(token)) return false;
  if (token.length < 3 || token.length > 12) return false;
  if (DOCUMENT_TYPE_TOKENS.has(token)) return false;
  if (STOPWORDS.has(token)) return false;
  return true;
}

function normalizeEntityString(s) {
  if (typeof s !== "string") return "";
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function entityTokensOf(s) {
  const norm = normalizeEntityString(s);
  if (!norm) return [];
  return norm
    .split(" ")
    .filter((t) => t.length >= 2 && !ENTITY_STOPWORDS.has(t));
}

function getFileEntities(file) {
  const fullStrings = new Set();
  const tokens = new Set();
  if (!file || file.source !== "real") return { fullStrings, tokens };
  const ef = file.extracted_fields || {};
  for (const key of ["client", "vendor"]) {
    const raw = ef[key];
    if (raw && typeof raw === "string") {
      const norm = normalizeEntityString(raw);
      if (norm) fullStrings.add(norm);
      entityTokensOf(raw).forEach((t) => tokens.add(t));
    }
  }
  return { fullStrings, tokens };
}

function tokenBoundaryRegex(token) {
  return new RegExp(
    `(?:^|[^a-z0-9])${escapeRegex(token)}(?:$|[^a-z0-9])`,
    "i",
  );
}

/** 0–1 strength per query token (boundary, substring, word overlap, soft prefix).
 *  Name-like tokens (alpha-only short tokens that aren't document-type words) are
 *  downgraded when they only appear as a substring inside a larger word, so
 *  "John" inside "Johnson" no longer scores as strong as a true boundary match. */
function tokenMatchStrength(token, haystackLower, file) {
  if (!token || token.length < 2) return 0;
  const h = haystackLower;
  const name = file.name.toLowerCase();
  const path = (file.location || "").toLowerCase();
  const nameLike = isNameLikeToken(token);

  const ent = getFileEntities(file);
  if (ent.tokens.has(token)) return 1;
  for (const s of ent.fullStrings) {
    if (s === token) return 1;
  }

  const boundaryRe = tokenBoundaryRegex(token);
  if (boundaryRe.test(name) || boundaryRe.test(h)) return 1;

  if (name.includes(token) || h.includes(token)) {
    if (nameLike) return 0.4;
    return 1;
  }

  const alts = SEARCH_SYNONYMS[token];
  if (alts) {
    let synBest = 0;
    for (const a of alts) {
      if (h.includes(a)) synBest = Math.max(synBest, 0.82);
    }
    if (synBest > 0) return synBest;
  }

  const words = h.split(/[\s/_.\-–—,…:]+/).filter((w) => w.length >= 2);
  let best = 0;
  for (const w of words) {
    if (w === token) {
      best = 1;
      break;
    }
    if (w.startsWith(token) || token.startsWith(w)) {
      const bump = token.length >= 4 ? 0.74 : 0.55;
      best = Math.max(best, nameLike ? Math.min(bump, 0.4) : bump);
    } else if (token.length >= 4 && w.includes(token)) {
      best = Math.max(best, nameLike ? 0.4 : 0.78);
    } else if (w.includes(token) || token.includes(w)) {
      best = Math.max(best, nameLike ? 0.4 : 0.62);
    } else if (token.length >= 4 && w.length >= 4 && w.slice(0, 4) === token.slice(0, 4)) {
      best = Math.max(best, nameLike ? 0.32 : 0.48);
    }
  }

  if (best < 0.5 && path.includes(token)) {
    if (nameLike) return boundaryRe.test(path) ? 0.6 : 0.32;
    return 0.58;
  }

  return best;
}

function flexibleMatchOk(file, matchTokens, haystack) {
  if (matchTokens.length === 0) return true;
  let sum = 0;
  for (const t of matchTokens) {
    sum += tokenMatchStrength(t, haystack, file);
  }
  const n = matchTokens.length;
  const avg = sum / n;
  const allNameLike = matchTokens.every(isNameLikeToken);
  const baseAvgNeed = n === 1 ? 0.24 : n === 2 ? 0.3 : n <= 4 ? 0.34 : 0.38;
  // For single-token name-like queries, raise the bar so a substring-only hit
  // (e.g. "John" inside "Johnson") gets filtered out.
  const avgNeed = n === 1 && allNameLike ? 0.5 : baseAvgNeed;
  return avg >= avgNeed || sum >= Math.max(1.02, n * 0.4);
}

/** Filename, path, type, tags only — avoids accidental matches via long hint/matchWhy text. */
function primaryHaystackForMatch(file) {
  const base = [file.name, file.location, file.type, ...(file.tags || [])]
    .join(" ")
    .toLowerCase();
  if (file && file.source === "real" && file.extracted_fields) {
    const ef = file.extracted_fields;
    const extras = [ef.client || "", ef.vendor || "", ef.invoice_number || ""]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    if (extras) return `${base} ${extras}`;
  }
  return base;
}

/**
 * Strict relevance: token must appear in primary fields (substring ok for length ≥ 4;
 * short tokens need word-like boundaries so "invoice" does not latch on unrelated substrings).
 */
function strictConceptRelevant(file, token) {
  if (!token || token.length < 2) return false;
  const h = primaryHaystackForMatch(file);
  const t = token.toLowerCase();
  if (!h.includes(t)) return false;
  const needsBoundary = t.length <= 3 || isNameLikeToken(t);
  if (needsBoundary) {
    const boundaryRe = new RegExp(
      `(?:^|[\\s/_\\-.()\\[\\],:#])${escapeRegex(t)}(?:$|[\\s/_\\-.()\\[\\],:#])`,
      "i",
    );
    return boundaryRe.test(h);
  }
  return true;
}

function formatConceptTitle(token) {
  if (!token) return "";
  return token.charAt(0).toUpperCase() + token.slice(1);
}

function intentGroupDisplayTitle(sub, matchTokens) {
  if (matchTokens && matchTokens.length === 1) {
    return formatConceptTitle(matchTokens[0]);
  }
  if (matchTokens && matchTokens.length > 1) {
    return matchTokens.map((t) => formatConceptTitle(t)).join(" · ");
  }
  const first = sub.trim().split(/\s+/).filter(Boolean)[0];
  return formatConceptTitle(first || sub);
}

/** Coarse domain bucket so adjacent tokens merge into one meaningful group (not one group per word). */
function conceptDomain(token) {
  const k = String(token).toLowerCase();
  if (["board", "pack", "governance", "directors", "director"].includes(k)) {
    return "brd";
  }
  if (
    ["invoice", "johnson", "vendor", "accounts", "payable", "draft", "ap"].includes(k)
  ) {
    return "inv";
  }
  if (
    [
      "contract",
      "john",
      "consulting",
      "executed",
      "msa",
      "redlines",
      "negotiation",
      "legal",
    ].includes(k)
  ) {
    return "con";
  }
  if (
    [
      "finance",
      "financial",
      "close",
      "report",
      "reconciliation",
      "month",
      "end",
      "books",
    ].includes(k)
  ) {
    return "fin";
  }
  if (
    [
      "client",
      "presentation",
      "deck",
      "pitch",
      "meridian",
      "approved",
      "deliverables",
      "q2",
    ].includes(k)
  ) {
    return "cli";
  }
  if (
    ["screenshot", "capture", "png", "support", "ticket", "evidence", "week"].includes(k)
  ) {
    return "scr";
  }
  if (/^20\d{2}$/.test(k)) return null;
  if (
    [
      "january",
      "february",
      "march",
      "april",
      "may",
      "june",
      "july",
      "august",
      "september",
      "october",
      "november",
      "december",
      "jan",
      "feb",
      "mar",
      "apr",
      "jun",
      "jul",
      "aug",
      "sep",
      "oct",
      "nov",
      "dec",
    ].includes(k)
  ) {
    return null;
  }
  return `_${k}_`;
}

function groupTitleForDomainKey(domainKey) {
  if (domainKey === "inv") return "Invoice";
  if (domainKey === "con") return "Contract";
  if (domainKey === "fin") return "Finance";
  if (domainKey === "brd") return "Board pack";
  if (domainKey === "cli") return "Client presentation";
  if (domainKey === "scr") return "Screenshot";
  return "";
}

function isYearOrMonthToken(tok) {
  const k = String(tok).toLowerCase();
  if (/^20\d{2}$/.test(k)) return true;
  return [
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december",
    "jan",
    "feb",
    "mar",
    "apr",
    "jun",
    "jul",
    "aug",
    "sep",
    "oct",
    "nov",
    "dec",
  ].includes(k);
}

/**
 * Field-aware search extractor (rule-based, local).
 * Recognises invoice-field constraints inside a raw query string and returns
 * { cleanedQuery, constraints } where:
 *   - cleanedQuery is the original query with consumed phrases removed.
 *   - constraints is an array of { field, value, normalisedValue, kind, raw }.
 *
 * Decision Lock 1 — client/vendor only consumed when followed by a name-like
 *   token (DOCUMENT_TYPE_TOKENS values like "presentation" are NOT name-like
 *   so "client presentation" is never consumed and the legacy phrase pair
 *   keeps working).
 * Decision Lock 2 — total amounts are ONLY recognised when preceded by the
 *   keyword "total". Bare numbers never become constraints.
 *
 * Pure function. No network. No AI. No mutation of input.
 */
function extractFieldConstraintsFromQuery(raw) {
  const result = { cleanedQuery: String(raw || ""), constraints: [] };
  if (!result.cleanedQuery.trim()) return result;

  const consume = (re, build) => {
    const m = result.cleanedQuery.match(re);
    if (!m) return false;
    const constraint = build(m);
    if (!constraint) return false;
    result.constraints.push(constraint);
    result.cleanedQuery =
      result.cleanedQuery.slice(0, m.index).trimEnd() +
      " " +
      result.cleanedQuery.slice(m.index + m[0].length).trimStart();
    result.cleanedQuery = result.cleanedQuery.replace(/\s+/g, " ").trim();
    return true;
  };

  // Helpers
  const datePattern =
    "(\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}\\/\\d{1,2}\\/\\d{2,4})";
  const amountPattern =
    "\\$?\\s*\\d{1,3}(?:[,]\\d{3})*(?:\\.\\d{1,2})?|\\$?\\s*\\d+(?:\\.\\d{1,2})?";
  const invNumberPattern = "[A-Za-z]+[-_]?\\d+|#\\s*\\d+|\\d+[-_][A-Za-z0-9]+";

  const normaliseDate = (v) => {
    const s = String(v || "").trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) {
      return `${m[1]}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}`;
    }
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
    if (m) {
      const yy = m[3].length === 2 ? `20${m[3]}` : m[3];
      return `${yy}-${String(m[1]).padStart(2, "0")}-${String(m[2]).padStart(2, "0")}`;
    }
    return s;
  };
  const normaliseAmount = (v) => {
    const cleaned = String(v || "").replace(/[$,\s]/g, "");
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? n : null;
  };
  const normaliseInvoiceNumber = (v) =>
    String(v || "").trim().toLowerCase().replace(/\s+/g, "");

  // Order matters: longest / most specific patterns first.

  // due date <DATE>
  consume(
    new RegExp(`\\bdue\\s+date\\s+${datePattern}\\b`, "i"),
    (m) => ({
      field: "due_date",
      raw: m[0],
      value: m[1],
      normalisedValue: normaliseDate(m[1]),
      kind: "date",
    }),
  );

  // invoice date <DATE>
  consume(
    new RegExp(`\\binvoice\\s+date\\s+${datePattern}\\b`, "i"),
    (m) => ({
      field: "invoice_date",
      raw: m[0],
      value: m[1],
      normalisedValue: normaliseDate(m[1]),
      kind: "date",
    }),
  );

  // invoice number <INV>
  consume(
    new RegExp(`\\binvoice\\s+number\\s+(${invNumberPattern})\\b`, "i"),
    (m) => ({
      field: "invoice_number",
      raw: m[0],
      value: m[1],
      normalisedValue: normaliseInvoiceNumber(m[1]),
      kind: "invoice_number",
    }),
  );

  // bare INV-#### style token treated as invoice_number constraint
  consume(/\b(INV[-_ ]?\d+)\b/i, (m) => ({
    field: "invoice_number",
    raw: m[0],
    value: m[1],
    normalisedValue: normaliseInvoiceNumber(m[1]),
    kind: "invoice_number",
  }));

  // total <AMOUNT>  (Decision Lock 2 — keyword required)
  consume(
    new RegExp(`\\btotal(?:\\s+amount)?\\s+(${amountPattern})\\b`, "i"),
    (m) => {
      const num = normaliseAmount(m[1]);
      if (num === null) return null;
      return {
        field: "total_amount_detected",
        raw: m[0],
        value: m[1].trim(),
        normalisedValue: num,
        kind: "amount",
      };
    },
  );

  // client <NAME>  (Decision Lock 1 — name-like only)
  consume(/\bclient\s+([a-z][a-z'`\-]{1,})\b/i, (m) => {
    const name = String(m[1] || "").toLowerCase();
    if (!isNameLikeToken(name)) return null;
    return {
      field: "client",
      raw: m[0],
      value: m[1],
      normalisedValue: normalizeEntityString(m[1]),
      kind: "name",
    };
  });

  // vendor <NAME>  (Decision Lock 1 — name-like only)
  consume(/\bvendor\s+([a-z][a-z'`\-]{1,})\b/i, (m) => {
    const name = String(m[1] || "").toLowerCase();
    if (!isNameLikeToken(name)) return null;
    return {
      field: "vendor",
      raw: m[0],
      value: m[1],
      normalisedValue: normalizeEntityString(m[1]),
      kind: "name",
    };
  });

  return result;
}

// Apply field constraints against extracted_fields. Real files only. Files
// without the requested field present are excluded. Returns a new array.
// options.nameStrict (default true): client/vendor "name" constraints require
// exact normalized full-string equality first; caller may re-invoke with
// nameStrict false for substring fallback and set softFallback for the banner.
function filterByFieldConstraints(list, constraints, options = {}) {
  if (!Array.isArray(constraints) || constraints.length === 0) return list;
  const nameStrict = options.nameStrict !== false;
  return list.filter(({ file }) => {
    if (!file || file.source !== "real") return false;
    const ef = file.extracted_fields || {};
    return constraints.every((c) => {
      const raw = ef[c.field];
      if (raw === undefined || raw === null || raw === "") return false;
      if (c.kind === "date") {
        const isoFile = String(raw).trim();
        return isoFile === c.normalisedValue;
      }
      if (c.kind === "amount") {
        const cleaned = String(raw).replace(/[$,\s]/g, "");
        const num = parseFloat(cleaned);
        if (!Number.isFinite(num)) return false;
        return Math.abs(num - c.normalisedValue) < 0.005;
      }
      if (c.kind === "invoice_number") {
        const target = String(raw).toLowerCase().replace(/\s+/g, "");
        return target === c.normalisedValue;
      }
      if (c.kind === "name") {
        const target = normalizeEntityString(String(raw));
        if (target === c.normalisedValue) return true;
        if (nameStrict) return false;
        return target.includes(c.normalisedValue);
      }
      return false;
    });
  });
}

/** Per-file constraint evaluator. Real files only. Returns
 *  { exact, failed[] } where each entry in failed describes one constraint
 *  the file did not satisfy (with requestedValue + actualValue) so callers
 *  can render a precise mismatch banner / Why-drawer block. Pure read-only
 *  — never mutates file or extracted_fields. */
function evaluateFieldConstraintsAgainstFile(file, constraints) {
  if (!Array.isArray(constraints) || constraints.length === 0) {
    return { exact: true, failed: [] };
  }
  if (!file || file.source !== "real") {
    return {
      exact: false,
      failed: constraints.map((c) => ({
        field: c.field,
        kind: c.kind,
        requestedValue: c.value,
        actualValue: "",
      })),
    };
  }
  const ef = file.extracted_fields || {};
  const failed = [];
  for (const c of constraints) {
    const raw = ef[c.field];
    const actualStr =
      raw === undefined || raw === null ? "" : String(raw);
    let pass = false;
    if (raw !== undefined && raw !== null && raw !== "") {
      if (c.kind === "date") {
        pass = actualStr.trim() === c.normalisedValue;
      } else if (c.kind === "amount") {
        const cleaned = actualStr.replace(/[$,\s]/g, "");
        const num = parseFloat(cleaned);
        pass =
          Number.isFinite(num) && Math.abs(num - c.normalisedValue) < 0.005;
      } else if (c.kind === "invoice_number") {
        pass =
          actualStr.toLowerCase().replace(/\s+/g, "") === c.normalisedValue;
      } else if (c.kind === "name") {
        pass = normalizeEntityString(actualStr) === c.normalisedValue;
      }
    }
    if (!pass) {
      failed.push({
        field: c.field,
        kind: c.kind,
        requestedValue: c.value,
        actualValue: actualStr,
      });
    }
  }
  return { exact: failed.length === 0, failed };
}

/** Human label for a constraint field, used by banner copy and Why-drawer
 *  mismatch rows. Generic — no name literals. */
function fieldConstraintLabel(field) {
  switch (field) {
    case "due_date":
      return "due date";
    case "invoice_date":
      return "invoice date";
    case "invoice_number":
      return "invoice number";
    case "total_amount_detected":
      return "total";
    case "client":
      return "client";
    case "vendor":
      return "vendor";
    default:
      return String(field || "").replace(/_/g, " ");
  }
}

/** Strict name-like match: real files use exact normalized client/vendor only
 *  when those fields exist; otherwise basename (no extension) must equal the
 *  combined name-like tokens (single or multi-word entity). */
function fileMatchesAllNameLikeTokensStrict(file, nameLikeTokens) {
  const tks = (nameLikeTokens || []).filter(
    (t) => typeof t === "string" && isNameLikeToken(t),
  );
  if (!tks.length) return true;
  const combined = tks.join(" ");

  if (file && file.source === "real") {
    const ef = file.extracted_fields || {};
    const rawC = ef.client;
    const rawV = ef.vendor;
    const c = rawC ? normalizeEntityString(String(rawC)) : "";
    const v = rawV ? normalizeEntityString(String(rawV)) : "";
    if (c || v) {
      if (tks.length === 1) {
        const t = tks[0];
        return c === t || v === t;
      }
      return c === combined || v === combined;
    }
  }

  const name = file && file.name ? String(file.name) : "";
  const base = name.replace(/\.[^/.]+$/, "");
  const baseNorm = normalizeEntityString(base);
  return baseNorm === combined;
}

/** Strict-first for name-like query tokens: narrow list to exact entity/basename
 *  matches; if that yields no rows, keep the incoming list and set
 *  nameTokenSoftFallback for the existing banner. */
function applyStrictNameLikeTokenFilter(list, queryTokens) {
  if (!list || list.length === 0) {
    return { list: list || [], nameTokenSoftFallback: false };
  }
  const nameLike = (queryTokens || []).filter(isNameLikeToken);
  if (!nameLike.length) {
    return { list, nameTokenSoftFallback: false };
  }
  const strictList = list.filter(({ file }) =>
    fileMatchesAllNameLikeTokensStrict(file, nameLike),
  );
  if (strictList.length > 0) {
    return { list: strictList, nameTokenSoftFallback: false };
  }
  return { list, nameTokenSoftFallback: true };
}

/**
 * Meaningful concept units: known phrases (board pack, client presentation) stay together;
 * consecutive tokens in the same domain merge (e.g. invoice + johnson → one Invoice group).
 */
function extractConceptUnits(matchTokens) {
  // Entity-anchored merge: if the query mixes name-like tokens (Sarah, Marc)
  // with document-type tokens (invoice, contract) and contains nothing else,
  // treat it as ONE phrase group. Downstream runPhraseSearch enforces every
  // token via strictConceptRelevant, so this collapses "Sarah invoice" into a
  // single AND-query (sarah AND invoice) and prevents the document-type half
  // from leaking unrelated invoices into a separate group.
  // Skipped when an existing dedicated phrase rule (board pack, client
  // presentation) would otherwise apply.
  const hasLegacyPair =
    (matchTokens.includes("board") && matchTokens.includes("pack")) ||
    (matchTokens.includes("client") && matchTokens.includes("presentation"));
  if (!hasLegacyPair && matchTokens.length >= 2 && matchTokens.length <= 4) {
    const nameLike = matchTokens.filter(isNameLikeToken);
    const docType = matchTokens.filter((t) => DOCUMENT_TYPE_TOKENS.has(t));
    if (
      nameLike.length >= 1 &&
      docType.length >= 1 &&
      nameLike.length + docType.length === matchTokens.length
    ) {
      const titleAnchor = nameLike[0];
      return [
        {
          tokens: [...matchTokens],
          groupTitle: formatConceptTitle(titleAnchor),
        },
      ];
    }
  }

  const raw = [];
  let i = 0;
  while (i < matchTokens.length) {
    const a = matchTokens[i];
    const b = matchTokens[i + 1];
    if (a === "board" && b === "pack") {
      const chunk = [a, b];
      i += 2;
      while (i < matchTokens.length && isYearOrMonthToken(matchTokens[i])) {
        chunk.push(matchTokens[i]);
        i++;
      }
      raw.push({ tokens: chunk, groupTitle: "Board pack" });
      continue;
    }
    if (a === "client" && b === "presentation") {
      raw.push({ tokens: [a, b], groupTitle: "Client presentation" });
      i += 2;
      continue;
    }
    raw.push({ tokens: [a], groupTitle: null });
    i++;
  }

  const merged = [];
  for (const u of raw) {
    if (u.tokens.length > 1) {
      merged.push(u);
      continue;
    }
    const d = conceptDomain(u.tokens[0]);
    const prev = merged[merged.length - 1];
    if (d === null && prev) {
      merged.pop();
      merged.push({
        tokens: [...prev.tokens, ...u.tokens],
        groupTitle: prev.groupTitle,
      });
      continue;
    }
    if (
      prev &&
      prev.tokens.length === 1 &&
      d &&
      conceptDomain(prev.tokens[0]) === d
    ) {
      merged.pop();
      merged.push({ tokens: [...prev.tokens, ...u.tokens], groupTitle: null });
    } else {
      merged.push({ tokens: u.tokens, groupTitle: null });
    }
  }

  return merged.map((u) => {
    const d0 = u.tokens.length === 1 ? conceptDomain(u.tokens[0]) : null;
    const title =
      u.groupTitle ||
      (d0 ? groupTitleForDomainKey(d0) : "") ||
      formatConceptTitle(u.tokens[0]);
    return { tokens: u.tokens, groupTitle: title };
  });
}

function runPhraseSearch(phraseTokens, globalFlags, files, options = {}) {
  const matchTokens = [...phraseTokens];
  const fieldConstraints = Array.isArray(options.fieldConstraints)
    ? options.fieldConstraints
    : [];
  const today = todayISO();
  let list = files.map((f) => ({
    file: f,
    haystack: buildHaystack(f),
  }));

  list = list.filter(({ file }) => {
    if (globalFlags.wantsToday && file.modified !== today) return false;
    if (matchTokens.length === 0) return true;
    return phraseTokens.every((t) => strictConceptRelevant(file, t));
  });

  if (globalFlags.wantsLatest && list.length > 0) {
    list = list.filter(({ file }) => file.isLikelyLatest);
  }

  if (globalFlags.wantsFinal && list.length > 0) {
    list = list.filter(({ file }) => file.name.toLowerCase().includes("final"));
  }

  // Field-aware filter. Strict exact match first; if no row satisfies every
  // constraint, fall back to the pre-constraint list (or the loose-name
  // retry if a name constraint failed) and tag every surviving row as
  // fallback_field_match so the banner / card / Why drawer can be honest
  // about the mismatch. Pre-constraint list is real-file-only via
  // evaluateFieldConstraintsAgainstFile (mocks short-circuit to non-exact).
  let softFallback = false;
  const matchStatusByFile = new Map();
  let failedConstraints = [];

  if (fieldConstraints.length > 0) {
    const evaluated = list.map((row) => ({
      row,
      eval: evaluateFieldConstraintsAgainstFile(row.file, fieldConstraints),
    }));
    const exactRows = evaluated
      .filter((x) => x.eval.exact)
      .map((x) => x.row);

    if (exactRows.length > 0) {
      list = exactRows;
      for (const row of list) {
        matchStatusByFile.set(row.file.id, {
          status: "exact_field_match",
          failed: [],
        });
      }
    } else {
      // No exact match. Loose-name retry preserves Decision Lock 5 behavior
      // for client/vendor name constraints; for non-name constraint failure
      // we keep the pre-constraint list so the user sees closest results
      // (clearly labeled).
      const hasNameConstraint = fieldConstraints.some(
        (c) => c.kind === "name",
      );
      let fallbackRows = list;
      if (hasNameConstraint) {
        const loose = filterByFieldConstraints(list, fieldConstraints, {
          nameStrict: false,
        });
        if (loose.length > 0) fallbackRows = loose;
      }
      list = fallbackRows;
      softFallback = true;
      for (const row of list) {
        const ev = evaluateFieldConstraintsAgainstFile(
          row.file,
          fieldConstraints,
        );
        matchStatusByFile.set(row.file.id, {
          status: "fallback_field_match",
          failed: ev.failed,
        });
      }
    }
  }

  const nameTokPass = applyStrictNameLikeTokenFilter(list, phraseTokens);
  list = nameTokPass.list;
  softFallback = softFallback || nameTokPass.nameTokenSoftFallback;

  list.sort((a, b) => {
    const scoreA = rankScore(a.file, matchTokens, a.haystack, globalFlags);
    const scoreB = rankScore(b.file, matchTokens, b.haystack, globalFlags);
    return scoreB - scoreA;
  });

  // Banner copy ("Closest result <field>: <value>") needs the actual value
  // from the top-ranked surviving fallback row. Sourced post-sort.
  if (
    fieldConstraints.length > 0 &&
    list.length > 0 &&
    matchStatusByFile.get(list[0].file.id)?.status === "fallback_field_match"
  ) {
    failedConstraints = matchStatusByFile.get(list[0].file.id).failed;
  }

  return {
    list,
    matchTokens,
    flags: globalFlags,
    softFallback,
    matchStatusByFile,
    failedConstraints,
  };
}

function renderSearchResetEmpty() {
  uiState.selectedId = null;
  paintContext = null;
  setResultsChrome({ title: "Search results", metaHtml: "" });
  const container = document.getElementById("results");
  if (!container) return;
  container.style.transition = "";
  container.style.opacity = "";
  container.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "results-reset-empty";
  wrap.innerHTML = `
    <div class="results-reset-empty__card" role="region" aria-labelledby="resultsResetEmptyTitle">
      <div class="results-reset-empty__icon" aria-hidden="true">
        <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" focusable="false">
          <circle cx="22" cy="22" r="9" stroke="currentColor" stroke-width="2.25" stroke-linecap="round"/>
          <path d="M33 33l8 8" stroke="currentColor" stroke-width="2.25" stroke-linecap="round"/>
          <path d="M14 12l2-2M34 14l2 2M12 28l-2 2M38 28l2 2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity="0.45"/>
        </svg>
      </div>
      <h3 class="results-reset-empty__title" id="resultsResetEmptyTitle">Start a new smart search</h3>
      <p class="results-reset-empty__sub">Search invoices, contracts, finance files, presentations, or any keyword to compare the best match.</p>
    </div>
  `;
  container.appendChild(wrap);
}

/** Categorical match kind, used by rankScore for priority-weighted scoring.
 *  Priority: entity_exact > name_word > content_word > path_word > synonym/prefix > substring_weak. */
function tokenMatchKind(token, file, haystackLower) {
  if (!token || token.length < 2) return "none";
  const t = token.toLowerCase();
  const nameLower = file.name.toLowerCase();
  const pathLower = (file.location || "").toLowerCase();
  const boundaryRe = tokenBoundaryRegex(t);

  const ent = getFileEntities(file);
  if (ent.tokens.has(t)) return "entity_exact";
  for (const s of ent.fullStrings) {
    if (s === t) return "entity_exact";
  }

  if (boundaryRe.test(nameLower)) return "name_word";

  const primary = primaryHaystackForMatch(file);
  if (boundaryRe.test(primary)) return "name_word";

  if (
    file.source === "real" &&
    typeof file.extracted_text === "string" &&
    file.extracted_text
  ) {
    if (boundaryRe.test(file.extracted_text.slice(0, 1500).toLowerCase())) {
      return "content_word";
    }
  }

  if (boundaryRe.test(pathLower)) return "path_word";

  if (boundaryRe.test(haystackLower)) return "path_word";

  const syn = SEARCH_SYNONYMS[t];
  if (syn) {
    for (const a of syn) {
      if (haystackLower.includes(a)) return "synonym";
    }
  }

  const words = primary.split(/[\s/_.\-–—,…:]+/).filter((w) => w.length >= 2);
  for (const w of words) {
    if (w !== t && (w.startsWith(t) || t.startsWith(w))) return "prefix";
  }

  if (primary.includes(t) || haystackLower.includes(t) || pathLower.includes(t)) {
    return "substring_weak";
  }
  return "none";
}

const KIND_BONUS = {
  entity_exact: 30,
  name_word: 20,
  content_word: 12,
  path_word: 8,
  synonym: 6,
  prefix: 6,
  substring_weak: 2,
  none: 0,
};

function rankScore(file, tokens, haystack, flags) {
  let score = 0;
  const nameLower = file.name.toLowerCase();

  for (const t of tokens) {
    const kind = tokenMatchKind(t, file, haystack);
    score += KIND_BONUS[kind] || 0;
  }

  const modTime = new Date(file.modified + "T12:00:00").getTime();
  score += modTime / 1e11;

  if (file.isLikelyLatest) score += 10;

  if (flags.wantsLatest && file.isLikelyLatest) score += 22;
  if (flags.wantsToday && file.modified === todayISO()) score += 26;
  if (flags.wantsFinal && nameLower.includes("final")) score += 20;

  if (file.duplicate_role === "anchor") score += 2;
  else if (file.duplicate_role === "follower") score -= 3;

  return score;
}

function formatDisplayDate(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(undefined, {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function escapeHtml(s) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function highlightText(text, terms) {
  const safe = escapeHtml(text);
  const uniq = [...new Set(terms.filter((t) => t && t.length >= 2))].sort(
    (a, b) => b.length - a.length,
  );
  if (uniq.length === 0) return safe;
  let out = safe;
  uniq.forEach((term) => {
    const re = new RegExp(`(${escapeRegex(term)})`, "gi");
    out = out.replace(re, "<mark class=\"hl\">$1</mark>");
  });
  return out;
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Render-time canonical map of displayed confidence values, keyed by file.id.
 * Populated by renderCard once per paint, cleared at the start of each
 * paintResults. The result card is the only writer; every other UI surface
 * (compare modal, multi-compare table, etc.) MUST read from this map first
 * and only fall back to computeConfidence when a file was never displayed
 * in the current paint (e.g. compare opened from the Trusted Files strip).
 *
 * No scoring/ranking/search/clustering behaviour is affected — this is a
 * display-consistency layer only.
 */
const displayedConfidenceByFileId = new Map();

function displayedConfidenceFor(file, fallbackTokens, fallbackFlags, fallbackCluster) {
  if (file && displayedConfidenceByFileId.has(file.id)) {
    return displayedConfidenceByFileId.get(file.id);
  }
  return computeConfidence(
    file,
    fallbackTokens || [],
    fallbackFlags || {},
    fallbackCluster || (file ? [file] : []),
  );
}

function computeConfidence(file, matchTokens, flags, clusterFiles) {
  let c = 56;
  const name = file.name.toLowerCase();
  const path = file.location.toLowerCase();
  if (file.isLikelyLatest) c += 16;
  if (name.includes("final")) c += 9;
  if (/executed|approved|final distribution|close binder/i.test(file.location)) c += 6;
  if (/shared drive/i.test(file.location)) c += 3;
  if (flags.wantsLatest && file.isLikelyLatest) c += 5;
  if (flags.wantsFinal && name.includes("final")) c += 6;
  if (flags.wantsToday && file.modified === todayISO()) c += 7;

  matchTokens.forEach((t) => {
    if (name.includes(t)) c += 5;
    else if (path.includes(t)) c += 3;
  });

  if (clusterFiles && clusterFiles.length > 1) {
    const winner = pickWinner(clusterFiles, matchTokens, flags);
    if (winner && winner.id === file.id) c += 6;
  }

  const s = file.signals;
  if (s) {
    if (s.has_signature) c += 3;
    if (typeof s.completeness === "number") {
      if (s.completeness >= 95) c += 2;
      else if (s.completeness >= 85) c += 1;
      else if (s.completeness < 70) c -= 2;
    }
    const missing = Array.isArray(s.missing_elements) ? s.missing_elements.length : 0;
    if (missing >= 3) c -= 3;
    else if (missing === 2) c -= 2;
    else if (missing === 1) c -= 1;

    if (file.source === "real" && file.extraction_status === "ok") {
      if (s.has_total) c += 3;
      if (s.has_client) c += 3;
      if (s.has_invoice_number) c += 3;
      if (s.has_date) c += 2;
      if (s.has_due_date) c += 2;
      if (s.has_vendor) c += 1;
      if (s.has_line_items) c += 1;
      const missingLabels = Array.isArray(s.missing_elements)
        ? s.missing_elements.map((x) => String(x).toLowerCase())
        : [];
      if (missingLabels.some((m) => m.includes("total"))) c -= 4;
      if (missingLabels.some((m) => m.includes("client"))) c -= 3;
      if (missingLabels.some((m) => m.includes("invoice number"))) c -= 2;
    }
  }

  return Math.min(99, Math.max(10, Math.round(c)));
}

// Deterministic tie-break ladder used after rankScore. Mirrors the priority list
// the user set: final/recent naming > invoice date > modified > fewer missing
// fields > higher completeness > id (for stability). Does NOT touch
// computeConfidence — only the ordering inside pickWinner.
const VERSION_KIND_RANK = {
  final: 6,
  approved: 5,
  executed: 5,
  working: 4,
  draft: 3,
  previous: 2,
  archive: 1,
};
function compareForWinner(a, b) {
  const va = VERSION_KIND_RANK[a.versionKind] || 0;
  const vb = VERSION_KIND_RANK[b.versionKind] || 0;
  if (va !== vb) return vb - va;

  const finalRe = /(final|signed|executed|approved)/i;
  const aFinalName = finalRe.test(a.name || "") ? 1 : 0;
  const bFinalName = finalRe.test(b.name || "") ? 1 : 0;
  if (aFinalName !== bFinalName) return bFinalName - aFinalName;

  const efA = a.extracted_fields || {};
  const efB = b.extracted_fields || {};
  const dA = efA.invoice_date ? Date.parse(efA.invoice_date) : NaN;
  const dB = efB.invoice_date ? Date.parse(efB.invoice_date) : NaN;
  const dAok = !Number.isNaN(dA);
  const dBok = !Number.isNaN(dB);
  if (dAok && dBok && dA !== dB) return dB - dA;
  if (dAok && !dBok) return -1;
  if (!dAok && dBok) return 1;

  const mA = a.modified ? Date.parse(`${a.modified}T12:00:00`) : NaN;
  const mB = b.modified ? Date.parse(`${b.modified}T12:00:00`) : NaN;
  if (!Number.isNaN(mA) && !Number.isNaN(mB) && mA !== mB) return mB - mA;

  const missA = Array.isArray(a.signals?.missing_elements)
    ? a.signals.missing_elements.length
    : 0;
  const missB = Array.isArray(b.signals?.missing_elements)
    ? b.signals.missing_elements.length
    : 0;
  if (missA !== missB) return missA - missB;

  const cA = typeof a.signals?.completeness === "number" ? a.signals.completeness : 0;
  const cB = typeof b.signals?.completeness === "number" ? b.signals.completeness : 0;
  if (cA !== cB) return cB - cA;

  return String(a.id || "").localeCompare(String(b.id || ""));
}

function pickWinner(files, matchTokens, flags) {
  if (!Array.isArray(files) || files.length === 0) return null;

  // When no query is active (cluster anchor selection), use the deterministic
  // tie-break ladder as the primary sort. Otherwise a marginally newer
  // modified timestamp on a draft can outrank a FINAL via rankScore's
  // recency bonus. Search ranking still uses rankScore directly elsewhere.
  if (!matchTokens || matchTokens.length === 0) {
    const sorted = [...files].sort(compareForWinner);
    return sorted[0] || null;
  }

  const ranked = files
    .map((f) => ({
      file: f,
      haystack: buildHaystack(f),
      score: rankScore(f, matchTokens, buildHaystack(f), flags),
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return compareForWinner(a.file, b.file);
    });
  return ranked[0]?.file || null;
}

// Plain-language reason chip for why `winner` outranks `loser`. Walks the same
// ladder used by compareForWinner and stops at the first dimension that explains
// the difference. Used by the Compare modal header.
function describeWinnerReason(winner, loser) {
  if (!winner) return "";
  if (!loser) return "Recommended copy of this cluster";
  const wKind = VERSION_KIND_RANK[winner.versionKind] || 0;
  const lKind = VERSION_KIND_RANK[loser.versionKind] || 0;
  if (wKind > lKind) {
    if (winner.versionKind === "final") return "Marked Final";
    if (winner.versionKind === "approved" || winner.versionKind === "executed") {
      return "Marked Approved / Executed";
    }
    return `Stronger version kind (${kindLabel(winner.versionKind || "previous")})`;
  }

  const finalRe = /(final|signed|executed|approved)/i;
  const wFinalName = finalRe.test(winner.name || "");
  const lFinalName = finalRe.test(loser.name || "");
  if (wFinalName && !lFinalName) return "Final/approved naming signal";

  const efW = winner.extracted_fields || {};
  const efL = loser.extracted_fields || {};
  const dW = efW.invoice_date ? Date.parse(efW.invoice_date) : NaN;
  const dL = efL.invoice_date ? Date.parse(efL.invoice_date) : NaN;
  if (!Number.isNaN(dW) && !Number.isNaN(dL) && dW > dL) return "Newer invoice date";
  if (!Number.isNaN(dW) && Number.isNaN(dL)) return "Has an invoice date";

  const mW = winner.modified ? Date.parse(`${winner.modified}T12:00:00`) : NaN;
  const mL = loser.modified ? Date.parse(`${loser.modified}T12:00:00`) : NaN;
  if (!Number.isNaN(mW) && !Number.isNaN(mL) && mW > mL) return "More recently modified";

  const missW = Array.isArray(winner.signals?.missing_elements)
    ? winner.signals.missing_elements.length
    : 0;
  const missL = Array.isArray(loser.signals?.missing_elements)
    ? loser.signals.missing_elements.length
    : 0;
  if (missW < missL) return "Fewer missing fields";

  const cW = typeof winner.signals?.completeness === "number" ? winner.signals.completeness : 0;
  const cL = typeof loser.signals?.completeness === "number" ? loser.signals.completeness : 0;
  if (cW > cL) return "Higher completeness";

  return "Stronger overall signals";
}

function countKindBreakdown(files) {
  const m = { final: 0, draft: 0, working: 0, archive: 0, previous: 0 };
  files.forEach((f) => {
    const k = f.versionKind || "previous";
    if (k === "final") m.final += 1;
    else if (k === "draft") m.draft += 1;
    else if (k === "working") m.working += 1;
    else if (k === "archive") m.archive += 1;
    else m.previous += 1;
  });
  return m;
}

function kindClass(kind) {
  if (kind === "draft") return "compare-kind compare-kind--draft";
  if (kind === "working") return "compare-kind compare-kind--working";
  if (kind === "archive") return "compare-kind compare-kind--archive";
  if (kind === "final") return "compare-kind compare-kind--final";
  return "compare-kind";
}

function kindLabel(kind) {
  if (kind === "final") return "Final";
  if (kind === "draft") return "Draft";
  if (kind === "working") return "Working";
  if (kind === "archive") return "Archive";
  return "Previous";
}

function collectClusters(filesVisible) {
  const map = new Map();
  filesVisible.forEach((f) => {
    if (!f.versionGroup) return;
    if (!map.has(f.versionGroup)) map.set(f.versionGroup, []);
    map.get(f.versionGroup).push(f);
  });
  return [...map.entries()]
    .filter(([, arr]) => arr.length > 1)
    .map(([id, arr]) => ({ id, files: arr }));
}

function buildReasonLines(file, matchTokens, flags, clusterFiles, confidence) {
  const lines = [];
  const name = file.name.toLowerCase();
  const path = file.location.toLowerCase();

  if (file.isLikelyLatest && (name.includes("final") || /executed|approved/i.test(path))) {
    lines.push("Latest approved version (filename + folder signal).");
  } else if (file.isLikelyLatest) {
    lines.push("Marked as the likely latest trusted copy in this cluster.");
  }

  if (clusterFiles && clusterFiles.length > 1) {
    const others = clusterFiles.filter((x) => x.id !== file.id);
    const draftN = others.filter((x) => x.versionKind === "draft").length;
    const workN = others.filter((x) => x.versionKind === "working").length;
    const n = draftN + workN;
    if (n > 0) lines.push(`Supersedes ${n} draft/working sibling${n === 1 ? "" : "s"} in this cluster.`);
    lines.push(`Duplicate resolution: compared ${clusterFiles.length} related paths before ranking.`);
  }

  if (matchTokens.length) {
    lines.push(
      `Exact query match across name/path/tags: ${matchTokens.join(", ")}.`,
    );
  }

  if (name.includes("final")) lines.push("Final naming signal increases trust vs v2/draft neighbors.");
  if (/executed|final distribution|approved|close binder/i.test(file.location)) {
    lines.push("Final / approved / distribution folder path reinforces authority.");
  }

  if (flags.wantsToday && file.modified === todayISO()) {
    lines.push("Matches your “today” filter — freshest evidence window.");
  }
  if (flags.wantsLatest && file.isLikelyLatest) {
    lines.push("Latest intent prefers trusted-latest rows over working copies.");
  }
  if (flags.wantsFinal && name.includes("final")) {
    lines.push("Final intent matched — non-final siblings are filtered or down-ranked.");
  }

  lines.push(`Confidence ${confidence}% — combined from naming, path, freshness, and duplicate context.`);

  return lines;
}

// Recommendation reasoning lines for the Why drawer Section 2.
// Capped at 3 short lines per Decision Lock 7. Role line + reason line +
// optional duplicate relationship / hidden-duplicates line.
function buildRecommendationReasonLines(file, allFiles) {
  const out = [];
  const isDuplicate =
    file.duplicate_status && file.duplicate_status !== "not_duplicate";
  const isFollower = file.duplicate_role === "follower";
  const isAnchor = file.duplicate_role === "anchor";

  // Role line
  if (isAnchor && isDuplicate) {
    out.push("Role: Recommended copy of a duplicate cluster.");
  } else if (isFollower && file.duplicate_status === "exact_duplicate") {
    out.push("Role: Duplicate of the recommended file.");
  } else if (isFollower && file.duplicate_status === "near_duplicate") {
    out.push("Role: Possible duplicate of the recommended file.");
  } else {
    const winner = findClusterWinnerFor(file, allFiles);
    if (winner && winner.winner && winner.winner.id !== file.id) {
      out.push("Role: Lower-ranked sibling in this version cluster.");
    } else {
      out.push("Role: Recommended file.");
    }
  }

  // Reason line + relationship line
  if (isFollower && file.duplicate_of) {
    const anchor = (allFiles || []).find((x) => x.id === file.duplicate_of);
    if (anchor) {
      out.push(
        file.duplicate_status === "exact_duplicate"
          ? `Same invoice as: ${anchor.name}.`
          : `Possible version/copy of: ${anchor.name}.`,
      );
      const lostReason = describeWinnerReason(anchor, file);
      if (lostReason) out.push(`Lost because: ${lostReason}.`);
    }
  } else if (isAnchor && isDuplicate) {
    const groupId = file.duplicate_group_id;
    const followers = (allFiles || []).filter(
      (x) => x.duplicate_group_id === groupId && x.id !== file.id,
    );
    if (followers.length > 0) {
      out.push(
        `Hides ${followers.length} ${file.duplicate_status === "exact_duplicate" ? "duplicate" : "possible duplicate"}${followers.length === 1 ? "" : "s"} underneath.`,
      );
    }
    const found = findClusterWinnerFor(file, allFiles);
    if (!found || (found.winner && found.winner.id === file.id)) {
      const others = (allFiles || []).filter(
        (x) => x.versionGroup === file.versionGroup && x.id !== file.id,
      );
      if (others.length > 0) {
        const runnerUp = others.sort(compareForWinner)[0];
        if (runnerUp) {
          const reason = describeWinnerReason(file, runnerUp);
          if (reason) out.push(`Selected because: ${reason}.`);
        }
      }
    }
  } else {
    // Plain non-duplicate winner or non-winner sibling.
    const found = findClusterWinnerFor(file, allFiles);
    if (found && found.winner && found.winner.id !== file.id) {
      const reason = describeWinnerReason(found.winner, file);
      if (reason) out.push(`Lost because: ${reason}.`);
    } else if (found === null) {
      // No siblings. Solo file. Nothing extra to add.
    } else {
      const others = (allFiles || []).filter(
        (x) => x.versionGroup === file.versionGroup && x.id !== file.id,
      );
      if (others.length > 0) {
        const runnerUp = others.sort(compareForWinner)[0];
        if (runnerUp) {
          const reason = describeWinnerReason(file, runnerUp);
          if (reason) out.push(`Selected because: ${reason}.`);
        }
      }
    }
  }

  return out.slice(0, 3);
}

function showToast(message, variant) {
  const el = document.getElementById("appToast");
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  el.classList.remove("is-emerald");
  if (variant === "emerald") el.classList.add("is-emerald");
  requestAnimationFrame(() => el.classList.add("is-visible"));

  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    el.classList.remove("is-visible");
    setTimeout(() => {
      el.hidden = true;
    }, 220);
  }, 2800);
}

function setResultsChrome({ title, metaHtml }) {
  const h = document.getElementById("resultsTitle");
  const m = document.getElementById("resultsMeta");
  if (h && title) h.textContent = title;
  if (m && metaHtml !== undefined) m.innerHTML = metaHtml;
}

function renderDuplicateWarning(clusters, totalRelated) {
  if (!clusters.length) return null;
  const wrap = document.createElement("div");
  wrap.className = "dup-warning";
  const breakdown = clusters.map((c) => countKindBreakdown(c.files));
  const parts = [];
  breakdown.forEach((b) => {
    if (b.final) parts.push(`${b.final} final`);
    if (b.draft) parts.push(`${b.draft} draft`);
    if (b.working) parts.push(`${b.working} working`);
    if (b.archive) parts.push(`${b.archive} archive`);
    if (b.previous) parts.push(`${b.previous} previous`);
  });
  const chips = [];
  clusters.forEach((c) => {
    const b = countKindBreakdown(c.files);
    if (b.final) chips.push(`<span class="dup-tag">Final · ${b.final}</span>`);
    if (b.draft) chips.push(`<span class="dup-tag">Draft · ${b.draft}</span>`);
    if (b.working) chips.push(`<span class="dup-tag">Working · ${b.working}</span>`);
    if (b.archive) chips.push(`<span class="dup-tag">Archive · ${b.archive}</span>`);
  });

  wrap.innerHTML = `
    <div class="dup-warning__icon" aria-hidden="true">⚠️</div>
    <div class="dup-warning__body">
      <p class="dup-warning__title">Similar versions detected</p>
      <p class="dup-warning__meta">${totalRelated} related files across ${clusters.length} cluster${clusters.length === 1 ? "" : "s"} — Smartfind compares paths, names, and freshness before recommending one row.</p>
      <div class="dup-warning__tags">${chips.join("")}</div>
    </div>
  `;
  return wrap;
}

/* =========================================================================
 * Trust layer helpers (signals, trusted store, context/insights/compare)
 * ========================================================================= */

const TRUSTED_STORE_KEY = "smartfind_trusted_files_v1";

function loadTrustedIds() {
  try {
    const raw = localStorage.getItem(TRUSTED_STORE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x) => typeof x === "string"));
  } catch {
    return new Set();
  }
}

function saveTrustedIds(set) {
  try {
    localStorage.setItem(TRUSTED_STORE_KEY, JSON.stringify([...set]));
  } catch (_) {
    /* ignore */
  }
}

function isFileTrusted(id) {
  return loadTrustedIds().has(id);
}

function setFileTrusted(id, trusted) {
  const s = loadTrustedIds();
  if (trusted) s.add(id);
  else s.delete(id);
  saveTrustedIds(s);
}

function renderTrustedStrip() {
  const root = document.getElementById("trustedStrip");
  if (!root) return;
  const ids = loadTrustedIds();
  const all = getWorkspaceFiles();
  const trusted = all.filter((f) => ids.has(f.id));

  if (!trusted.length) {
    root.hidden = true;
    root.innerHTML = "";
    return;
  }

  root.hidden = false;
  root.innerHTML = `
    <div class="trusted-strip__header">
      <div>
        <p class="trusted-strip__eyebrow">Trusted files</p>
        <p class="trusted-strip__sub">Pinned by you · click to open Smartfind Insights.</p>
      </div>
      <span class="trusted-strip__count">${trusted.length} saved</span>
    </div>
    <div class="trusted-strip__list" role="list">
      ${trusted
        .map(
          (f) => {
            const isReal = f.source === "real";
            const openTitle = `Open ${f.name} with Insights`;
            const meta = isReal ? getTrustedMeta(f.id) : null;
            const hasExtracted =
              !!(meta && meta.extracted_fields &&
                Object.values(meta.extracted_fields).some(
                  (v) => v != null && v !== "" && v !== false,
                ));
            const fieldHintHtml = hasExtracted
              ? ` <span class="trusted-strip__field-hint" title="Smartfind read invoice fields from this file">+fields</span>`
              : "";
            return `
        <div class="trusted-strip__item" role="listitem" data-trusted-id="${escapeHtml(f.id)}">
          <button type="button" class="trusted-strip__open" data-trusted-open="${escapeHtml(f.id)}" title="${escapeHtml(openTitle)}">
            <span class="trusted-strip__name">${escapeHtml(f.name)}${isReal ? ` <span class="trusted-strip__source">Local</span>` : ""}${fieldHintHtml}</span>
            <span class="trusted-strip__meta">
              <span class="${kindClass(f.versionKind || "previous")}">${escapeHtml(kindLabel(f.versionKind || "previous"))}</span>
              <span class="trusted-strip__path">${escapeHtml(f.location)}</span>
            </span>
          </button>
          <button type="button" class="trusted-strip__remove" data-trusted-remove="${escapeHtml(f.id)}" aria-label="Remove ${escapeHtml(f.name)} from trusted" title="Remove from trusted">×</button>
        </div>`;
          },
        )
        .join("")}
    </div>
  `;

  root.querySelectorAll("[data-trusted-open]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-trusted-open");
      const file = all.find((f) => f.id === id);
      if (!file) return;
      openInsightsOverlay(file, {
        matchTokens: [],
        flags: { wantsLatest: false, wantsToday: false, wantsFinal: false },
        clusterFiles: [file],
      });
    });
  });

  root.querySelectorAll("[data-trusted-remove]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const id = btn.getAttribute("data-trusted-remove");
      if (!id) return;
      const target = all.find((f) => f.id === id);
      if (target && target.source === "real") {
        setRealFileTrusted(target, false);
      } else {
        setFileTrusted(id, false);
        setTrustedMeta(id, null);
      }
      refreshTrustUi();
    });
  });
}

function refreshTrustUi() {
  renderTrustedStrip();
  if (paintContext) paintResults(paintContext);
}

function signalBadgesHtml(file, { compact = false } = {}) {
  const s = file.signals;
  if (!s) return "";
  const chips = [];
  if (s.has_signature) {
    chips.push(
      `<span class="sig-chip sig-chip--ok" title="Signature detected"><span class="sig-chip__icon" aria-hidden="true">✓</span>Signed</span>`,
    );
  } else if (file.versionKind === "final" || file.versionKind === "working" || file.versionKind === "draft") {
    chips.push(
      `<span class="sig-chip sig-chip--warn" title="Signature not detected"><span class="sig-chip__icon" aria-hidden="true">!</span>Unsigned</span>`,
    );
  }
  if (typeof s.completeness === "number") {
    const tone = s.completeness >= 95 ? "ok" : s.completeness >= 80 ? "mid" : "warn";
    chips.push(
      `<span class="sig-chip sig-chip--${tone}" title="Completeness"><span class="sig-chip__icon" aria-hidden="true">%</span>${s.completeness}% complete</span>`,
    );
  }
  if (s.missing_elements && s.missing_elements.length > 0) {
    chips.push(
      `<span class="sig-chip sig-chip--warn" title="Missing fields"><span class="sig-chip__icon" aria-hidden="true">−</span>${s.missing_elements.length} missing</span>`,
    );
  }
  if (!compact && s.total_amount_detected) {
    chips.push(
      `<span class="sig-chip sig-chip--neutral" title="Total detected"><span class="sig-chip__icon" aria-hidden="true">$</span>${escapeHtml(s.total_amount_detected)}</span>`,
    );
  }
  return chips.join("");
}

function findClusterWinnerFor(file, allFiles) {
  // Primary path: same versionGroup cluster.
  if (file.versionGroup) {
    const siblings = allFiles.filter((f) => f.versionGroup === file.versionGroup);
    if (siblings.length > 1) {
      const winner = pickWinner(siblings, [], {
        wantsLatest: false,
        wantsToday: false,
        wantsFinal: false,
      });
      if (winner && winner.id !== file.id) {
        return { winner, siblings };
      }
    }
  }
  // Fallback: cross-cluster duplicate follower → compare against its anchor.
  // Lets duplicates that live in different versionGroups still expose a
  // Compare/View duplicate details affordance.
  if (file.duplicate_role === "follower" && file.duplicate_of) {
    const anchor = allFiles.find((f) => f.id === file.duplicate_of);
    if (anchor) {
      const siblings = file.duplicate_group_id
        ? allFiles.filter((f) => f.duplicate_group_id === file.duplicate_group_id)
        : [anchor, file];
      return { winner: anchor, siblings };
    }
  }
  return null;
}

function buildContextNeighborhood(file, allFiles) {
  const segs = String(file.location || "")
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);

  const parentFolder = segs.slice(0, Math.max(1, segs.length - 1)).join(" / ");
  const neighbors = allFiles
    .filter((f) => f.id !== file.id)
    .map((f) => {
      const fSegs = String(f.location || "")
        .split("/")
        .map((s) => s.trim())
        .filter(Boolean);
      let overlap = 0;
      const n = Math.min(segs.length, fSegs.length);
      for (let i = 0; i < n; i += 1) {
        if (segs[i].toLowerCase() === fSegs[i].toLowerCase()) overlap += 1;
        else break;
      }
      return { file: f, overlap };
    })
    .filter((x) => x.overlap >= 2)
    .sort((a, b) => b.overlap - a.overlap || new Date(b.file.modified) - new Date(a.file.modified))
    .slice(0, 6)
    .map((x) => x.file);

  return { segments: segs, parentFolder, neighbors };
}

/* -------- Document mock templates (category-specific) -------- */

function categoryLabel(cat) {
  if (cat === "invoice") return "Invoice";
  if (cat === "contract") return "Contract · MSA";
  if (cat === "board_pack") return "Board pack";
  if (cat === "finance") return "Finance close report";
  if (cat === "presentation") return "Client presentation";
  if (cat === "screenshot") return "Support capture";
  return "Document";
}

function renderMissingField(label) {
  return `<span class="doc-missing" title="Missing — flagged by Smartfind">${escapeHtml(label)} <em>missing</em></span>`;
}

function renderDetectedField(label, value) {
  return `<span class="doc-detected" title="Detected by Smartfind">${escapeHtml(label)}: <strong>${escapeHtml(value)}</strong></span>`;
}

function buildInvoiceDoc(file) {
  const s = file.signals || {};
  const total = s.total_amount_detected;
  const missing = new Set((s.missing_elements || []).map((x) => x.toLowerCase()));
  return `
    <div class="doc-mock doc-mock--invoice">
      <header class="doc-mock__head">
        <div>
          <p class="doc-mock__kicker">Invoice</p>
          <h3 class="doc-mock__title">${escapeHtml(file.owner || "Johnson Supply")}</h3>
          <p class="doc-mock__meta">Invoice #INV-2026-0412 · Issued ${escapeHtml(formatDisplayDate(file.modified))}</p>
        </div>
        <div class="doc-mock__stamp ${file.versionKind === "final" ? "is-final" : "is-draft"}">${escapeHtml((file.versionKind || "draft").toUpperCase())}</div>
      </header>
      <section class="doc-mock__grid">
        <div><p class="doc-mock__label">Bill to</p><p>Meridian Operations Ltd.</p><p>700 Market St, Suite 1400</p></div>
        <div><p class="doc-mock__label">Terms</p><p>Net 30 · Wire transfer</p>${
          missing.has("po reference")
            ? `<p class="doc-mock__label">PO</p>${renderMissingField("PO reference")}`
            : `<p class="doc-mock__label">PO</p><p>${renderDetectedField("PO", "PO-44921")}</p>`
        }</div>
      </section>
      <table class="doc-mock__table">
        <thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
        <tbody>
          <tr><td>Supply &amp; install — Q2 batch A</td><td>1</td><td>$12,420.00</td><td>$12,420.00</td></tr>
          <tr><td>Onsite commissioning</td><td>2</td><td>$3,000.00</td><td>$6,000.00</td></tr>
        </tbody>
      </table>
      <div class="doc-mock__totals">
        <div class="doc-mock__total-line">
          <span>Total due</span>
          ${
            total
              ? `<span>${renderDetectedField("Amount", total)}</span>`
              : `<span>${renderMissingField("Final total")}</span>`
          }
        </div>
        <div class="doc-mock__signature">
          ${
            s.has_signature
              ? `<p class="doc-mock__sig-line doc-mock__sig-line--ok">${renderDetectedField("Approver signature", "C. Park · AP Lead")}</p>`
              : `<p class="doc-mock__sig-line doc-mock__sig-line--missing">${renderMissingField("Approver signature")}</p>`
          }
        </div>
      </div>
    </div>`;
}

function buildContractDoc(file) {
  const s = file.signals || {};
  const missing = new Set((s.missing_elements || []).map((x) => x.toLowerCase()));
  return `
    <div class="doc-mock doc-mock--contract">
      <header class="doc-mock__head">
        <div>
          <p class="doc-mock__kicker">Master Services Agreement</p>
          <h3 class="doc-mock__title">${escapeHtml(file.owner || "John Consulting")} · Smartfind Inc.</h3>
          <p class="doc-mock__meta">Drafted · ${escapeHtml(formatDisplayDate(file.modified))}</p>
        </div>
        <div class="doc-mock__stamp ${file.versionKind === "final" ? "is-final" : "is-draft"}">${escapeHtml((file.versionKind || "draft").toUpperCase())}</div>
      </header>
      <section class="doc-mock__clauses">
        <p><strong>1. Scope.</strong> Consultant shall provide advisory and implementation services across the engagements described in Exhibit A.</p>
        <p><strong>2. Fees.</strong> ${
          s.total_amount_detected
            ? renderDetectedField("Quarterly retainer", s.total_amount_detected)
            : renderMissingField("Quarterly retainer")
        }</p>
        <p><strong>3. Term.</strong> ${
          missing.has("effective date")
            ? renderMissingField("Effective date")
            : "Effective date: Apr 12, 2026. Initial term: 12 months."
        }</p>
        <p><strong>4. Exhibits.</strong> Exhibit A attached. ${
          missing.has("exhibit b")
            ? renderMissingField("Exhibit B")
            : "Exhibit B attached."
        }</p>
      </section>
      <div class="doc-mock__sign-grid">
        <div>
          <p class="doc-mock__label">Client</p>
          ${s.has_signature ? renderDetectedField("Signed", "Jordan L. · Principal") : renderMissingField("Client signature")}
        </div>
        <div>
          <p class="doc-mock__label">Counter-party</p>
          ${
            missing.has("counter-signature")
              ? renderMissingField("Counter-signature")
              : renderDetectedField("Signed", "M. Chen · GC")
          }
        </div>
      </div>
    </div>`;
}

function buildBoardPackDoc(file) {
  const s = file.signals || {};
  const missing = new Set((s.missing_elements || []).map((x) => x.toLowerCase()));
  return `
    <div class="doc-mock doc-mock--board">
      <header class="doc-mock__head">
        <div>
          <p class="doc-mock__kicker">Board pack</p>
          <h3 class="doc-mock__title">April 2026 · Directors' briefing</h3>
          <p class="doc-mock__meta">Prepared by Executive Office · ${escapeHtml(formatDisplayDate(file.modified))}</p>
        </div>
        <div class="doc-mock__stamp ${file.versionKind === "final" ? "is-final" : "is-draft"}">${escapeHtml((file.versionKind || "working").toUpperCase())}</div>
      </header>
      <ol class="doc-mock__toc">
        <li>Executive summary</li>
        <li>Financial performance</li>
        <li>Operating highlights</li>
        <li>Governance ${
          missing.has("committee sign-off")
            ? renderMissingField("(Committee sign-off missing)")
            : renderDetectedField("(Committee sign-off", "present)")
        }</li>
        <li>Risk register ${
          missing.has("q2 risk appendix")
            ? renderMissingField("(Q2 risk appendix missing)")
            : "(Q2 risk appendix attached)"
        }</li>
      </ol>
      <div class="doc-mock__signature">
        ${
          missing.has("chair approval")
            ? renderMissingField("Chair approval")
            : renderDetectedField("Chair approval", "A. Okafor")
        }
      </div>
    </div>`;
}

function buildFinanceDoc(file) {
  const s = file.signals || {};
  return `
    <div class="doc-mock doc-mock--finance">
      <header class="doc-mock__head">
        <div>
          <p class="doc-mock__kicker">Month-end close</p>
          <h3 class="doc-mock__title">March 2026 · Finance close report</h3>
          <p class="doc-mock__meta">Close binder · ${escapeHtml(formatDisplayDate(file.modified))}</p>
        </div>
        <div class="doc-mock__stamp is-final">FINAL</div>
      </header>
      <table class="doc-mock__table">
        <thead><tr><th>Account</th><th>Balance</th><th>Variance</th></tr></thead>
        <tbody>
          <tr><td>Revenue (operating)</td><td>$2,184,902.14</td><td class="pos">+3.1%</td></tr>
          <tr><td>COGS</td><td>$812,441.08</td><td class="neg">+1.2%</td></tr>
          <tr><td>Opex</td><td>$604,119.92</td><td>+0.4%</td></tr>
        </tbody>
      </table>
      <div class="doc-mock__totals">
        <div class="doc-mock__total-line">
          <span>Closing total</span>
          <span>${
            s.total_amount_detected
              ? renderDetectedField("Closing", s.total_amount_detected)
              : renderMissingField("Closing total")
          }</span>
        </div>
        <div class="doc-mock__signature">
          ${
            (s.missing_elements || []).some((x) => x.toLowerCase().includes("auditor"))
              ? renderMissingField("Auditor initial")
              : renderDetectedField("Auditor", "K. Rhodes · Ext.")
          }
        </div>
      </div>
    </div>`;
}

function buildPresentationDoc(file) {
  const s = file.signals || {};
  const missing = (s.missing_elements || []).map((x) => x.toLowerCase());
  return `
    <div class="doc-mock doc-mock--deck">
      <header class="doc-mock__head">
        <div>
          <p class="doc-mock__kicker">Client presentation</p>
          <h3 class="doc-mock__title">Meridian · Q2 storyline</h3>
          <p class="doc-mock__meta">Approved Apr 6 · Deliverables / Approved</p>
        </div>
        <div class="doc-mock__stamp is-final">FINAL</div>
      </header>
      <div class="doc-mock__slides">
        <div class="doc-mock__slide"><span>1</span><p>Quarter in review</p></div>
        <div class="doc-mock__slide"><span>2</span><p>Operational wins</p></div>
        <div class="doc-mock__slide"><span>3</span><p>Revenue retention</p></div>
        <div class="doc-mock__slide"><span>4</span><p>Roadmap · Q3</p></div>
        <div class="doc-mock__slide doc-mock__slide--alt"><span>5</span><p>${
          missing.some((x) => x.includes("appendix"))
            ? renderMissingField("Appendix slide")
            : renderDetectedField("Appendix", "attached")
        }</p></div>
      </div>
    </div>`;
}

function buildScreenshotDoc(file) {
  const s = file.signals || {};
  return `
    <div class="doc-mock doc-mock--shot">
      <header class="doc-mock__head">
        <div>
          <p class="doc-mock__kicker">Support capture</p>
          <h3 class="doc-mock__title">Screenshot · ${escapeHtml(formatDisplayDate(file.modified))}</h3>
          <p class="doc-mock__meta">Captures / Support tickets / This week</p>
        </div>
        <div class="doc-mock__stamp is-final">CAPTURE</div>
      </header>
      <div class="doc-mock__frame">
        <div class="doc-mock__frame-bar"><span></span><span></span><span></span></div>
        <div class="doc-mock__frame-body">
          <p><strong>Console · smartfind.app</strong></p>
          <p>Error: cannot resolve workspace id <em>wk_9a21</em></p>
          <p class="doc-mock__frame-mute">Stack trace · retry scheduled</p>
        </div>
      </div>
      <div class="doc-mock__signature">
        ${
          (s.missing_elements || []).some((x) => x.toLowerCase().includes("ticket"))
            ? renderMissingField("Ticket reference")
            : renderDetectedField("Ticket", "SUP-4421")
        }
      </div>
    </div>`;
}

function buildDocViewerHtml(file) {
  if (file && file.source === "real") return buildRealDocViewerHtml(file);
  const t = file.mockDocumentType || file.category || "general";
  if (t === "invoice") return buildInvoiceDoc(file);
  if (t === "contract") return buildContractDoc(file);
  if (t === "board_pack") return buildBoardPackDoc(file);
  if (t === "finance") return buildFinanceDoc(file);
  if (t === "presentation") return buildPresentationDoc(file);
  if (t === "screenshot") return buildScreenshotDoc(file);
  return `<div class="doc-mock"><header class="doc-mock__head"><h3 class="doc-mock__title">${escapeHtml(file.name)}</h3></header><p class="doc-mock__meta">${escapeHtml(file.location)}</p></div>`;
}

function buildRealDocViewerHtml(file) {
  const ef = (file && file.extracted_fields) || {};
  const text = typeof file.extracted_text === "string" ? file.extracted_text : "";
  const ext = String(file.extension || "")
    .replace(/^\./, "")
    .toUpperCase();
  const typeChip = ext || (file.type || "FILE");
  const isInvoice = file.category === "invoice" || isInvoiceCandidate(file);
  const isLegacyDoc = String(file.extension || "").toLowerCase() === ".doc";
  const status = file.extraction_status || null;
  const sigChips = signalBadgesHtml(file);
  const versionKind = file.versionKind || "previous";
  const sizeKb =
    typeof file.file_size === "number" && file.file_size > 0
      ? Math.max(1, Math.round(file.file_size / 1024))
      : null;

  const headerHtml = `
    <header class="doc-mock__head doc-mock--real__head">
      <div class="doc-mock--real__identity">
        <p class="doc-mock--real__chips-row">
          <span class="doc-mock--real__type-chip">${escapeHtml(typeChip)}</span>
          <span class="doc-mock--real__source-chip">Local file</span>
          <span class="${kindClass(versionKind)}">${escapeHtml(kindLabel(versionKind))}</span>
        </p>
        <h3 class="doc-mock__title">${escapeHtml(file.name)}</h3>
        <p class="doc-mock__meta">${escapeHtml(file.location || "")}${
          file.modified
            ? ` · Modified ${escapeHtml(formatDisplayDate(file.modified))}`
            : ""
        }${sizeKb !== null ? ` · ${sizeKb.toLocaleString()} KB` : ""}</p>
      </div>
      ${sigChips ? `<div class="doc-mock--real__chips">${sigChips}</div>` : ""}
    </header>
  `;

  const detected = (label, key) => {
    const v = ef[key];
    return v ? renderDetectedField(label, String(v)) : renderMissingField(label);
  };

  let bodyHtml = "";
  if (status === "error") {
    bodyHtml = `
      <section class="doc-mock--real__body">
        <p class="doc-mock--real__note doc-mock--real__note--warn">
          Smartfind could not read this file's contents. Showing metadata and trust signals only.
        </p>
        ${file.extraction_error ? `<p class="doc-mock--real__error">${escapeHtml(String(file.extraction_error))}</p>` : ""}
        ${buildRealMetadataGridHtml(file, sizeKb, typeChip)}
      </section>
    `;
  } else if (isInvoice && status !== "ok") {
    bodyHtml = `
      <section class="doc-mock--real__body doc-mock--real__body--loading">
        <p class="doc-mock--real__note">Reading invoice content…</p>
        ${buildRealMetadataGridHtml(file, sizeKb, typeChip)}
      </section>
    `;
  } else if (isInvoice && status === "ok") {
    bodyHtml = `
      <section class="doc-mock--real__body">
        <div class="doc-mock--real__fields">
          <div><p class="doc-mock__label">Invoice #</p><p>${detected("Invoice #", "invoice_number")}</p></div>
          <div><p class="doc-mock__label">Invoice date</p><p>${detected("Date", "invoice_date")}</p></div>
          <div><p class="doc-mock__label">Due date</p><p>${detected("Due", "due_date")}</p></div>
          <div><p class="doc-mock__label">Client</p><p>${detected("Client", "client")}</p></div>
          <div><p class="doc-mock__label">Vendor</p><p>${detected("Vendor", "vendor")}</p></div>
          <div><p class="doc-mock__label">Total</p><p>${detected("Total", "total_amount_detected")}</p></div>
          ${ef.subtotal ? `<div><p class="doc-mock__label">Subtotal</p><p>${renderDetectedField("Subtotal", String(ef.subtotal))}</p></div>` : ""}
          ${ef.tax ? `<div><p class="doc-mock__label">Tax</p><p>${renderDetectedField("Tax", String(ef.tax))}</p></div>` : ""}
        </div>
        ${
          text
            ? `<details class="doc-mock--real__excerpt"><summary>Content excerpt (read by Smartfind)</summary><pre>${escapeHtml(text.slice(0, 4000))}</pre></details>`
            : ""
        }
      </section>
    `;
  } else if (text) {
    bodyHtml = `
      <section class="doc-mock--real__body">
        <pre class="doc-mock--real__plain">${escapeHtml(text.slice(0, 4000))}</pre>
        ${buildRealMetadataGridHtml(file, sizeKb, typeChip)}
      </section>
    `;
  } else {
    bodyHtml = `
      <section class="doc-mock--real__body">
        ${buildRealMetadataGridHtml(file, sizeKb, typeChip)}
        <p class="doc-mock--real__note">${
          isLegacyDoc
            ? "Smartfind cannot preview legacy .doc files. Showing metadata and trust signals only."
            : "No content preview available — showing metadata and trust signals."
        }</p>
      </section>
    `;
  }

  return `<div class="doc-mock doc-mock--real">${headerHtml}${bodyHtml}</div>`;
}

function buildRealMetadataGridHtml(file, sizeKb, typeChip) {
  const versionKind = file.versionKind || "previous";
  return `
    <dl class="doc-mock--real__metadata">
      <dt>File type</dt><dd>${escapeHtml(typeChip)}</dd>
      <dt>Modified</dt><dd>${escapeHtml(file.modified ? formatDisplayDate(file.modified) : "—")}</dd>
      ${sizeKb !== null ? `<dt>Size</dt><dd>${sizeKb.toLocaleString()} KB</dd>` : ""}
      <dt>Location</dt><dd>${escapeHtml(file.location || "—")}</dd>
      <dt>Version</dt><dd>${escapeHtml(kindLabel(versionKind))}</dd>
    </dl>
  `;
}

/* -------- Overlay open/close plumbing (context/insights/compare) -------- */

const overlayState = {
  stack: [],
  lastFocus: null,
};

function setBodyLock(lock) {
  if (lock) document.body.style.overflow = "hidden";
  else if (overlayState.stack.length === 0) document.body.style.overflow = "";
}

function openOverlayRoot(rootId, { focusSelector } = {}) {
  const root = document.getElementById(rootId);
  if (!root) return null;
  overlayState.lastFocus = document.activeElement;
  root.hidden = false;
  root.removeAttribute("hidden");
  root.setAttribute("aria-hidden", "false");
  requestAnimationFrame(() => root.classList.add("is-open"));
  overlayState.stack = overlayState.stack.filter((x) => x !== rootId);
  overlayState.stack.push(rootId);
  setBodyLock(true);
  if (focusSelector) {
    setTimeout(() => {
      const el = root.querySelector(focusSelector);
      if (el && typeof el.focus === "function") el.focus();
    }, 60);
  }
  return root;
}

function closeOverlayRoot(rootId) {
  const root = document.getElementById(rootId);
  if (!root || root.hidden) return;
  root.classList.remove("is-open");
  root.setAttribute("aria-hidden", "true");
  overlayState.stack = overlayState.stack.filter((x) => x !== rootId);
  if (rootId === "insightsOverlay") {
    activeInsights.fileId = null;
    activeInsights.repaint = null;
  }
  setTimeout(() => {
    root.hidden = true;
    root.setAttribute("hidden", "hidden");
    const body = root.querySelector("[data-overlay-body]");
    if (body) body.innerHTML = "";
  }, 260);
  setBodyLock(false);
  if (overlayState.lastFocus && typeof overlayState.lastFocus.focus === "function") {
    try {
      overlayState.lastFocus.focus();
    } catch (_) {
      /* ignore */
    }
  }
}

function closeAllTrustOverlays() {
  ["contextOverlay", "insightsOverlay", "compareOverlay"].forEach((id) => {
    const el = document.getElementById(id);
    if (el && !el.hidden) closeOverlayRoot(id);
  });
}

/* -------- Context overlay -------- */

function renderContextBreadcrumb(segments, activeIndex) {
  return segments
    .map((seg, i) => {
      const active = i === activeIndex ? " is-active" : "";
      return `<button type="button" class="ctx-crumb${active}" data-ctx-idx="${i}">${escapeHtml(seg)}</button>`;
    })
    .join(`<span class="ctx-crumb-sep" aria-hidden="true">/</span>`);
}

function renderContextList(file, neighbors, winnerId, activeIndex, segments) {
  const isLoadingRealCluster =
    file &&
    file.source === "real" &&
    isInvoiceCandidate(file) &&
    file.extraction_status !== "ok" &&
    file.extraction_status !== "error";
  if (!neighbors.length) {
    if (isLoadingRealCluster) {
      return `<p class="ctx-empty">Loading related files…</p>`;
    }
    return `<p class="ctx-empty">No related versions found in this cluster.</p>`;
  }
  const filterDepth = activeIndex != null ? activeIndex + 1 : segments.length;
  const filtered = neighbors.filter((n) => {
    const fSegs = String(n.location || "")
      .split("/")
      .map((s) => s.trim())
      .filter(Boolean);
    for (let i = 0; i < filterDepth; i += 1) {
      if (!fSegs[i] || fSegs[i].toLowerCase() !== segments[i].toLowerCase()) return false;
    }
    return true;
  });
  if (!filtered.length) {
    if (isLoadingRealCluster) {
      return `<p class="ctx-empty">Loading related files…</p>`;
    }
    return `<p class="ctx-empty">No related versions found in this cluster at this folder depth.</p>`;
  }
  return filtered
    .map((n) => {
      const isSibling = n.versionGroup && n.versionGroup === file.versionGroup;
      return `
        <div class="ctx-file${isSibling ? " ctx-file--sibling" : ""}">
          <div>
            <p class="ctx-file__name">${escapeHtml(n.name)}</p>
            <p class="ctx-file__path">${escapeHtml(n.location)}</p>
          </div>
          <div class="ctx-file__aside">
            <span class="${kindClass(n.versionKind || "previous")}">${escapeHtml(kindLabel(n.versionKind || "previous"))}</span>
          </div>
        </div>`;
    })
    .join("");
}

function openContextOverlay(file) {
  const allFiles = getWorkspaceFiles();
  const live = allFiles.find((f) => f.id === file.id) || file;
  const { segments, neighbors } = buildContextNeighborhood(live, allFiles);
  const root = document.getElementById("contextOverlay");
  const body = root?.querySelector("[data-overlay-body]");
  if (!root || !body) return;

  let activeIdx = segments.length - 1;
  const titleSeg = segments[activeIdx] || "Context";

  function paint() {
    body.innerHTML = `
      <header class="ctx-head">
        <p class="ctx-kicker">Context trust · where this lives</p>
        <h3 class="ctx-title">${escapeHtml(titleSeg)}</h3>
        <nav class="ctx-breadcrumb" aria-label="Folder path">
          ${renderContextBreadcrumb(segments, activeIdx)}
        </nav>
      </header>
      <section class="ctx-winner">
        <div class="ctx-winner__badge">Recommended in this location</div>
        <div class="ctx-winner__body">
          <p class="ctx-winner__name">${escapeHtml(live.name)}</p>
          <p class="ctx-winner__path">${escapeHtml(live.location)}</p>
          <div class="ctx-winner__chips">${signalBadgesHtml(live, { compact: true })}</div>
        </div>
      </section>
      <p class="ctx-section-label">Nearby files</p>
      <div class="ctx-list">${renderContextList(live, neighbors, live.id, activeIdx, segments)}</div>
      <p class="ctx-foot-note">Smartfind uses folder proximity as a trust signal — files living in <em>Executed / Final distribution</em> rank above <em>Desktop / Drafts</em>.</p>
    `;
    body.querySelectorAll("[data-ctx-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.getAttribute("data-ctx-idx"));
        if (!Number.isNaN(i)) {
          activeIdx = i;
          paint();
        }
      });
    });
  }

  paint();
  openOverlayRoot("contextOverlay", { focusSelector: ".overlay-close" });
}

/* -------- Insights overlay -------- */

function buildExtractedFieldsHtml(file, ef) {
  const status = file.extraction_status || null;
  if (status === "error") {
    return `
      <section class="ins-section ins-extracted">
        <p class="ins-section-title">Extracted fields</p>
        <p class="ins-extracted__error">Could not read file content${
          file.extraction_error ? `: ${escapeHtml(String(file.extraction_error))}` : "."
        }</p>
      </section>
    `;
  }
  if (status !== "ok") {
    return `
      <section class="ins-section ins-extracted">
        <p class="ins-section-title">Extracted fields</p>
        <p class="ins-missing-empty">Reading invoice content…</p>
      </section>
    `;
  }
  const rows = [
    { key: "invoice_number", label: "Invoice #" },
    { key: "invoice_date", label: "Invoice date" },
    { key: "due_date", label: "Due date" },
    { key: "client", label: "Client" },
    { key: "vendor", label: "Vendor" },
    { key: "total_amount_detected", label: "Total" },
    { key: "subtotal", label: "Subtotal" },
    { key: "tax", label: "Tax" },
  ];
  const items = rows
    .map(({ key, label }) => {
      const v = ef[key];
      const present = v != null && v !== "";
      return `<dt>${escapeHtml(label)}</dt><dd${present ? "" : ' class="is-missing"'}>${
        present ? escapeHtml(String(v)) : "Not detected"
      }</dd>`;
    })
    .join("");
  return `
    <section class="ins-section ins-extracted">
      <p class="ins-section-title">Extracted fields</p>
      <dl class="ins-extracted__list">${items}</dl>
    </section>
  `;
}

function buildInsightsPaneHtml(file, matchTokens, flags, clusterFiles) {
  const conf = computeConfidence(file, matchTokens || [], flags || {}, clusterFiles || [file]);
  const s = file.signals || {};
  const completeness = typeof s.completeness === "number" ? s.completeness : 0;
  const missing = Array.isArray(s.missing_elements) ? s.missing_elements : [];
  const trusted = isFileTrusted(file.id);
  const isRealInvoice =
    file.source === "real" && (file.category === "invoice" || isInvoiceCandidate(file));
  const ef = file.extracted_fields || {};

  let reasonPrimary;
  if (file.source === "real" && file.extraction_status === "ok") {
    if (completeness >= 95 && s.has_total && s.has_invoice_number && s.has_client) {
      reasonPrimary =
        "Read invoice content: total, invoice number, and client all detected.";
    } else if (completeness >= 70) {
      reasonPrimary = `Read invoice content: ${completeness}% complete${
        missing.length ? ` (missing ${missing.length} field${missing.length === 1 ? "" : "s"})` : ""
      }.`;
    } else {
      reasonPrimary =
        "Lower confidence — key invoice fields could not be detected from content.";
    }
  } else if (file.source === "real" && file.extraction_status === "error") {
    reasonPrimary =
      "Smartfind could not read this file's content; relying on filename and metadata only.";
  } else if (file.source === "real" && isInvoiceCandidate(file)) {
    reasonPrimary = "Reading invoice content…";
  } else if (file.versionKind === "final" && s.has_signature) {
    reasonPrimary = "Detected as Final: signature present and completeness at 100%.";
  } else if (file.isLikelyLatest) {
    reasonPrimary =
      "Marked trusted-latest, though one or more signals still need review.";
  } else {
    reasonPrimary =
      "Lower confidence — working copy with missing elements vs. the cluster winner.";
  }

  const missingHtml = missing.length
    ? `<ul class="ins-missing-list">${missing.map((m) => `<li>${escapeHtml(m)}</li>`).join("")}</ul>`
    : `<p class="ins-missing-empty">No missing elements flagged.</p>`;

  const extractedSectionHtml = isRealInvoice
    ? buildExtractedFieldsHtml(file, ef)
    : "";

  let duplicateSectionHtml = "";
  if (file.duplicate_status && file.duplicate_status !== "not_duplicate") {
    const isExact = file.duplicate_status === "exact_duplicate";
    const role = file.duplicate_role || "follower";
    let dupHeadline;
    let dupBody;
    if (role === "anchor") {
      dupHeadline = isExact
        ? "Recommended copy — duplicates exist"
        : "Recommended copy — possible duplicates exist";
      dupBody = isExact
        ? "Smartfind found other files with the same invoice (same client, invoice number, total, and date). This is the recommended copy."
        : "Smartfind found other files with overlapping invoice details (same client and either same invoice number or same total). This is the recommended copy.";
    } else if (isExact) {
      dupHeadline = "Duplicate — same invoice as the recommended file";
      dupBody =
        "Same client, invoice number, total, and date as the recommended file. Functionally identical.";
    } else {
      dupHeadline = "Possible duplicate — possible version or copy";
      dupBody =
        "Same client and overlapping invoice details (same invoice number or total) as the recommended file. Could be a different version of the same invoice, or a different invoice from the same client.";
    }
    const followerLinkHtml =
      role !== "anchor"
        ? `<p class="ins-trust-hint"><button type="button" class="ins-why-not" data-ins-why-not="${escapeHtml(file.id)}">Why not this file?</button></p>`
        : "";
    duplicateSectionHtml = `
    <section class="ins-section">
      <p class="ins-section-title">Duplicate context</p>
      <p class="ins-reason">${escapeHtml(dupHeadline)}.</p>
      <p class="ins-trust-hint">${escapeHtml(dupBody)}</p>
      ${followerLinkHtml}
    </section>`;
  }

  return `
    <header class="ins-head">
      <p class="ins-kicker">Content trust · what Smartfind read</p>
      <h3 class="ins-title">${escapeHtml(categoryLabel(file.category || file.mockDocumentType))}</h3>
      <p class="ins-meta">${escapeHtml(file.name)}</p>
    </header>
    <div class="ins-conf">
      <div class="confidence-meter" style="--conf:${conf}">
        <div class="confidence-meter__ring" aria-hidden="true"><span>${conf}</span></div>
        <div>
          <div class="confidence-meter__label">Confidence</div>
          <div class="confidence-meter__val">${conf}%</div>
        </div>
      </div>
      <p class="ins-reason">${escapeHtml(reasonPrimary)}</p>
    </div>
    <dl class="ins-grid">
      <div class="ins-cell${s.has_signature ? " is-ok" : " is-warn"}">
        <dt>Signature</dt>
        <dd>${s.has_signature ? "Present" : "Not detected"}</dd>
      </div>
      <div class="ins-cell${s.total_amount_detected ? " is-ok" : " is-warn"}">
        <dt>Total amount</dt>
        <dd>${s.total_amount_detected ? escapeHtml(s.total_amount_detected) : "Not detected"}</dd>
      </div>
      <div class="ins-cell${completeness >= 95 ? " is-ok" : completeness >= 80 ? " is-mid" : " is-warn"}">
        <dt>Completeness</dt>
        <dd>${completeness}%</dd>
      </div>
      <div class="ins-cell${missing.length === 0 ? " is-ok" : " is-warn"}">
        <dt>Missing elements</dt>
        <dd>${missing.length ? `${missing.length} item${missing.length === 1 ? "" : "s"}` : "None"}</dd>
      </div>
    </dl>
    ${extractedSectionHtml}
    ${duplicateSectionHtml}
    <section class="ins-section">
      <p class="ins-section-title">Missing elements</p>
      ${missingHtml}
    </section>
    <section class="ins-section">
      <p class="ins-section-title">Trust workflow</p>
      <button type="button" class="ins-trust-btn${trusted ? " is-trusted" : ""}" data-ins-trust="${escapeHtml(file.id)}">
        <span class="ins-trust-dot" aria-hidden="true"></span>
        <span class="ins-trust-label">${trusted ? "Trusted file" : "Mark as trusted"}</span>
      </button>
      <p class="ins-trust-hint">Trusted files get a subtle chip in the result list so you can find them fast next time.</p>
    </section>
  `;
}

const activeInsights = { fileId: null, repaint: null };

function openInsightsOverlay(file, ctx) {
  const root = document.getElementById("insightsOverlay");
  const body = root?.querySelector("[data-overlay-body]");
  if (!root || !body) return;
  const matchTokens = ctx?.matchTokens || [];
  const flags = ctx?.flags || { wantsLatest: false, wantsToday: false, wantsFinal: false };
  const clusterFiles = ctx?.clusterFiles || [file];

  function paint() {
    const live =
      getWorkspaceFiles().find((f) => f.id === file.id) || file;
    const isReal = live.source === "real";
    const canOpenOriginal = isReal && !!live.real_path && hasSmartfindAPI();
    const openOriginalHtml = isReal
      ? `
        <section class="ins-section ins-open-original">
          <p class="ins-section-title">Original file</p>
          <button type="button" class="ins-open-original-btn" data-ins-open-original${
            canOpenOriginal ? "" : " disabled aria-disabled=\"true\""
          }>
            <span aria-hidden="true">↗</span>
            <span>Open original in default app</span>
          </button>
          <p class="ins-trust-hint">${
            canOpenOriginal
              ? "Secondary action — Smartfind has already shown you the trust context above."
              : !hasSmartfindAPI()
                ? "Launch the desktop app (npm start) to open the original file."
                : "Original path is not available for this file."
          }</p>
        </section>
      `
      : "";
    body.innerHTML = `
      <div class="ins-split">
        <section class="ins-doc" aria-label="Document preview">
          ${buildDocViewerHtml(live)}
        </section>
        <aside class="ins-pane" aria-label="Smartfind insights">
          ${buildInsightsPaneHtml(live, matchTokens, flags, clusterFiles)}
          ${openOriginalHtml}
        </aside>
      </div>
    `;
    const trustBtn = body.querySelector("[data-ins-trust]");
    trustBtn?.addEventListener("click", () => {
      const id = trustBtn.getAttribute("data-ins-trust");
      if (!id) return;
      const next = !isFileTrusted(id);
      const target =
        getWorkspaceFiles().find((f) => f.id === id) || file;
      if (target && target.source === "real") {
        setRealFileTrusted(target, next);
      } else {
        setFileTrusted(id, next);
      }
      paint();
      refreshTrustUi();
    });
    const whyNotBtn = body.querySelector("[data-ins-why-not]");
    if (whyNotBtn) {
      whyNotBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openCompareOverlay(live);
      });
    }
    const openOriginalBtn = body.querySelector("[data-ins-open-original]");
    if (openOriginalBtn && canOpenOriginal) {
      openOriginalBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        try {
          const res = await window.smartfindAPI.openFile(live.real_path);
          if (!res || res.ok !== true) {
            showToast(
              res && res.error
                ? `Could not open “${live.name}” — ${res.error}`
                : `Could not open “${live.name}”.`,
            );
          }
        } catch (err) {
          showToast(
            `Could not open “${live.name}” — ${String(
              err && err.message ? err.message : err,
            )}`,
          );
        }
      });
    }
  }

  activeInsights.fileId = file.id;
  activeInsights.repaint = paint;

  paint();
  openOverlayRoot("insightsOverlay", { focusSelector: ".overlay-close" });
}

/* -------- Compare overlay -------- */

function buildCompareDiffs(a, b) {
  const sa = a.signals || {};
  const sb = b.signals || {};
  const diffs = [];
  if (Boolean(sa.has_signature) !== Boolean(sb.has_signature)) {
    diffs.push({
      label: "Signature",
      a: sa.has_signature ? "Present" : "Missing",
      b: sb.has_signature ? "Present" : "Missing",
      tone: sa.has_signature ? "pos" : "neg",
    });
  }
  const ca = typeof sa.completeness === "number" ? sa.completeness : 0;
  const cb = typeof sb.completeness === "number" ? sb.completeness : 0;
  if (ca !== cb) {
    diffs.push({
      label: "Completeness",
      a: `${ca}%`,
      b: `${cb}%`,
      tone: ca >= cb ? "pos" : "neg",
    });
  }
  if ((sa.total_amount_detected || null) !== (sb.total_amount_detected || null)) {
    diffs.push({
      label: "Total amount",
      a: sa.total_amount_detected || "Not detected",
      b: sb.total_amount_detected || "Not detected",
      tone: sa.total_amount_detected ? "pos" : "neg",
    });
  }
  const ma = (sa.missing_elements || []).length;
  const mb = (sb.missing_elements || []).length;
  if (ma !== mb) {
    diffs.push({
      label: "Missing elements",
      a: ma === 0 ? "None" : `${ma}`,
      b: mb === 0 ? "None" : `${mb}`,
      tone: ma <= mb ? "pos" : "neg",
    });
  }
  if ((a.versionKind || "") !== (b.versionKind || "")) {
    diffs.push({
      label: "Version kind",
      a: kindLabel(a.versionKind || "previous"),
      b: kindLabel(b.versionKind || "previous"),
      tone: a.versionKind === "final" ? "pos" : "neg",
    });
  }
  if (a.location !== b.location) {
    diffs.push({
      label: "Location",
      a: a.location,
      b: b.location,
      tone: /final|executed|approved|distribution/i.test(a.location) ? "pos" : "neutral",
    });
  }

  if (
    a.source === "real" &&
    b.source === "real" &&
    (a.extracted_fields || b.extracted_fields)
  ) {
    const efa = a.extracted_fields || {};
    const efb = b.extracted_fields || {};
    const fieldRows = [
      { key: "invoice_number", label: "Invoice number" },
      { key: "invoice_date", label: "Invoice date" },
      { key: "due_date", label: "Due date" },
      { key: "client", label: "Client" },
      { key: "vendor", label: "Vendor" },
    ];
    fieldRows.forEach(({ key, label }) => {
      const va = efa[key] || null;
      const vb = efb[key] || null;
      if ((va || vb) && va !== vb) {
        diffs.push({
          label,
          a: va || "Missing",
          b: vb || "Missing",
          tone: va && !vb ? "pos" : !va && vb ? "neg" : "neutral",
        });
      }
    });
    if (Boolean(efa.has_line_items) !== Boolean(efb.has_line_items)) {
      diffs.push({
        label: "Line items",
        a: efa.has_line_items ? "Detected" : "Not detected",
        b: efb.has_line_items ? "Detected" : "Not detected",
        tone: efa.has_line_items ? "pos" : "neg",
      });
    }
  }

  return diffs;
}

// Compact list of fields that are present and equal on both sides. Used to
// reassure the user "what's the same" alongside the existing differences list.
function buildCompareIdentical(a, b) {
  const same = [];
  const sa = a.signals || {};
  const sb = b.signals || {};
  if (Boolean(sa.has_signature) && Boolean(sb.has_signature)) {
    same.push({ label: "Signature", value: "Present" });
  }
  if (
    typeof sa.completeness === "number" &&
    typeof sb.completeness === "number" &&
    sa.completeness === sb.completeness
  ) {
    same.push({ label: "Completeness", value: `${sa.completeness}%` });
  }
  if (
    sa.total_amount_detected &&
    sb.total_amount_detected &&
    sa.total_amount_detected === sb.total_amount_detected
  ) {
    same.push({ label: "Total amount", value: sa.total_amount_detected });
  }
  if ((a.versionKind || "") === (b.versionKind || "") && a.versionKind) {
    same.push({ label: "Version kind", value: kindLabel(a.versionKind) });
  }
  if ((a.location || "") === (b.location || "") && a.location) {
    same.push({ label: "Location", value: a.location });
  }
  if (a.source === "real" && b.source === "real") {
    const efa = a.extracted_fields || {};
    const efb = b.extracted_fields || {};
    [
      { key: "client", label: "Client" },
      { key: "vendor", label: "Vendor" },
      { key: "invoice_number", label: "Invoice number" },
      { key: "invoice_date", label: "Invoice date" },
      { key: "due_date", label: "Due date" },
    ].forEach(({ key, label }) => {
      if (efa[key] && efb[key] && String(efa[key]) === String(efb[key])) {
        same.push({ label, value: String(efa[key]) });
      }
    });
    if (Boolean(efa.has_line_items) && Boolean(efb.has_line_items)) {
      same.push({ label: "Line items", value: "Detected on both" });
    }
  }
  return same;
}

function dupStatusLabel(file) {
  if (!file) return "";
  if (file.duplicate_status === "exact_duplicate") return "Duplicate";
  if (file.duplicate_status === "near_duplicate") return "Possible duplicate";
  return "Different invoice";
}

// Short compare-modal copy: why winner vs compared (text only, max two
// reason phrases per side, joined with " · ").
function buildCompareDecisionExplainHtml(winner, draftFile) {
  const ew = winner.extracted_fields || {};
  const ed = draftFile.extracted_fields || {};
  const sw = winner.signals || {};
  const sd = draftFile.signals || {};
  const cw = typeof sw.completeness === "number" ? sw.completeness : null;
  const cd = typeof sd.completeness === "number" ? sd.completeness : null;
  const mw = Array.isArray(sw.missing_elements) ? sw.missing_elements.length : 0;
  const md = Array.isArray(sd.missing_elements) ? sd.missing_elements.length : 0;
  const dw = ew.invoice_date ? Date.parse(String(ew.invoice_date).trim()) : NaN;
  const dd = ed.invoice_date ? Date.parse(String(ed.invoice_date).trim()) : NaN;

  const win = [];
  if (!Number.isNaN(dw) && !Number.isNaN(dd) && dw > dd) win.push("newer invoice date");
  if (cw != null && cd != null && cw > cd) win.push("more complete");
  if (mw < md) win.push("fewer missing fields");
  if (sw.has_signature && !sd.has_signature) win.push("signature detected");

  const lose = [];
  if (!Number.isNaN(dw) && !Number.isNaN(dd) && dd < dw) lose.push("older invoice date");
  if (md > mw) lose.push("more missing fields");
  if (draftFile.duplicate_role === "follower") {
    if (draftFile.duplicate_status === "exact_duplicate") lose.push("duplicate of the recommended file");
    else if (draftFile.duplicate_status === "near_duplicate") lose.push("possible duplicate of the recommended file");
  }
  if (cd != null && cw != null && cd < cw) lose.push("less complete");
  if (!sd.has_signature && sw.has_signature) lose.push("signature not detected on this file");

  let winPhrase = win.slice(0, 2).join(" · ");
  if (!winPhrase) {
    const chip = describeWinnerReason(winner, draftFile);
    winPhrase = chip || "stronger signals on tracked fields in this cluster";
  }
  let losePhrase = lose.slice(0, 2).join(" · ");
  if (!losePhrase) losePhrase = "lower-ranked on dates, completeness, or duplicate status vs. the recommended file";

  return `
    <div class="cmp-explain" style="margin:0.65rem 0 0.5rem;font-size:0.88rem;line-height:1.45;color:var(--text);">
      <p style="margin:0 0 0.45rem;"><strong>${escapeHtml(winner.name)} is recommended because:</strong> ${escapeHtml(winPhrase)}</p>
      <p style="margin:0;"><strong>${escapeHtml(draftFile.name)} is not recommended because:</strong> ${escapeHtml(losePhrase)}</p>
    </div>`;
}

function openCompareOverlay(draftFile) {
  const all = getWorkspaceFiles();
  const found = findClusterWinnerFor(draftFile, all);
  if (!found) {
    showToast("No related final version available for this file.", "emerald");
    return;
  }
  const winner = found.winner;
  const root = document.getElementById("compareOverlay");
  const body = root?.querySelector("[data-overlay-body]");
  if (!root || !body) return;

  const diffs = buildCompareDiffs(winner, draftFile);
  const same = buildCompareIdentical(winner, draftFile);
  // Read the canonical card value first; only fall back to computeConfidence
  // when the file was never displayed in the current paint (e.g. compare
  // opened from outside an active search).
  const confA = displayedConfidenceFor(winner, [], {}, found.siblings);
  const confB = displayedConfidenceFor(draftFile, [], {}, found.siblings);
  const reasonChip = describeWinnerReason(winner, draftFile);
  const dupLabel = dupStatusLabel(draftFile);
  const draftKindLabel = escapeHtml(kindLabel(draftFile.versionKind || "previous"));

  const identicalHtml = same.length
    ? `<ul class="cmp-identical__list">${same
        .map(
          (s) =>
            `<li><span class="cmp-identical__label">${escapeHtml(s.label)}</span><span class="cmp-identical__value">${escapeHtml(String(s.value))}</span></li>`,
        )
        .join("")}</ul>`
    : `<p class="cmp-identical__empty">No tracked fields match exactly on both files.</p>`;

  const decisionExplainHtml = buildCompareDecisionExplainHtml(winner, draftFile);

  body.innerHTML = `
    <header class="cmp-head">
      <p class="cmp-kicker">Compare with Recommended</p>
      <div class="cmp-decision">
        <p class="cmp-decision__line"><span class="cmp-decision__label">Recommended:</span> <strong>${escapeHtml(winner.name)}</strong>${
          reasonChip ? ` <span class="cmp-decision__chip cmp-decision__chip--reason">${escapeHtml(reasonChip)}</span>` : ""
        }</p>
        <p class="cmp-decision__line"><span class="cmp-decision__label">Compared:</span> <strong>${escapeHtml(draftFile.name)}</strong> <span class="cmp-decision__chip cmp-decision__chip--status">${escapeHtml(dupLabel)}</span></p>
      </div>
      <p class="cmp-meta">Cluster: <code>${escapeHtml(draftFile.versionGroup || draftFile.duplicate_group_id || "—")}</code></p>
    </header>
    <div class="cmp-split">
      <section class="cmp-col cmp-col--winner">
        <div class="cmp-col__head">
          <span class="cmp-col__tag">Recommended</span>
          <div class="confidence-meter" style="--conf:${confA}">
            <div class="confidence-meter__ring" aria-hidden="true"><span>${confA}</span></div>
            <div>
              <div class="confidence-meter__label">Confidence</div>
              <div class="confidence-meter__val">${confA}%</div>
            </div>
          </div>
        </div>
        <p class="cmp-col__name">${escapeHtml(winner.name)}</p>
        <p class="cmp-col__path">${escapeHtml(winner.location)}</p>
        <div class="cmp-col__chips">${signalBadgesHtml(winner, { compact: true })}</div>
      </section>
      <section class="cmp-col cmp-col--other">
        <div class="cmp-col__head">
          <span class="cmp-col__tag cmp-col__tag--muted">${draftKindLabel}</span>
          <div class="confidence-meter" style="--conf:${confB}">
            <div class="confidence-meter__ring" aria-hidden="true"><span>${confB}</span></div>
            <div>
              <div class="confidence-meter__label">Confidence</div>
              <div class="confidence-meter__val">${confB}%</div>
            </div>
          </div>
        </div>
        <p class="cmp-col__name">${escapeHtml(draftFile.name)}</p>
        <p class="cmp-col__path">${escapeHtml(draftFile.location)}</p>
        <div class="cmp-col__chips">${signalBadgesHtml(draftFile, { compact: true })}</div>
      </section>
    </div>
    <section class="cmp-identical">
      <p class="cmp-identical__title">Identical fields</p>
      ${identicalHtml}
    </section>
    ${decisionExplainHtml}
    <section class="cmp-diffs">
      <p class="cmp-diffs__title">Differences</p>
      ${
        diffs.length
          ? `<table class="cmp-diffs__table">
              <thead><tr><th>Signal</th><th>Recommended</th><th>${draftKindLabel}</th></tr></thead>
              <tbody>${diffs
                .map(
                  (d) => `
                  <tr class="cmp-diffs__row cmp-diffs__row--${d.tone}">
                    <td>${escapeHtml(d.label)}</td>
                    <td>${escapeHtml(String(d.a))}</td>
                    <td>${escapeHtml(String(d.b))}</td>
                  </tr>`,
                )
                .join("")}</tbody>
            </table>`
          : `<p class="cmp-diffs__empty">No material differences detected on tracked signals.</p>`
      }
    </section>
    ${buildMultiCompareSectionHtml(winner, found.siblings)}
  `;

  openOverlayRoot("compareOverlay", { focusSelector: ".overlay-close" });
}

function buildMultiCompareSectionHtml(winner, siblings) {
  if (!winner || !Array.isArray(siblings)) return "";
  const followers = siblings.filter((f) => f.id !== winner.id);
  if (followers.length < 3) return "";

  const cap = 8;
  const rankedFollowers = followers
    .map((f) => ({
      file: f,
      conf: displayedConfidenceFor(f, [], {}, siblings),
    }))
    .sort((a, b) => b.conf - a.conf);
  const showing = rankedFollowers.slice(0, cap);
  const truncated = rankedFollowers.length - showing.length;
  const winnerConf = displayedConfidenceFor(winner, [], {}, siblings);

  const rows = showing
    .map(({ file: f, conf }) => {
      const ef = f.extracted_fields || {};
      const sigs = f.signals || {};
      const completeness =
        typeof sigs.completeness === "number" ? `${sigs.completeness}%` : "—";
      const missingN = Array.isArray(sigs.missing_elements)
        ? sigs.missing_elements.length
        : 0;
      const reasonParts = [];
      if (f.duplicate_status === "exact_duplicate") {
        reasonParts.push("Same invoice as recommended");
      } else if (f.duplicate_status === "near_duplicate") {
        reasonParts.push("Possible version/copy");
      }
      if (f.versionKind && f.versionKind !== "final") {
        reasonParts.push(`${kindLabel(f.versionKind)} version`);
      }
      if (missingN > 0) {
        reasonParts.push(`${missingN} missing field${missingN === 1 ? "" : "s"}`);
      }
      if (conf < winnerConf) {
        reasonParts.push(`${winnerConf - conf} pts below recommended`);
      }
      const reason = reasonParts.length
        ? reasonParts.join(" · ")
        : "Lower overall confidence vs. recommended";

      const dupTone =
        f.duplicate_status === "exact_duplicate"
          ? "exact"
          : f.duplicate_status === "near_duplicate"
            ? "near"
            : "weak";
      const dupChipHtml =
        f.duplicate_status && f.duplicate_status !== "not_duplicate"
          ? `<span class="dup-chip dup-chip--${f.duplicate_status === "exact_duplicate" ? "exact" : "near"}">${
              f.duplicate_status === "exact_duplicate"
                ? "Duplicate"
                : "Possible duplicate"
            }</span>`
          : "—";

      return `
        <tr class="cmp-multi__row cmp-multi__row--${dupTone}">
          <td class="cmp-multi__cell-name">
            <span class="cmp-multi__name">${escapeHtml(f.name)}</span>
            <span class="${kindClass(f.versionKind || "previous")}">${escapeHtml(kindLabel(f.versionKind || "previous"))}</span>
          </td>
          <td class="cmp-multi__cell-conf">${conf}%</td>
          <td>${escapeHtml(completeness)}</td>
          <td>${missingN > 0 ? missingN : "—"}</td>
          <td>${escapeHtml(ef.invoice_number || "—")}</td>
          <td>${escapeHtml(ef.client || "—")}</td>
          <td>${escapeHtml(ef.vendor || "—")}</td>
          <td>${escapeHtml(ef.total_amount_detected || "—")}</td>
          <td>${escapeHtml(ef.invoice_date || "—")}</td>
          <td>${escapeHtml(ef.due_date || "—")}</td>
          <td>${dupChipHtml}</td>
          <td class="cmp-multi__reason">${escapeHtml(reason)}</td>
        </tr>
      `;
    })
    .join("");

  const truncatedNote =
    truncated > 0
      ? `<p class="cmp-multi__truncated">Showing top ${cap} of ${rankedFollowers.length} related files (sorted by confidence).</p>`
      : "";

  return `
    <section class="cmp-multi">
      <header class="cmp-multi__head">
        <p class="cmp-multi__title">Compare all related files in this cluster</p>
        <p class="cmp-multi__sub">Recommended winner anchored at <strong>${winnerConf}%</strong> — ${rankedFollowers.length} other file${rankedFollowers.length === 1 ? "" : "s"} compared below.</p>
      </header>
      <div class="cmp-multi__scroll">
        <table class="cmp-multi__table">
          <thead>
            <tr>
              <th>File</th>
              <th>Confidence</th>
              <th>Completeness</th>
              <th>Missing</th>
              <th>Invoice #</th>
              <th>Client</th>
              <th>Vendor</th>
              <th>Total</th>
              <th>Date</th>
              <th>Due</th>
              <th>Status</th>
              <th>Why weaker</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      ${truncatedNote}
    </section>
  `;
}

/* -------- Overlay plumbing (ESC + backdrop + close buttons) -------- */

function initTrustOverlays() {
  const ids = ["contextOverlay", "insightsOverlay", "compareOverlay"];
  ids.forEach((id) => {
    const root = document.getElementById(id);
    if (!root) return;
    root.querySelectorAll(".overlay-backdrop").forEach((b) =>
      b.addEventListener("click", () => closeOverlayRoot(id)),
    );
    root.querySelectorAll(".overlay-close").forEach((b) =>
      b.addEventListener("click", () => closeOverlayRoot(id)),
    );
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    const top = overlayState.stack[overlayState.stack.length - 1];
    if (top) {
      e.stopPropagation();
      closeOverlayRoot(top);
    }
  });
}

function renderComparePanel(cluster, winner, matchTokens, flags) {
  const panel = document.createElement("section");
  panel.className = "compare-panel";
  panel.setAttribute("aria-label", "Smart comparison");

  const others = cluster.files
    .filter((f) => f.id !== winner.id)
    .sort((a, b) => new Date(b.modified) - new Date(a.modified));

  const conf = computeConfidence(winner, matchTokens, flags, cluster.files);
  const wPath = highlightText(winner.location, matchTokens);
  const wName = highlightText(winner.name, matchTokens);

  const selected = uiState.selectedId
    ? cluster.files.find((f) => f.id === uiState.selectedId)
    : null;
  const note =
    selected && selected.id !== winner.id
      ? `<p class="compare-note">You’re inspecting <strong>${escapeHtml(selected.name)}</strong>. Smartfind still recommends <strong>${escapeHtml(winner.name)}</strong> (${conf}% confidence) based on trust signals.</p>`
      : `<p class="compare-note">Finder = flat list · <strong>Smartfind = compare + recommend</strong> with explicit confidence.</p>`;

  const winnerChips = signalBadgesHtml(winner, { compact: true });
  const otherCount = others.length;

  panel.innerHTML = `
    <p class="compare-panel__label">Recommended result</p>
    <div class="compare-panel__grid">
      <div class="compare-winner">
        <div class="compare-winner__head">
          <h3 class="compare-winner__title">Winner</h3>
          <div class="confidence-meter" style="--conf:${conf}">
            <div class="confidence-meter__ring" aria-hidden="true"><span>${conf}</span></div>
            <div>
              <div class="confidence-meter__label">Confidence</div>
              <div class="confidence-meter__val">${conf}%</div>
            </div>
          </div>
        </div>
        <p class="compare-winner__name">${wName}</p>
        <p class="compare-winner__path">${wPath}</p>
        ${winnerChips ? `<div class="compare-winner__chips">${winnerChips}</div>` : ""}
        <p class="compare-winner__why">${escapeHtml(buildReasonLines(winner, matchTokens, flags, cluster.files, conf)[0] || "Highest trust score in this duplicate cluster.")}</p>
      </div>
      <div class="compare-others compare-stack" data-stack-collapsed="true">
        <div class="compare-stack__head">
          <h4 class="compare-others__title">Related versions in this cluster</h4>
          ${
            otherCount > 0
              ? `<button type="button" class="compare-stack__toggle" data-stack-toggle aria-expanded="false">+${otherCount} related version${otherCount === 1 ? "" : "s"}</button>`
              : ""
          }
        </div>
        <div class="compare-stack__list" data-stack-list>
          ${others
            .map((f) => {
              const k = f.versionKind || "previous";
              const chips = signalBadgesHtml(f, { compact: true });
              return `
            <div class="compare-row" data-file-id="${escapeHtml(f.id)}">
              <span class="${kindClass(k)}">${kindLabel(k)}</span>
              <div class="compare-row__body">
                <span class="compare-row__name">${highlightText(f.name, matchTokens)}</span>
                ${chips ? `<div class="compare-row__chips">${chips}</div>` : ""}
              </div>
            </div>`;
            })
            .join("")}
        </div>
      </div>
    </div>
    ${note}
  `;

  const stackRoot = panel.querySelector(".compare-stack");
  const stackBtn = panel.querySelector("[data-stack-toggle]");
  stackBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    const collapsed = stackRoot?.getAttribute("data-stack-collapsed") === "true";
    const next = !collapsed;
    stackRoot?.setAttribute("data-stack-collapsed", next ? "true" : "false");
    stackBtn.setAttribute("aria-expanded", next ? "false" : "true");
    stackBtn.textContent = next
      ? `+${otherCount} related version${otherCount === 1 ? "" : "s"}`
      : `Hide related versions`;
  });

  panel.querySelectorAll("[data-file-id]").forEach((row) => {
    row.setAttribute("role", "button");
    row.tabIndex = 0;
    row.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        row.click();
      }
    });
    row.addEventListener("click", () => {
      const id = row.getAttribute("data-file-id");
      if (!id) return;
      uiState.selectedId = id;
      if (paintContext) paintResults(paintContext);
    });
  });

  return panel;
}

function intentHeading(subq) {
  const l = subq.toLowerCase();
  if (l.includes("invoice")) return "Matching invoices";
  if (l.includes("contract")) return "Matching contracts";
  if (l.includes("board")) return "Matching board packs";
  if (l.includes("screenshot")) return "Matching screenshots";
  if (l.includes("presentation") || l.includes("deck") || l.includes("client")) {
    return "Matching presentations";
  }
  if (l.includes("finance") || l.includes("close")) return "Matching finance reports";
  return `Matching “${escapeHtml(subq)}”`;
}

function runStructuredSearch(subquery, files, options = {}) {
  const strictAll = options.strictAllTokens === true;
  const { matchTokens, wantsLatest, wantsToday, wantsFinal } = tokenizeQuery(subquery);
  const flags = { wantsLatest, wantsToday, wantsFinal };
  const today = todayISO();

  let list = files.map((f) => ({
    file: f,
    haystack: buildHaystack(f),
  }));

  list = list.filter(({ file, haystack }) => {
    if (wantsToday && file.modified !== today) return false;
    if (strictAll) {
      if (matchTokens.length === 0) return false;
      return matchTokens.every((t) => strictConceptRelevant(file, t));
    }
    return flexibleMatchOk(file, matchTokens, haystack);
  });

  list = applyTierAwareFilter(list, matchTokens);

  if (wantsLatest && list.length > 0) {
    list = list.filter(({ file }) => file.isLikelyLatest);
  }

  if (wantsFinal && list.length > 0) {
    list = list.filter(({ file }) => file.name.toLowerCase().includes("final"));
  }

  let softFallback = false;
  const nameTokPass = applyStrictNameLikeTokenFilter(list, matchTokens);
  list = nameTokPass.list;
  softFallback = nameTokPass.nameTokenSoftFallback;

  list.sort((a, b) => {
    const scoreA = rankScore(a.file, matchTokens, a.haystack, flags);
    const scoreB = rankScore(b.file, matchTokens, b.haystack, flags);
    return scoreB - scoreA;
  });

  return { list, matchTokens, flags, softFallback };
}

function bestKindAcrossTokens(file, haystack, matchTokens) {
  const order = [
    "entity_exact",
    "name_word",
    "content_word",
    "path_word",
    "synonym",
    "prefix",
    "substring_weak",
    "none",
  ];
  let bestRank = -1;
  let bestKind = "none";
  for (const t of matchTokens) {
    const k = tokenMatchKind(t, file, haystack);
    const r = order.length - order.indexOf(k);
    if (r > bestRank) {
      bestRank = r;
      bestKind = k;
    }
  }
  return bestKind;
}

function applyTierAwareFilter(list, matchTokens) {
  if (!matchTokens || matchTokens.length === 0) return list;
  if (!list || list.length === 0) return list;
  const STRONG = new Set(["entity_exact", "name_word"]);
  const WEAK = new Set(["substring_weak", "prefix", "none"]);
  const WEAK_WHEN_STRONG_EXISTS = new Set(["substring_weak", "prefix"]);

  const classified = list.map(({ file, haystack }) => {
    const perToken = {};
    for (const t of matchTokens) {
      perToken[t] = tokenMatchKind(t, file, haystack);
    }
    return {
      file,
      haystack,
      perToken,
      bestKind: bestKindAcrossTokens(file, haystack, matchTokens),
    };
  });

  // Per-name-like-token strong bar:
  // For each name-like token in the query, if any survivor matches it strongly,
  // drop survivors whose match for THAT token is weak (none/substring_weak/prefix).
  const nameLikeTokens = matchTokens.filter(isNameLikeToken);
  let survivors = classified;
  for (const t of nameLikeTokens) {
    const anyStrongForT = survivors.some((x) => STRONG.has(x.perToken[t]));
    if (!anyStrongForT) continue;
    survivors = survivors.filter((x) => !WEAK.has(x.perToken[t]));
  }

  // Whole-file weak bar (kept from the previous behaviour):
  const hasStrongAnywhere = survivors.some((x) => STRONG.has(x.bestKind));
  if (hasStrongAnywhere) {
    return survivors
      .filter((x) => !WEAK_WHEN_STRONG_EXISTS.has(x.bestKind))
      .map(({ file, haystack }) => ({ file, haystack }));
  }

  let weakCount = 0;
  const out = [];
  for (const x of survivors) {
    if (x.bestKind === "substring_weak") {
      if (weakCount >= 8) continue;
      weakCount += 1;
    }
    out.push({ file: x.file, haystack: x.haystack });
  }
  return out;
}

function renderCard(file, ctx) {
  const {
    matchTokens,
    flags,
    clusterFiles,
    isRecommended,
    openWhyDrawer,
    recommendationSubtitle,
    matchStatus,
  } = ctx;

  // A fallback_field_match row must NEVER read as recommended, even if it
  // is the top-ranked row in its cluster/group. Suppress the recommended
  // chrome (class, ribbon, featured confidence meter) at render time only —
  // ranking, clustering, and pickWinner are unchanged.
  const isFallback = matchStatus?.status === "fallback_field_match";
  const showAsRecommended = isRecommended && !isFallback;

  const card = document.createElement("article");
  card.className = "result-card";
  card.dataset.fileId = file.id;

  const conf = computeConfidence(file, matchTokens, flags, clusterFiles);
  // Register this file's displayed confidence so downstream UI surfaces
  // (compare modal, multi-compare table, etc.) reuse the exact same value
  // and never recompute with different tokens/flags/cluster context.
  displayedConfidenceByFileId.set(file.id, conf);
  if (showAsRecommended) card.classList.add("result-card--recommended");
  if (uiState.selectedId === file.id) card.classList.add("result-card--selected");

  const grid = document.createElement("div");
  grid.className = "result-card-grid";

  if (showAsRecommended) {
    const ribbon = document.createElement("div");
    ribbon.className = "result-card-ribbon";
    ribbon.setAttribute("aria-hidden", "true");
    ribbon.textContent = "Recommended result";
    if (recommendationSubtitle) {
      const subtitle = document.createElement("span");
      subtitle.className = "result-card-ribbon__subtitle";
      subtitle.textContent = recommendationSubtitle;
      ribbon.appendChild(subtitle);
    }
    card.appendChild(ribbon);
  }

  const main = document.createElement("div");
  main.className = "result-card-main";

  const title = document.createElement("h3");
  title.className = "result-name";
  title.innerHTML = highlightText(file.name, matchTokens);

  const path = document.createElement("p");
  path.className = "result-path";
  path.innerHTML = highlightText(file.location, matchTokens);

  const row = document.createElement("div");
  row.className = "result-meta-row";

  const typeEl = document.createElement("span");
  typeEl.className = "result-type";
  typeEl.textContent = file.type;

  const dateEl = document.createElement("span");
  dateEl.className = "result-date";
  dateEl.innerHTML = `Modified <span>${formatDisplayDate(file.modified)}</span>`;

  const openWhy = (e) => {
    e.stopPropagation();
    openWhyDrawer(file, {
      matchTokens,
      flags,
      clusterFiles,
      confidence: conf,
      matchStatus,
    });
  };

  if (showAsRecommended) {
    const meter = document.createElement("button");
    meter.type = "button";
    meter.className = "confidence-meter confidence-meter--featured confidence-meter--clickable";
    meter.style.setProperty("--conf", String(conf));
    meter.setAttribute("aria-label", `Why this match — confidence ${conf}%`);
    meter.title = "Click to see why Smartfind recommends this";
    meter.innerHTML = `
      <div class="confidence-meter__ring" aria-hidden="true"><span>${conf}</span></div>
      <div>
        <div class="confidence-meter__label">Confidence</div>
        <div class="confidence-meter__val">${conf}%</div>
      </div>
      <span class="confidence-meter__cta" aria-hidden="true">Why?</span>`;
    meter.addEventListener("click", openWhy);
    row.append(typeEl, dateEl, meter);
  } else {
    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = "confidence-meter--inline";
    pill.setAttribute("aria-label", `Why this match — confidence ${conf}%`);
    pill.title = "Click to see why";
    pill.innerHTML = `<span class="confidence-meter--inline__val">${conf}%</span><span class="confidence-meter--inline__label">Why?</span>`;
    pill.addEventListener("click", openWhy);
    row.append(typeEl, dateEl, pill);
  }

  main.append(title, path, row);

  const aside = document.createElement("div");
  aside.className = "result-aside";

  if (file.isLikelyLatest) {
    const badge = document.createElement("span");
    badge.className = "badge-latest";
    badge.textContent = "Likely Latest Version";
    aside.appendChild(badge);
  } else {
    const badge = document.createElement("span");
    badge.className = "badge-earlier";
    badge.textContent = "Earlier version";
    aside.appendChild(badge);
  }

  const vk = file.versionKind || "previous";
  const kindMini = document.createElement("span");
  kindMini.className = kindClass(vk);
  kindMini.textContent = kindLabel(vk);
  aside.appendChild(kindMini);

  if (isFallback) {
    const closest = document.createElement("span");
    closest.className = "badge-earlier";
    closest.textContent = "Closest match";
    closest.title =
      "Closest available result — does not exactly match a requested field.";
    aside.appendChild(closest);
  }

  if (
    file.duplicate_status &&
    file.duplicate_status !== "not_duplicate" &&
    file.duplicate_role === "follower"
  ) {
    const dupChip = document.createElement("span");
    const isExact = file.duplicate_status === "exact_duplicate";
    dupChip.className = `dup-chip ${isExact ? "dup-chip--exact" : "dup-chip--near"}`;
    dupChip.textContent = isExact ? "Duplicate" : "Possible duplicate";
    dupChip.title = isExact
      ? "Same invoice as the recommended file."
      : (file.duplicate_reason || "Possible version or copy of the recommended file.");
    aside.appendChild(dupChip);
  }

  if (file.source === "real") {
    const sourceChip = document.createElement("span");
    sourceChip.className = "badge-source-real";
    sourceChip.textContent = "Local";
    sourceChip.title = "From your connected folder";
    aside.appendChild(sourceChip);
  }

  if (file.source === "real") {
    const trustBtn = document.createElement("button");
    trustBtn.type = "button";
    const applyTrustState = () => {
      const on = isFileTrusted(file.id);
      trustBtn.className = on ? "action-trust action-trust--on" : "action-trust";
      trustBtn.textContent = on ? "Trusted" : "Mark as Trusted";
      trustBtn.setAttribute("aria-pressed", on ? "true" : "false");
      trustBtn.title = on
        ? "Trusted — click to remove from Trusted Files"
        : "Mark this real file as Trusted";
    };
    applyTrustState();
    trustBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const next = !isFileTrusted(file.id);
      setRealFileTrusted(file, next);
      applyTrustState();
      refreshTrustUi();
    });
    aside.appendChild(trustBtn);
  } else if (isFileTrusted(file.id)) {
    const trusted = document.createElement("span");
    trusted.className = "badge-trusted";
    trusted.textContent = "Trusted";
    aside.appendChild(trusted);
  }

  if (file.hint) {
    const hint = document.createElement("p");
    hint.className = "result-hint";
    hint.textContent = file.hint;
    aside.appendChild(hint);
  }

  const chipsHtml = signalBadgesHtml(file, { compact: true });
  if (chipsHtml) {
    const chips = document.createElement("div");
    chips.className = "result-signals";
    chips.innerHTML = chipsHtml;
    main.appendChild(chips);
  }

  grid.append(main, aside);
  card.appendChild(grid);

  const footer = document.createElement("div");
  footer.className = "result-footer";

  const actions = document.createElement("div");
  actions.className = "result-actions";

  const openBtn = document.createElement("button");
  openBtn.type = "button";
  openBtn.className = "action-btn action-btn--primary";
  openBtn.textContent = "Open File";
  openBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    openInsightsOverlay(file, { matchTokens, flags, clusterFiles });
  });

  const contextBtn = document.createElement("button");
  contextBtn.type = "button";
  contextBtn.className = "action-btn action-btn--ghost";
  contextBtn.textContent = "View Context";
  contextBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    openContextOverlay(file);
  });

  actions.append(openBtn, contextBtn);

  const isDuplicateFollower =
    file.duplicate_role === "follower" &&
    file.duplicate_status &&
    file.duplicate_status !== "not_duplicate";
  const winnerSibling = findClusterWinnerFor(file, getWorkspaceFiles());
  // Mutually exclusive secondary actions, both routed through the existing
  // Compare modal. Duplicate followers get "View duplicate details"; non-
  // duplicate version siblings keep "Compare with Recommended". Anchor /
  // recommended cards still get no Compare button.
  if (!isRecommended && winnerSibling) {
    const cmpBtn = document.createElement("button");
    cmpBtn.type = "button";
    cmpBtn.className = isDuplicateFollower
      ? "action-btn action-btn--ghost action-btn--dup-detail"
      : "action-btn action-btn--ghost action-btn--compare";
    cmpBtn.textContent = isDuplicateFollower
      ? "View duplicate details"
      : "Compare with Recommended";
    cmpBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openCompareOverlay(file);
    });
    actions.append(cmpBtn);
  }

  footer.append(actions);
  card.appendChild(footer);

  card.addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    uiState.selectedId = file.id;
    if (paintContext) paintResults(paintContext);
  });

  return card;
}

function openWhyDrawer(file, { matchTokens, flags, clusterFiles, confidence, matchStatus }) {
  const root = document.getElementById("whyDrawer");
  const body = document.getElementById("drawerBody");
  if (!root || !body) return;

  const conf = confidence ?? computeConfidence(file, matchTokens, flags, clusterFiles);
  const lines = buildReasonLines(file, matchTokens, flags, clusterFiles, conf);
  const dupN = clusterFiles ? clusterFiles.length - 1 : 0;
  const isFallbackMatch =
    matchStatus?.status === "fallback_field_match" &&
    Array.isArray(matchStatus?.failed) &&
    matchStatus.failed.length > 0;

  const terms =
    matchTokens.length > 0
      ? matchTokens.map((t) => `<span class="drawer-term">${escapeHtml(t)}</span>`).join("")
      : `<span class="drawer-term">(browse mode)</span>`;

  // Section 1 — Extracted invoice content (real invoice candidates only,
  // per Decision Lock 6). Compact <dl> grid; fields and order match the
  // Insights pane wording.
  let extractedSectionHtml = "";
  if (file.source === "real" && isInvoiceCandidate(file)) {
    const ef = file.extracted_fields || {};
    const sigs = file.signals || {};
    const completeness =
      typeof sigs.completeness === "number" ? `${sigs.completeness}%` : "—";
    const missing = Array.isArray(sigs.missing_elements) ? sigs.missing_elements : [];
    const missingValue = missing.length
      ? `${missing.length} field${missing.length === 1 ? "" : "s"}: ${missing.join(", ")}`
      : "None";
    const rows = [
      ["Client", ef.client || "—"],
      ["Invoice number", ef.invoice_number || "—"],
      ["Invoice date", ef.invoice_date || "—"],
      ["Due date", ef.due_date || "—"],
      ["Total", ef.total_amount_detected || "—"],
      ["Vendor", ef.vendor || "—"],
      ["Signature", sigs.has_signature ? "Present" : "Missing"],
      ["Completeness", completeness],
      ["Missing fields", missingValue],
    ];
    extractedSectionHtml = `
      <p class="drawer-section-title">Extracted invoice content</p>
      <dl class="drawer-extracted">
        ${rows
          .map(
            ([label, value]) =>
              `<div class="drawer-extracted__row"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(String(value))}</dd></div>`,
          )
          .join("")}
      </dl>
    `;
  }

  // Section 2 — Recommendation reasoning. Uses live workspace files so the
  // duplicate relationship can resolve the anchor by id when applicable.
  const reasonLines = buildRecommendationReasonLines(file, getWorkspaceFiles());
  const reasoningSectionHtml = reasonLines.length
    ? `
      <p class="drawer-section-title">Recommendation reasoning</p>
      <ul class="drawer-reasoning">
        ${reasonLines
          .map((ln) => `<li>${escapeHtml(ln)}</li>`)
          .join("")}
      </ul>
    `
    : "";

  // Field match status — only when the row was tagged fallback_field_match.
  // Reuses the existing drawer-extracted DL pattern so no new components or
  // CSS are introduced. Renders requested vs actual + an explicit
  // "Not an exact match" status for every constraint that did not pass.
  let fieldMismatchSectionHtml = "";
  if (isFallbackMatch) {
    const rows = [];
    for (const fc of matchStatus.failed) {
      const label = fieldConstraintLabel(fc.field);
      const requested = fc.requestedValue ? String(fc.requestedValue) : "—";
      const actual = fc.actualValue ? String(fc.actualValue) : "—";
      rows.push([`Requested ${label}`, requested]);
      rows.push([`File ${label}`, actual]);
      rows.push(["Status", "Not an exact match"]);
    }
    fieldMismatchSectionHtml = `
      <p class="drawer-section-title">Field match status</p>
      <dl class="drawer-extracted">
        ${rows
          .map(
            ([label, value]) =>
              `<div class="drawer-extracted__row"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(String(value))}</dd></div>`,
          )
          .join("")}
      </dl>
    `;
  }

  // For fallback rows the "Why Smartfind recommends this" heading would
  // misframe the row as endorsed. Swap to "Why this is the closest match".
  const reasonHeading = isFallbackMatch
    ? "Why this is the closest match"
    : "Why Smartfind recommends this";

  body.innerHTML = `
    <div class="drawer-confidence">
      <div class="confidence-meter" style="--conf:${conf}">
        <div class="confidence-meter__ring" aria-hidden="true"><span>${conf}</span></div>
        <div>
          <div class="confidence-meter__label">Confidence</div>
          <div class="confidence-meter__val">${conf}%</div>
        </div>
      </div>
      <p style="margin:0;font-size:0.88rem;color:var(--text-muted);line-height:1.35">Structured signals from name, path, freshness, and duplicate context — not plain text matching alone.</p>
    </div>
    <div class="drawer-file">
      <p class="drawer-file__name">${highlightText(file.name, matchTokens)}</p>
      <p class="drawer-file__path">${highlightText(file.location, matchTokens)}</p>
    </div>
    ${fieldMismatchSectionHtml}
    <p class="drawer-section-title">Matched terms</p>
    <div class="drawer-terms">${terms}</div>
    <p class="drawer-section-title">${escapeHtml(reasonHeading)}</p>
    <ul class="drawer-checklist">
      ${lines
        .map(
          (ln) => `
        <li><span class="check" aria-hidden="true">✓</span><span>${escapeHtml(ln)}</span></li>`,
        )
        .join("")}
    </ul>
    ${extractedSectionHtml}
    ${reasoningSectionHtml}
    ${
      clusterFiles && clusterFiles.length > 1
        ? `<div class="drawer-duplicate"><strong>Duplicate / similar detection</strong>${dupN} related file${dupN === 1 ? "" : "s"} in this cluster. Smartfind compared finals vs drafts/working paths before surfacing this row.</div>`
        : ""
    }
  `;

  root.hidden = false;
  root.setAttribute("aria-hidden", "false");
  requestAnimationFrame(() => root.classList.add("is-open"));
  document.body.style.overflow = "hidden";
  document.getElementById("whyDrawerClose")?.focus();
}

function closeWhyDrawer() {
  const root = document.getElementById("whyDrawer");
  if (!root) return;
  root.classList.remove("is-open");
  root.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
  setTimeout(() => {
    root.hidden = true;
  }, 320);
}

let searchSummaryToastTimer = null;
let searchSummaryHideTimer = null;

/** Transient UI only: short-lived pill above results after a search repaint. */
function showTransientSearchSummary(ctx) {
  const el = document.getElementById("searchResultsToast");
  if (!el) return;
  if (ctx.title === "Example workspace") return;
  const hasResults =
    (ctx.multiIntent && ctx.multiIntent.some((g) => g.files && g.files.length > 0)) ||
    (ctx.filesFlat && ctx.filesFlat.length > 0);
  if (!hasResults) return;

  let msg = "";
  if (ctx.multiIntent && ctx.multiIntent.length > 0) {
    const labels = ctx.multiIntent
      .filter((g) => g.files && g.files.length)
      .map((g) => (g.groupTitle || g.subquery || "").trim().toLowerCase())
      .filter(Boolean);
    const ng = labels.length;
    if (ng > 1) {
      msg = `Showing ${labels.join(" + ")} · ${ng} groups`;
    } else if (ng === 1) {
      msg = `Showing ${labels[0]}`;
    } else {
      msg = `${ctx.multiIntent.length} groups found`;
    }
  } else if (ctx.filesFlat && ctx.filesFlat.length > 0) {
    msg = `${ctx.filesFlat.length} match${ctx.filesFlat.length === 1 ? "" : "es"}`;
  }
  if (!msg) return;

  clearTimeout(searchSummaryToastTimer);
  clearTimeout(searchSummaryHideTimer);
  el.textContent = msg;
  el.hidden = false;
  el.setAttribute("aria-hidden", "false");
  el.classList.remove("search-results-toast--out");
  void el.offsetWidth;
  requestAnimationFrame(() => el.classList.add("search-results-toast--in"));

  searchSummaryHideTimer = setTimeout(() => {
    el.classList.remove("search-results-toast--in");
    el.classList.add("search-results-toast--out");
    searchSummaryToastTimer = setTimeout(() => {
      el.hidden = true;
      el.setAttribute("aria-hidden", "true");
      el.classList.remove("search-results-toast--out");
      el.textContent = "";
    }, 300);
  }, 1850);
}

function reorderFollowersAdjacentToAnchors(files) {
  if (!Array.isArray(files) || files.length < 2) return files || [];
  const indexById = new Map();
  files.forEach((f, i) => indexById.set(f.id, i));
  const followersByAnchor = new Map();
  const followerIds = new Set();
  for (const f of files) {
    if (
      f.duplicate_role === "follower" &&
      f.duplicate_of &&
      indexById.has(f.duplicate_of)
    ) {
      if (!followersByAnchor.has(f.duplicate_of)) {
        followersByAnchor.set(f.duplicate_of, []);
      }
      followersByAnchor.get(f.duplicate_of).push(f);
      followerIds.add(f.id);
    }
  }
  if (followerIds.size === 0) return files;
  const out = [];
  for (const f of files) {
    if (followerIds.has(f.id)) continue;
    out.push(f);
    if (followersByAnchor.has(f.id)) {
      const fols = followersByAnchor.get(f.id).slice();
      fols.sort((a, b) => indexById.get(a.id) - indexById.get(b.id));
      out.push(...fols);
    }
  }
  return out;
}

function renderResultListWithDuplicateStacks(parent, orderedFiles, ctx) {
  const {
    matchTokens,
    flags,
    getClusterFor,
    getWinnerFor,
    getClusterPanelFor,
    openWhyDrawer,
    recommendationSubtitleMap,
    matchStatusByFile,
  } = ctx;
  let i = 0;
  while (i < orderedFiles.length) {
    const f = orderedFiles[i];
    const ic = getClusterFor ? getClusterFor(f) : null;
    const localWinner = getWinnerFor ? getWinnerFor(ic, f) : null;
    const isRecommended = Boolean(localWinner && localWinner.id === f.id);

    // Render the cluster compare panel inline, immediately before its
    // anchor card, so the recommended summary always sits directly above
    // its winner. Resolver returns null when no panel should render.
    if (getClusterPanelFor) {
      const panelInfo = getClusterPanelFor(f);
      if (panelInfo && panelInfo.cluster && panelInfo.winner) {
        parent.appendChild(
          renderComparePanel(
            panelInfo.cluster,
            panelInfo.winner,
            matchTokens,
            flags,
          ),
        );
      }
    }

    const anchorCard = renderCard(f, {
      matchTokens,
      flags,
      clusterFiles: ic ? ic.files : [f],
      isRecommended,
      openWhyDrawer,
      recommendationSubtitle:
        recommendationSubtitleMap && isRecommended
          ? recommendationSubtitleMap.get(f.id) || null
          : null,
      matchStatus: matchStatusByFile?.get(f.id) || null,
    });
    parent.appendChild(anchorCard);

    const followers = [];
    let j = i + 1;
    while (j < orderedFiles.length) {
      const g = orderedFiles[j];
      if (g.duplicate_role === "follower" && g.duplicate_of === f.id) {
        followers.push(g);
        j += 1;
      } else {
        break;
      }
    }

    if (followers.length === 0) {
      i += 1;
      continue;
    }

    // Always collapse duplicate followers into a stack — even a single follower —
    // so the recommended file always sits clearly alone at the top of its cluster.
    const isExactStack = followers.every(
      (x) => x.duplicate_status === "exact_duplicate",
    );
    const noun = isExactStack ? "duplicate" : "possible duplicate";
    const collapsedLabel = `+${followers.length} ${noun}${followers.length === 1 ? "" : "s"} hidden`;
    const expandedLabel = `Hide ${noun}${followers.length === 1 ? "" : "s"}`;

    const stack = document.createElement("div");
    stack.className = "dup-stack";
    stack.setAttribute("data-stack-collapsed", "true");

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "dup-stack__toggle";
    toggle.setAttribute("aria-expanded", "false");
    toggle.textContent = collapsedLabel;
    stack.appendChild(toggle);

    const list = document.createElement("div");
    list.className = "dup-stack__list";
    followers.forEach((follower) => {
      const fic = getClusterFor ? getClusterFor(follower) : null;
      const fwin = getWinnerFor ? getWinnerFor(fic, follower) : null;
      const followerIsRec = Boolean(fwin && fwin.id === follower.id);
      const card = renderCard(follower, {
        matchTokens,
        flags,
        clusterFiles: fic ? fic.files : [follower],
        isRecommended: followerIsRec,
        openWhyDrawer,
        recommendationSubtitle:
          recommendationSubtitleMap && followerIsRec
            ? recommendationSubtitleMap.get(follower.id) || null
            : null,
        matchStatus: matchStatusByFile?.get(follower.id) || null,
      });
      card.classList.add("result-card--duplicate-follower");
      list.appendChild(card);
    });
    stack.appendChild(list);

    const setStackOpen = (open) => {
      stack.setAttribute("data-stack-collapsed", open ? "false" : "true");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.textContent = open ? expandedLabel : collapsedLabel;
      if (anchorHintBtn) {
        anchorHintBtn.textContent = open
          ? `${followers.length} ${noun}${followers.length === 1 ? "" : "s"} shown below`
          : `+${followers.length} ${noun}${followers.length === 1 ? "" : "s"} hidden — expand to view`;
        anchorHintBtn.setAttribute("aria-expanded", open ? "true" : "false");
      }
    };

    toggle.addEventListener("click", (e) => {
      e.stopPropagation();
      const collapsed = stack.getAttribute("data-stack-collapsed") === "true";
      setStackOpen(collapsed);
    });

    // Inline chip on the anchor card so the user knows duplicates are hidden
    // without scanning the list. Clicking expands the adjacent stack.
    let anchorHintBtn = null;
    if (anchorCard) {
      anchorHintBtn = document.createElement("button");
      anchorHintBtn.type = "button";
      anchorHintBtn.className = "dup-anchor-hint";
      anchorHintBtn.setAttribute("aria-expanded", "false");
      anchorHintBtn.textContent = `+${followers.length} ${noun}${followers.length === 1 ? "" : "s"} hidden — expand to view`;
      anchorHintBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const collapsed = stack.getAttribute("data-stack-collapsed") === "true";
        setStackOpen(collapsed);
      });
      anchorCard.appendChild(anchorHintBtn);
    }

    parent.appendChild(stack);
    i = j;
  }
}

// Returns a Map<recommendedAnchorId, subtitle> when ≥ 2 anchors share the
// same normalised client AND at least one priority field differs between them.
// Subtitle priority (Decision Lock 3): invoice_number → invoice_date →
// total_amount_detected → modified date. When none of those differ for a
// given anchor, no subtitle is produced for it.
function computeMultiRecommendationSubtitles(recommendedAnchors) {
  const out = new Map();
  if (!Array.isArray(recommendedAnchors) || recommendedAnchors.length < 2) {
    return out;
  }
  const byClient = new Map();
  for (const f of recommendedAnchors) {
    const ef = f.extracted_fields || {};
    const client = ef.client ? normalizeEntityString(ef.client) : "";
    if (!client) continue;
    if (!byClient.has(client)) byClient.set(client, []);
    byClient.get(client).push(f);
  }
  for (const [, group] of byClient) {
    if (group.length < 2) continue;
    const allInvNum = new Set(group.map((f) => (f.extracted_fields?.invoice_number || "").trim()));
    const allInvDate = new Set(group.map((f) => (f.extracted_fields?.invoice_date || "").trim()));
    const allTotal = new Set(
      group.map((f) => {
        const v = f.extracted_fields?.total_amount_detected || "";
        return String(v).replace(/[$,\s]/g, "");
      }),
    );
    const allModified = new Set(group.map((f) => f.modified || ""));
    for (const f of group) {
      const ef = f.extracted_fields || {};
      let value = "";
      if (ef.invoice_number && allInvNum.size > 1) {
        value = ef.invoice_number;
      } else if (ef.invoice_date && allInvDate.size > 1) {
        value = ef.invoice_date;
      } else if (ef.total_amount_detected && allTotal.size > 1) {
        value = ef.total_amount_detected;
      } else if (f.modified && allModified.size > 1) {
        value = `modified ${formatDisplayDate(f.modified)}`;
      }
      if (value) {
        out.set(f.id, `Separate invoice — ${value}`);
      }
    }
  }
  return out;
}

// Decision Lock 4 — name-only query banner. Shown only when:
// - the cleaned query reduces to a single name-like token (no constraints,
//   no document-type tokens), AND
// - the visible result set contains ≥ 2 recommended anchors that share the
//   same normalised client (i.e. they are separate invoices for that
//   entity, not duplicates of each other).
function computeMultiRecommendationBanner({ rawQuery, matchTokens, constraints, filesFlat }) {
  if (!Array.isArray(matchTokens) || matchTokens.length !== 1) return null;
  if (Array.isArray(constraints) && constraints.length > 0) return null;
  const onlyToken = matchTokens[0];
  if (!isNameLikeToken(onlyToken)) return null;
  const anchors = (filesFlat || []).filter(
    (f) =>
      f.duplicate_role === "anchor" ||
      !f.duplicate_status ||
      f.duplicate_status === "not_duplicate",
  );
  const targetNorm = onlyToken.toLowerCase();
  const matchingAnchors = anchors.filter((f) => {
    const ef = f.extracted_fields || {};
    const client = ef.client ? normalizeEntityString(ef.client) : "";
    return client && client.includes(targetNorm);
  });
  if (matchingAnchors.length < 2) return null;
  const display = formatConceptTitle(onlyToken);
  return `${matchingAnchors.length} separate invoices for “<strong>${escapeHtml(display)}</strong>” — these are not duplicates.`;
}

function paintResults(ctx) {
  paintContext = ctx;
  // Reset the displayed-confidence map for this paint. renderCard repopulates
  // it as cards are rendered; downstream surfaces (compare modal, multi-table)
  // read from it via displayedConfidenceFor().
  displayedConfidenceByFileId.clear();
  const {
    container,
    filesFlat,
    matchTokens,
    flags,
    clusters,
    multiIntent,
    title,
    metaHtml,
    matchStatusByFile,
  } = ctx;

  const replace = container.children.length > 0;
  const useResultsFade = replace && title !== "Example workspace";

  const applyPaint = () => {
    setResultsChrome({ title, metaHtml });
    container.innerHTML = "";

    const frag = document.createDocumentFragment();

    if (multiIntent && multiIntent.length) {
      const allFlat = multiIntent.flatMap((g) => g.files);
      const globalClusters = collectClusters(allFlat);
      if (globalClusters.length) {
        const totalRelated = globalClusters.reduce((s, c) => s + c.files.length, 0);
        const warn = renderDuplicateWarning(globalClusters, totalRelated);
        if (warn) frag.appendChild(warn);
      }

      // Compute multi-recommendation subtitles across the whole rendered set
      // so the "Separate invoice — <value>" tag is consistent across groups.
      const allRecommendedAnchors = [];
      multiIntent.forEach((group) => {
        if (!group.files.length) return;
        const innerClusters = collectClusters(group.files);
        const groupWinner = pickWinner(group.files, group.matchTokens, group.flags);
        for (const f of group.files) {
          const ic = innerClusters.find((cl) => cl.files.some((x) => x.id === f.id));
          const winner = ic
            ? pickWinner(ic.files, group.matchTokens, group.flags)
            : groupWinner;
          if (winner && winner.id === f.id) allRecommendedAnchors.push(f);
        }
      });
      const recommendationSubtitleMap = computeMultiRecommendationSubtitles(
        allRecommendedAnchors,
      );

      multiIntent.forEach((group) => {
        if (!group.files.length) return;
        const wrap = document.createElement("div");
        wrap.className = "intent-group";
        const header = document.createElement("div");
        header.className = "intent-group-header-card";
        const nameRow = document.createElement("p");
        nameRow.className = "intent-group-header-card__title";
        const rawLabel = (group.groupTitle || group.subquery || "Results").trim();
        nameRow.textContent = rawLabel.toUpperCase();
        const countRow = document.createElement("p");
        countRow.className = "intent-group-header-card__meta";
        const n = group.files.length;
        countRow.textContent = `${n} matching file${n === 1 ? "" : "s"}`;
        header.append(nameRow, countRow);
        wrap.appendChild(header);

        const innerClusters = collectClusters(group.files);
        const groupWinner = pickWinner(group.files, group.matchTokens, group.flags);
        const orderedFiles = reorderFollowersAdjacentToAnchors(group.files);

        // Compare panels render inline above each anchor instead of in a
        // separate top block per group, so the recommended summary stays
        // adjacent to its winner. Every inner cluster gets a panel (mirrors
        // existing per-group behavior).
        const innerClusterByAnchorId = new Map();
        for (const c of innerClusters) {
          const w = pickWinner(c.files, group.matchTokens, group.flags);
          if (w) innerClusterByAnchorId.set(w.id, { cluster: c, winner: w });
        }

        // Render-only partition: recommended (winners + their cluster
        // followers) first, then standalones. Source of truth for "this
        // card is recommended" matches renderCard.isRecommended exactly:
        // pickWinner per cluster + the group-level winner. Order within
        // each partition is preserved.
        const innerWinnerIds = new Set();
        for (const c of innerClusters) {
          const w = pickWinner(c.files, group.matchTokens, group.flags);
          if (w) innerWinnerIds.add(w.id);
        }
        if (groupWinner) innerWinnerIds.add(groupWinner.id);

        // winnerClusterFileIds keeps follower→winner adjacency robust:
        // every file id of any cluster whose winner landed in winnerIds
        // qualifies as a follower target. Source of truth: pickWinner.
        const innerWinnerClusterFileIds = new Set();
        for (const c of innerClusters) {
          const w = pickWinner(c.files, group.matchTokens, group.flags);
          if (!w || !innerWinnerIds.has(w.id)) continue;
          for (const f of c.files) innerWinnerClusterFileIds.add(f.id);
        }
        const isInnerRecommendedFollower = (f) =>
          f.duplicate_role === "follower" &&
          f.duplicate_of &&
          innerWinnerClusterFileIds.has(f.duplicate_of);
        const innerRecommendedOrdered = orderedFiles.filter(
          (f) => innerWinnerIds.has(f.id) || isInnerRecommendedFollower(f),
        );
        const innerStandaloneOrdered = orderedFiles.filter(
          (f) => !innerWinnerIds.has(f.id) && !isInnerRecommendedFollower(f),
        );
        const innerFinalOrdered = [
          ...innerRecommendedOrdered,
          ...innerStandaloneOrdered,
        ];

        renderResultListWithDuplicateStacks(wrap, innerFinalOrdered, {
          matchTokens: group.matchTokens,
          flags: group.flags,
          getClusterFor: (f) =>
            innerClusters.find((cl) => cl.files.some((x) => x.id === f.id)),
          getWinnerFor: (ic) =>
            ic ? pickWinner(ic.files, group.matchTokens, group.flags) : groupWinner,
          getClusterPanelFor: (f) => innerClusterByAnchorId.get(f.id) || null,
          openWhyDrawer,
          recommendationSubtitleMap,
          matchStatusByFile,
        });
        frag.appendChild(wrap);
      });
    } else {
      if (clusters.length) {
        const totalRelated = clusters.reduce((s, c) => s + c.files.length, 0);
        const warn = renderDuplicateWarning(clusters, totalRelated);
        if (warn) frag.appendChild(warn);
      }

      const sortRanked = [...filesFlat].sort((a, b) => {
        const sa = rankScore(a, matchTokens, buildHaystack(a), flags);
        const sb = rankScore(b, matchTokens, buildHaystack(b), flags);
        return sb - sa;
      });
      const orderedFlat = reorderFollowersAdjacentToAnchors(sortRanked);
      const topId = orderedFlat[0]?.id;
      const recAnchorsFlat = [];
      for (const f of orderedFlat) {
        const ic = clusters.find((c) => c.files.some((x) => x.id === f.id));
        const winner = ic
          ? pickWinner(ic.files, matchTokens, flags)
          : { id: topId };
        if (winner && winner.id === f.id) recAnchorsFlat.push(f);
      }
      const recommendationSubtitleMap = computeMultiRecommendationSubtitles(recAnchorsFlat);

      // Compare panels render inline above each anchor instead of in a
      // separate top block, so the recommended summary stays adjacent to
      // its winner. Cap preserved: top-3 clusters by current ordering.
      const panelClusterIds = new Set(
        clusters.slice(0, 3).map((c) => c.id),
      );
      const clusterByAnchorId = new Map();
      for (const cluster of clusters) {
        if (!panelClusterIds.has(cluster.id)) continue;
        const w = pickWinner(cluster.files, matchTokens, flags);
        if (!w) continue;
        clusterByAnchorId.set(w.id, { cluster, winner: w });
      }

      // Render-only partition: recommended (winners + their cluster
      // followers) first, then standalones. Source of truth for "this
      // card is recommended" matches renderCard.isRecommended exactly:
      // pickWinner per cluster + topId for non-cluster files. Order within
      // each partition is preserved.
      const flatWinnerIds = new Set();
      for (const c of clusters) {
        const w = pickWinner(c.files, matchTokens, flags);
        if (w) flatWinnerIds.add(w.id);
      }
      if (topId) flatWinnerIds.add(topId);

      // winnerClusterFileIds keeps follower→winner adjacency robust:
      // every file id of any cluster whose winner landed in winnerIds
      // qualifies as a follower target. Source of truth: pickWinner.
      const flatWinnerClusterFileIds = new Set();
      for (const c of clusters) {
        const w = pickWinner(c.files, matchTokens, flags);
        if (!w || !flatWinnerIds.has(w.id)) continue;
        for (const f of c.files) flatWinnerClusterFileIds.add(f.id);
      }
      const isFlatRecommendedFollower = (f) =>
        f.duplicate_role === "follower" &&
        f.duplicate_of &&
        flatWinnerClusterFileIds.has(f.duplicate_of);
      const flatRecommendedOrdered = orderedFlat.filter(
        (f) => flatWinnerIds.has(f.id) || isFlatRecommendedFollower(f),
      );
      const flatStandaloneOrdered = orderedFlat.filter(
        (f) => !flatWinnerIds.has(f.id) && !isFlatRecommendedFollower(f),
      );
      const flatFinalOrdered = [
        ...flatRecommendedOrdered,
        ...flatStandaloneOrdered,
      ];

      renderResultListWithDuplicateStacks(frag, flatFinalOrdered, {
        matchTokens,
        flags,
        getClusterFor: (f) =>
          clusters.find((c) => c.files.some((x) => x.id === f.id)),
        getWinnerFor: (ic, f) =>
          ic ? pickWinner(ic.files, matchTokens, flags) : { id: topId },
        getClusterPanelFor: (f) => clusterByAnchorId.get(f.id) || null,
        openWhyDrawer,
        recommendationSubtitleMap,
        matchStatusByFile,
      });
    }

    container.appendChild(frag);
    showTransientSearchSummary(ctx);

    if (useResultsFade) {
      container.style.transition = "opacity 0.22s ease";
      requestAnimationFrame(() => {
        container.style.opacity = "1";
      });
    } else {
      container.style.transition = "";
      container.style.opacity = "";
    }
  };

  if (useResultsFade) {
    container.style.transition = "opacity 0.2s ease";
    container.style.opacity = "0";
    setTimeout(applyPaint, 200);
  } else {
    applyPaint();
  }
}

function renderDefaultWorkspace(files) {
  uiState.selectedId = null;
  const container = document.getElementById("results");
  const visible = [...files].sort((a, b) => {
    if (a.isLikelyLatest !== b.isLikelyLatest) return b.isLikelyLatest ? 1 : -1;
    return new Date(b.modified) - new Date(a.modified);
  });
  const clusters = collectClusters(visible);
  paintResults({
    container,
    filesFlat: visible,
    matchTokens: [],
    flags: { wantsLatest: false, wantsToday: false, wantsFinal: false },
    clusters,
    multiIntent: null,
    title: "Example workspace",
    metaHtml:
      "<strong>Interactive trust demo</strong> — duplicate clusters compare instantly. Try <strong>invoice johnson</strong> or <strong>contract &amp; invoice</strong>.",
  });
}

function renderEmptySearchGuide() {
  uiState.selectedId = null;
  setResultsChrome({
    title: "Search results",
    metaHtml:
      "Add a topic keyword — modifiers like <em>latest</em>, <em>today</em>, or <em>final</em> work best with a subject (invoice, contract, board…).",
  });
  const container = document.getElementById("results");
  container.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "results-empty";
  wrap.innerHTML = `
    <div class="results-empty-icon" aria-hidden="true">?</div>
    <p class="results-empty-title">Add a keyword</p>
    <p>Try <strong>contract &amp; invoice</strong> for multi‑intent grouping, or a single topic.</p>
    <ul class="guide-list">
      <li>Chips preload realistic queries.</li>
      <li>Smartfind highlights matches and opens a reasoning drawer — not just a file list.</li>
    </ul>
  `;
  container.appendChild(wrap);
}

function renderNoMatches(trimmed) {
  uiState.selectedId = null;
  appendSearchHistoryEntry(trimmed, 0, null);
  const qEsc = escapeHtml(trimmed);
  setResultsChrome({
    title: "Search results",
    metaHtml: `No matches for “<strong>${qEsc}</strong>”. Relax <em>today</em>/<em>final</em>/<em>latest</em> or shorten the phrase.`,
  });
  const container = document.getElementById("results");
  container.innerHTML = "";
  const wrap = document.createElement("div");
  wrap.className = "results-empty";
  wrap.innerHTML = `
    <div class="results-empty-icon" aria-hidden="true">⌕</div>
    <p class="results-empty-title">No files matched</p>
    <p>Widen the query or split intents with <strong>and</strong> / <strong>&amp;</strong>.</p>
    <ul class="guide-list">
      <li>Example: <strong>invoice johnson</strong> surfaces compare mode.</li>
      <li>Example: <strong>contract and invoice</strong> groups results by intent.</li>
    </ul>
  `;
  container.appendChild(wrap);
}

function runSearch() {
  const input = document.getElementById("searchInput");
  const files = getWorkspaceFiles();
  const trimmed = input.value.trim();

  if (!trimmed) {
    renderDefaultWorkspace(files);
    return;
  }

  // Field-aware extractor runs FIRST so any field constraint stays attached
  // to the query as one unit. Multi-intent splitting is gated off when
  // constraints exist — splitting would silently drop the constraint
  // because runStructuredSearch does not consume fieldConstraints.
  const fieldExtract = extractFieldConstraintsFromQuery(trimmed);
  const intents =
    fieldExtract.constraints.length === 0 ? splitMultiIntent(trimmed) : null;
  const container = document.getElementById("results");

  if (intents) {
    let anySoftFallback = false;
    const groups = intents.map((sub) => {
      const { list, matchTokens, flags, softFallback } = runStructuredSearch(
        sub,
        files,
        {
          strictAllTokens: true,
        },
      );
      if (softFallback) anySoftFallback = true;
      return {
        subquery: sub,
        groupTitle: intentGroupDisplayTitle(sub, matchTokens),
        files: list.map((x) => x.file),
        matchTokens,
        flags,
      };
    });

    const emptyAll = groups.every((g) => g.files.length === 0);
    if (emptyAll) {
      renderNoMatches(trimmed);
      return;
    }

    const qEsc = escapeHtml(trimmed);
    const allFlat = groups.flatMap((g) => g.files);
    uiState.selectedId =
      uiState.selectedId && allFlat.some((f) => f.id === uiState.selectedId)
        ? uiState.selectedId
        : null;
    const multiMetaParts = [
      `Grouped for “<strong>${qEsc}</strong>” — separate intents, shared duplicate intelligence across the workspace.`,
    ];
    if (anySoftFallback) {
      multiMetaParts.unshift("No exact match found — showing closest results.");
    }
    paintResults({
      container,
      filesFlat: allFlat,
      matchTokens: [],
      flags: { wantsLatest: false, wantsToday: false, wantsFinal: false },
      clusters: [],
      multiIntent: groups,
      title: "Multi‑intent results",
      metaHtml: multiMetaParts.join(" "),
    });
    appendSearchHistoryEntry(trimmed, allFlat.length, uiState.selectedId);
    return;
  }

  // fieldExtract was computed above the multi-intent branch. When
  // constraints are present, the cleanedQuery feeds the existing
  // tokenizer/concept extractor and the constraints are passed into
  // runPhraseSearch as a post-filter (Decision Lock 5 soft fallback handles
  // empty cases; per-row match status drives the precise banner / Why
  // drawer).
  const tokenizeInput = fieldExtract.constraints.length
    ? fieldExtract.cleanedQuery
    : input.value;

  const { matchTokens, wantsLatest, wantsToday, wantsFinal } = tokenizeQuery(tokenizeInput);
  const flags = { wantsLatest, wantsToday, wantsFinal };

  if (
    matchTokens.length === 0 &&
    !wantsLatest &&
    !wantsToday &&
    !wantsFinal &&
    fieldExtract.constraints.length === 0
  ) {
    renderEmptySearchGuide();
    return;
  }

  const conceptUnits = matchTokens.length > 0
    ? extractConceptUnits(matchTokens)
    : [{ tokens: [], groupTitle: fieldExtract.constraints.length
        ? formatConceptTitle(
            fieldExtract.constraints[0].field.replace(/_/g, " "),
          )
        : "Results" }];

  let anySoftFallback = false;
  const aggregatedMatchStatus = new Map();
  const aggregatedFailedConstraints = [];
  const seenFailedFields = new Set();
  const conceptGroups = conceptUnits
    .map((u) => {
      const {
        list,
        matchTokens: mt,
        flags: f,
        softFallback,
        matchStatusByFile,
        failedConstraints,
      } = runPhraseSearch(u.tokens, flags, files, {
        fieldConstraints: fieldExtract.constraints,
      });
      if (softFallback) anySoftFallback = true;
      if (matchStatusByFile) {
        for (const [k, v] of matchStatusByFile.entries()) {
          aggregatedMatchStatus.set(k, v);
        }
      }
      if (Array.isArray(failedConstraints)) {
        for (const fc of failedConstraints) {
          if (!seenFailedFields.has(fc.field)) {
            seenFailedFields.add(fc.field);
            aggregatedFailedConstraints.push(fc);
          }
        }
      }
      return {
        subquery: u.tokens.join(" "),
        groupTitle: u.groupTitle,
        files: list.map((x) => x.file),
        matchTokens: mt,
        flags: f,
      };
    })
    .filter((g) => g.files.length > 0);

  if (conceptGroups.length === 0) {
    renderNoMatches(trimmed);
    return;
  }

  const allFlat = conceptGroups.flatMap((g) => g.files);
  uiState.selectedId =
    uiState.selectedId && allFlat.some((f) => f.id === uiState.selectedId)
      ? uiState.selectedId
      : null;

  const qEsc = escapeHtml(trimmed);
  const groupCount = conceptGroups.length;
  const metaParts = [
    `${groupCount} topic group${groupCount === 1 ? "" : "s"} for “<strong>${qEsc}</strong>”.`,
    "Each group shows only files tied to that word — best match and comparisons stay inside the group.",
  ];
  if (aggregatedFailedConstraints.length > 0) {
    // Specific per-field "no exact match" sentence(s) appear FIRST so the
    // user reads the failure state before any row reads as endorsed.
    // Reverse iterate + unshift to preserve original constraint order.
    for (let i = aggregatedFailedConstraints.length - 1; i >= 0; i--) {
      const fc = aggregatedFailedConstraints[i];
      const label = fieldConstraintLabel(fc.field);
      const reqVal = fc.requestedValue || "";
      const parts = [
        `No exact match found for ${escapeHtml(label)} ${escapeHtml(String(reqVal))} — showing closest results.`,
      ];
      if (fc.actualValue) {
        parts.push(
          `Closest result ${escapeHtml(label)}: ${escapeHtml(String(fc.actualValue))}.`,
        );
      }
      metaParts.unshift(parts.join(" "));
    }
  } else if (anySoftFallback) {
    // Generic line preserved for the strict-name-token soft fallback path.
    metaParts.unshift("No exact match found — showing closest results.");
  }
  // Decision Lock 4 — name-only query banner ("X separate invoices for ...").
  // Computed AFTER results are produced so the count reflects the rendered set.
  const banner = computeMultiRecommendationBanner({
    rawQuery: trimmed,
    matchTokens,
    constraints: fieldExtract.constraints,
    filesFlat: allFlat,
  });
  if (banner) metaParts.push(banner);

  paintResults({
    container,
    filesFlat: allFlat,
    matchTokens: [],
    flags: { wantsLatest: false, wantsToday: false, wantsFinal: false },
    clusters: [],
    multiIntent: conceptGroups,
    title: "Search results",
    metaHtml: metaParts.join(" "),
    matchStatusByFile: aggregatedMatchStatus,
  });
  appendSearchHistoryEntry(trimmed, allFlat.length, uiState.selectedId);
}

function renderSuggestedChips() {
  const row = document.getElementById("chipRow");
  if (!row) return;
  row.innerHTML = "";
  SUGGESTED_CHIPS.forEach(({ label, query }) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "suggest-chip";
    b.textContent = label;
    b.title = `Search for: ${query}`;
    b.addEventListener("click", () => {
      const input = document.getElementById("searchInput");
      input.value = query;
      input.focus();
      runSearch();
    });
    row.appendChild(b);
  });
}

function bindDrawer() {
  const root = document.getElementById("whyDrawer");
  const close = document.getElementById("whyDrawerClose");
  const backdrop = document.getElementById("whyDrawerBackdrop");
  close?.addEventListener("click", closeWhyDrawer);
  backdrop?.addEventListener("click", closeWhyDrawer);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && root && !root.hidden) closeWhyDrawer();
  });
}

/**
 * Hero-only: folder + carousel dots + flash cards + lens toggle (does not touch search/results).
 */
function initHeroStory() {
  const explainer = document.getElementById("heroExplainer");
  const folder = document.getElementById("heroFolder");
  const lens = document.getElementById("heroLens");
  const flash = document.getElementById("heroFlash");
  const flashBody = document.getElementById("heroFlashBody");
  const flashClose = document.getElementById("heroFlashClose");
  const hint = document.getElementById("heroSceneHint");
  const slips = document.querySelectorAll(".hero-slip");
  const dotsRoot = document.getElementById("heroCarouselDots");

  if (!folder || !lens || !flash || !flashBody || !flashClose || !hint || !explainer || !dotsRoot) {
    return;
  }

  const steps = [
    {
      html: `
        <p class="hero-flash-kicker">Card 1 of 4</p>
        <h2 id="heroFlashTitle" class="hero-flash-title">Why this feels safer than Spotlight or PC search</h2>
        <ul class="hero-flash-list">
          <li><strong>Compares</strong> similar versions and recommends one winner with a confidence score.</li>
          <li><strong>Highlights</strong> what matched and warns when duplicates sprawl across folders.</li>
        </ul>
      `,
    },
    {
      html: `
        <p class="hero-flash-kicker">Card 2 of 4</p>
        <h2 id="heroFlashTitle" class="hero-flash-title">Built for</h2>
        <div class="hero-flash-chips">
          <span>Operations</span>
          <span>Admin</span>
          <span>Consultants</span>
          <span>Finance</span>
          <span>Project coordinators</span>
        </div>
      `,
    },
    {
      html: `
        <p class="hero-flash-kicker">Card 3 of 4</p>
        <p class="hero-flash-title" style="font-size:1rem;margin-bottom:0.65rem">Not “find a file.” Decide the right file.</p>
        <h2 id="heroFlashTitle" class="hero-flash-title" style="font-size:1.02rem">Built-in search (Spotlight &amp; PC)</h2>
        <div class="hero-flash-card-block">
          <ul class="hero-flash-list" style="margin:0;padding-left:1.1rem">
            <li>Returns a flat list — <strong>no recommendation</strong>, no compare view.</li>
            <li>Weak signal when <em>v2</em>, <em>draft</em>, and <em>FINAL</em> sit together.</li>
            <li>No confidence, no duplicate reasoning, no “why this one.”</li>
          </ul>
        </div>
      `,
    },
    {
      html: `
        <p class="hero-flash-kicker">Card 4 of 4</p>
        <p class="hero-flash-lead" style="margin-bottom:0.75rem">Finder shows files. Smartfind helps you <strong>choose what to trust</strong> when finals, drafts, and working copies collide.</p>
        <h2 id="heroFlashTitle" class="hero-flash-title">Smartfind (decision support)</h2>
        <div class="hero-flash-card-block hero-flash-card-block--emerald">
          <ul class="hero-flash-list" style="margin:0;padding-left:1.1rem">
            <li><strong>Compare + recommend</strong> when similar files cluster (draft vs final vs working).</li>
            <li><strong>Confidence scores</strong>, duplicate warnings, and a reasoning drawer you can open on demand.</li>
            <li>Built so you leave thinking: <strong>“I know which file to trust.”</strong></li>
          </ul>
        </div>
        <button type="button" class="hero-flash-startover" id="heroFlashStartOver">Start Over</button>
      `,
    },
  ];

  let currentStep = 0;
  let flashOpen = false;
  let explainerVisible = true;
  const dotButtons = [];

  function setHint() {
    hint.textContent = "";
  }

  function syncSlips() {
    slips.forEach((slip, i) => {
      slip.classList.toggle("is-active", i === currentStep);
    });
  }

  function syncDots() {
    dotButtons.forEach((btn, i) => {
      const on = i === currentStep;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
      btn.tabIndex = on ? 0 : -1;
    });
  }

  function mountDots() {
    dotsRoot.innerHTML = "";
    dotButtons.length = 0;
    steps.forEach((_, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "hero-carousel-dot";
      b.setAttribute("role", "tab");
      b.setAttribute("aria-label", `Show explainer card ${i + 1} of ${steps.length}`);
      b.addEventListener("click", () => goToStep(i, { openFlash: true }));
      dotsRoot.appendChild(b);
      dotButtons.push(b);
    });
    syncDots();
  }

  dotsRoot.addEventListener("keydown", (e) => {
    let dest = null;
    if (e.key === "ArrowRight") dest = Math.min(steps.length - 1, currentStep + 1);
    else if (e.key === "ArrowLeft") dest = Math.max(0, currentStep - 1);
    else if (e.key === "Home") dest = 0;
    else if (e.key === "End") dest = steps.length - 1;
    if (dest === null || dest === currentStep) return;
    e.preventDefault();
    goToStep(dest, { openFlash: flashOpen, smooth: false });
  });

  function wireStartOver() {
    flashBody.querySelector("#heroFlashStartOver")?.addEventListener("click", (e) => {
      e.preventDefault();
      goToStep(0, { smooth: true });
    });
  }

  function setFlashContent() {
    flashBody.innerHTML = steps[currentStep].html;
    wireStartOver();
  }

  function openFlashDialog() {
    if (flashOpen) {
      setFlashContent();
      return;
    }
    setFlashContent();
    flashOpen = true;
    flash.hidden = false;
    flash.removeAttribute("hidden");
    requestAnimationFrame(() => flash.classList.add("is-open"));
    folder.setAttribute("aria-expanded", "true");
    flashClose.focus();
  }

  function closeFlashDialog() {
    if (!flashOpen) return;
    flash.classList.remove("is-open");
    flashOpen = false;
    folder.setAttribute("aria-expanded", "false");
    setTimeout(() => {
      flash.hidden = true;
      flash.setAttribute("hidden", "hidden");
    }, 360);
    folder.focus();
  }

  function goToStep(target, { smooth = false, openFlash = false } = {}) {
    const next = Math.max(0, Math.min(steps.length - 1, target));
    const changed = next !== currentStep;
    currentStep = next;
    syncDots();
    syncSlips();
    setHint();

    const panel = flash.querySelector(".hero-flash-panel");

    if (flashOpen && changed) {
      if (smooth) {
        panel?.classList.add("is-content-swap");
        setTimeout(() => {
          setFlashContent();
          panel?.classList.remove("is-content-swap");
        }, 160);
      } else {
        setFlashContent();
      }
    }

    if (openFlash && !flashOpen) {
      openFlashDialog();
    }
  }

  function toggleExplainer() {
    explainerVisible = !explainerVisible;
    explainer.classList.toggle("is-collapsed", !explainerVisible);
    lens.setAttribute("aria-expanded", explainerVisible ? "true" : "false");
    lens.setAttribute(
      "aria-label",
      explainerVisible ? "Hide story and folder explorer" : "Show story and folder explorer",
    );
    if (!explainerVisible && flashOpen) closeFlashDialog();
  }

  mountDots();
  syncSlips();
  setHint();

  folder.addEventListener("click", () => {
    if (!explainerVisible) return;
    openFlashDialog();
  });

  lens.addEventListener("click", () => {
    toggleExplainer();
  });

  folder.addEventListener("keydown", (e) => {
    if (!explainerVisible || flashOpen) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openFlashDialog();
    }
  });

  lens.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleExplainer();
    }
  });

  flashClose.addEventListener("click", closeFlashDialog);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && flashOpen) {
      e.preventDefault();
      closeFlashDialog();
    }
  });
}

function resetSearchVisualState() {
  closeSearchHistoryPopover();
  closeAllTrustOverlays();
  const input = document.getElementById("searchInput");
  const root = document.getElementById("whyDrawer");
  if (root && !root.hidden) closeWhyDrawer();
  if (input) input.value = "";
  renderSearchResetEmpty();
  input?.focus();
}

function initHeroIntro() {
  const root = document.getElementById("heroIntro");
  if (!root) return;
  const cta = document.getElementById("heroIntroEnter");
  if (!cta) return;

  let removed = false;
  const safeRemove = () => {
    if (removed) return;
    removed = true;
    if (root && root.parentNode) root.parentNode.removeChild(root);
  };

  const dismiss = () => {
    if (removed) return;
    if (root.classList.contains("hero-intro--leaving")) return;
    root.classList.add("hero-intro--leaving");
    root.setAttribute("aria-hidden", "true");

    let fired = false;
    const onEnd = (ev) => {
      if (ev.target !== root) return;
      if (ev.propertyName !== "opacity") return;
      fired = true;
      root.removeEventListener("transitionend", onEnd);
      safeRemove();
    };
    root.addEventListener("transitionend", onEnd);
    setTimeout(() => {
      if (!fired) safeRemove();
    }, 600);
  };

  cta.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    dismiss();
  });
}

function init() {
  const btn = document.getElementById("searchButton");
  const input = document.getElementById("searchInput");

  initHeroStory();
  renderSuggestedChips();
  bindDrawer();
  initSearchHistoryPopover();
  initTrustOverlays();
  initConnectFolderUi();

  document.getElementById("searchReset")?.addEventListener("click", resetSearchVisualState);

  btn.addEventListener("click", runSearch);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      runSearch();
    }
  });

  renderDefaultWorkspace(getWorkspaceFiles());
  renderTrustedStrip();

  initHeroIntro();

  rehydrateConnectedFoldersOnBoot().catch(() => {
    /* fail silently — mock fallback already showing */
  });
}

init();
