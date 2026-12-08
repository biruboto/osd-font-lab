// js/app.js
import { decodeMCM, encodeMCM, encodeFontBytes } from "./mcm.js";
import { buildFontPicker } from "./modules/picker.js";
import { createFontBrowser } from "./modules/font-browser.js?v=20261207-font-notices";
import { currentThemeId, initThemeControls } from "./modules/theme.js?v=20261031-burn-default";
import {
  applyStroke4,
  applyStroke8,
  drawFontPreviewStrip,
  drawGlyphPreviewStrip,
  drawOverlayPreviewStrip,
} from "./modules/preview.js";
import {
  clampInt,
  cssVar,
  downloadBlob,
  escapeHtml,
} from "./modules/dom-utils.js";
import {
  createSelectionState,
  rangeSelect as rangeSelectState,
  setSingleSelection as setSingleSelectionState,
  toggleSelection as toggleSelectionState,
} from "./modules/selection.js";
import {
  registerBetaflightSwapSources,
  registerCustomSwapSources,
} from "./modules/swap-registry.js";
import { initDpadControls } from "./modules/dpad.js?v=20261031-nudge-target";
import { createWorkspaceRenderer } from "./modules/workspace-render.js?v=20261207-device-pixels";
import { cloneHudLayoutDefaults, createHudRenderer, HUD_BACKGROUND_SHADE } from "./modules/hud-render.js?v=20261207-device-pixels";
import { fitHudCanvas } from "./modules/hud-layout.js?v=20261207-device-pixels";
import { parseYaffToOverlay } from "./modules/yaff.js";
import { loadTtfSource } from "./modules/ttf-overlay.js";
import { FCConnection } from "./modules/serial.js";
import { createBrandAnimation } from "./modules/brand.js";
import { createZoomControl } from "./modules/zoom-controls.js?v=20261031-hud-zoom";
import { createCellUndoHistory } from "./modules/cell-history.js?v=20261031-recovery";
import { createEmojiCatalog, renderEmojiGlyph, renderEmojiAtlas, EMOJI_ATLAS_COLUMNS } from "./modules/emoji-preview.js";
import { createDefaultFontLibrary } from "./modules/default-fonts.js?v=20261101-default-loading";
import { createRecoveryStore, createSessionRecovery } from "./modules/session-recovery.js";
import { createAnnouncements } from "./modules/announcements.js?v=20261031-welcome-minimize";

/* -----------------------------
   DOM
------------------------------ */
const drop = document.getElementById("drop");
const fileInput = document.getElementById("file");
const yaffFileInput = document.getElementById("yaffFile");
const yaffImportBtn = document.getElementById("yaffImportBtn");
const ttfSizeInputEl = document.getElementById("ttfSizeInput");
const ttfSizeButtons = [...document.querySelectorAll("[data-ttf-size-step]")];
const bootSplashImportBtn = document.getElementById("bootSplashImportBtn");
const bootLogoExportBtn = document.getElementById("bootLogoExportBtn");
const bootLogoFmtBfBtn = document.getElementById("bootLogoFmtBfBtn");
const bootLogoFmtNativeBtn = document.getElementById("bootLogoFmtNativeBtn");
const bootSplashFileInput = document.getElementById("bootSplashFile");
const loadStatus = document.getElementById("loadStatus");

const themeRadios = [...document.querySelectorAll('input[name="siteTheme"]')];

const bfFontSelect = document.getElementById("bfFontSelect");
const defaultFontLoadState = document.getElementById("defaultFontLoadState");
const defaultFontLoadMessage = document.getElementById("defaultFontLoadMessage");
const retryDefaultFontBtn = document.getElementById("retryDefaultFont");
const defaultFontLibrary = createDefaultFontLibrary({ previewUrl: "fonts/previews/betaflight.json?v=20261101-default-loading" });
let pendingDefaultFontFile = "";
const bfInlineLoadDefaultEl = bfFontSelect?.closest(".bf-inline") || null;

const resultGridCanvas = document.getElementById("resultGrid");
const resultHudCanvas = document.getElementById("resultHud");
const bootSplashPreviewCanvas = document.getElementById("bootSplashPreview");
const resultGridCtx = resultGridCanvas?.getContext("2d");
const resultHudCtx = resultHudCanvas?.getContext("2d");
const bootSplashPreviewCtx = bootSplashPreviewCanvas?.getContext("2d");
if (resultGridCtx) resultGridCtx.imageSmoothingEnabled = false;
if (resultHudCtx) resultHudCtx.imageSmoothingEnabled = false;
if (bootSplashPreviewCtx) bootSplashPreviewCtx.imageSmoothingEnabled = false;

const resultZoomCanvas = document.getElementById("resultZoom");
const resultZoomCtx = resultZoomCanvas?.getContext("2d");
if (resultZoomCtx) resultZoomCtx.imageSmoothingEnabled = false;

const glyphInfo = document.getElementById("glyphInfo");
const editorPalette = document.getElementById("editorPalette");
const editorColorButtons = [...document.querySelectorAll(".editor-color-btn")];
const editorUndoBtn = document.getElementById("editorUndoBtn");
const zoomModeInspectorBtn = document.getElementById("zoomModeInspector");
const zoomModeEditorBtn = document.getElementById("zoomModeEditor");
const fontBrowserRoot = document.getElementById("fontBrowser");
const caseUpperBtn = document.getElementById("caseUpperBtn");
const caseLowerBtn = document.getElementById("caseLowerBtn");
const strokeStyle4Btn = document.getElementById("strokeStyle4Btn");
const strokeStyle8Btn = document.getElementById("strokeStyle8Btn");
const swapTargetSelect = document.getElementById("swapTargetSelect");
const swapSourceSelect = document.getElementById("swapSourceSelect");
const clearSwapTargetBtn = document.getElementById("clearSwapTargetBtn");
const clearAllSwapsBtn = document.getElementById("clearAllSwapsBtn");
const specialEmojiPicker = document.getElementById("specialEmojiPicker");
const specialEmojiBtn = document.getElementById("specialEmojiBtn");
const specialEmojiThumb = document.getElementById("specialEmojiThumb");
const specialEmojiLabel = document.getElementById("specialEmojiLabel");
const specialEmojiMenu = document.getElementById("specialEmojiMenu");
const clearSpecialCharBtn = document.getElementById("clearSpecialCharBtn");
const specialSafeOnBtn = document.getElementById("specialSafeOnBtn");
const specialSafeOffBtn = document.getElementById("specialSafeOffBtn");

const selCount = document.getElementById("selCount");
const nudgeStatus = document.getElementById("nudgeStatus");
const nudgeTargetButtons = [...document.querySelectorAll("[data-nudge-scope]")];
const nudgePad = document.querySelector(".dpad");

const showGridsEl = document.getElementById("showGrids");
const hudShowGuidesEl = document.getElementById("hudShowGuides");
const hudShowBackgroundEl = document.getElementById("hudShowBackground");
const hudFormatNtscBtn = document.getElementById("hudFormatNtscBtn");
const hudFormatPalBtn = document.getElementById("hudFormatPalBtn");
const hudPreviewHudBtn = document.getElementById("hudPreviewHudBtn");
const hudPreviewBootBtn = document.getElementById("hudPreviewBootBtn");
const hudResetDefaultsBtn = document.getElementById("hudResetDefaultsBtn");
const hudElementToggles = [...document.querySelectorAll(".hud-element-toggle")];
const hudPilotNameInput = document.getElementById("hudPilotNameInput");
const hudCraftNameInput = document.getElementById("hudCraftNameInput");
const holdOriginalPreviewBtn = document.getElementById("holdOriginalPreview");
const copyCellBtn = document.getElementById("copyCell");
const pasteCellBtn = document.getElementById("pasteCell");
const cellClipboardStatus = document.getElementById("cellClipboardStatus");
const viewModeSheetBtn = document.getElementById("viewModeSheet");
const viewModeHudBtn = document.getElementById("viewModeHud");
const servingFontCountEl = document.getElementById("servingFontCount");
const themeCodeLabelEl = document.getElementById("themeCodeLabel");
const kofiBadgeIconEl = document.getElementById("kofiBadgeIcon");
const recoveryBanner = document.getElementById("sessionRecovery");
const recoveryTitle = document.getElementById("recoveryTitle");
const recoveryDetails = document.getElementById("recoveryDetails");
const recoveryRestoreBtn = document.getElementById("restoreSession");
const recoveryFreshBtn = document.getElementById("startFreshSession");
const recoveryStatus = document.getElementById("recoveryStatus");

const exportMCMBtn = document.getElementById("exportMCM");
const uploadFCBtn = document.getElementById("uploadFC");
const exportPNG1xBtn = document.getElementById("exportPNG1x");
const exportPNG3xBtn = document.getElementById("exportPNG3x");

/* -----------------------------
   Constants / State
------------------------------ */

// Replaceable ASCII characters (exact mcmedit list)
const REPLACE_CHARS = ` !"#%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`;
const REPLACE_ALPHA_LOWER = "abcdefghijklmnopqrstuvwxyz";
const TTF_IMPORT_CHARS = `${REPLACE_CHARS}${REPLACE_ALPHA_LOWER}`;
const REPLACE_SET = new Set([...REPLACE_CHARS].map(c => c.charCodeAt(0)));
const isReplaceable = (idx) => REPLACE_SET.has(idx);
const SPECIAL_EMOJI_MANIFEST_PATH = "fonts/manifest-emoji-pixels.json";
const specialEmojiCatalog = createEmojiCatalog("fonts/previews/emoji-pixels.json?v=20261031-emoji-catalog");
const SPECIAL_EMOJI_ORDER_PATH = "fonts/emoji-order-firstcp.json";
const SPECIAL_EMOJI_SYMBOLS_PATH = "fonts/emoji-symbol-codepoints.json";
const SPECIAL_SAFE_MODE_KEY = "osdSpecialSafeMode";
const SPECIAL_SAFE_CHARS = `!"#%&',;=?`;
const SPECIAL_SAFE_SET = new Set([...SPECIAL_SAFE_CHARS].map((c) => c.charCodeAt(0)));

const TTF_DEFAULT_SIZE = 12;
const TTF_SIZE_MIN = 6;
const TTF_SIZE_MAX = 24;
const TTF_RERASTER_DEBOUNCE_MS = 120;

let baseFont = null;     // decoded MCM
let resultFont = null;   // base + overlay + nudges
let currentOverlay = null;
let overlayLoadId = 0;
let baseLoadId = 0;
let activeFCUpload = null;
let holdOriginalPreview = false;
let cellClipboard = null; // A snapshot of the rendered cell, retained across font loads.
let currentTtfSource = null;
let pendingTtfImportId = 0;
let ttfRerasterTimer = 0;
let ttfSize = TTF_DEFAULT_SIZE;

const SWAP_TARGETS = [
  { id: "rssi", label: "RSSI", indices: [1] },
  { id: "throttle", label: "Throttle", indices: [4] },
  { id: "volts", label: "Volts", indices: [6] },
  { id: "mah", label: "mAh", indices: [7] },
  { id: "fahrenheit", label: "° Fahrenheit", indices: [13] },
  { id: "celsius", label: "° Celsius", indices: [14] },
  { id: "amp", label: "A / Amp", indices: [154] },
  { id: "thermometer", label: "Thermometer", indices: [122] },
  { id: "lq", label: "LQ", indices: [123] },
  { id: "on_m", label: "On Timer", indices: [155] },
  { id: "fly_m", label: "Fly Timer", indices: [156] },
  { id: "battery_set", label: "Batteries", indices: [144, 145, 146, 147, 148, 149, 150, 151] },
  { id: "crosshair_set", label: "Crosshairs", indices: [114, 115, 116] },
];

const swapTargetsById = new Map(SWAP_TARGETS.map((t) => [t.id, t]));
const swapSourceCache = new Map(); // sourceId(+target) -> decoded glyph source
const swapSourceRegistry = new Map(); // sourceId -> source descriptor
const swapOverrides = new Map(); // idx -> Uint8Array glyph
let swapTargetPickerApi = null;
let swapSourcePickerApi = null;
let fontBrowserApi = null;
let currentOverlaySelection = null;
let bfPickerApi = null;
let specialEmojiManifest = [];
let selectedSpecialEmojiFile = "";
let specialEmojiOrderByFirstCodepoint = null;
let specialEmojiNameByFirstCodepoint = null;
let specialEmojiSymbolCodepoints = null;
const specialEmojiPreviewUrlCache = new Map();
let specialEmojiMenuBuilt = false;
let specialEmojiButtonSyncReqId = 0;
let specialEmojiMenuEventsBound = false;
let specialEmojiPreviewGeneration = 0;
let specialEmojiAtlasPending = null;
let specialEmojiMenuOpenRequest = 0;
let specialEmojiOptionButtons = [];
const specialCharEmojiAssignments = new Map(); // idx -> emoji file
let specialSafeMode = localStorage.getItem(SPECIAL_SAFE_MODE_KEY) !== "off";

const selection = createSelectionState(0);

const nudge = {
  replaced: { x: 0, y: 0 },   // global replacement offset
  perGlyph: new Map(),        // idx -> {x,y}
};
const replacedOverlayIndices = new Set(); // indices actually replaced by current overlay
let nudgeTarget = "replaced";

// Full overlays are fetched on selection; browsing uses compact preview catalogs.
const overlayCache = new Map(); // library::file -> in-flight/resolved overlay promise
let swapCustomManifest = null;  // cached list from fonts/custom.json
const overlayPreviewCatalogCache = new Map(); // library -> compact preview catalog promise
const bfPreviewUrlCache = new Map();      // `${theme}|${file}` -> dataURL
const OVERLAY_LIBRARY_KEY = "osdOverlayLibrary";
const OVERLAY_STROKE_STYLE_KEY = "osdOverlayStrokeStyle";
const OVERLAY_CASE_KEY = "osdOverlayCase";
const OVERLAY_LIBRARIES = [
  {
    id: "atari",
    label: "Atari Eight Bit",
    manifestPath: "fonts/manifest-atari.json",
    dataDir: "fonts/data/atari",
  },
  {
    id: "cpc",
    label: "Amstrad CPC",
    manifestPath: "fonts/manifest-cpc.json",
    dataDir: "fonts/data/cpc",
  },
  {
    id: "zx",
    label: "ZX Spectrum",
    manifestPath: "fonts/manifest-zx.json",
    dataDir: "fonts/data/zx",
  },
  {
    id: "bbc",
    label: "BBC Micro",
    manifestPath: "fonts/manifest-bbc.json",
    dataDir: "fonts/data/bbc",
  },
  {
    id: "dg",
    label: "Damien Guard",
    manifestPath: "fonts/manifest-dg.json",
    dataDir: "fonts/data/dg",
  },
  {
    id: "oldschool-pc",
    label: "Oldschool PC",
    manifestPath: "fonts/manifest-oldschool-pc.json",
    dataDir: "fonts/data/oldschool-pc",
  },
  {
    id: "arcade-font-engine",
    label: "NFG's Arcade Font Engine",
    manifestPath: "fonts/manifest-arcade-font-engine.json",
    dataDir: "fonts/data/arcade-font-engine",
  },
  {
    id: "hoard",
    label: "Hoard of Bitfonts",
    manifestPath: "fonts/manifest-hoard.json",
    dataDir: "fonts/data/hoard",
  },
  {
    id: "embedded-bitmap-fonts",
    label: "Embedded Bitmap Fonts",
    manifestPath: "fonts/manifest-embedded-bitmap-fonts.json",
    dataDir: "fonts/data/embedded-bitmap-fonts",
    licenseDir: "fonts/data/embedded-bitmap-fonts/licenses",
  },
  {
    id: "opengameart-cc0",
    label: "OpenGameArt CC0",
    manifestPath: "fonts/manifest-opengameart-cc0.json",
    dataDir: "fonts/data/opengameart-cc0",
    licenseDir: "fonts/data/opengameart-cc0/licenses",
  },
];
const overlayManifestCache = new Map(); // library id -> manifest list
let currentOverlayLibraryId = localStorage.getItem(OVERLAY_LIBRARY_KEY) || "";
if (currentOverlayLibraryId === "pcfon") currentOverlayLibraryId = "oldschool-pc";
let overlayStrokeStyle = (localStorage.getItem(OVERLAY_STROKE_STYLE_KEY) === "8") ? "8" : "4";
let overlayLetterCase = (localStorage.getItem(OVERLAY_CASE_KEY) === "lower") ? "lower" : "upper";

// showGrids persisted
let showGrids = (localStorage.getItem("showGrids") ?? "1") === "1";
const VIEW_MODE_KEY = "osdViewMode";
const VIEW_MODE_SHEET = "sheet";
const VIEW_MODE_HUD = "hud";
const ZOOM_MODE_INSPECTOR = "inspector";
const ZOOM_MODE_EDITOR = "editor";
let viewMode = (localStorage.getItem(VIEW_MODE_KEY) === VIEW_MODE_HUD) ? VIEW_MODE_HUD : VIEW_MODE_SHEET;
let zoomMode = ZOOM_MODE_INSPECTOR;
let editorColorValue = 3;
const HUD_VIDEO_FORMAT_KEY = "osdHudVideoFormat";
const HUD_VIDEO_FORMAT_VERSION_KEY = "osdHudVideoFormatVersion";
const HUD_VIDEO_FORMAT_SCHEMA_VERSION = 2;
let hudVideoFormat = loadHudVideoFormatFromStorage();
const HUD_PREVIEW_MODE_KEY = "osdHudPreviewMode";
const HUD_PREVIEW_MODE_HUD = "hud";
const HUD_PREVIEW_MODE_BOOT = "boot";
let hudPreviewMode = (localStorage.getItem(HUD_PREVIEW_MODE_KEY) === HUD_PREVIEW_MODE_BOOT)
  ? HUD_PREVIEW_MODE_BOOT
  : HUD_PREVIEW_MODE_HUD;
const HUD_SHOW_BACKGROUND_KEY = "osdHudShowBackground";
let hudShowBackground = (localStorage.getItem(HUD_SHOW_BACKGROUND_KEY) ?? "1") === "1";
const HUD_ELEMENTS_KEY = "osdHudElements";
const HUD_ELEMENTS_VERSION_KEY = "osdHudElementsVersion";
const HUD_ELEMENTS_SCHEMA_VERSION = 4;
const HUD_LAYOUT_KEY = "osdHudLayout";
const HUD_LAYOUT_VERSION_KEY = "osdHudLayoutVersion";
const HUD_LAYOUT_SCHEMA_VERSION = 1;
const HUD_LABELS_KEY = "osdHudLabels";
const HUD_LABELS_VERSION_KEY = "osdHudLabelsVersion";
const HUD_LABELS_SCHEMA_VERSION = 2;
const HUD_ELEMENT_IDS = [
  "crosshair",
  "compass",
  "rssi",
  "link_quality",
  "main_voltage",
  "throttle",
  "current_draw",
  "mah_drawn",
  "gps_sats",
  "vtx_channel",
  "home_distance",
  "speed",
  "flight_mode",
  "flight_time",
  "on_time",
  "warnings",
  "pilot_name",
  "craft_name",
];
const HUD_DEFAULT_ACTIVE_IDS = [
  "crosshair",
  "rssi",
  "link_quality",
  "vtx_channel",
  "flight_mode",
  "main_voltage",
  "throttle",
  "flight_time",
  "warnings",
  "craft_name",
];
const DEFAULT_HUD_ELEMENT_SET = new Set(HUD_DEFAULT_ACTIVE_IDS);
const HUD_LABEL_DEFAULTS = Object.freeze({
  pilot_name: "PILOT",
  craft_name: "ICARUS",
});
const BOOT_SPLASH_START_INDEX = 0xA0;
const BOOT_SPLASH_GLYPH_COUNT = 96;
const BOOT_SPLASH_COLS = 24;
const BOOT_SPLASH_ROWS = BOOT_SPLASH_GLYPH_COUNT / BOOT_SPLASH_COLS;
const BOOT_SPLASH_PNG_WIDTH = 288;
const BOOT_SPLASH_PNG_HEIGHT = 72;
const BOOT_LOGO_EXPORT_FORMAT_KEY = "osdBootLogoExportFormat";
const BOOT_LOGO_EXPORT_BF = "bf";
const BOOT_LOGO_EXPORT_NATIVE = "native";
let bootLogoExportFormat = (localStorage.getItem(BOOT_LOGO_EXPORT_FORMAT_KEY) === BOOT_LOGO_EXPORT_NATIVE)
  ? BOOT_LOGO_EXPORT_NATIVE
  : BOOT_LOGO_EXPORT_BF;
let enabledHudElements = loadHudElementsFromStorage();
let hudLayout = loadHudLayoutFromStorage();
let hudLabels = loadHudLabelsFromStorage();
let hudRenderState = null;
const hudDrag = {
  active: false,
  id: "",
  startPointerX: 0,
  startPointerY: 0,
  startCol: 0,
  startRow: 0,
  colOffset: 0,
  rowOffset: 0,
  cellsWide: 1,
  cellsHigh: 1,
};
const zoomPaint = {
  active: false,
  dirty: false,
  startGlyph: null,
  startIndex: -1,
  startOffset: null,
};
const editorHistory = createCellUndoHistory(20);
const editorOverrideIndices = new Set();
// Painted pixels are captured from the preview, together with its transform.
// Rebuilds apply only the difference from that captured transform.
const editorOverrideOffsets = new Map();
let rerenderRafPending = false;
let defaultLoadCueState = null;

let loadStatusText = "No file loaded.";
let loadStatusSubtext = "";
let loadStatusError = false;
let kofiIconData = null;
let hudBootBgImage = null;
let hudBootBgReady = false;
let hudBootBgTried = false;

const THEME_SHORT_LABELS = {
  dusk: "DUSK",
  crt: "CRT",
  "amber-terminal": "AMBR",
  "cold-phosphor": "PHSPHR",
  "lavender-circuit": "LVNDR",
  "field-notes": "FIELD",
  afterburn: "BURN",
};
let workspacePanel = "tools";
let sessionRecovery = null;
let announcements = null;
let initialLoadReady = Promise.resolve();
let recoveryContentDirty = false;

function setWorkspacePanel(panel) {
  workspacePanel = ["preview", "edit", "tools"].includes(panel) ? panel : "preview";
  document.documentElement.dataset.workspacePanel = workspacePanel;
  for (const button of document.querySelectorAll("[data-workspace-target]")) {
    button.setAttribute("aria-pressed", String(button.dataset.workspaceTarget === workspacePanel));
  }
  if (workspacePanel === "edit" && viewMode !== VIEW_MODE_SHEET) setViewMode(VIEW_MODE_SHEET);
  scheduleRerender();
}

function updateThemeCodeLabel(themeId) {
  if (!themeCodeLabelEl) return;
  themeCodeLabelEl.textContent = THEME_SHORT_LABELS[themeId] || String(themeId || "DUSK").toUpperCase();
}

function setViewMode(nextMode) {
  viewMode = nextMode === VIEW_MODE_HUD ? VIEW_MODE_HUD : VIEW_MODE_SHEET;
  if (viewMode === VIEW_MODE_HUD && workspacePanel === "edit") setWorkspacePanel("preview");
  localStorage.setItem(VIEW_MODE_KEY, viewMode);
  document.documentElement.setAttribute("data-view-mode", viewMode);
  viewModeSheetBtn?.classList.toggle("is-active", viewMode === VIEW_MODE_SHEET);
  viewModeHudBtn?.classList.toggle("is-active", viewMode === VIEW_MODE_HUD);
  viewModeSheetBtn?.setAttribute("aria-pressed", String(viewMode === VIEW_MODE_SHEET));
  viewModeHudBtn?.setAttribute("aria-pressed", String(viewMode === VIEW_MODE_HUD));
  if (viewMode !== VIEW_MODE_HUD) setHudCanvasCursor("default");
  syncZoomModeUI();
  // Repaint once more after layout settles to avoid stale canvas sizing.
  requestAnimationFrame(() => rerenderAll());
}

function syncZoomModeUI() {
  const isInspector = zoomMode === ZOOM_MODE_INSPECTOR;
  zoomModeInspectorBtn?.classList.toggle("is-active", isInspector);
  zoomModeEditorBtn?.classList.toggle("is-active", !isInspector);
  if (glyphInfo) glyphInfo.hidden = !isInspector;
  if (editorPalette) editorPalette.hidden = isInspector;
  if (resultZoomCanvas) resultZoomCanvas.classList.toggle("is-editor", !isInspector && viewMode === VIEW_MODE_SHEET);
}

function setZoomMode(nextMode) {
  zoomMode = nextMode === ZOOM_MODE_EDITOR ? ZOOM_MODE_EDITOR : ZOOM_MODE_INSPECTOR;
  syncZoomModeUI();
  rerenderAll();
}

function setEditorColor(nextValue) {
  const v = Number(nextValue);
  if (v !== 1 && v !== 2 && v !== 3) return;
  editorColorValue = v;
  for (const btn of editorColorButtons) {
    btn.classList.toggle("is-active", Number(btn.getAttribute("data-editor-color")) === editorColorValue);
  }
}

function clearEditorPixelOverrides({ letteringOnly = false } = {}) {
  if (letteringOnly && zoomPaint.active) commitZoomPaintIfNeeded();
  else resetZoomPaint();
  for (const idx of editorOverrideIndices) {
    if (!letteringOnly || isReplaceable(idx)) clearGlyphOverride(idx);
  }
  if (!letteringOnly) {
    editorOverrideIndices.clear();
    editorOverrideOffsets.clear();
    editorHistory.clear();
  }
}

function setGlyphOverride(idx, glyph, editorOffset = null) {
  swapOverrides.set(idx, glyph);
  if (editorOffset) {
    editorOverrideIndices.add(idx);
    editorOverrideOffsets.set(idx, { ...editorOffset });
  } else {
    editorOverrideIndices.delete(idx);
    editorOverrideOffsets.delete(idx);
    editorHistory.discard(idx);
    if (zoomPaint.startIndex === idx) resetZoomPaint();
  }
}

function clearGlyphOverride(idx) {
  swapOverrides.delete(idx);
  editorOverrideIndices.delete(idx);
  editorOverrideOffsets.delete(idx);
  editorHistory.discard(idx);
  if (zoomPaint.startIndex === idx) resetZoomPaint();
}

function glyphNudgeOffset(idx) {
  const perGlyph = nudge.perGlyph.get(idx);
  const replaced = replacedOverlayIndices.has(idx) ? nudge.replaced : null;
  return { x: (perGlyph?.x || 0) + (replaced?.x || 0), y: (perGlyph?.y || 0) + (replaced?.y || 0) };
}

function loadHudElementsFromStorage() {
  try {
    const version = Number(localStorage.getItem(HUD_ELEMENTS_VERSION_KEY) || 0);
    const raw = localStorage.getItem(HUD_ELEMENTS_KEY);
    if (version !== HUD_ELEMENTS_SCHEMA_VERSION || !raw) {
      localStorage.setItem(HUD_ELEMENTS_VERSION_KEY, String(HUD_ELEMENTS_SCHEMA_VERSION));
      localStorage.setItem(HUD_ELEMENTS_KEY, JSON.stringify(HUD_DEFAULT_ACTIVE_IDS));
      return new Set(DEFAULT_HUD_ELEMENT_SET);
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      localStorage.setItem(HUD_ELEMENTS_KEY, JSON.stringify(HUD_DEFAULT_ACTIVE_IDS));
      return new Set(DEFAULT_HUD_ELEMENT_SET);
    }
    const filtered = parsed.filter((id) => HUD_ELEMENT_IDS.includes(id));
    if (!filtered.length) return new Set(DEFAULT_HUD_ELEMENT_SET);
    return new Set(filtered);
  } catch {
    return new Set(DEFAULT_HUD_ELEMENT_SET);
  }
}

function saveHudElementsToStorage() {
  localStorage.setItem(HUD_ELEMENTS_KEY, JSON.stringify([...enabledHudElements]));
}

function clampHudLayoutEntry(entry) {
  if (!entry || typeof entry !== "object") return null;
  const col = clampInt(Number(entry.col), 0, 29);
  const row = clampInt(Number(entry.row), 0, 15);
  return { col, row };
}

function loadHudLayoutFromStorage() {
  const defaults = cloneHudLayoutDefaults();
  try {
    const version = Number(localStorage.getItem(HUD_LAYOUT_VERSION_KEY) || 0);
    const raw = localStorage.getItem(HUD_LAYOUT_KEY);
    if (version !== HUD_LAYOUT_SCHEMA_VERSION || !raw) {
      localStorage.setItem(HUD_LAYOUT_VERSION_KEY, String(HUD_LAYOUT_SCHEMA_VERSION));
      localStorage.setItem(HUD_LAYOUT_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      localStorage.setItem(HUD_LAYOUT_KEY, JSON.stringify(defaults));
      return defaults;
    }
    for (const id of HUD_ELEMENT_IDS) {
      const clamped = clampHudLayoutEntry(parsed[id]);
      if (clamped) defaults[id] = clamped;
    }
    return defaults;
  } catch {
    return defaults;
  }
}

function saveHudLayoutToStorage() {
  localStorage.setItem(HUD_LAYOUT_KEY, JSON.stringify(hudLayout));
}

function sanitizeHudLabel(value) {
  const text = String(value ?? "")
    .toUpperCase()
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ");
  return text.slice(0, 16);
}

function loadHudLabelsFromStorage() {
  const defaults = { pilot_name: "", craft_name: "" };
  try {
    const version = Number(localStorage.getItem(HUD_LABELS_VERSION_KEY) || 0);
    const raw = localStorage.getItem(HUD_LABELS_KEY);
    if (version !== HUD_LABELS_SCHEMA_VERSION || !raw) {
      localStorage.setItem(HUD_LABELS_VERSION_KEY, String(HUD_LABELS_SCHEMA_VERSION));
      localStorage.setItem(HUD_LABELS_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      localStorage.setItem(HUD_LABELS_KEY, JSON.stringify(defaults));
      return defaults;
    }
    return {
      pilot_name: sanitizeHudLabel(parsed.pilot_name),
      craft_name: sanitizeHudLabel(parsed.craft_name),
    };
  } catch {
    return defaults;
  }
}

function saveHudLabelsToStorage() {
  localStorage.setItem(HUD_LABELS_KEY, JSON.stringify(hudLabels));
}

function syncHudLabelInputs() {
  if (hudPilotNameInput) hudPilotNameInput.value = hudLabels.pilot_name;
  if (hudCraftNameInput) hudCraftNameInput.value = hudLabels.craft_name;
}

function resetHudDefaults() {
  enabledHudElements = new Set(DEFAULT_HUD_ELEMENT_SET);
  saveHudElementsToStorage();

  hudLayout = cloneHudLayoutDefaults();
  saveHudLayoutToStorage();

  hudLabels = { pilot_name: "", craft_name: "" };
  saveHudLabelsToStorage();
  syncHudLabelInputs();

  hudVideoFormat = "NTSC";
  localStorage.setItem(HUD_VIDEO_FORMAT_KEY, hudVideoFormat);
  syncHudFormatUI();

  showGrids = true;
  localStorage.setItem("showGrids", "1");
  if (showGridsEl) showGridsEl.checked = true;
  if (hudShowGuidesEl) hudShowGuidesEl.checked = true;

  hudShowBackground = true;
  localStorage.setItem(HUD_SHOW_BACKGROUND_KEY, "1");
  if (hudShowBackgroundEl) hudShowBackgroundEl.checked = true;

  syncHudElementToggleUI();
  rerenderAll();
}

function syncHudFormatUI() {
  hudFormatNtscBtn?.classList.toggle("is-active", hudVideoFormat === "NTSC");
  hudFormatPalBtn?.classList.toggle("is-active", hudVideoFormat === "PAL");
}

function syncHudPreviewModeUI() {
  hudPreviewHudBtn?.classList.toggle("is-active", hudPreviewMode === HUD_PREVIEW_MODE_HUD);
  hudPreviewBootBtn?.classList.toggle("is-active", hudPreviewMode === HUD_PREVIEW_MODE_BOOT);
}

function remapHudLayoutRowsForFormatSwitch(fromFormat, toFormat) {
  if (fromFormat === toFormat) return;
  const shift = (fromFormat === "NTSC" && toFormat === "PAL") ? 1
    : (fromFormat === "PAL" && toFormat === "NTSC") ? -1
      : 0;
  if (!shift) return;
  for (const id of HUD_ELEMENT_IDS) {
    const p = hudLayout[id];
    if (!p) continue;
    hudLayout[id] = {
      col: clampInt(Number(p.col), 0, 29),
      row: clampInt(Number(p.row) + shift, 0, 15),
    };
  }
}

function loadHudVideoFormatFromStorage() {
  try {
    const version = Number(localStorage.getItem(HUD_VIDEO_FORMAT_VERSION_KEY) || 0);
    const raw = localStorage.getItem(HUD_VIDEO_FORMAT_KEY);
    if (version !== HUD_VIDEO_FORMAT_SCHEMA_VERSION || (raw !== "PAL" && raw !== "NTSC")) {
      localStorage.setItem(HUD_VIDEO_FORMAT_VERSION_KEY, String(HUD_VIDEO_FORMAT_SCHEMA_VERSION));
      localStorage.setItem(HUD_VIDEO_FORMAT_KEY, "NTSC");
      return "NTSC";
    }
    return raw;
  } catch {
    return "NTSC";
  }
}

function syncHudElementToggleUI() {
  for (const el of hudElementToggles) {
    const id = el.getAttribute("data-hud-element");
    if (!id) continue;
    el.checked = enabledHudElements.has(id);
  }
}

// Betaflight OSD glyph labels (from Betaflight docs table)
const BF_GLYPH_LABELS = (() => {
  // Named / special symbols from the docs table
  const m = {
    0x01: { names: ["SYM_RSSI"], note: "RSSI Icon" },
    0x02: { names: ["SYM_AH_RIGHT"], note: "" },
    0x03: { names: ["SYM_AH_LEFT", "SYM_CURSOR"], note: "" },
    0x04: { names: ["SYM_THR"], note: "Throttle icon" },
    0x05: { names: ["SYM_OVER_HOME"], note: "" },
    0x06: { names: ["SYM_VOLT"], note: "" },
    0x07: { names: ["SYM_MAH"], note: "" },

    0x08: { names: ["SYM_STICK_OVERLAY_SPRITE_HIGH"], note: "" },
    0x09: { names: ["SYM_STICK_OVERLAY_SPRITE_MID"], note: "" },
    0x0A: { names: ["SYM_STICK_OVERLAY_SPRITE_LOW"], note: "" },
    0x0B: { names: ["SYM_STICK_OVERLAY_CENTER"], note: "" },

    0x0C: { names: ["SYM_M"], note: "Meters" },
    0x0D: { names: ["SYM_F"], note: "Fahrenheit" },
    0x0E: { names: ["SYM_C"], note: "Celsius" },
    0x0F: { names: ["SYM_FT"], note: "Feet" },

    0x10: { names: ["SYM_BBLOG"], note: "Black Box Log" },
    0x11: { names: ["SYM_HOMEFLAG"], note: "" },
    0x12: { names: ["SYM_RPM"], note: "" },
    0x13: { names: ["SYM_AH_DECORATION"], note: "Horizon Sidebars" },
    0x14: { names: ["SYM_ROLL"], note: "" },
    0x15: { names: ["SYM_PITCH"], note: "" },
    0x16: { names: ["SYM_STICK_OVERLAY_VERTICAL"], note: "" },
    0x17: { names: ["SYM_STICK_OVERLAY_HORIZONTAL"], note: "" },

    0x18: { names: ["SYM_HEADING_N"], note: "Compass bar" },
    0x19: { names: ["SYM_HEADING_S"], note: "Compass bar" },
    0x1A: { names: ["SYM_HEADING_E"], note: "Compass bar" },
    0x1B: { names: ["SYM_HEADING_W"], note: "Compass bar" },
    0x1C: { names: ["SYM_HEADING_DIVIDED_LINE"], note: "Compass bar" },
    0x1D: { names: ["SYM_HEADING_LINE"], note: "Compass bar" },
    0x1E: { names: ["SYM_SAT_L"], note: "GPS icon left" },
    0x1F: { names: ["SYM_SAT_R"], note: "GPS icon right" },

    // ASCII section: 0x20..0x5F (32..95) is "ASCII for printing strings"
    // Special callouts inside ASCII block:
    0x2D: { names: ["SYM_HYPHEN"], note: "" },
    0x57: { names: ["SYM_WATT"], note: "Also ASCII 'W'" },

    // Arrows 0x60..0x6F
    0x60: { names: ["SYM_ARROW_SOUTH"], note: "Direction to home, crash flip, etc" },
    0x61: { names: ["SYM_ARROW_2"], note: "" },
    0x62: { names: ["SYM_ARROW_3"], note: "" },
    0x63: { names: ["SYM_ARROW_4"], note: "" },
    0x64: { names: ["SYM_ARROW_EAST"], note: "" },
    0x65: { names: ["SYM_ARROW_6"], note: "" },
    0x66: { names: ["SYM_ARROW_7"], note: "" },
    0x67: { names: ["SYM_ARROW_8"], note: "" },
    0x68: { names: ["SYM_ARROW_NORTH"], note: "" },
    0x69: { names: ["SYM_ARROW_10"], note: "" },
    0x6A: { names: ["SYM_ARROW_11"], note: "" },
    0x6B: { names: ["SYM_ARROW_12"], note: "" },
    0x6C: { names: ["SYM_ARROW_WEST"], note: "" },
    0x6D: { names: ["SYM_ARROW_14"], note: "" },
    0x6E: { names: ["SYM_ARROW_15"], note: "" },
    0x6F: { names: ["SYM_ARROW_16"], note: "" },

    // 0x70..0x9F
    0x70: { names: ["SYM_SPEED"], note: "" },
    0x71: { names: ["SYM_TOTAL_DISTANCE"], note: "" },
    0x72: { names: ["SYM_AH_CENTER_LINE"], note: "Crosshairs" },
    0x73: { names: ["SYM_AH_CENTER"], note: "Crosshairs" },
    0x74: { names: ["SYM_AH_CENTER_LINE_RIGHT"], note: "Crosshairs" },

    0x7A: { names: ["SYM_TEMPERATURE"], note: "" },
    0x7B: { names: ["SYM_LQ"], note: "Link Quality" },
    0x7F: { names: ["SYM_ALTITUDE"], note: "" },

    0x80: { names: ["SYM_AH_BAR9_0"], note: "" },
    0x81: { names: ["SYM_AH_BAR9_1"], note: "" },
    0x82: { names: ["SYM_AH_BAR9_2"], note: "" },
    0x83: { names: ["SYM_AH_BAR9_3"], note: "" },
    0x84: { names: ["SYM_AH_BAR9_4"], note: "" },
    0x85: { names: ["SYM_AH_BAR9_5"], note: "" },
    0x86: { names: ["SYM_AH_BAR9_6"], note: "" },
    0x87: { names: ["SYM_AH_BAR9_7"], note: "" },
    0x88: { names: ["SYM_AH_BAR9_8"], note: "" },

    0x89: { names: ["SYM_LAT"], note: "" },
    0x8A: { names: ["SYM_PB_START"], note: "" },
    0x8B: { names: ["SYM_PB_FULL"], note: "" },
    0x8C: { names: ["SYM_PB_HALF"], note: "" },
    0x8D: { names: ["SYM_PB_EMPTY"], note: "" },
    0x8E: { names: ["SYM_PB_END"], note: "" },
    0x8F: { names: ["SYM_PB_CLOSE"], note: "" },

    0x90: { names: ["SYM_BATT_FULL"], note: "" },
    0x91: { names: ["SYM_BATT_5"], note: "" },
    0x92: { names: ["SYM_BATT_4"], note: "" },
    0x93: { names: ["SYM_BATT_3"], note: "" },
    0x94: { names: ["SYM_BATT_2"], note: "" },
    0x95: { names: ["SYM_BATT_1"], note: "" },
    0x96: { names: ["SYM_BATT_EMPTY"], note: "" },

    0x97: { names: ["SYM_MAIN_BATT"], note: "" },
    0x98: { names: ["SYM_LON"], note: "" },
    0x99: { names: ["SYM_FTPS"], note: "ft per second (vario)" },
    0x9A: { names: ["SYM_AMP"], note: "" },
    0x9B: { names: ["SYM_ON_M"], note: "On Timer" },
    0x9C: { names: ["SYM_FLY_M"], note: "Fly Timer" },
    0x9D: { names: ["SYM_MPH"], note: "" },
    0x9E: { names: ["SYM_KPH"], note: "" },
    0x9F: { names: ["SYM_MPS"], note: "meters per second (vario)" },

    0xA0: { names: ["LOGO_START"], note: "Logo starts here" },
    0xFF: { names: ["SYM_END_OF_FONT"], note: "" },
  };

  function asciiLabel(idx) {
    // Betaflight doc calls out 0x20..0x5F as ASCII printing section
    if (idx < 0x20 || idx > 0x5F) return null;
    const ch = String.fromCharCode(idx);
    return ch === " " ? "SPACE" : `"${ch}"`;
  }

  function logoLabel(idx) {
    // After 0xA0 "logo starts here" through 0xFE are effectively logo/splash tiles
    if (idx < 0xA0 || idx > 0xFE) return null;
    return `Logo tile ${idx - 0xA0} (0x${idx.toString(16).toUpperCase().padStart(2, "0")})`;
  }

  function labelFor(idx) {
    if (m[idx]) return { kind: "bf", ...m[idx] };

    const a = asciiLabel(idx);
    if (a) return { kind: "ascii", names: ["ASCII"], note: a };

    const l = logoLabel(idx);
    if (l) return { kind: "logo", names: ["LOGO_TILE"], note: l };

    return { kind: "unknown", names: ["(unmapped)"], note: "" };
  }

  return { m, labelFor };
})();

/* -----------------------------
   Small helpers
------------------------------ */
function clearDynamicPreviewCaches() {
  bfPreviewUrlCache.clear();
  specialEmojiPreviewUrlCache.clear();
}

async function loadKofiIconData() {
  if (kofiIconData) return kofiIconData;
  const res = await fetch("fonts/data/kofi-icon.json");
  if (!res.ok) throw new Error(`kofi-icon.json HTTP ${res.status}`);
  const data = await res.json();
  if (!data || !Number.isInteger(data.width) || !Number.isInteger(data.height)) {
    throw new Error("Invalid kofi-icon.json format");
  }

  let pixels = null;
  if (Array.isArray(data.rows)) {
    if (data.rows.length !== data.height || data.rows.some((row) => !Array.isArray(row) || row.length !== data.width)) {
      throw new Error("kofi-icon.json rows must be a height x width grid");
    }
    pixels = data.rows.flat().map((v) => v | 0);
  } else if (Array.isArray(data.pixels)) {
    if (data.pixels.length === data.width * data.height) {
      pixels = data.pixels.map((v) => v | 0);
    } else if (
      data.pixels.length === data.height &&
      data.pixels.every((row) => Array.isArray(row) && row.length === data.width)
    ) {
      pixels = data.pixels.flat().map((v) => v | 0);
    } else {
      throw new Error(`kofi-icon.json pixel count mismatch (${data.pixels.length} != ${data.width * data.height})`);
    }
  } else {
    throw new Error("kofi-icon.json requires either 'rows' or 'pixels'");
  }

  kofiIconData = {
    width: data.width,
    height: data.height,
    pixels,
  };
  return kofiIconData;
}

async function renderKofiBadgeIcon() {
  if (!kofiBadgeIconEl) return;
  try {
    const icon = await loadKofiIconData();
    const c = document.createElement("canvas");
    c.width = icon.width;
    c.height = icon.height;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, icon.width, icon.height);

    const c0 = "rgba(0,0,0,0)";
    const c1 = cssVar("--osd-3", "#000000");   // black pixels -> themed dark
    const c2 = cssVar("--text-0", "#e6e1d6");  // white pixels -> default text color
    const c3 = cssVar("--accent-0", "#62b6a6"); // heart -> accent
    const palette = [c0, c1, c2, c3];

    for (let y = 0; y < icon.height; y++) {
      for (let x = 0; x < icon.width; x++) {
        const v = icon.pixels[y * icon.width + x] | 0;
        const color = palette[v] || c0;
        if (v === 0) continue;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    kofiBadgeIconEl.src = c.toDataURL("image/png");
  } catch (err) {
    console.warn("Failed to render Ko-fi badge icon", err);
  }
}

function initTheme() {
  initThemeControls({
    themeRadios,
    onThemeChange: () => {
      viewerPalette = null;
      const activeTheme = currentThemeId();
      updateThemeCodeLabel(activeTheme);
      clearDynamicPreviewCaches();
      invalidateSpecialEmojiMenuPreviews();
      rerenderAll();
      renderLoadStatusVisual();
      brandAnimation.refreshTheme();
      fontBrowserApi?.refresh();
      bfPickerApi?.refresh();
      swapTargetPickerApi?.refresh();
      swapSourcePickerApi?.refresh();
      syncSpecialEmojiButton();
      renderKofiBadgeIcon();
    },
  });
}

async function handleBuffer(buf, label = "loaded.mcm") {
  let decoded;
  try {
    decoded = decodeMCM(buf);
  } catch (err) {
    console.error("decodeMCM failed for", label, err);
    setLoadStatus(`Failed to load: ${label}`, { error: true });
    throw err;
  }

  applyLoadedBaseFont(decoded, label, buf.byteLength);
}

function applyLoadedBaseFont(decoded, label, byteLength) {
  setDefaultFontLoadState();
  baseFont = decoded;
  setWorkspacePanel("preview");
  clearEditorPixelOverrides();
  setSingleSelection(0);
  rebuildResultFont();
  rerenderAll();

  setLoadStatus(`Loaded: ${label}`, { subtext: `${byteLength} bytes` });
  syncSwapTargetSelect();
  swapTargetPickerApi?.refresh();
  swapSourcePickerApi?.refresh();
}

async function decodePngFontSheet(file, {
  glyphWidth = 12,
  glyphHeight = 18,
  cols = 16,
  rows = 16,
} = {}) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();

    const unitW = cols * glyphWidth;
    const unitH = rows * glyphHeight;
    if (img.width % unitW !== 0 || img.height % unitH !== 0) {
      throw new Error(
        `Expected dimensions to be multiples of ${unitW}x${unitH}; got ${img.width}x${img.height}`,
      );
    }

    const scaleX = img.width / unitW;
    const scaleY = img.height / unitH;
    if (scaleX !== scaleY || scaleX < 1 || !Number.isInteger(scaleX)) {
      throw new Error(`Expected integer square export scale; got ${scaleX}x${scaleY}`);
    }
    const scale = scaleX;

    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0);

    const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
    const glyphs = new Array(cols * rows);
    const sampleOffset = Math.floor(scale / 2);

    for (let idx = 0; idx < cols * rows; idx++) {
      const gx = idx % cols;
      const gy = Math.floor(idx / cols);
      const out = new Uint8Array(glyphWidth * glyphHeight);
      for (let y = 0; y < glyphHeight; y++) {
        for (let x = 0; x < glyphWidth; x++) {
          const sx = gx * glyphWidth * scale + x * scale + sampleOffset;
          const sy = gy * glyphHeight * scale + y * scale + sampleOffset;
          const p = ((sy * c.width) + sx) * 4;
          out[y * glyphWidth + x] = colorToGlyphValue(
            pixels[p],
            pixels[p + 1],
            pixels[p + 2],
            pixels[p + 3],
          );
        }
      }
      glyphs[idx] = out;
    }

    return {
      width: glyphWidth,
      height: glyphHeight,
      format: "png",
      glyphs,
      _importMeta: {
        scale,
        width: img.width,
        height: img.height,
      },
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}


let viewerPalette = null;

function pxColorViewer(v) {
  // Viewer-only theming (does NOT affect MCM/PNG export)
  if (!viewerPalette) {
    const style = getComputedStyle(document.documentElement);
    const color = (name, fallback) => style.getPropertyValue(name).trim() || fallback;
    const dark = color("--osd-3", "#000000");
    viewerPalette = {
      pixels: [dark, color("--osd-1", "#808080"), color("--osd-2", "#ffffff"), dark],
      fallback: color("--osd-0", "transparent"),
    };
  }
  return viewerPalette.pixels[v] ?? viewerPalette.fallback;
}


const sheetZoomControl = createZoomControl({
  root: document.getElementById("sheetZoom"), min: 2, max: 4,
  onChange: scheduleRerender,
});
const hudZoomControl = createZoomControl({
  root: document.getElementById("hudZoom"), min: 1, max: 3,
  onChange: scheduleRerender,
});
const inspectorZoomControl = createZoomControl({
  root: document.getElementById("inspectorZoom"), min: 4, max: 20,
  initial: localStorage.getItem("osdInspectorZoom"),
  onChange: value => {
    localStorage.setItem("osdInspectorZoom", value);
    scheduleRerender();
  },
});
const workspaceRenderer = createWorkspaceRenderer({
  getSheetZoom: () => sheetZoomControl.value,
  getInspectorZoom: () => inspectorZoomControl.value,
  cssVar,
  pxColorViewer,
  getAccentColor: () => getComputedStyle(document.documentElement).getPropertyValue("--accent-0"),
});

const hudRenderer = createHudRenderer({
  cssVar,
  getHudZoom: () => hudZoomControl.value,
  pxColorViewer,
  backgroundImagePath: "fpv.jpg",
  requestRerender: () => rerenderAll(),
});

function cloneFont(font) {
  return {
    width: font.width,
    height: font.height,
    format: font.format,
    glyphs: font.glyphs.map(g => new Uint8Array(g)),
  };
}

function previewIndicesForTarget(target) {
  if (!target) return [];
  if (target.id === "battery_set") return [144, 150, 151]; // full, empty, main
  if (target.id === "crosshair_set") return [114, 115, 116];
  return target.indices || [];
}

function previewGapForTarget(target) {
  if (!target) return 1;
  if (target.id === "crosshair_set") return 0;
  return 1;
}

function getSwapTargetPreviewUrl(targetId) {
  if (!targetId || !baseFont?.glyphs) return "";
  const target = swapTargetsById.get(targetId);
  if (!target) return "";
  const idxs = previewIndicesForTarget(target);
  const glyphs = idxs.map((idx) => baseFont.glyphs[idx]).filter(Boolean);
  return drawGlyphPreviewStrip(
    glyphs,
    baseFont.width || 12,
    baseFont.height || 18,
    previewGapForTarget(target),
    pxColorViewer,
  );
}

async function getSwapSourcePreviewUrl(sourceId) {
  if (!sourceId) return "";
  const targetId = swapTargetSelect?.value || SWAP_TARGETS[0]?.id;
  if (!targetId) return "";
  let sourceFont = null;
  try {
    sourceFont = await getSwapSourceFontForTarget(sourceId, targetId);
  } catch {
    return "";
  }
  const target = swapTargetsById.get(targetId);
  const idxs = previewIndicesForTarget(target);
  const glyphs = idxs.map((idx) => sourceFont?.glyphs?.[idx]).filter(Boolean);
  return drawGlyphPreviewStrip(
    glyphs,
    sourceFont?.width || 12,
    sourceFont?.height || 18,
    previewGapForTarget(target),
    pxColorViewer,
  );
}



/* -----------------------------
   Selection helpers
------------------------------ */

function setSingleSelection(idx) {
  setSingleSelectionState(selection, idx);
}

function toggleSelection(idx) {
  toggleSelectionState(selection, idx);
}

function rangeSelect(toIdx) {
  rangeSelectState(selection, toIdx);
}

/* -----------------------------
   Nudges
------------------------------ */

function syncNudgeControls() {
  const selectionCount = baseFont ? selection.selectedSet.size : 0;
  // An icon swap supersedes the imported letter; painted letters retain its offset.
  const replacedCount = [...replacedOverlayIndices].filter(idx =>
    !swapOverrides.has(idx) || editorOverrideOffsets.has(idx)
  ).length;
  const count = nudgeTarget === "replaced" ? replacedCount : selectionCount;
  const selectionLabel = `Selection · ${selectionCount}`;
  if (selCount && selCount.textContent !== selectionLabel) selCount.textContent = selectionLabel;
  for (const button of nudgeTargetButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.nudgeScope === nudgeTarget));
  }
  if (nudgeStatus) {
    const status = !baseFont
      ? "Load a base font to nudge glyphs."
      : nudgeTarget === "replaced"
        ? (count ? `Moving ${count} replaced character${count === 1 ? "" : "s"}.` : "Choose a replacement font to nudge.")
        : `Moving ${count} selected glyph${count === 1 ? "" : "s"}.`;
    if (nudgeStatus.textContent !== status) nudgeStatus.textContent = status;
  }
  if (!nudgePad) return;
  nudgePad.dataset.nudgeTarget = nudgeTarget;
  for (const button of nudgePad.querySelectorAll("button")) button.disabled = !count;
  const reset = nudgePad.querySelector('[data-action="reset"]');
  if (reset) {
    reset.setAttribute("aria-label", nudgeTarget === "replaced" ? "Reset imported lettering nudge" : "Reset selection nudge");
    reset.title = nudgeTarget === "replaced"
      ? "Reset overall lettering alignment; keep individual glyph adjustments."
      : "Reset selected glyph adjustments; keep overall lettering alignment.";
  }
}

function clearSelectionNudges() {
  for (const idx of selection.selectedSet) nudge.perGlyph.delete(idx);
  rebuildResultFont();
  rerenderAll({ renderBootSplash: false });
}

function applySwapTargetFromFont(targetId, sourceFont) {
  const target = swapTargetsById.get(targetId);
  if (!target || !sourceFont?.glyphs) return { applied: false, changed: 0, total: 0, focusIndex: null };

  let changed = 0;

  for (const idx of target.indices) {
    const g = sourceFont.glyphs[idx];
    if (!g) continue;
    const prev = resultFont?.glyphs?.[idx];
    let isDifferent = true;
    if (prev && prev.length === g.length) {
      isDifferent = false;
      for (let i = 0; i < g.length; i++) {
        if (prev[i] !== g[i]) {
          isDifferent = true;
          break;
        }
      }
    }
    if (isDifferent) changed++;
    setGlyphOverride(idx, new Uint8Array(g));
  }
  rebuildResultFont();
  rerenderAll();
  return {
    applied: true,
    changed,
    total: target.indices.length,
    focusIndex: target.indices[0] ?? null,
  };
}

function clearSwapTarget(targetId) {
  const target = swapTargetsById.get(targetId);
  if (!target) return;
  for (const idx of target.indices) clearGlyphOverride(idx);
  rebuildResultFont();
  rerenderAll();
}

function clearAllSwaps() {
  resetZoomPaint();
  swapOverrides.clear();
  editorOverrideIndices.clear();
  editorOverrideOffsets.clear();
  editorHistory.clear();
  specialCharEmojiAssignments.clear();
  rebuildResultFont();
  rerenderAll();
}

function glyphDiffCount(a, b) {
  if (!a || !b || a.length !== b.length) return -1;
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) d++;
  }
  return d;
}

async function getSwapSourceFont(file) {
  if (!file) return null;
  const source = swapSourceRegistry.get(file);
  if (!source) throw new Error(`Unknown swap source: ${file}`);

  if (source.kind === "bf_mcm") {
    return (await defaultFontLibrary.load(source.file)).font;
  }

  throw new Error(`Unsupported swap source kind: ${source.kind}`);
}

function syncSwapSourceSelect() {
  if (!swapSourceSelect) return;
  if (!baseFont) {
    swapSourceSelect.innerHTML = `<option value="">(load font first)</option>`;
    swapSourcePickerApi?.rebuild();
    swapSourcePickerApi?.refresh();
    return;
  }
  const prev = swapSourceSelect.value;
  const targetId = swapTargetSelect?.value || "";
  if (!targetId) {
    swapSourceSelect.innerHTML = `<option value="">(choose target first)</option>`;
    swapSourcePickerApi?.rebuild();
    swapSourcePickerApi?.refresh();
    return;
  }
  swapSourceSelect.innerHTML = `<option value="">(choose source)</option>`;

  const entries = [...swapSourceRegistry.values()]
    .filter((entry) => {
      // Betaflight defaults are full-font donors; always valid.
      if (entry.kind === "bf_mcm") return true;

      // Custom sources must explicitly support the selected target.
      return !!entry.targets?.[targetId];
    })
    .sort((a, b) => {
    if (a.kind !== b.kind) return a.kind.localeCompare(b.kind);
      return a.label.localeCompare(b.label);
    });

  const bfGroup = document.createElement("optgroup");
  bfGroup.label = "Betaflight Defaults";
  const customGroup = document.createElement("optgroup");
  customGroup.label = "OSD Font Lab";
  const customCrosshairGroup = document.createElement("optgroup");
  customCrosshairGroup.label = "OSDFL CROSSHAIRS";
  const customSpritesGroup = document.createElement("optgroup");
  customSpritesGroup.label = "OSDFL SPRITES";

  for (const entry of entries) {
    const opt = document.createElement("option");
    opt.value = entry.id;
    opt.textContent = entry.label;
    if (entry.kind === "bf_mcm") bfGroup.appendChild(opt);
    else if (targetId === "crosshair_set") {
      if (entry.group === "crosshair") customCrosshairGroup.appendChild(opt);
      else customSpritesGroup.appendChild(opt);
    } else {
      customGroup.appendChild(opt);
    }
  }

  if (bfGroup.children.length) swapSourceSelect.appendChild(bfGroup);
  if (targetId === "crosshair_set") {
    if (customCrosshairGroup.children.length) swapSourceSelect.appendChild(customCrosshairGroup);
    if (customSpritesGroup.children.length) swapSourceSelect.appendChild(customSpritesGroup);
  } else if (customGroup.children.length) {
    swapSourceSelect.appendChild(customGroup);
  }

  if (swapSourceSelect.options.length <= 1) {
    swapSourceSelect.innerHTML = `<option value="">(no sources for target)</option>`;
  }

  if (prev && swapSourceRegistry.has(prev)) {
    swapSourceSelect.value = prev;
  }
  if (!swapSourceSelect.value) {
    swapSourceSelect.value = "";
  }
  swapSourcePickerApi?.rebuild();
  swapSourcePickerApi?.refresh();
}

function syncSwapTargetSelect() {
  if (!swapTargetSelect) return;
  const prev = swapTargetSelect.value;
  if (!baseFont) {
    swapTargetSelect.innerHTML = `<option value="">(load font first)</option>`;
    swapTargetPickerApi?.rebuild();
    swapTargetPickerApi?.refresh();
    syncSwapSourceSelect();
    return;
  }

  swapTargetSelect.innerHTML = `<option value="">(choose target)</option>`;
  const singleGroup = document.createElement("optgroup");
  singleGroup.label = "Single Glyph";
  const setGroup = document.createElement("optgroup");
  setGroup.label = "Glyph Sets";

  for (const target of SWAP_TARGETS) {
    const opt = document.createElement("option");
    opt.value = target.id;
    opt.textContent = target.label;
    if ((target.indices?.length || 0) > 1) setGroup.appendChild(opt);
    else singleGroup.appendChild(opt);
  }

  if (singleGroup.children.length) swapTargetSelect.appendChild(singleGroup);
  if (setGroup.children.length) swapTargetSelect.appendChild(setGroup);

  if (prev && [...swapTargetSelect.options].some((o) => o.value === prev)) {
    swapTargetSelect.value = prev;
  } else {
    swapTargetSelect.value = "";
  }
  swapTargetPickerApi?.rebuild();
  swapTargetPickerApi?.refresh();
  syncSwapSourceSelect();
}

function firstCodepointFromEmojiEntry(entry) {
  const rawId = String(entry?.id || "");
  const rawFile = String(entry?.file || "");
  const src = rawId || rawFile;
  const m = src.match(/u([0-9a-f]{4,6})/i);
  return m ? parseInt(m[1], 16) : Number.NaN;
}

function firstCodepointHexFromEmojiEntry(entry) {
  const cp = firstCodepointFromEmojiEntry(entry);
  if (!Number.isFinite(cp)) return "";
  return cp.toString(16).toLowerCase();
}

function titleCaseEmojiName(raw) {
  const s = String(raw || "").trim();
  if (!s) return s;
  return s
    .split(/\s+/)
    .map((word) => {
      if (!word) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

function getSpecialEmojiCategoryRanges(list) {
  const robotCp = 0x1F916; // 🤖
  const waveCp = 0x1F44B;  // 👋
  const flexCp = 0x1F4AA;  // 💪

  let robotIdx = -1;
  let waveIdx = -1;
  let flexIdx = -1;

  for (let i = 0; i < list.length; i++) {
    const cp = firstCodepointFromEmojiEntry(list[i]);
    if (!Number.isFinite(cp)) continue;
    if (cp === robotCp && robotIdx < 0) robotIdx = i;
    if (cp === waveCp && waveIdx < 0) waveIdx = i;
    if (cp === flexCp && flexIdx < 0) flexIdx = i;
  }

  return { robotIdx, waveIdx, flexIdx };
}

function categoryForSpecialEmojiIndex(i, ranges) {
  const { robotIdx, waveIdx, flexIdx } = ranges;
  if (waveIdx >= 0 && flexIdx >= waveIdx && i >= waveIdx && i <= flexIdx) {
    return "HANDS";
  }
  if (flexIdx >= 0 && i > flexIdx) {
    return "ANIMALS AND NATURE";
  }
  if (robotIdx >= 0 && i <= robotIdx) {
    return "SMILEYS";
  }
  return "SMILEYS";
}

function getSpecialCharTargetIndex() {
  const idx = selection?.selectedIndex;
  if (!Number.isInteger(idx) || idx < 0 || idx > 255) return null;
  return idx;
}

function isSpecialSafeTarget(idx) {
  return SPECIAL_SAFE_SET.has(idx);
}

function syncSpecialSafeModeUi() {
  specialSafeOnBtn?.classList.toggle("is-active", !!specialSafeMode);
  specialSafeOffBtn?.classList.toggle("is-active", !specialSafeMode);
}

async function getSpecialEmojiPreviewUrl(file) {
  if (!file) return "";
  const cacheKey = `${currentThemeId()}|${overlayStrokeStyle}|${file}`;
  const cached = specialEmojiPreviewUrlCache.get(cacheKey);
  if (cached) return cached;
  const strokeStyle = overlayStrokeStyle;
  const palette = [0, 1, 2, 3].map(pxColorViewer);
  const data = await getSpecialEmojiGlyphByFile(file);
  const rendered = renderEmojiGlyph(data.glyph, data.width, data.height, strokeStyle);
  const url = drawGlyphPreviewStrip([rendered], data.width, data.height, 0, value => palette[value]);
  specialEmojiPreviewUrlCache.set(cacheKey, url);
  return url;
}

function syncSpecialEmojiMenuActive() {
  for (const button of specialEmojiOptionButtons) {
    button.classList.toggle("is-active", button.dataset.file === selectedSpecialEmojiFile);
  }
}

function invalidateSpecialEmojiMenuPreviews() {
  ++specialEmojiPreviewGeneration;
  specialEmojiAtlasPending = null;
  // Keep the previous sheet visible until its replacement is decoded.
  if (specialEmojiPicker?.classList.contains("open")) {
    refreshSpecialEmojiMenuPreviews().catch(reportSpecialEmojiLoadError);
  }
}

function reportSpecialEmojiLoadError(error) {
  console.warn("Emoji previews unavailable", error);
  setLoadStatus("Could not load emoji. Try opening the picker again.", { error: true });
}

async function refreshSpecialEmojiMenuPreviews() {
  if (!specialEmojiMenu) return true;
  const generation = specialEmojiPreviewGeneration;
  if (!specialEmojiAtlasPending) {
    const palette = [0, 1, 2, 3].map(pxColorViewer);
    const strokeStyle = overlayStrokeStyle;
    specialEmojiAtlasPending = specialEmojiCatalog.load()
      .then(glyphs => renderEmojiAtlas(specialEmojiManifest.map(entry => entry.file), glyphs, {
        palette, strokeStyle, isCurrent: () => generation === specialEmojiPreviewGeneration,
      }))
      .catch(error => {
        if (generation !== specialEmojiPreviewGeneration) return null;
        specialEmojiAtlasPending = null;
        throw error;
      });
  }
  const atlas = await specialEmojiAtlasPending;
  if (!atlas || generation !== specialEmojiPreviewGeneration) return false;
  specialEmojiMenu.style.setProperty("--emoji-atlas", `url("${atlas.url}")`);
  specialEmojiMenu.style.setProperty("--emoji-atlas-size", `${atlas.width * 2}px ${atlas.height * 2}px`);
  return true;
}

async function openSpecialEmojiMenu({ focus = false } = {}) {
  const request = ++specialEmojiMenuOpenRequest;
  specialEmojiBtn?.setAttribute("aria-busy", "true");
  try {
    await buildSpecialEmojiMenu();
    do {
      if (request !== specialEmojiMenuOpenRequest) return;
    } while (specialEmojiManifest.length && !await refreshSpecialEmojiMenuPreviews());
    if (request !== specialEmojiMenuOpenRequest) return;
    specialEmojiPicker?.classList.add("open");
    specialEmojiBtn?.setAttribute("aria-expanded", "true");
    if (focus) {
      const current = specialEmojiOptionButtons.find(button => button.dataset.file === selectedSpecialEmojiFile);
      (current || specialEmojiOptionButtons[0])?.focus();
    }
  } catch (error) {
    if (request === specialEmojiMenuOpenRequest) reportSpecialEmojiLoadError(error);
  } finally {
    if (request === specialEmojiMenuOpenRequest) specialEmojiBtn?.removeAttribute("aria-busy");
  }
}

function getSpecialEmojiOptionButtons() {
  if (!specialEmojiMenu) return [];
  return specialEmojiOptionButtons;
}

function specialEmojiGridColumns() {
  if (!specialEmojiMenu) return 1;
  const style = window.getComputedStyle(specialEmojiMenu);
  const cols = String(style.gridTemplateColumns || "")
    .split(" ")
    .map((s) => s.trim())
    .filter(Boolean).length;
  return Math.max(1, cols || 1);
}

function closeSpecialEmojiMenu() {
  ++specialEmojiMenuOpenRequest;
  specialEmojiBtn?.removeAttribute("aria-busy");
  specialEmojiPicker?.classList.remove("open");
  specialEmojiBtn?.setAttribute("aria-expanded", "false");
}

async function chooseSpecialEmojiFile(file, { apply = true } = {}) {
  if (!file) return;
  selectedSpecialEmojiFile = file;
  await syncSpecialEmojiButton();
  if (apply) await applySpecialCharSelection({ silentIncomplete: true });
}

async function cycleSpecialEmojiSelection(dir) {
  if (!specialEmojiManifest.length) return;
  const list = specialEmojiManifest;
  let idx = list.findIndex((e) => e.file === selectedSpecialEmojiFile);
  if (idx < 0) idx = dir > 0 ? -1 : 0;
  idx = (idx + (dir > 0 ? 1 : -1) + list.length) % list.length;
  const file = list[idx]?.file;
  if (!file) return;
  await chooseSpecialEmojiFile(file, { apply: true });
}

async function syncSpecialEmojiButton() {
  if (!specialEmojiLabel || !specialEmojiThumb) return;
  const reqId = ++specialEmojiButtonSyncReqId;
  if (!selectedSpecialEmojiFile) {
    specialEmojiLabel.textContent = "(choose emoji)";
    specialEmojiThumb.removeAttribute("src");
    specialEmojiThumb.style.display = "none";
    syncSpecialEmojiMenuActive();
    return;
  }
  const meta = specialEmojiManifest.find((entry) => entry.file === selectedSpecialEmojiFile);
  specialEmojiLabel.textContent = meta?.name || selectedSpecialEmojiFile;
  const fileAtRequest = selectedSpecialEmojiFile;

  try {
    const url = await getSpecialEmojiPreviewUrl(fileAtRequest);
    if (reqId !== specialEmojiButtonSyncReqId || fileAtRequest !== selectedSpecialEmojiFile) return;
    if (!url) throw new Error("preview unavailable");
    specialEmojiThumb.src = url;
    specialEmojiThumb.style.display = "block";
  } catch {
    if (reqId !== specialEmojiButtonSyncReqId || fileAtRequest !== selectedSpecialEmojiFile) return;
    specialEmojiThumb.removeAttribute("src");
    specialEmojiThumb.style.display = "none";
  }
  syncSpecialEmojiMenuActive();
}

async function loadSpecialEmojiManifest() {
  try {
    specialEmojiPreviewUrlCache.clear();
    specialEmojiMenuBuilt = false;
    const res = await fetch(SPECIAL_EMOJI_MANIFEST_PATH);
    if (!res.ok) throw new Error(`${SPECIAL_EMOJI_MANIFEST_PATH} HTTP ${res.status}`);
    const list = await res.json();
    if (!Array.isArray(list)) throw new Error(`${SPECIAL_EMOJI_MANIFEST_PATH} did not return an array`);
    specialEmojiManifest = Array.isArray(list) ? [...list] : [];
    try {
      const orderRes = await fetch(SPECIAL_EMOJI_ORDER_PATH);
      if (orderRes.ok) {
        const orderDoc = await orderRes.json();
        const orderObj = orderDoc?.orderByFirstCodepoint && typeof orderDoc.orderByFirstCodepoint === "object"
          ? orderDoc.orderByFirstCodepoint
          : (orderDoc && typeof orderDoc === "object" ? orderDoc : null);
        const nameObj = orderDoc?.nameByFirstCodepoint && typeof orderDoc.nameByFirstCodepoint === "object"
          ? orderDoc.nameByFirstCodepoint
          : null;
        specialEmojiOrderByFirstCodepoint = orderObj;
        specialEmojiNameByFirstCodepoint = nameObj;
      }
    } catch {
      specialEmojiOrderByFirstCodepoint = null;
      specialEmojiNameByFirstCodepoint = null;
    }
    try {
      const symbolsRes = await fetch(SPECIAL_EMOJI_SYMBOLS_PATH);
      if (symbolsRes.ok) {
        const symbolsDoc = await symbolsRes.json();
        const list = Array.isArray(symbolsDoc?.codepoints) ? symbolsDoc.codepoints : [];
        specialEmojiSymbolCodepoints = new Set(
          list.map((v) => String(v || "").toLowerCase()).filter(Boolean),
        );
      } else {
        specialEmojiSymbolCodepoints = null;
      }
    } catch {
      specialEmojiSymbolCodepoints = null;
    }
    const cpFromEntry = (entry) => {
      const rawId = String(entry?.id || "");
      const rawFile = String(entry?.file || "");
      const src = rawId || rawFile;
      const m = src.match(/u([0-9a-f]{4,6})/i);
      return m ? parseInt(m[1], 16) : Number.POSITIVE_INFINITY;
    };
    const rankFromEntry = (entry) => {
      if (!specialEmojiOrderByFirstCodepoint) return Number.POSITIVE_INFINITY;
      const cp = cpFromEntry(entry);
      if (!Number.isFinite(cp)) return Number.POSITIVE_INFINITY;
      const key = cp.toString(16).toLowerCase();
      const rankRaw = specialEmojiOrderByFirstCodepoint[key];
      const rank = Number(rankRaw);
      return Number.isFinite(rank) ? rank : Number.POSITIVE_INFINITY;
    };
    const normalizeName = (entry) => {
      const rawName = String(entry?.name || "").trim();
      const placeholder = rawName === "" || /^emoji[ _]\d+$/i.test(rawName);
      if (!placeholder || !specialEmojiNameByFirstCodepoint) return rawName;
      const cp = cpFromEntry(entry);
      if (!Number.isFinite(cp)) return rawName;
      const key = cp.toString(16).toLowerCase();
      const canonical = String(specialEmojiNameByFirstCodepoint[key] || "").trim();
      return canonical || rawName;
    };
    specialEmojiManifest = specialEmojiManifest.map((entry) => ({
      ...entry,
      name: titleCaseEmojiName(normalizeName(entry)),
    }));
    specialEmojiManifest.sort((a, b) => {
      const ra = rankFromEntry(a);
      const rb = rankFromEntry(b);
      if (ra !== rb) return ra - rb;
      const ca = cpFromEntry(a);
      const cb = cpFromEntry(b);
      if (ca !== cb) return ca - cb;
      return String(a?.name || "").localeCompare(String(b?.name || ""), undefined, { sensitivity: "base" });
    });
  } catch (err) {
    console.warn("Failed to load emoji manifest", err);
    specialEmojiManifest = [];
    specialEmojiMenuBuilt = false;
  }
}

async function getSpecialEmojiGlyphByFile(file) {
  const glyphs = await specialEmojiCatalog.load();
  const data = glyphs.get(file);
  if (!data) throw new Error(`Emoji missing from catalog: ${file}`);
  return data;
}

function renderSpecialEmojiGlyph(sourceGlyph, w, h) {
  return renderEmojiGlyph(sourceGlyph, w, h, overlayStrokeStyle);
}

async function refreshSpecialCharEmojiAssignments({ rerender = true } = {}) {
  if (!baseFont || specialCharEmojiAssignments.size === 0) return;
  let changed = false;
  for (const [targetIdx, file] of specialCharEmojiAssignments.entries()) {
    if (!Number.isInteger(targetIdx) || targetIdx < 0 || targetIdx > 255 || !file) continue;
    try {
      const data = await getSpecialEmojiGlyphByFile(file);
      if (data.width !== baseFont.width || data.height !== baseFont.height) continue;
      setGlyphOverride(targetIdx, renderSpecialEmojiGlyph(data.glyph, data.width, data.height));
      changed = true;
    } catch (err) {
      console.warn("Failed to refresh special emoji assignment", targetIdx, file, err);
    }
  }
  if (changed && rerender) {
    rebuildResultFont();
    rerenderAll();
  }
}

async function buildSpecialEmojiMenu() {
  if (!specialEmojiMenu) return;
  if (specialEmojiMenuBuilt) {
    syncSpecialEmojiMenuActive();
    return;
  }
  specialEmojiMenu.innerHTML = "";
  specialEmojiOptionButtons = [];

  if (!specialEmojiManifest.length) {
    const empty = document.createElement("div");
    empty.className = "fontpicker-group";
    empty.textContent = "No emoji loaded";
    specialEmojiMenu.appendChild(empty);
    return;
  }

  const regularEntries = [];
  const symbolEntries = [];
  for (const entry of specialEmojiManifest) {
    const cpHex = firstCodepointHexFromEmojiEntry(entry);
    if (cpHex && specialEmojiSymbolCodepoints?.has(cpHex)) symbolEntries.push(entry);
    else regularEntries.push(entry);
  }

  const fragment = document.createDocumentFragment();

  const appendGroupHeader = (text) => {
    const group = document.createElement("div");
    group.className = "fontpicker-group";
    group.textContent = text;
    fragment.appendChild(group);
  };

  const atlasIndices = new Map(specialEmojiManifest.map((entry, index) => [entry.file, index]));
  const appendEntry = (entry) => {
    const file = entry?.file;
    if (!file) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "special-emoji-option";
    btn.setAttribute("data-file", file);
    btn.title = entry?.name || file;
    btn.setAttribute("aria-label", btn.title);
    specialEmojiOptionButtons.push(btn);

    const img = document.createElement("span");
    img.className = "special-emoji-option-thumb";
    img.setAttribute("aria-hidden", "true");
    img.setAttribute("data-file", file);
    const index = atlasIndices.get(file);
    img.style.backgroundPosition = `${-(index % EMOJI_ATLAS_COLUMNS) * 24}px ${-Math.floor(index / EMOJI_ATLAS_COLUMNS) * 36}px`;
    btn.appendChild(img);

    fragment.appendChild(btn);
  };

  if (regularEntries.length) {
    const ranges = getSpecialEmojiCategoryRanges(regularEntries);
    let lastCategory = "";
    for (let i = 0; i < regularEntries.length; i++) {
      const entry = regularEntries[i];
      const category = categoryForSpecialEmojiIndex(i, ranges);
      if (category !== lastCategory) {
        appendGroupHeader(category);
        lastCategory = category;
      }
      appendEntry(entry);
    }
  }

  if (symbolEntries.length) {
    appendGroupHeader("SYMBOLS");
    for (const entry of symbolEntries) {
      appendEntry(entry);
    }
  }

  specialEmojiMenu.appendChild(fragment);
  syncSpecialEmojiMenuActive();
  specialEmojiMenuBuilt = true;
}

async function applySpecialCharSelection({ silentIncomplete = false } = {}) {
  const targetIdx = getSpecialCharTargetIndex();
  if (!baseFont) {
    if (!silentIncomplete) setLoadStatus("Load a base font first.", { error: true });
    return;
  }
  if (targetIdx == null || !selectedSpecialEmojiFile) {
    if (!silentIncomplete) setLoadStatus("Select a glyph in preview + emoji first.");
    return;
  }
  if (specialSafeMode && !isSpecialSafeTarget(targetIdx)) {
    const ch = String.fromCharCode(targetIdx);
    const cp = `U+${targetIdx.toString(16).toUpperCase().padStart(4, "0")}`;
    setLoadStatus(`Safe mode is ON. ${ch} (${cp}) is not in the safe set (! " # % & ' , ; = ?).`, { error: true });
    return;
  }

  try {
    const data = await getSpecialEmojiGlyphByFile(selectedSpecialEmojiFile);
    if (data.width !== baseFont.width || data.height !== baseFont.height) {
      setLoadStatus(
        `Emoji size ${data.width}x${data.height} does not match base font ${baseFont.width}x${baseFont.height}.`,
        { error: true },
      );
      return;
    }
    const renderedGlyph = renderSpecialEmojiGlyph(data.glyph, data.width, data.height);
    setGlyphOverride(targetIdx, renderedGlyph);
    specialCharEmojiAssignments.set(targetIdx, selectedSpecialEmojiFile);
    selection.selectedSet = new Set([targetIdx]);
    selection.selectionAnchor = targetIdx;
    selection.selectedIndex = targetIdx;
    holdOriginalPreview = false;
    holdOriginalPreviewBtn?.classList.remove("is-holding");
    rebuildResultFont();
    rerenderAll();
    const targetChar = String.fromCharCode(targetIdx);
    const sourceMeta = specialEmojiManifest.find((entry) => entry.file === selectedSpecialEmojiFile);
    setLoadStatus(`Applied special character: ${targetChar} from ${sourceMeta?.name || selectedSpecialEmojiFile}`);
  } catch (err) {
    console.error("Special character apply failed", err);
    setLoadStatus("Failed to apply special character.", { error: true });
  }
}

async function initSpecialCharUI() {
  if (!specialEmojiBtn || !specialEmojiMenu) return;

  await loadSpecialEmojiManifest();
  await syncSpecialEmojiButton();
  syncSpecialSafeModeUi();

  specialEmojiBtn.addEventListener("click", () => {
    if (specialEmojiPicker.classList.contains("open") || specialEmojiBtn.hasAttribute("aria-busy")) {
      closeSpecialEmojiMenu();
    } else {
      openSpecialEmojiMenu();
    }
  });

  specialEmojiBtn.addEventListener("keydown", async (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (specialEmojiPicker?.classList.contains("open")) {
        const first = getSpecialEmojiOptionButtons()[0];
        first?.focus();
      } else {
        await cycleSpecialEmojiSelection(1);
      }
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (specialEmojiPicker?.classList.contains("open")) {
        const options = getSpecialEmojiOptionButtons();
        const last = options[options.length - 1];
        last?.focus();
      } else {
        await cycleSpecialEmojiSelection(-1);
      }
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (specialEmojiPicker.classList.contains("open") || specialEmojiBtn.hasAttribute("aria-busy")) {
        closeSpecialEmojiMenu();
      } else {
        await openSpecialEmojiMenu({ focus: true });
      }
      return;
    }
    if (e.key === "Escape") {
      closeSpecialEmojiMenu();
    }
  });

  if (!specialEmojiMenuEventsBound) {
    specialEmojiMenu.addEventListener("click", async (e) => {
      const btn = e.target?.closest?.(".special-emoji-option");
      if (!btn || !specialEmojiMenu.contains(btn)) return;
      const file = btn.getAttribute("data-file") || "";
      if (!file) return;
      closeSpecialEmojiMenu();
      await chooseSpecialEmojiFile(file, { apply: true });
    });
    specialEmojiMenu.addEventListener("keydown", async (e) => {
      const btn = e.target?.closest?.(".special-emoji-option");
      if (!btn || !specialEmojiMenu.contains(btn)) return;
      const options = getSpecialEmojiOptionButtons();
      if (!options.length) return;
      const cur = options.indexOf(btn);
      const cols = specialEmojiGridColumns();
      let next = cur;

      if (e.key === "Escape") {
        e.preventDefault();
        closeSpecialEmojiMenu();
        specialEmojiBtn?.focus();
        return;
      }
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const file = btn.getAttribute("data-file") || "";
        if (!file) return;
        closeSpecialEmojiMenu();
        await chooseSpecialEmojiFile(file, { apply: true });
        return;
      }
      if (e.key === "ArrowRight") next = Math.min(options.length - 1, cur + 1);
      else if (e.key === "ArrowLeft") next = Math.max(0, cur - 1);
      else if (e.key === "ArrowDown") next = Math.min(options.length - 1, cur + cols);
      else if (e.key === "ArrowUp") next = Math.max(0, cur - cols);
      else return;

      e.preventDefault();
      options[next]?.focus();
    });
    specialEmojiMenuEventsBound = true;
  }

  document.addEventListener("mousedown", (event) => {
    if (!specialEmojiPicker?.contains(event.target)) {
      closeSpecialEmojiMenu();
    }
  });

  clearSpecialCharBtn?.addEventListener("click", () => {
    const targetIdx = getSpecialCharTargetIndex();
    if (targetIdx == null) return;
    clearGlyphOverride(targetIdx);
    specialCharEmojiAssignments.delete(targetIdx);
    rebuildResultFont();
    rerenderAll();
    const targetChar = String.fromCharCode(targetIdx);
    setLoadStatus(`Cleared special character: ${targetChar}`);
  });

  specialSafeOnBtn?.addEventListener("click", () => {
    if (specialSafeMode) return;
    specialSafeMode = true;
    localStorage.setItem(SPECIAL_SAFE_MODE_KEY, "on");
    syncSpecialSafeModeUi();
    setLoadStatus("Safe mode: ON (only safe characters: ! \" # % & ' , ; = ?)");
  });
  specialSafeOffBtn?.addEventListener("click", () => {
    if (!specialSafeMode) return;
    specialSafeMode = false;
    localStorage.setItem(SPECIAL_SAFE_MODE_KEY, "off");
    syncSpecialSafeModeUi();
    setLoadStatus("Safe mode: OFF (any character can be replaced)");
  });
}

function colorToGlyphValue(r, g, b, a) {
  if (a < 16) return 1;

  const drg = Math.abs(r - g);
  const dgb = Math.abs(g - b);
  const drb = Math.abs(r - b);
  const maxDiff = Math.max(drg, dgb, drb);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;

  if (maxDiff <= 18 && lum >= 92 && lum <= 176) return 1;
  if (lum >= 210) return 2;
  return 3;
}

function colorToGlyphValueSplash(r, g, b, a) {
  if (a < 16) return 1;
  if (r <= 24 && g >= 232 && b <= 24) return 1; // Betaflight transparent green (#00FF00)
  return colorToGlyphValue(r, g, b, a);
}

async function decodePngGlyphStrip(url, glyphCount, {
  glyphWidth = 12,
  glyphHeight = 18,
  gap = 0,
} = {}) {
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  await img.decode();

  const expectedW = glyphCount * glyphWidth + Math.max(0, glyphCount - 1) * gap;
  if (img.width < expectedW || img.height < glyphHeight) {
    throw new Error(`PNG too small: ${url} (${img.width}x${img.height}, expected at least ${expectedW}x${glyphHeight})`);
  }

  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);

  const glyphs = [];
  for (let gi = 0; gi < glyphCount; gi++) {
    const sx = gi * (glyphWidth + gap);
    const data = ctx.getImageData(sx, 0, glyphWidth, glyphHeight).data;
    const out = new Uint8Array(glyphWidth * glyphHeight);
    for (let i = 0, p = 0; i < out.length; i++, p += 4) {
      out[i] = colorToGlyphValue(data[p], data[p + 1], data[p + 2], data[p + 3]);
    }
    glyphs.push(out);
  }
  return glyphs;
}

async function decodeBootSplashPng(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();

    if (img.width !== BOOT_SPLASH_PNG_WIDTH || img.height !== BOOT_SPLASH_PNG_HEIGHT) {
      throw new Error(`Expected ${BOOT_SPLASH_PNG_WIDTH}x${BOOT_SPLASH_PNG_HEIGHT}; got ${img.width}x${img.height}`);
    }

    const glyphWidth = BOOT_SPLASH_PNG_WIDTH / BOOT_SPLASH_COLS;
    const glyphHeight = BOOT_SPLASH_PNG_HEIGHT / BOOT_SPLASH_ROWS;
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

    const glyphs = new Array(BOOT_SPLASH_GLYPH_COUNT);
    for (let tile = 0; tile < BOOT_SPLASH_GLYPH_COUNT; tile++) {
      const col = tile % BOOT_SPLASH_COLS;
      const row = Math.floor(tile / BOOT_SPLASH_COLS);
      const sx = col * glyphWidth;
      const sy = row * glyphHeight;
      const out = new Uint8Array(glyphWidth * glyphHeight);
      for (let y = 0; y < glyphHeight; y++) {
        for (let x = 0; x < glyphWidth; x++) {
          const p = (((sy + y) * canvas.width) + (sx + x)) * 4;
          out[y * glyphWidth + x] = colorToGlyphValueSplash(
            pixels[p],
            pixels[p + 1],
            pixels[p + 2],
            pixels[p + 3],
          );
        }
      }
      glyphs[tile] = out;
    }

    return glyphs;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function applyBootSplashFile(file) {
  if (!baseFont) {
    setLoadStatus("Load a base font first.", { error: true });
    return;
  }
  if (!isPngFile(file) && !isBmpFile(file)) {
    setLoadStatus("Please choose a .png or .bmp file for boot logo import.", { error: true });
    return;
  }
  if ((baseFont.width || 12) !== 12 || (baseFont.height || 18) !== 18) {
    setLoadStatus("Boot logo import requires a 12x18 font cell size.", { error: true });
    return;
  }

  let splashGlyphs;
  try {
    splashGlyphs = await decodeBootSplashPng(file);
  } catch (err) {
    console.error("Boot logo PNG import failed for", file.name, err);
    setLoadStatus(`Failed boot logo import: ${file.name}`, { error: true, subtext: err?.message || "" });
    return;
  }

  for (let tile = 0; tile < BOOT_SPLASH_GLYPH_COUNT; tile++) {
    setGlyphOverride(BOOT_SPLASH_START_INDEX + tile, splashGlyphs[tile]);
  }
  holdOriginalPreview = false;
  holdOriginalPreviewBtn?.classList.remove("is-holding");
  rebuildResultFont();
  rerenderAll();
  setLoadStatus(`Loaded boot logo image: ${file.name}`, { subtext: `${BOOT_SPLASH_GLYPH_COUNT} glyphs` });
}

function syncBootLogoExportFormatUI() {
  bootLogoFmtBfBtn?.classList.toggle("is-active", bootLogoExportFormat === BOOT_LOGO_EXPORT_BF);
  bootLogoFmtNativeBtn?.classList.toggle("is-active", bootLogoExportFormat === BOOT_LOGO_EXPORT_NATIVE);
}

function setBootLogoExportFormat(next) {
  const mode = next === BOOT_LOGO_EXPORT_NATIVE ? BOOT_LOGO_EXPORT_NATIVE : BOOT_LOGO_EXPORT_BF;
  if (bootLogoExportFormat === mode) return;
  bootLogoExportFormat = mode;
  localStorage.setItem(BOOT_LOGO_EXPORT_FORMAT_KEY, bootLogoExportFormat);
  syncBootLogoExportFormatUI();
  setLoadStatus(`Boot logo export format: ${mode === BOOT_LOGO_EXPORT_BF ? "Betaflight BMP" : "OSDFL PNG"}`);
}

function bootLogoPixelRgb(value, format) {
  if (format === BOOT_LOGO_EXPORT_BF) {
    if (value === 1) return [0, 255, 0]; // transparent sentinel for Betaflight
  } else {
    if (value === 1) return [128, 128, 128]; // transparent sentinel for OSDFL native PNG
  }
  if (value === 2) return [255, 255, 255];
  return [0, 0, 0];
}

function renderBootLogoCanvas(font, { format = BOOT_LOGO_EXPORT_BF } = {}) {
  const glyphW = Math.max(1, font?.width || 12);
  const glyphH = Math.max(1, font?.height || 18);
  const canvas = document.createElement("canvas");
  canvas.width = BOOT_SPLASH_COLS * glyphW;
  canvas.height = BOOT_SPLASH_ROWS * glyphH;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let tile = 0; tile < BOOT_SPLASH_GLYPH_COUNT; tile++) {
    const glyph = font?.glyphs?.[BOOT_SPLASH_START_INDEX + tile];
    if (!glyph) continue;
    const tc = tile % BOOT_SPLASH_COLS;
    const tr = Math.floor(tile / BOOT_SPLASH_COLS);
    const gx0 = tc * glyphW;
    const gy0 = tr * glyphH;

    for (let y = 0; y < glyphH; y++) {
      for (let x = 0; x < glyphW; x++) {
        const v = glyph[y * glyphW + x];
        const [r, g, b] = bootLogoPixelRgb(v, format);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.fillRect(gx0 + x, gy0 + y, 1, 1);
      }
    }
  }
  return canvas;
}

function canvasToBmpBlob(canvas) {
  const w = canvas.width | 0;
  const h = canvas.height | 0;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const rowStride = w * 3;
  const rowPadded = (rowStride + 3) & ~3;
  const pixelBytes = rowPadded * h;
  const fileSize = 54 + pixelBytes;
  const buf = new ArrayBuffer(fileSize);
  const dv = new DataView(buf);
  const out = new Uint8Array(buf);

  dv.setUint8(0, 0x42); // B
  dv.setUint8(1, 0x4D); // M
  dv.setUint32(2, fileSize, true);
  dv.setUint32(10, 54, true);
  dv.setUint32(14, 40, true); // DIB header size
  dv.setInt32(18, w, true);
  dv.setInt32(22, h, true); // bottom-up
  dv.setUint16(26, 1, true);
  dv.setUint16(28, 24, true); // 24-bit
  dv.setUint32(34, pixelBytes, true);

  let dst = 54;
  for (let y = h - 1; y >= 0; y--) {
    const rowBase = y * w * 4;
    for (let x = 0; x < w; x++) {
      const p = rowBase + x * 4;
      out[dst++] = rgba[p + 2]; // B
      out[dst++] = rgba[p + 1]; // G
      out[dst++] = rgba[p + 0]; // R
    }
    while ((dst - 54) % rowPadded !== 0) out[dst++] = 0;
  }
  return new Blob([buf], { type: "image/bmp" });
}

function exportBootLogo() {
  const font = resultFont || baseFont;
  if (!font) {
    setLoadStatus("Load a base font first.", { error: true });
    return;
  }
  if ((font.width || 12) !== 12 || (font.height || 18) !== 18) {
    setLoadStatus("Boot logo export requires a 12x18 font cell size.", { error: true });
    return;
  }

  const fmt = bootLogoExportFormat;
  const canvas = renderBootLogoCanvas(font, { format: fmt });
  if (fmt === BOOT_LOGO_EXPORT_BF) {
    const blob = canvasToBmpBlob(canvas);
    downloadBlob(blob, `${safeBaseName()}_boot_logo.bmp`);
    setLoadStatus("Exported boot logo (Betaflight BMP).", { subtext: "288x72, green transparency" });
    return;
  }
  canvas.toBlob((blob) => {
    if (!blob) return;
    downloadBlob(blob, `${safeBaseName()}_boot_logo.png`);
    setLoadStatus("Exported boot logo (OSDFL PNG).", { subtext: "288x72, gray transparency" });
  }, "image/png");
}

async function getSwapSourceFontForTarget(sourceId, targetId) {
  const target = swapTargetsById.get(targetId);
  if (!target) throw new Error(`Unknown swap target: ${targetId}`);
  const source = swapSourceRegistry.get(sourceId);
  if (!source) throw new Error(`Unknown swap source: ${sourceId}`);

  if (source.kind === "bf_mcm") {
    return getSwapSourceFont(sourceId);
  }

  if (source.kind === "custom_png") {
    const customTarget = source.targets?.[targetId];
    if (!customTarget?.png) {
      throw new Error(`Custom source '${source.label}' has no PNG for target '${targetId}'`);
    }

    const cacheKey = `${sourceId}::${targetId}`;
    if (swapSourceCache.has(cacheKey)) return swapSourceCache.get(cacheKey);

    const glyphsFromPng = await decodePngGlyphStrip(
      customTarget.png,
      target.indices.length,
      {
        glyphWidth: customTarget.glyphWidth ?? source.glyphWidth ?? 12,
        glyphHeight: customTarget.glyphHeight ?? source.glyphHeight ?? 18,
        gap: customTarget.gap ?? source.gap ?? 0,
      },
    );

    const glyphs = new Array(256);
    for (let i = 0; i < target.indices.length; i++) {
      glyphs[target.indices[i]] = glyphsFromPng[i];
    }
    const font = {
      width: source.glyphWidth ?? 12,
      height: source.glyphHeight ?? 18,
      format: "custom_png",
      glyphs,
    };
    swapSourceCache.set(cacheKey, font);
    return font;
  }

  throw new Error(`Unsupported swap source kind: ${source.kind}`);
}

function initSwapUI() {
  syncOverlayCaseUI();
  caseUpperBtn?.addEventListener("click", () => setOverlayLetterCase("upper"));
  caseLowerBtn?.addEventListener("click", () => setOverlayLetterCase("lower"));
  syncOverlayStrokeStyleUI();
  strokeStyle4Btn?.addEventListener("click", () => setOverlayStrokeStyle("4"));
  strokeStyle8Btn?.addEventListener("click", () => setOverlayStrokeStyle("8"));

  if (swapTargetSelect) {
    swapTargetSelect.innerHTML = `<option value="">(load font first)</option>`;
  }

  swapTargetPickerApi = buildFontPicker({
    selectEl: swapTargetSelect,
    getLabel: (opt) => opt.textContent,
    getValue: (opt) => opt.value,
    getPreviewUrl: (value) => getSwapTargetPreviewUrl(value),
    lazyMenuPreviews: true,
  });

  swapSourcePickerApi = buildFontPicker({
    selectEl: swapSourceSelect,
    getLabel: (opt) => opt.textContent,
    getValue: (opt) => opt.value,
    getPreviewUrl: (value) => getSwapSourcePreviewUrl(value),
    lazyMenuPreviews: true,
  });

  const selectTargetInGrid = (targetId) => {
    const target = swapTargetsById.get(targetId);
    if (!target || !Array.isArray(target.indices) || target.indices.length === 0) return;

    selection.selectedSet = new Set(target.indices);
    selection.selectionAnchor = target.indices[0];
    selection.selectedIndex = target.indices[0];
    rerenderAll();
  };

  let swapRequestId = 0;
  const applySwapSelection = async ({ silentIncomplete = false } = {}) => {
    const requestId = ++swapRequestId;
    const targetId = swapTargetSelect?.value;
    const sourceId = swapSourceSelect?.value;
    const sourceBase = baseFont;
    const isCurrent = () => requestId === swapRequestId && sourceBase === baseFont;

    if (!baseFont) {
      if (!silentIncomplete) setLoadStatus("Load a base font first.", { error: true });
      return;
    }

    if (!targetId || !sourceId) {
      if (!silentIncomplete) setLoadStatus("Select swap target + source first.");
      return;
    }

    try {
      // Ensure result view is active while applying swaps.
      holdOriginalPreview = false;
      holdOriginalPreviewBtn?.classList.remove("is-holding");

      const sourceMeta = swapSourceRegistry.get(sourceId);
      const sourceLabel = sourceMeta?.label || sourceId;
      const sourceFont = await getSwapSourceFontForTarget(sourceId, targetId);
      if (!isCurrent()) return;
      const out = applySwapTargetFromFont(targetId, sourceFont);
      if (!out.applied) {
        setLoadStatus("Swap did not apply.", { error: true });
        return;
      }
      if (out.focusIndex != null) {
        selection.selectedIndex = out.focusIndex;
        rerenderAll();
      }
      if (out.changed === 0) {
        setLoadStatus(`No visible change for ${targetId}; source matches current glyph(s).`);
      } else {
        setLoadStatus(`Applied swap: ${targetId} from ${sourceLabel} (${out.changed}/${out.total} changed)`);
      }
    } catch (err) {
      if (!isCurrent()) return;
      console.error("Swap apply failed", err);
      setLoadStatus(`Swap failed: ${sourceId}`, { error: true });
    }
  };

  swapTargetSelect?.addEventListener("change", () => {
    selectTargetInGrid(swapTargetSelect.value);
    syncSwapSourceSelect();
    applySwapSelection({ silentIncomplete: true });
  });

  swapSourceSelect?.addEventListener("change", () => {
    applySwapSelection({ silentIncomplete: true });
  });

  // Initialize visual target selection from the default dropdown value.
  if (swapTargetSelect?.value) {
    selectTargetInGrid(swapTargetSelect.value);
  }

  syncSwapTargetSelect();

  clearSwapTargetBtn?.addEventListener("click", () => {
    ++swapRequestId;
    holdOriginalPreview = false;
    holdOriginalPreviewBtn?.classList.remove("is-holding");

    const targetId = swapTargetSelect?.value;
    if (!targetId) return;
    clearSwapTarget(targetId);
    setLoadStatus(`Cleared swap: ${targetId}`);
  });

  clearAllSwapsBtn?.addEventListener("click", () => {
    ++swapRequestId;
    holdOriginalPreview = false;
    holdOriginalPreviewBtn?.classList.remove("is-holding");

    clearAllSwaps();
    setLoadStatus("Cleared all swaps.");
  });
}

function applyReplacedNudge(dx, dy) {
  nudge.replaced.x = clampInt(nudge.replaced.x + dx, -6, 6);
  nudge.replaced.y = clampInt(nudge.replaced.y + dy, -6, 6);
  rebuildResultFont();
  rerenderAll({ renderBootSplash: false });
}

function applySelectionNudge(dx, dy) {
  for (const idx of selection.selectedSet) {
    const cur = nudge.perGlyph.get(idx) || { x: 0, y: 0 };
    nudge.perGlyph.set(idx, {
      x: clampInt(cur.x + dx, -6, 6),
      y: clampInt(cur.y + dy, -6, 6),
    });
  }
  rebuildResultFont();
  rerenderAll({ renderBootSplash: false });
}

/* -----------------------------
   Glyph shifting (for per-glyph nudges)
------------------------------ */

function shiftGlyphPixels(glyph, w, h, dx, dy) {
  dx = dx | 0;
  dy = dy | 0;
  if (dx === 0 && dy === 0) return glyph;

  // IMPORTANT: always fill exposed pixels with transparent gray background (1)
  const fill = 1;
  const out = new Uint8Array(w * h);
  out.fill(fill);

  for (let y = 0; y < h; y++) {
    const ny = y + dy;
    if (ny < 0 || ny >= h) continue;

    for (let x = 0; x < w; x++) {
      const nx = x + dx;
      if (nx < 0 || nx >= w) continue;

      out[ny * w + nx] = glyph[y * w + x];
    }
  }

  return out;
}

/* -----------------------------
   Overlay rendering
------------------------------ */

// Overlay glyph JSON -> 12x18 cell
function renderOverlayToCell(overlayGlyph, targetIdx) {
  const cellW = 12, cellH = 18;
  const out = new Uint8Array(cellW * cellH);
  out.fill(1);

  const [w, h] = overlayGlyph.size;
  const [baseX, baseY] = overlayGlyph.offset;

  const globalX = nudge.replaced.x;
  const globalY = nudge.replaced.y;
  const xoff = baseX + globalX;
  const yoff = baseY + globalY;

  for (let y = 0; y < h; y++) {
    const row = overlayGlyph.rows[y] >>> 0;
    for (let x = 0; x < w; x++) {
      const bit = 1 << (w - 1 - x);
      if (row & bit) {
        const cx = xoff + x;
        const cy = yoff + y;
        if (cx >= 0 && cx < cellW && cy >= 0 && cy < cellH) {
          out[cy * cellW + cx] = 2;
        }
      }
    }
  }

  return overlayStrokeStyle === "8"
    ? applyStroke8(out, cellW, cellH)
    : applyStroke4(out, cellW, cellH);
}

function overlayGlyphHasInk(overlayGlyph) {
  if (!overlayGlyph || !Array.isArray(overlayGlyph.size) || !Array.isArray(overlayGlyph.rows)) {
    return false;
  }
  const w = overlayGlyph.size[0] | 0;
  const h = overlayGlyph.size[1] | 0;
  if (w <= 0 || h <= 0) return false;
  for (let y = 0; y < h; y++) {
    const row = (overlayGlyph.rows[y] >>> 0);
    if (row !== 0) return true;
  }
  return false;
}

/* -----------------------------
   Rebuild result font
------------------------------ */

function rebuildResultFont() {
  if (!baseFont) return;

  resultFont = cloneFont(baseFont);
  replacedOverlayIndices.clear();

  if (currentOverlay) {
    for (let i = 0; i < 256; i++) {
      if (!isReplaceable(i)) continue;

      const mappedCp = overlayLookupCodepointForTarget(i);
      const mappedKey = `U+${mappedCp.toString(16).padStart(4, "0").toUpperCase()}`;
      const fallbackKey = `U+${i.toString(16).padStart(4, "0").toUpperCase()}`;
      const og = currentOverlay.glyphs?.[mappedKey] || currentOverlay.glyphs?.[fallbackKey];
      if (!og) continue;
      // Keep base/default glyph when overlay slot is blank (common in arcade sets),
      // but allow U+0020 space to remain blank by design.
      if (i !== 0x20 && !overlayGlyphHasInk(og)) continue;

      resultFont.glyphs[i] = renderOverlayToCell(og, i);
      replacedOverlayIndices.add(i);
    }
  }

  // Apply explicit swap overrides (single glyphs / sets).
  for (const [idx, glyph] of swapOverrides.entries()) {
    if (idx < 0 || idx > 255) continue;
    resultFont.glyphs[idx] = new Uint8Array(glyph);
  }

  // Overlays already include their global offset. Painted overrides instead
  // carry a captured offset, so never apply that baked-in transform twice.
  const w = resultFont.width;
  const h = resultFont.height;
  for (let idx = 0; idx < 256; idx++) {
    const paintedOffset = swapOverrides.has(idx) ? editorOverrideOffsets.get(idx) : null;
    const offset = paintedOffset
      ? glyphNudgeOffset(idx)
      : (nudge.perGlyph.get(idx) || { x: 0, y: 0 });
    const dx = offset.x - (paintedOffset?.x || 0);
    const dy = offset.y - (paintedOffset?.y || 0);
    if (dx === 0 && dy === 0) continue;

    resultFont.glyphs[idx] = shiftGlyphPixels(resultFont.glyphs[idx], w, h, dx, dy);
  }
  recoveryContentDirty = true;
}

async function getBetaflightPreviewUrl(file) {
  if (!file) return "";
  const cacheKey = `${currentThemeId()}|${file}`;
  const cached = bfPreviewUrlCache.get(cacheKey);
  if (cached) return cached;

  const font = await defaultFontLibrary.preview(file);
  const url = drawFontPreviewStrip(font, "ABC123", pxColorViewer);
  bfPreviewUrlCache.set(cacheKey, url);
  return url;
}

function renderLoadStatusVisual() {
  if (!loadStatus) return;
  const text = loadStatusText;
  const subtext = loadStatusSubtext;
  const error = loadStatusError;
  loadStatus.classList.toggle("is-error", error);
  loadStatus.textContent = subtext ? `${text} (${subtext})` : text;
  loadStatus.title = loadStatus.textContent;
}

function setLoadStatus(text, { error = false, subtext = "" } = {}) {
  loadStatusText = String(text ?? "");
  loadStatusSubtext = String(subtext ?? "");
  loadStatusError = !!error;
  renderLoadStatusVisual();
}

async function getLibraryFontPreviewUrl(entry) {
  const stroke = overlayStrokeStyle;
  const letterCase = overlayLetterCase;
  if (!overlayPreviewCatalogCache.has(entry.libraryId)) {
    const pending = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(`fonts/previews/${entry.libraryId}.json`, { signal: controller.signal });
        if (!response.ok) throw new Error(`Preview catalog HTTP ${response.status}`);
        const catalog = await response.json();
        if (catalog.version !== 1 || !catalog.fonts) throw new Error("Invalid font preview catalog");
        return catalog.fonts;
      } finally {
        clearTimeout(timer);
      }
    })();
    overlayPreviewCatalogCache.set(entry.libraryId, pending);
    pending.catch(() => {
      if (overlayPreviewCatalogCache.get(entry.libraryId) === pending) overlayPreviewCatalogCache.delete(entry.libraryId);
    });
  }
  const catalog = await overlayPreviewCatalogCache.get(entry.libraryId);
  const preview = catalog[entry.file];
  if (!preview) return "";
  const text = letterCase === "lower" ? preview.lower : preview.upper;
  return drawOverlayPreviewStrip(preview, text, pxColorViewer, stroke);
}

function syncOverlayStrokeStyleUI() {
  strokeStyle4Btn?.classList.toggle("is-active", overlayStrokeStyle === "4");
  strokeStyle8Btn?.classList.toggle("is-active", overlayStrokeStyle === "8");
}

function syncOverlayCaseUI() {
  caseUpperBtn?.classList.toggle("is-active", overlayLetterCase === "upper");
  caseLowerBtn?.classList.toggle("is-active", overlayLetterCase === "lower");
}

function setOverlayLetterCase(nextCase) {
  const mode = nextCase === "lower" ? "lower" : "upper";
  if (overlayLetterCase === mode) return;
  overlayLetterCase = mode;
  localStorage.setItem(OVERLAY_CASE_KEY, overlayLetterCase);
  syncOverlayCaseUI();
  fontBrowserApi?.refresh();
  rebuildResultFont();
  rerenderAll();
  setLoadStatus(`Case: ${overlayLetterCase}`);
}

function setOverlayStrokeStyle(nextStyle) {
  const style = nextStyle === "8" ? "8" : "4";
  if (overlayStrokeStyle === style) return;
  overlayStrokeStyle = style;
  localStorage.setItem(OVERLAY_STROKE_STYLE_KEY, overlayStrokeStyle);
  syncOverlayStrokeStyleUI();
  clearDynamicPreviewCaches();
  invalidateSpecialEmojiMenuPreviews();
  fontBrowserApi?.refresh();
  syncSpecialEmojiButton();
  if (specialCharEmojiAssignments.size > 0) {
    Promise.resolve(refreshSpecialCharEmojiAssignments({ rerender: false }))
      .catch(() => {})
      .finally(() => {
        rebuildResultFont();
        rerenderAll();
      });
  } else {
    rebuildResultFont();
    rerenderAll();
  }
  setLoadStatus(`Stroke style: ${style === "8" ? "8-way" : "4-way"}`);
}

function overlayLookupCodepointForTarget(targetCp) {
  if (
    overlayLetterCase === "lower"
    && targetCp >= 0x41
    && targetCp <= 0x5a
  ) {
    return targetCp + 0x20;
  }
  return targetCp;
}


/* -----------------------------
   Rendering: grid + zoom
------------------------------ */


function formatAscii(index) {
  if (!isReplaceable(index)) return null;
  const ch = String.fromCharCode(index);
  const printable = (ch === " ")
    ? "SPACE"
        : `"${escapeHtml(ch)}"`;
  return printable;
}

function formatBetaflight(index) {
  const info = BF_GLYPH_LABELS.labelFor(index);

  // info = { kind, names, note } per your labelFor()
  const names = info.names?.length ? info.names.join(" / ") : "Unnamed";
  const note = info.note ? ` <span style="opacity:.7">(${escapeHtml(info.note)})</span>` : "";

  // For ASCII entries returned by labelFor(), info.note already contains SPACE / "A" etc.
  // For logo tiles, info.note contains the tile description.
  return `${escapeHtml(names)}${note}`;
}

function updateInfoPanel(index) {
  if (!glyphInfo) return;

  const hex = "0x" + index.toString(16).padStart(2, "0").toUpperCase();

  // Decide what to show under the index
  let labelTitle;
  let labelValue;

  const ascii = formatAscii(index); // returns null unless replaceable
  if (ascii) {
    labelTitle = "ASCII";
    labelValue = ascii;
  } else {
    labelTitle = "Betaflight";
    labelValue = formatBetaflight(index);
  }

  glyphInfo.innerHTML = `
    <div><b>Index:</b> ${hex} <span style="opacity:.7">(${index})</span></div>
    <div><b>${labelTitle}:</b> ${labelValue}</div>
  `;
}

function renderBootSplashPreview(font) {
  if (!bootSplashPreviewCanvas || !bootSplashPreviewCtx) return;

  const glyphWidth = Math.max(1, font?.width || 12);
  const glyphHeight = Math.max(1, font?.height || 18);
  const canvasWidth = BOOT_SPLASH_COLS * glyphWidth;
  const canvasHeight = BOOT_SPLASH_ROWS * glyphHeight;

  if (bootSplashPreviewCanvas.width !== canvasWidth) bootSplashPreviewCanvas.width = canvasWidth;
  if (bootSplashPreviewCanvas.height !== canvasHeight) bootSplashPreviewCanvas.height = canvasHeight;
  bootSplashPreviewCtx.clearRect(0, 0, canvasWidth, canvasHeight);

  if (!font?.glyphs) return;

  for (let tile = 0; tile < BOOT_SPLASH_GLYPH_COUNT; tile++) {
    const glyph = font.glyphs[BOOT_SPLASH_START_INDEX + tile];
    if (!glyph) continue;

    const col = tile % BOOT_SPLASH_COLS;
    const row = Math.floor(tile / BOOT_SPLASH_COLS);
    const ox = col * glyphWidth;
    const oy = row * glyphHeight;

    for (let y = 0; y < glyphHeight; y++) {
      for (let x = 0; x < glyphWidth; x++) {
        const v = glyph[y * glyphWidth + x];
        if (v === 1) continue;
        bootSplashPreviewCtx.fillStyle = pxColorViewer(v);
        bootSplashPreviewCtx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
  }
}

function renderHudBootMock(ctx, canvas, font, { videoFormat = "PAL", showBackground = true } = {}) {
  if (!ctx || !canvas) return;
  const frame = fitHudCanvas(canvas, ctx, font, hudZoomControl.value);
  if (!frame) return;

  const ensureHudBootBackground = () => {
    if (hudBootBgTried) return;
    hudBootBgTried = true;
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      hudBootBgImage = img;
      hudBootBgReady = true;
      scheduleRerender();
    };
    img.onerror = () => {
      hudBootBgImage = null;
      hudBootBgReady = false;
    };
    img.src = "fpv.jpg";
  };

  const drawHudBootBackdrop = (x, y, w, h) => {
    if (hudBootBgReady && hudBootBgImage) {
      const iw = hudBootBgImage.naturalWidth || hudBootBgImage.width;
      const ih = hudBootBgImage.naturalHeight || hudBootBgImage.height;
      if (iw > 0 && ih > 0) {
        const scale = Math.max(w / iw, h / ih);
        const dw = Math.round(iw * scale);
        const dh = Math.round(ih * scale);
        const dx = Math.floor(x + (w - dw) / 2);
        const dy = Math.floor(y + (h - dh) / 2);
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(hudBootBgImage, dx, dy, dw, dh);
        ctx.restore();
        ctx.fillStyle = HUD_BACKGROUND_SHADE;
        ctx.fillRect(x, y, w, h);
        return;
      }
    }
    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, cssVar("--bg-0", "#122235"));
    grad.addColorStop(0.62, cssVar("--bg-2", "#304d6a"));
    grad.addColorStop(0.621, cssVar("--bg-3", "#3a2a20"));
    grad.addColorStop(1, cssVar("--bg-1", "#1f1f1f"));
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
  };

  const drawBootGlyph = (glyphIndex, x, y, scale) => {
    const glyph = font?.glyphs?.[glyphIndex];
    if (!glyph) return;
    const w = font.width || 12;
    const h = font.height || 18;
    for (let gy = 0; gy < h; gy++) {
      for (let gx = 0; gx < w; gx++) {
        const v = glyph[gy * w + gx];
        if (v === 1) continue;
        const c = (v === 2) ? "#ffffff" : "#000000";
        ctx.fillStyle = c;
        ctx.fillRect(x + gx * scale, y + gy * scale, scale, scale);
      }
    }
  };

  const drawBootText = (text, col, row, scale, originX, originY, safeTopRows, rowToGrid) => {
    if (!text) return;
    const glyphW = (font?.width || 12) * scale;
    const glyphH = (font?.height || 18) * scale;
    const baseX = originX + col * glyphW;
    const mappedRow = rowToGrid(row);
    const baseY = originY + (safeTopRows + mappedRow) * glyphH;

    if (font?.glyphs) {
      for (let i = 0; i < text.length; i++) {
        const cp = text.charCodeAt(i) & 0xff;
        drawBootGlyph(cp, baseX + i * glyphW, baseY, scale);
      }
      return;
    }

    const fs = Math.max(10, Math.floor(glyphH * 0.5));
    ctx.save();
    ctx.font = `bold ${fs}px monospace`;
    ctx.textBaseline = "top";
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillText(text, baseX + 1, baseY + 1);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, baseX, baseY);
    ctx.restore();
  };

  if (showBackground) ensureHudBootBackground();

  const HUD_COLS = 30;
  const HUD_ROWS = 16;
  const safeRows = videoFormat === "NTSC" ? 13 : 16;
  const safeTopRows = videoFormat === "NTSC" ? 1 : 0;
  const rowToGrid = (row) => Math.max(0, Math.min(safeRows - 1, Math.round(row)));
  const glyphW = Math.max(1, font?.width || 12);
  const glyphH = Math.max(1, font?.height || 18);
  const scale = frame.rasterScale;
  const cellW = glyphW * scale;
  const cellH = glyphH * scale;
  const hudW = HUD_COLS * cellW;
  const hudH = HUD_ROWS * cellH;
  const ox = Math.floor((canvas.width - hudW) / 2);
  const oy = Math.floor((canvas.height - hudH) / 2);
  const safeY = oy + safeTopRows * cellH;
  const safeH = safeRows * cellH;

  ctx.fillStyle = cssVar("--osd-matte", "#1f232b");
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, safeY, hudW, safeH);
  ctx.clip();
  if (showBackground) {
    drawHudBootBackdrop(ox, safeY, hudW, safeH);
  } else {
    ctx.fillStyle = cssVar("--osd-1", "#808080");
    ctx.fillRect(ox, safeY, hudW, safeH);
  }
  ctx.restore();

  const splashGlyphW = Math.max(1, font?.width || 12);
  const splashGlyphH = Math.max(1, font?.height || 18);
  const splashScale = scale; // Use same HUD scale so splash obeys OSD cell rules.
  const splashStartCol = Math.floor((HUD_COLS - BOOT_SPLASH_COLS) / 2);
  const splashStartRow = videoFormat === "NTSC" ? 1 : 2;
  const sx0 = ox + splashStartCol * glyphW * splashScale;
  const sy0 = oy + (safeTopRows + splashStartRow) * glyphH * splashScale;

  if (font?.glyphs) {
    for (let tile = 0; tile < BOOT_SPLASH_GLYPH_COUNT; tile++) {
      const tc = tile % BOOT_SPLASH_COLS;
      const tr = Math.floor(tile / BOOT_SPLASH_COLS);
      const gx = sx0 + tc * splashGlyphW * splashScale;
      const gy = sy0 + tr * splashGlyphH * splashScale;
      drawBootGlyph(BOOT_SPLASH_START_INDEX + tile, gx, gy, splashScale);
    }
  }

  // Boot message region under logo, drawn with current OSD font.
  const bootTextScale = scale;
  const fwRowBase = splashStartRow + BOOT_SPLASH_ROWS + 4;
  const verCol = 19; // previous col (11) shifted right by 8
  const verRow = fwRowBase - 2; // move up 2 cells
  drawBootText("V4.5.0", verCol + 1, verRow - 1, bootTextScale, ox, oy, safeTopRows, rowToGrid);
  drawBootText("MENU:THR MID", verCol - 12, verRow + 2, bootTextScale, ox, oy, safeTopRows, rowToGrid);
  drawBootText("+ YAW LEFT", verCol - 8, verRow + 3, bootTextScale, ox, oy, safeTopRows, rowToGrid);
  drawBootText("+ PITCH UP", verCol - 8, verRow + 4, bootTextScale, ox, oy, safeTopRows, rowToGrid);
}

function rerenderAll({ renderBootSplash = true } = {}) {
  const hasBase = !!baseFont;
  const hasResult = !!resultFont;
  const displayFont = (hasBase && hasResult)
    ? (holdOriginalPreview ? baseFont : resultFont)
    : (resultFont || baseFont || null);

  if (viewMode === VIEW_MODE_HUD) {
    if (hudPreviewMode === HUD_PREVIEW_MODE_BOOT) {
      renderHudBootMock(resultHudCtx, resultHudCanvas, displayFont, {
        videoFormat: hudVideoFormat, showBackground: hudShowBackground,
      });
      hudRenderState = null;
    } else {
      hudRenderState = hudRenderer.renderHud(resultHudCtx, resultHudCanvas, displayFont, {
        showGuides: showGrids,
        showBackground: hudShowBackground,
        enabledElements: enabledHudElements,
        videoFormat: hudVideoFormat,
        layout: hudLayout,
        labels: hudLabels,
      });
    }
    hudZoomControl.sync(resultHudCanvas.dataset.scale, { max: Number(resultHudCanvas.dataset.maxScale) });
  } else {
    hudRenderState = null;
    if (displayFont) {
      workspaceRenderer.renderGrid(resultGridCtx, resultGridCanvas, displayFont, { showGrids, selectedSet: selection.selectedSet });
    } else if (resultGridCtx && resultGridCanvas) {
      workspaceRenderer.renderPlaceholderGrid(resultGridCtx, resultGridCanvas, 12, 18, { showGrids });
    }
    const layout = workspaceRenderer.getSheetLayout(resultGridCanvas);
    if (layout) sheetZoomControl.sync(layout.scale);
  }

  if (displayFont) {
    if (viewMode !== VIEW_MODE_HUD) {
      workspaceRenderer.renderZoom(resultZoomCtx, resultZoomCanvas, displayFont, selection.selectedIndex, { showGrids });
      updateInfoPanel(selection.selectedIndex);
    }
    syncNudgeControls();
  } else {
    if (glyphInfo) glyphInfo.textContent = "(Load a font, then click a glyph.)";
    if (resultZoomCanvas?.getClientRects().length) workspaceRenderer.reserveZoomCanvasSpace(resultZoomCanvas);
    syncNudgeControls();
  }
  const previousInspectorZoom = inspectorZoomControl.value;
  inspectorZoomControl.sync(resultZoomCanvas?.dataset.scale, { max: Number(resultZoomCanvas?.dataset.maxScale) });
  if (inspectorZoomControl.value !== previousInspectorZoom) {
    localStorage.setItem("osdInspectorZoom", inspectorZoomControl.value);
  }
  syncCellClipboardControls();
  syncEditorUndoControls();
  if (renderBootSplash) {
    renderBootSplashPreview(resultFont || baseFont || null);
  }
  syncDefaultLoadCue();
  sessionRecovery?.schedule();
  if (recoveryContentDirty) {
    recoveryContentDirty = false;
    sessionRecovery?.flush();
  }
}

function scheduleRerender() {
  if (rerenderRafPending) return;
  rerenderRafPending = true;
  requestAnimationFrame(() => {
    rerenderRafPending = false;
    rerenderAll();
  });
}

function syncDefaultLoadCue() {
  const shouldCue = !baseFont;
  if (defaultLoadCueState === shouldCue) return;
  defaultLoadCueState = shouldCue;
  bfInlineLoadDefaultEl?.classList.toggle("start-hint", shouldCue);
}

function setUploadFCProgressUI(state, percent = 0) {
  if (!uploadFCBtn) return;
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  uploadFCBtn.style.setProperty("--upload-progress", `${clamped}%`);
  uploadFCBtn.classList.toggle("is-uploading", state === "uploading");
  uploadFCBtn.classList.toggle("is-complete", state === "complete");

  if (state === "uploading") {
    uploadFCBtn.innerHTML = `<i class="fa-solid fa-microchip" aria-hidden="true"></i> ${clamped}% · Cancel`;
    return;
  }
  if (state === "complete") {
    uploadFCBtn.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i> Done!';
    return;
  }
  uploadFCBtn.innerHTML = '<i class="fa-solid fa-microchip" aria-hidden="true"></i> To FC';
}

function hudCanvasPoint(e) {
  if (!resultHudCanvas) return null;
  const rect = resultHudCanvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const sx = resultHudCanvas.width / rect.width;
  const sy = resultHudCanvas.height / rect.height;
  return {
    x: (e.clientX - rect.left) * sx,
    y: (e.clientY - rect.top) * sy,
  };
}

function hitTestHudElement(x, y) {
  if (!hudRenderState?.elementRects || !hudRenderState?.elementOrder?.length) return null;
  for (let i = hudRenderState.elementOrder.length - 1; i >= 0; i--) {
    const id = hudRenderState.elementOrder[i];
    const r = hudRenderState.elementRects[id];
    if (!r) continue;
    if (x >= r.x && x <= (r.x + r.w) && y >= r.y && y <= (r.y + r.h)) return { id, rect: r };
  }
  return null;
}

function setHudCanvasCursor(cursor) {
  if (!resultHudCanvas) return;
  resultHudCanvas.style.cursor = cursor;
}

/* -----------------------------
   Grid click handling
------------------------------ */

function handleGridClick(e, canvas) {
  const idx = workspaceRenderer.gridClickToIndex(e, canvas);
  if (idx == null) return;

  if (e.shiftKey) rangeSelect(idx);
  else if (e.ctrlKey || e.metaKey) toggleSelection(idx);
  else setSingleSelection(idx);

  rerenderAll({ renderBootSplash: false });
}

function zoomEventToPixel(e, canvas, font) {
  if (!canvas || !font) return null;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const x = Math.floor((e.clientX - rect.left) * font.width / rect.width);
  const y = Math.floor((e.clientY - rect.top) * font.height / rect.height);
  if (x < 0 || y < 0 || x >= font.width || y >= font.height) return null;
  return { x, y };
}

function applyEditorPixel(e) {
  if (viewMode !== VIEW_MODE_SHEET || zoomMode !== ZOOM_MODE_EDITOR) return;
  if (!baseFont || !resultFont) return;
  const idx = selection.selectedIndex;
  if (idx == null || idx < 0 || idx > 255) return;
  const p = zoomEventToPixel(e, resultZoomCanvas, resultFont);
  if (!p) return;

  const src = resultFont.glyphs?.[idx];
  if (!src) return;
  const next = new Uint8Array(src);
  const pos = p.y * resultFont.width + p.x;
  const value = editorColorValue | 0;
  if (next[pos] === value) return;
  next[pos] = value;

  holdOriginalPreview = false;
  holdOriginalPreviewBtn?.classList.remove("is-holding");
  setGlyphOverride(idx, next, glyphNudgeOffset(idx));
  resultFont.glyphs[idx] = next;
  workspaceRenderer.renderZoom(resultZoomCtx, resultZoomCanvas, resultFont, selection.selectedIndex, { showGrids });
  zoomPaint.dirty = true;
  sessionRecovery?.schedule();
}

function resetZoomPaint() {
  zoomPaint.active = false;
  zoomPaint.dirty = false;
  zoomPaint.startGlyph = null;
  zoomPaint.startIndex = -1;
  zoomPaint.startOffset = null;
}

function commitZoomPaintIfNeeded() {
  const index = zoomPaint.startIndex;
  if (zoomPaint.dirty && zoomPaint.startGlyph && index >= 0 &&
      glyphDiffCount(zoomPaint.startGlyph, resultFont?.glyphs?.[index]) > 0) {
    editorHistory.push(index, zoomPaint.startGlyph, zoomPaint.startOffset);
    recoveryContentDirty = true;
  }
  resetZoomPaint();
  rerenderAll({ renderBootSplash: index >= BOOT_SPLASH_START_INDEX });
}

function syncEditorUndoControls() {
  if (!editorUndoBtn) return;
  const count = editorHistory.size;
  editorUndoBtn.disabled = count === 0;
  const title = count ? `Undo last cell edit (${count} available)` : "No cell edits to undo";
  if (editorUndoBtn.title !== title) editorUndoBtn.title = title;
  const label = count ? `Undo last cell edit (${count} available)` : "Undo last cell edit";
  if (editorUndoBtn.getAttribute("aria-label") !== label) editorUndoBtn.setAttribute("aria-label", label);
  const counter = document.getElementById("editorUndoCount");
  if (counter && counter.textContent !== String(count)) counter.textContent = String(count);
}

function syncCellClipboardControls() {
  const hasCell = !!baseFont && !!resultFont?.glyphs?.[selection.selectedIndex];
  const compatible = hasCell && cellClipboard?.width === resultFont.width && cellClipboard?.height === resultFont.height;
  if (copyCellBtn) {
    copyCellBtn.disabled = !hasCell;
    if (copyCellBtn.textContent !== "Copy cell") copyCellBtn.textContent = "Copy cell";
  }
  if (pasteCellBtn) {
    pasteCellBtn.disabled = !compatible;
    pasteCellBtn.title = compatible ? "Paste into the cell shown in the inspector" : "Copy a cell first";
  }
}

function copySelectedCell() {
  if (zoomPaint.active) commitZoomPaintIfNeeded();
  const glyph = resultFont?.glyphs?.[selection.selectedIndex];
  if (!baseFont || !glyph) return;
  cellClipboard = { width: resultFont.width, height: resultFont.height, pixels: new Uint8Array(glyph) };
  syncCellClipboardControls();
  if (copyCellBtn) copyCellBtn.textContent = "Copied";
  if (cellClipboardStatus) cellClipboardStatus.textContent = `Copied cell 0x${selection.selectedIndex.toString(16).toUpperCase().padStart(2, "0")}.`;
}

function pasteSelectedCell() {
  if (zoomPaint.active) commitZoomPaintIfNeeded();
  const idx = selection.selectedIndex;
  const before = resultFont?.glyphs?.[idx];
  if (!baseFont || !before || !cellClipboard || cellClipboard.width !== resultFont.width || cellClipboard.height !== resultFont.height) return;
  if (glyphDiffCount(before, cellClipboard.pixels) === 0) return;
  const offset = glyphNudgeOffset(idx);
  editorHistory.push(idx, before, offset);
  holdOriginalPreview = false;
  holdOriginalPreviewBtn?.classList.remove("is-holding");
  setGlyphOverride(idx, new Uint8Array(cellClipboard.pixels), offset);
  rebuildResultFont();
  rerenderAll();
  if (cellClipboardStatus) cellClipboardStatus.textContent = `Pasted into cell 0x${idx.toString(16).toUpperCase().padStart(2, "0")}.`;
}

function applyEditorUndo() {
  if (!baseFont || !resultFont) return;
  if (zoomPaint.active) commitZoomPaintIfNeeded();
  const entry = editorHistory.pop();
  if (!entry) return;

  holdOriginalPreview = false;
  holdOriginalPreviewBtn?.classList.remove("is-holding");
  setGlyphOverride(entry.index, entry.glyph, entry.offset);
  rebuildResultFont();
  setSingleSelection(entry.index);
  rerenderAll({ renderBootSplash: entry.index >= BOOT_SPLASH_START_INDEX });
}

/* -----------------------------
   Export helpers
------------------------------ */

function safeBaseName() {
  const sanitize = (name) => String(name || "")
    .replace(/\.[^.]+$/i, "")
    .replace(/[^a-z0-9._-]+/gi, "_")
    .replace(/^_+|_+$/g, "");

  const overlayName = sanitize(currentOverlaySelection?.file || "no-overlay");

  return `osd_font_lab_${overlayName}`;
}

/* -----------------------------
   Overlay manifest + loading
------------------------------ */

async function loadManifestForLibrary(libraryId) {
  const lib = OVERLAY_LIBRARIES.find((l) => l.id === libraryId);
  if (!lib) return [];
  if (overlayManifestCache.has(lib.id)) {
    return overlayManifestCache.get(lib.id);
  }
  const res = await fetch(lib.manifestPath);
  if (!res.ok) throw new Error(`${lib.manifestPath} HTTP ${res.status}`);
  const list = await res.json();
  if (!Array.isArray(list)) throw new Error(`${lib.manifestPath} did not return an array`);
  overlayManifestCache.set(lib.id, list);
  return list;
}

async function getOverlayByFileFromLibrary(libraryId, file) {
  const lib = OVERLAY_LIBRARIES.find((l) => l.id === libraryId) || OVERLAY_LIBRARIES[0];
  const cacheKey = `${lib.id}::${file}`;
  if (overlayCache.has(cacheKey)) return overlayCache.get(cacheKey);
  const pending = (async () => {
    const r = await fetch(`${lib.dataDir}/${encodeURIComponent(file)}`);
    if (!r.ok) throw new Error(`overlay fetch HTTP ${r.status} for ${file}`);
    return r.json();
  })();
  overlayCache.set(cacheKey, pending);
  try {
    return await pending;
  } catch (err) {
    if (overlayCache.get(cacheKey) === pending) overlayCache.delete(cacheKey);
    throw err;
  }
}

function setOverlaySelection(selection) {
  if (selection && !currentOverlaySelection) nudgeTarget = "replaced";
  currentOverlaySelection = selection;
  fontBrowserApi?.setApplied(selection);
}

function clearOverlaySelection() {
  ++overlayLoadId;
  pendingTtfImportId = 0;
  cancelTtfRerasterize();
  fontBrowserApi?.setPending(null);
  currentOverlay = null;
  setCurrentTtfSource(null);
  setOverlaySelection(null);
  clearEditorPixelOverrides({ letteringOnly: true });
  rebuildResultFont();
  rerenderAll();
  setLoadStatus("Replacement font cleared");
}

async function applyLibraryFont(entry) {
  const requestId = ++overlayLoadId;
  pendingTtfImportId = 0;
  cancelTtfRerasterize();
  if (currentOverlaySelection?.id === entry.id) {
    fontBrowserApi?.setPending(null);
    setLoadStatus(`Using font: ${entry.name}`, { subtext: entry.libraryLabel });
    return;
  }
  fontBrowserApi?.setPending(entry.id);
  setLoadStatus(`Loading font: ${entry.name}`);
  try {
    const overlay = await getOverlayByFileFromLibrary(entry.libraryId, entry.file);
    if (requestId !== overlayLoadId) return;
    currentOverlay = overlay;
    setCurrentTtfSource(null);
    setOverlaySelection(entry);
    clearEditorPixelOverrides({ letteringOnly: true });
    rebuildResultFont();
    rerenderAll();
    setLoadStatus(`Loaded font: ${entry.name}`, { subtext: entry.libraryLabel });
  } catch (err) {
    if (requestId !== overlayLoadId) return;
    console.error("Failed to load font:", entry.file, err);
    setLoadStatus(`Failed to load font: ${entry.name}`, { error: true, subtext: err.message });
  } finally {
    if (requestId === overlayLoadId) fontBrowserApi?.setPending(null);
  }
}

async function loadOverlayIndex() {
  if (!fontBrowserRoot) return;
  fontBrowserApi = createFontBrowser({
    root: fontBrowserRoot,
    libraries: OVERLAY_LIBRARIES,
    initialLibraryId: currentOverlayLibraryId,
    getPreviewUrl: getLibraryFontPreviewUrl,
    onBrowse: (libraryId) => {
      currentOverlayLibraryId = libraryId;
      localStorage.setItem(OVERLAY_LIBRARY_KEY, libraryId);
    },
    onSelect: applyLibraryFont,
    onClear: clearOverlaySelection,
  });
  const loaded = await Promise.allSettled(OVERLAY_LIBRARIES.map((lib) => loadManifestForLibrary(lib.id)));
  const entries = [];
  const unavailable = [];
  loaded.forEach((result, index) => {
    const lib = OVERLAY_LIBRARIES[index];
    if (result.status === "rejected") {
      unavailable.push(lib.label);
      console.warn(`Font library unavailable: ${lib.label}`, result.reason);
      return;
    }
    for (const entry of result.value) {
      entries.push({ ...entry, id: `${lib.id}::${entry.file}`, libraryId: lib.id, libraryLabel: lib.label });
    }
  });
  fontBrowserApi.setEntries(entries, unavailable);
  fontBrowserApi.setApplied(currentOverlaySelection);
  if (servingFontCountEl) servingFontCountEl.textContent = entries.length.toLocaleString();
}

// Branding owns its timers, cached artwork, and motion preference lifecycle.
const brandAnimation = createBrandAnimation();

/* -----------------------------
   File loading + events
------------------------------ */

async function handleFile(file) {
  const name = String(file?.name || "").toLowerCase();
  const isOverlay = /\.(yaff|ttf|otf)$/.test(name);
  const requestId = isOverlay ? ++overlayLoadId : ++baseLoadId;
  const isCurrent = () => requestId === (isOverlay ? overlayLoadId : baseLoadId);
  if (!isOverlay) setDefaultFontLoadState();
  if (isOverlay) {
    cancelTtfRerasterize();
    pendingTtfImportId = 0;
    fontBrowserApi?.setPending(null);
  }
  if (name.endsWith(".yaff")) {
    const text = await file.text();
    if (!isCurrent()) return;
    const overlay = parseYaffToOverlay(text);
    const count = Object.keys(overlay?.glyphs || {}).length;
    const stats = overlay?._importStats || {};
    if (!count) {
      const bits = [];
      if (stats.blocksFound) bits.push(`${stats.blocksFound} blocks`);
      if (stats.labelsUnsupported) bits.push(`${stats.labelsUnsupported} unsupported labels`);
      if (stats.oversizeSkipped) bits.push(`${stats.oversizeSkipped} oversize skipped`);
      const subtext = bits.join(", ");
      setLoadStatus(`YAFF import failed: no usable glyphs in ${file.name}`, { error: true, subtext });
      return;
    }
    currentOverlay = overlay;
    setCurrentTtfSource(null);
    clearEditorPixelOverrides({ letteringOnly: true });
    setOverlaySelection({ id: "", name: file.name, file: file.name, libraryLabel: "Imported YAFF" });
    rebuildResultFont();
    rerenderAll();
    const diag = [];
    diag.push(`${count} glyphs`);
    if (stats.oversizeSkipped) diag.push(`${stats.oversizeSkipped} oversize skipped`);
    if (stats.labelsUnsupported) diag.push(`${stats.labelsUnsupported} unsupported labels`);
    setLoadStatus(`Loaded YAFF overlay: ${file.name}`, { subtext: diag.join(", ") });
    return;
  }

  if (name.endsWith(".ttf") || name.endsWith(".otf")) {
    pendingTtfImportId = requestId;
    let source;
    let overlay;
    try {
      source = await loadTtfSource(file);
      if (!isCurrent()) {
        source.dispose();
        return;
      }
      // Read settings after loading, so size changes during import are included.
      overlay = source.render(ttfRenderOptions());
    } catch (err) {
      source?.dispose();
      if (!isCurrent()) return;
      console.error("TTF import failed for", file.name, err);
      setLoadStatus(`TTF import failed: ${file.name}`, { error: true, subtext: err?.message || "" });
      return;
    } finally {
      if (pendingTtfImportId === requestId) pendingTtfImportId = 0;
    }

    const stats = overlay?._importStats || {};
    if (!stats.imported) {
      source.dispose();
      setLoadStatus(`TTF import failed: no usable glyphs in ${file.name}`, {
        error: true,
        subtext: ttfImportDiagnostics(stats),
      });
      return;
    }

    currentOverlay = overlay;
    setCurrentTtfSource(source);
    clearEditorPixelOverrides({ letteringOnly: true });
    setOverlaySelection({ id: "", name: file.name, file: file.name, libraryLabel: "Imported TTF / OTF" });
    rebuildResultFont();
    rerenderAll();
    setLoadStatus(`Loaded TTF overlay: ${file.name}`, { subtext: ttfImportDiagnostics(stats) });
    scheduleHudSettleRerender();
    return;
  }

  if (name.endsWith(".png")) {
    let font;
    try {
      font = await decodePngFontSheet(file);
    } catch (err) {
      if (!isCurrent()) return;
      console.error("PNG import failed for", file.name, err);
      setLoadStatus(`Failed to import PNG: ${file.name}`, { error: true, subtext: err?.message || "" });
      return;
    }

    if (!isCurrent()) return;

    baseFont = font;
    setWorkspacePanel("preview");
    clearEditorPixelOverrides();
    setSingleSelection(0);
    rebuildResultFont();
    rerenderAll();
    const meta = font._importMeta || {};
    const subtext = `${meta.width || "?"}x${meta.height || "?"} @${meta.scale || "?"}x`;
    setLoadStatus(`Loaded PNG font: ${file.name}`, { subtext });
    syncSwapTargetSelect();
    swapTargetPickerApi?.refresh();
    swapSourcePickerApi?.refresh();
    return;
  }

  const buf = await file.arrayBuffer();
  if (!isCurrent()) return;
  await handleBuffer(buf, file.name);
}

function isYaffFile(file) {
  const name = String(file?.name || "").toLowerCase();
  return name.endsWith(".yaff");
}

function isTtfFile(file) {
  const name = String(file?.name || "").toLowerCase();
  return name.endsWith(".ttf") || name.endsWith(".otf");
}

function isMcmFile(file) {
  const name = String(file?.name || "").toLowerCase();
  return name.endsWith(".mcm");
}

function isPngFile(file) {
  const name = String(file?.name || "").toLowerCase();
  return name.endsWith(".png");
}

function isBmpFile(file) {
  const name = String(file?.name || "").toLowerCase();
  return name.endsWith(".bmp");
}

function syncTtfSizeControls() {
  if (ttfSizeInputEl && ttfSizeInputEl.value !== String(ttfSize)) ttfSizeInputEl.value = String(ttfSize);
  for (const button of ttfSizeButtons) {
    button.disabled = Number(button.dataset.ttfSizeStep) < 0 ? ttfSize <= TTF_SIZE_MIN : ttfSize >= TTF_SIZE_MAX;
  }
}

function setTtfSize(value) {
  const next = clampInt(Math.round(value), TTF_SIZE_MIN, TTF_SIZE_MAX);
  const changed = next !== ttfSize;
  ttfSize = next;
  syncTtfSizeControls();
  if (changed) {
    scheduleTtfRerasterize();
    sessionRecovery?.schedule();
  }
}

function scheduleHudSettleRerender() {
  if (viewMode !== VIEW_MODE_HUD) return;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      rerenderAll();
    });
  });
}

function setCurrentTtfSource(source) {
  if (currentTtfSource === source) return;
  currentTtfSource?.dispose();
  currentTtfSource = source;
}

function ttfRenderOptions() {
  return {
    cellW: 12,
    cellH: 18,
    strokeMargin: 1,
    sizePx: ttfSize,
    charset: TTF_IMPORT_CHARS,
  };
}

function ttfImportDiagnostics(stats) {
  const bits = [`${stats.imported} glyphs`];
  if (stats.blank) bits.push(`${stats.blank} blank`);
  if (stats.missing) bits.push(`${stats.missing} missing (kept base)`);
  if (stats.empty) bits.push(`${stats.empty} lost at this size (kept base)`);
  if (stats.narrowed) bits.push(`${stats.narrowed} narrowed`);
  if (stats.shortened) bits.push(`${stats.shortened} shortened`);
  bits.push(`size ${stats.sizePx}`);
  if (stats.effectiveSizePx < stats.sizePx - 0.05) bits.push(`fitted to ${stats.effectiveSizePx.toFixed(1)}`);
  return bits.join(", ");
}

function rerasterizeCurrentTtfOverlay() {
  const source = currentTtfSource;
  if (!source || pendingTtfImportId) return;
  try {
    // Rendering a loaded source is synchronous: no old asynchronous render can commit.
    const overlay = source.render(ttfRenderOptions());
    const stats = overlay._importStats;
    if (!stats.imported) {
      setLoadStatus(`TTF update failed: no usable glyphs in ${source.file.name}`, {
        error: true, subtext: ttfImportDiagnostics(stats),
      });
      return;
    }
    currentOverlay = overlay;
    rebuildResultFont();
    rerenderAll();
    setLoadStatus(`Updated TTF overlay: ${source.file.name}`, {
      subtext: ttfImportDiagnostics(stats),
    });
    scheduleHudSettleRerender();
  } catch (err) {
    console.error("TTF reraster failed:", err);
    setLoadStatus(`TTF update failed: ${source.file.name}`, {
      error: true,
      subtext: err?.message || "",
    });
  }
}

function cancelTtfRerasterize() {
  if (ttfRerasterTimer) clearTimeout(ttfRerasterTimer);
  ttfRerasterTimer = 0;
}

function scheduleTtfRerasterize() {
  cancelTtfRerasterize();
  if (!currentTtfSource || pendingTtfImportId) return;
  const requestId = overlayLoadId;
  const source = currentTtfSource;
  ttfRerasterTimer = setTimeout(() => {
    ttfRerasterTimer = 0;
    if (requestId !== overlayLoadId || source !== currentTtfSource) return;
    rerasterizeCurrentTtfOverlay();
  }, TTF_RERASTER_DEBOUNCE_MS);
}

async function loadSwapCustomManifest() {
  if (swapCustomManifest) return swapCustomManifest;
  try {
    const res = await fetch("fonts/custom.json");
    if (res.status === 404) {
      swapCustomManifest = [];
      return swapCustomManifest;
    }
    if (!res.ok) throw new Error(`custom.json HTTP ${res.status}`);
    const list = await res.json();
    if (!Array.isArray(list)) throw new Error("custom.json did not return an array");
    swapCustomManifest = list;
    return list;
  } catch (err) {
    console.warn("Failed to load custom.json; continuing with default MCM sources only.", err);
    swapCustomManifest = [];
    return swapCustomManifest;
  }
}

function setDefaultFontLoadState(file = "", { error = false, label = file } = {}) {
  pendingDefaultFontFile = file;
  if (!defaultFontLoadState) return;
  defaultFontLoadState.hidden = !file;
  defaultFontLoadState.classList.toggle("is-error", error);
  defaultFontLoadState.closest(".panel-result")?.setAttribute("aria-busy", String(!!file && !error));
  defaultFontLoadMessage.textContent = error
    ? `Could not load ${label}. Try again.`
    : `Loading ${label}…`;
  retryDefaultFontBtn.hidden = !error;
}

async function loadDefaultFontSelection(file) {
  const requestId = ++baseLoadId;
  if (!file) {
    setDefaultFontLoadState();
    return;
  }
  const label = [...bfFontSelect.options].find(option => option.value === file)?.textContent || file;
  setDefaultFontLoadState(file, { label });
  setWorkspacePanel("preview");
  setLoadStatus(`Loading default: ${label}…`);
  try {
    const { buffer, font } = await defaultFontLibrary.load(file);
    if (requestId !== baseLoadId) return;
    applyLoadedBaseFont(font, file, buffer.byteLength);
  } catch (err) {
    if (requestId !== baseLoadId) return;
    console.error("Failed to load betaflight default font:", file, err);
    setDefaultFontLoadState(file, { error: true, label });
    setLoadStatus(`Failed to load default: ${file}`, {
      error: true, subtext: err.name === "AbortError" ? "Download timed out. Try again." : err.message,
    });
  }
}

async function loadBetaflightDefaults() {
  if (!bfFontSelect) return;

  let list;
  try {
    const res = await fetch("fonts/bfmanifest.json");
    if (!res.ok) throw new Error(`bfmanifest.json HTTP ${res.status}`);
    list = await res.json();
    if (!Array.isArray(list)) throw new Error("bfmanifest.json did not return an array");
  } catch (err) {
    console.error("Failed to load betaflight defaults manifest", err);
    bfFontSelect.innerHTML = `<option value="">(defaults missing)</option>`;
    return;
  }

  bfFontSelect.innerHTML = `<option value="">(choose default)</option>`;
  swapSourceRegistry.clear();
  for (const entry of list) {
    const opt = document.createElement("option");
    opt.value = entry.file;
    opt.textContent = entry.name;
    bfFontSelect.appendChild(opt);
  }
  registerBetaflightSwapSources(swapSourceRegistry, list);
  const customList = await loadSwapCustomManifest();
  registerCustomSwapSources(swapSourceRegistry, customList);
  syncSwapSourceSelect();


  bfPickerApi = buildFontPicker({
    selectEl: bfFontSelect,
    getLabel: (opt) => opt.textContent,
    getValue: (opt) => opt.value,
    getPreviewUrl: (value) => getBetaflightPreviewUrl(value),
    lazyMenuPreviews: true,
  });


  bfFontSelect.addEventListener("change", () => loadDefaultFontSelection(bfFontSelect.value));
}

function initEvents() {
  retryDefaultFontBtn?.addEventListener("click", () => loadDefaultFontSelection(pendingDefaultFontFile));
  setEditorColor(editorColorValue);
  setZoomMode(ZOOM_MODE_INSPECTOR);
  zoomModeInspectorBtn?.addEventListener("click", () => setZoomMode(ZOOM_MODE_INSPECTOR));
  zoomModeEditorBtn?.addEventListener("click", () => setZoomMode(ZOOM_MODE_EDITOR));
  for (const btn of editorColorButtons) {
    btn.addEventListener("click", () => setEditorColor(btn.getAttribute("data-editor-color")));
  }
  editorUndoBtn?.addEventListener("click", () => {
    applyEditorUndo();
  });
  copyCellBtn?.addEventListener("click", copySelectedCell);
  pasteCellBtn?.addEventListener("click", pasteSelectedCell);

  viewModeSheetBtn?.addEventListener("click", () => {
    setViewMode(VIEW_MODE_SHEET);
  });

  viewModeHudBtn?.addEventListener("click", () => {
    setViewMode(VIEW_MODE_HUD);
  });

  // show grids toggle
  if (showGridsEl) {
    showGridsEl.checked = showGrids;
    showGridsEl.addEventListener("change", () => {
      showGrids = !!showGridsEl.checked;
      if (hudShowGuidesEl) hudShowGuidesEl.checked = showGrids;
      localStorage.setItem("showGrids", showGrids ? "1" : "0");
      rerenderAll();
    });
  }
  if (hudShowGuidesEl) {
    hudShowGuidesEl.checked = showGrids;
    hudShowGuidesEl.addEventListener("change", () => {
      showGrids = !!hudShowGuidesEl.checked;
      if (showGridsEl) showGridsEl.checked = showGrids;
      localStorage.setItem("showGrids", showGrids ? "1" : "0");
      rerenderAll();
    });
  }
  if (hudShowBackgroundEl) {
    hudShowBackgroundEl.checked = hudShowBackground;
    hudShowBackgroundEl.addEventListener("change", () => {
      hudShowBackground = hudShowBackgroundEl.checked;
      localStorage.setItem(HUD_SHOW_BACKGROUND_KEY, hudShowBackground ? "1" : "0");
      rerenderAll();
    });
  }
  syncHudFormatUI();
  syncHudPreviewModeUI();
  hudFormatNtscBtn?.addEventListener("click", () => {
    const nextFormat = "NTSC";
    if (hudVideoFormat === nextFormat) return;
    remapHudLayoutRowsForFormatSwitch(hudVideoFormat, nextFormat);
    hudVideoFormat = nextFormat;
    localStorage.setItem(HUD_VIDEO_FORMAT_KEY, hudVideoFormat);
    saveHudLayoutToStorage();
    syncHudFormatUI();
    rerenderAll();
  });
  hudFormatPalBtn?.addEventListener("click", () => {
    const nextFormat = "PAL";
    if (hudVideoFormat === nextFormat) return;
    remapHudLayoutRowsForFormatSwitch(hudVideoFormat, nextFormat);
    hudVideoFormat = nextFormat;
    localStorage.setItem(HUD_VIDEO_FORMAT_KEY, hudVideoFormat);
    saveHudLayoutToStorage();
    syncHudFormatUI();
    rerenderAll();
  });
  hudPreviewHudBtn?.addEventListener("click", () => {
    if (hudPreviewMode === HUD_PREVIEW_MODE_HUD) return;
    hudPreviewMode = HUD_PREVIEW_MODE_HUD;
    localStorage.setItem(HUD_PREVIEW_MODE_KEY, hudPreviewMode);
    syncHudPreviewModeUI();
    rerenderAll();
  });
  hudPreviewBootBtn?.addEventListener("click", () => {
    if (hudPreviewMode === HUD_PREVIEW_MODE_BOOT) return;
    hudPreviewMode = HUD_PREVIEW_MODE_BOOT;
    localStorage.setItem(HUD_PREVIEW_MODE_KEY, hudPreviewMode);
    syncHudPreviewModeUI();
    setHudCanvasCursor("default");
    rerenderAll();
  });
  hudResetDefaultsBtn?.addEventListener("click", () => {
    resetHudDefaults();
  });
  syncHudElementToggleUI();
  for (const el of hudElementToggles) {
    el.addEventListener("change", () => {
      const id = el.getAttribute("data-hud-element");
      if (!id) return;
      if (el.checked) enabledHudElements.add(id);
      else enabledHudElements.delete(id);
      saveHudElementsToStorage();
      rerenderAll();
    });
  }
  syncHudLabelInputs();
  hudPilotNameInput?.addEventListener("input", () => {
    hudLabels.pilot_name = sanitizeHudLabel(hudPilotNameInput.value);
    hudPilotNameInput.value = hudLabels.pilot_name;
    saveHudLabelsToStorage();
    rerenderAll();
  });
  hudCraftNameInput?.addEventListener("input", () => {
    hudLabels.craft_name = sanitizeHudLabel(hudCraftNameInput.value);
    hudCraftNameInput.value = hudLabels.craft_name;
    saveHudLabelsToStorage();
    rerenderAll();
  });

  // Hold-to-preview-original (momentary)
  if (holdOriginalPreviewBtn) {
    const setHold = (on) => {
      if (holdOriginalPreview === on) return;
      holdOriginalPreview = on;
      holdOriginalPreviewBtn.classList.toggle("is-holding", on);
      rerenderAll();
    };

    holdOriginalPreviewBtn.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || !e.isPrimary) return;
      e.preventDefault();
      holdOriginalPreviewBtn.setPointerCapture(e.pointerId);
      setHold(true);
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture", "pointerleave", "blur"]) {
      holdOriginalPreviewBtn.addEventListener(type, () => setHold(false));
    }
    for (const type of ["keydown", "keyup"]) {
      holdOriginalPreviewBtn.addEventListener(type, e => {
        if (e.key !== " " && e.key !== "Enter") return;
        e.preventDefault();
        if (!e.repeat) setHold(type === "keydown");
      });
    }
    window.addEventListener("blur", () => setHold(false));
    document.addEventListener("visibilitychange", () => { if (document.hidden) setHold(false); });
  }

  // grids click
  resultGridCanvas?.addEventListener("click", (e) => {
    if (!resultFont || viewMode !== VIEW_MODE_SHEET) return;
    handleGridClick(e, resultGridCanvas);
  });
  // Treat the canvas as a tap target too. Otherwise touch hit adjustment can
  // redirect an edge pixel tap to a nearby mode button at smaller zooms.
  resultZoomCanvas?.addEventListener("click", e => e.preventDefault());
  resultZoomCanvas?.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    if (viewMode !== VIEW_MODE_SHEET || zoomMode !== ZOOM_MODE_EDITOR || !resultFont) return;
    const idx = selection.selectedIndex;
    const glyph = resultFont.glyphs?.[idx];
    if (!glyph || idx == null || idx < 0 || idx > 255) return;
    zoomPaint.active = true;
    zoomPaint.dirty = false;
    zoomPaint.startGlyph = new Uint8Array(glyph);
    zoomPaint.startIndex = idx;
    zoomPaint.startOffset = glyphNudgeOffset(idx);
    resultZoomCanvas.setPointerCapture(e.pointerId);
    applyEditorPixel(e);
    e.preventDefault();
  });
  resultZoomCanvas?.addEventListener("pointermove", (e) => {
    if (!zoomPaint.active) return;
    applyEditorPixel(e);
  });
  resultZoomCanvas?.addEventListener("pointerup", () => {
    if (!zoomPaint.active) return;
    commitZoomPaintIfNeeded();
  });
  resultZoomCanvas?.addEventListener("pointerleave", () => {
    if (!zoomPaint.active) return;
    commitZoomPaintIfNeeded();
  });
  resultZoomCanvas?.addEventListener("pointercancel", () => {
    if (!zoomPaint.active) return;
    commitZoomPaintIfNeeded();
  });
  resultZoomCanvas?.addEventListener("lostpointercapture", () => {
    if (zoomPaint.active) commitZoomPaintIfNeeded();
  });

  resultHudCanvas?.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    if (viewMode !== VIEW_MODE_HUD || hudPreviewMode !== HUD_PREVIEW_MODE_HUD) return;
    const p = hudCanvasPoint(e);
    if (!p) return;
    const hit = hitTestHudElement(p.x, p.y);
    if (!hit) return;
    const entry = hudLayout[hit.id];
    if (!entry) return;
    const rectCol = Number.isFinite(hit.rect?.col) ? Math.round(hit.rect.col) : Math.round(entry.col);
    const rectRow = Number.isFinite(hit.rect?.row) ? Math.round(hit.rect.row) : Math.round(entry.row);
    hudDrag.active = true;
    resultHudCanvas.setPointerCapture(e.pointerId);
    hudDrag.id = hit.id;
    hudDrag.startPointerX = p.x;
    hudDrag.startPointerY = p.y;
    hudDrag.colOffset = Math.round(entry.col) - rectCol;
    hudDrag.rowOffset = Math.round(entry.row) - rectRow;
    hudDrag.startCol = rectCol;
    hudDrag.startRow = rectRow;
    hudDrag.cellsWide = Math.max(1, hit.rect.cellsWide || 1);
    hudDrag.cellsHigh = Math.max(1, hit.rect.cellsHigh || 1);
    setHudCanvasCursor("move");
    e.preventDefault();
  });

  resultHudCanvas?.addEventListener("pointermove", (e) => {
    if (viewMode !== VIEW_MODE_HUD || hudPreviewMode !== HUD_PREVIEW_MODE_HUD) return;
    const p = hudCanvasPoint(e);
    if (!p) return;
    if (hudDrag.active) {
      const grid = hudRenderState?.grid;
      if (!grid || !hudDrag.id) return;
      const dxCells = Math.round((p.x - hudDrag.startPointerX) / grid.cellW);
      const dyCells = Math.round((p.y - hudDrag.startPointerY) / Math.max(1, grid.rowStep));
      const maxCol = Math.max(0, grid.cols - hudDrag.cellsWide);
      const maxRow = Math.max(0, grid.rows - hudDrag.cellsHigh);
      const nextRectCol = clampInt(hudDrag.startCol + dxCells, 0, maxCol);
      const nextRectRow = clampInt(hudDrag.startRow + dyCells, 0, maxRow);
      const nextCol = nextRectCol + hudDrag.colOffset;
      const nextRow = nextRectRow + hudDrag.rowOffset;
      const cur = hudLayout[hudDrag.id];
      if (cur && (cur.col !== nextCol || cur.row !== nextRow)) {
        hudLayout[hudDrag.id] = { col: nextCol, row: nextRow };
        scheduleRerender();
      }
      setHudCanvasCursor("move");
      return;
    }
    const hit = hitTestHudElement(p.x, p.y);
    setHudCanvasCursor(hit ? "move" : "default");
  });

  resultHudCanvas?.addEventListener("mouseleave", () => {
    if (hudDrag.active) return;
    setHudCanvasCursor("default");
  });

  const finishHudDrag = () => {
    if (!hudDrag.active) return;
    hudDrag.active = false;
    if (hudDrag.id) saveHudLayoutToStorage();
    hudDrag.id = "";
    setHudCanvasCursor("default");
  };
  resultHudCanvas?.addEventListener("pointerup", finishHudDrag);
  resultHudCanvas?.addEventListener("pointercancel", finishHudDrag);
  resultHudCanvas?.addEventListener("lostpointercapture", finishHudDrag);

  // drop zone + file picker
  drop?.addEventListener("click", () => {
    if (fileInput) fileInput.value = "";
    fileInput?.click();
  });
  yaffImportBtn?.addEventListener("click", () => {
    if (yaffFileInput) yaffFileInput.value = "";
    yaffFileInput?.click();
  });
  bootSplashImportBtn?.addEventListener("click", () => {
    if (bootSplashFileInput) bootSplashFileInput.value = "";
    bootSplashFileInput?.click();
  });
  bootLogoExportBtn?.addEventListener("click", () => {
    exportBootLogo();
  });
  bootLogoFmtBfBtn?.addEventListener("click", () => {
    setBootLogoExportFormat(BOOT_LOGO_EXPORT_BF);
  });
  bootLogoFmtNativeBtn?.addEventListener("click", () => {
    setBootLogoExportFormat(BOOT_LOGO_EXPORT_NATIVE);
  });
  syncBootLogoExportFormatUI();
  syncTtfSizeControls();
  ttfSizeInputEl?.addEventListener("input", () => {
    const value = Number(ttfSizeInputEl.value);
    if (Number.isInteger(value) && value >= TTF_SIZE_MIN && value <= TTF_SIZE_MAX) setTtfSize(value);
  });
  ttfSizeInputEl?.addEventListener("change", () => {
    const value = ttfSizeInputEl.value.trim() === "" ? ttfSize : Number(ttfSizeInputEl.value);
    setTtfSize(Number.isFinite(value) ? value : ttfSize);
  });
  for (const button of ttfSizeButtons) {
    button.addEventListener("click", () => setTtfSize(ttfSize + Number(button.dataset.ttfSizeStep)));
  }

  fileInput?.addEventListener("change", async () => {
    const f = fileInput.files?.[0];
    if (!f) return;
    if (!isMcmFile(f) && !isPngFile(f)) {
      setLoadStatus("Please choose a .mcm or exported .png file here. Use Import .yaff / .ttf for overlay fonts.", { error: true });
      fileInput.value = "";
      return;
    }
    try {
      await handleFile(f);
    } catch (err) {
      console.error("Local file import failed:", err);
      setLoadStatus(`Failed to load: ${f.name}`, { error: true, subtext: err?.message || "" });
    } finally {
      fileInput.value = "";
    }
  });

  yaffFileInput?.addEventListener("change", async () => {
    const f = yaffFileInput.files?.[0];
    if (!f) return;
    if (!isYaffFile(f) && !isTtfFile(f)) {
      setLoadStatus("Please choose a .yaff, .ttf, or .otf file.", { error: true });
      return;
    }
    try {
      await handleFile(f);
    } catch (err) {
      console.error("Overlay import failed:", err);
      setLoadStatus(`Failed to import: ${f.name}`, { error: true, subtext: err?.message || "" });
    }
  });

  bootSplashFileInput?.addEventListener("change", () => {
    const f = bootSplashFileInput.files?.[0];
    if (!f) return;
    applyBootSplashFile(f);
    bootSplashFileInput.value = "";
  });

  drop?.addEventListener("dragenter", (e) => { e.preventDefault(); drop.classList.add("hot"); });
  drop?.addEventListener("dragover",  (e) => { e.preventDefault(); drop.classList.add("hot"); });
  drop?.addEventListener("dragleave", () => drop.classList.remove("hot"));
  drop?.addEventListener("drop", async (e) => {
    e.preventDefault();
    drop.classList.remove("hot");
    const f = e.dataTransfer.files?.[0];
    if (!f) return;
    if (!isMcmFile(f) && !isPngFile(f)) {
      if (isYaffFile(f) || isTtfFile(f)) {
        setLoadStatus("Drop .yaff, .ttf, or .otf files on the Import .yaff / .ttf button.", { error: true });
      } else {
        setLoadStatus("Unsupported file type. Drop a .mcm or exported .png file here.", { error: true });
      }
      return;
    }
    try {
      await handleFile(f);
    } catch (err) {
      console.error("Drop import failed:", err);
      setLoadStatus(`Failed to import: ${f.name}`, { error: true, subtext: err?.message || "" });
    }
  });

  yaffImportBtn?.addEventListener("dragenter", (e) => { e.preventDefault(); yaffImportBtn.classList.add("hot"); });
  yaffImportBtn?.addEventListener("dragover", (e) => { e.preventDefault(); yaffImportBtn.classList.add("hot"); });
  yaffImportBtn?.addEventListener("dragleave", () => yaffImportBtn.classList.remove("hot"));
  yaffImportBtn?.addEventListener("drop", async (e) => {
    e.preventDefault();
    yaffImportBtn.classList.remove("hot");
    const f = e.dataTransfer.files?.[0];
    if (!f) return;
    if (!isYaffFile(f) && !isTtfFile(f)) {
      setLoadStatus("Unsupported file type. Drop a .yaff/.ttf/.otf file on this button.", { error: true });
      return;
    }
    try {
      await handleFile(f);
    } catch (err) {
      console.error("Overlay drop import failed:", err);
      setLoadStatus(`Failed to import: ${f.name}`, { error: true, subtext: err?.message || "" });
    }
  });

  bootSplashImportBtn?.addEventListener("dragenter", (e) => { e.preventDefault(); bootSplashImportBtn.classList.add("hot"); });
  bootSplashImportBtn?.addEventListener("dragover", (e) => { e.preventDefault(); bootSplashImportBtn.classList.add("hot"); });
  bootSplashImportBtn?.addEventListener("dragleave", () => bootSplashImportBtn.classList.remove("hot"));
  bootSplashImportBtn?.addEventListener("drop", async (e) => {
    e.preventDefault();
    bootSplashImportBtn.classList.remove("hot");
    const f = e.dataTransfer.files?.[0];
    if (!f) return;
    if (!isPngFile(f) && !isBmpFile(f)) {
      setLoadStatus("Unsupported file type. Drop a .png/.bmp file on Import logo.", { error: true });
      return;
    }
    try {
      await applyBootSplashFile(f);
    } catch (err) {
      console.error("Boot logo drop import failed:", err);
      setLoadStatus(`Failed boot logo import: ${f.name}`, { error: true, subtext: err?.message || "" });
    }
  });

  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => e.preventDefault());

  window.addEventListener("resize", scheduleRerender);
  window.visualViewport?.addEventListener("resize", scheduleRerender);
  function watchDevicePixelRatio() {
    window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener("change", () => {
      watchDevicePixelRatio();
      scheduleRerender();
    }, { once: true });
  }
  watchDevicePixelRatio();
  const workspaceResize = new ResizeObserver(scheduleRerender);
  for (const wrapper of document.querySelectorAll(".sheet-wrap, .hud-wrap, .zoom-wrap")) {
    workspaceResize.observe(wrapper);
  }
  for (const button of document.querySelectorAll("[data-workspace-target]")) {
    button.addEventListener("click", () => setWorkspacePanel(button.dataset.workspaceTarget));
  }

  // exports
  exportMCMBtn?.addEventListener("click", () => {
    if (!resultFont) return;
    const text = encodeMCM(resultFont);
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    downloadBlob(blob, `${safeBaseName()}.mcm`);
  });

  uploadFCBtn?.addEventListener("click", async () => {
    if (activeFCUpload) {
      activeFCUpload.abort();
      uploadFCBtn.disabled = true;
      setLoadStatus("Canceling upload...");
      return;
    }
    if (!resultFont) return;
    if (!("serial" in navigator)) {
      setLoadStatus("Direct upload is unavailable in this browser", { error: true, subtext: "Use Chrome or Edge for Web Serial support." });
      return;
    }

    if (!confirm("This will upload the current font directly to your Flight Controller. Make sure you are connected via USB and your props are off! Continue?")) {
      return;
    }

    const fc = new FCConnection();
    const controller = new AbortController();
    activeFCUpload = controller;
    const options = { signal: controller.signal };
    const originalText = uploadFCBtn.innerHTML;
    const originalTitle = uploadFCBtn.title;
    let complete = false;

    try {
      // Keep the active button available as the cancel action.
      uploadFCBtn.title = "Cancel flight controller upload";
      const fontData = encodeFontBytes(resultFont);
      setUploadFCProgressUI("idle", 0);
      uploadFCBtn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> Connecting… · Cancel';
      setLoadStatus("Connecting to FC...", { subtext: "Starting serial..." });

      const connected = await fc.connect(options);
      if (!connected) {
        throw new Error("Could not connect to flight controller. Make sure it is plugged in and not used by another app (like Betaflight Configurator).");
      }

      uploadFCBtn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> Checking FC… · Cancel';
      setLoadStatus("Checking FC...", { subtext: "MSP handshake..." });
      const alive = await fc.checkConnection(options);
      if (!alive) {
        throw new Error("FC connected but not responding to MSP. Try closing other configuration tools.");
      }

      uploadFCBtn.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> Checking OSD… · Cancel';
      setLoadStatus("Checking OSD...", { subtext: "Verifying hardware..." });
      try {
        await fc.checkOSD(options);
      } catch (e) {
        throw new Error(e.message || "OSD chip not detected. Ensure a battery is connected if the OSD chip requires it.");
      }

      setUploadFCProgressUI("uploading", 0);
      setLoadStatus("Uploading font...", { subtext: "0%" });
      await fc.uploadFont(fontData, (current, total) => {
        const percent = Math.round((current / total) * 100);
        setUploadFCProgressUI("uploading", percent);
        setLoadStatus("Uploading font...", { subtext: `${percent}%` });
      }, options);

      complete = true;
      uploadFCBtn.disabled = true;
      setUploadFCProgressUI("complete", 100);
      setLoadStatus("Upload complete!", { subtext: "Font updated." });
    } catch (err) {
      if (controller.signal.aborted) {
        setLoadStatus("Upload canceled", { subtext: "Some characters may already have been written. Upload the full font again to finish." });
      } else {
        console.error(err);
        setLoadStatus("Upload failed", { error: true, subtext: err.message });
      }
    } finally {
      uploadFCBtn.disabled = true;
      await fc.disconnect();
      activeFCUpload = null;
      const restoreButton = () => {
        uploadFCBtn.disabled = false;
        uploadFCBtn.style.removeProperty("--upload-progress");
        uploadFCBtn.classList.remove("is-uploading", "is-complete");
        uploadFCBtn.innerHTML = originalText;
        uploadFCBtn.title = originalTitle;
      };
      if (complete) setTimeout(restoreButton, 3000);
      else restoreButton();
    }
  });

  exportPNG1xBtn?.addEventListener("click", () => {
    if (!resultFont) return;
    const sheet = workspaceRenderer.renderFontToSheetCanvas(resultFont, 1);
    sheet.toBlob((blob) => {
      if (!blob) return;
      downloadBlob(blob, `${safeBaseName()}_1x.png`);
    }, "image/png");
  });

  exportPNG3xBtn?.addEventListener("click", () => {
    if (!resultFont) return;
    const sheet = workspaceRenderer.renderFontToSheetCanvas(resultFont, 3);
    sheet.toBlob((blob) => {
      if (!blob) return;
      downloadBlob(blob, `${safeBaseName()}_3x.png`);
    }, "image/png");
  });

  // One nudge pad, with an explicit target that is independent of glyph selection.
  initDpadControls({
    onTargetChange: (target) => {
      nudgeTarget = target;
      syncNudgeControls();
    },
    onResetReplaced: () => {
      nudge.replaced.x = 0;
      nudge.replaced.y = 0;
      rebuildResultFont();
      rerenderAll();
    },
    onClearSelection: () => {
      clearSelectionNudges();
    },
    onNudgeReplaced: (dx, dy) => {
      applyReplacedNudge(dx, dy);
    },
    onNudgeSelection: (dx, dy) => {
      applySelectionNudge(dx, dy);
    },
  });
}

/* -----------------------------
   Automatic local recovery
------------------------------ */

function captureSession() {
  if (!baseFont) return null;
  const history = editorHistory.snapshot();
  if (zoomPaint.dirty && zoomPaint.startGlyph) {
    history.push({ index: zoomPaint.startIndex, glyph: zoomPaint.startGlyph, offset: zoomPaint.startOffset });
  }
  return {
    baseFont, overlay: currentOverlay, overlaySelection: currentOverlaySelection,
    overrides: [...swapOverrides], editorOffsets: [...editorOverrideOffsets],
    history: history.slice(-20), clipboard: cellClipboard,
    nudge: { replaced: { ...nudge.replaced }, perGlyph: [...nudge.perGlyph] }, nudgeTarget,
    emojiAssignments: [...specialCharEmojiAssignments], selectedEmoji: selectedSpecialEmojiFile,
    strokeStyle: overlayStrokeStyle, letterCase: overlayLetterCase,
    ttfSize,
    ttfSource: currentTtfSource ? { name: currentTtfSource.file.name, blob: currentTtfSource.file } : null,
    selection: { index: selection.selectedIndex, anchor: selection.selectionAnchor, indices: [...selection.selectedSet] },
    baseChoice: bfFontSelect?.value || "", library: currentOverlayLibraryId,
    view: { mode: viewMode, panel: workspacePanel, zoomMode, editorColor: editorColorValue,
      sheetZoom: sheetZoomControl.value, hudZoom: hudZoomControl.value, inspectorZoom: inspectorZoomControl.value },
  };
}

async function restoreSession(snapshot) {
  const surfaces = [document.querySelector(".app-header"), document.querySelector(".split")];
  for (const surface of surfaces) surface.inert = true;
  let source = null;
  try {
    ++baseLoadId;
    setDefaultFontLoadState();
    ++overlayLoadId;
    pendingTtfImportId = 0;
    cancelTtfRerasterize();
    await initialLoadReady;
    if (snapshot.ttfSource) {
      source = await loadTtfSource(new File([snapshot.ttfSource.blob], snapshot.ttfSource.name));
    }
    resetZoomPaint();
    closeSpecialEmojiMenu();
    holdOriginalPreview = false;
    holdOriginalPreviewBtn?.classList.remove("is-holding");
    baseFont = snapshot.baseFont;
    currentOverlay = snapshot.overlay;
    setCurrentTtfSource(source);
    source = null;
    setOverlaySelection(snapshot.overlaySelection);
    const replaceMap = (map, entries) => { map.clear(); for (const [index, value] of entries) map.set(index, value); };
    replaceMap(swapOverrides, snapshot.overrides);
    replaceMap(editorOverrideOffsets, snapshot.editorOffsets);
    editorOverrideIndices.clear();
    for (const [index] of snapshot.editorOffsets) editorOverrideIndices.add(index);
    editorHistory.clear();
    for (const entry of snapshot.history) editorHistory.push(entry.index, entry.glyph, entry.offset);
    cellClipboard = snapshot.clipboard;
    nudge.replaced.x = snapshot.nudge.replaced.x;
    nudge.replaced.y = snapshot.nudge.replaced.y;
    replaceMap(nudge.perGlyph, snapshot.nudge.perGlyph);
    nudgeTarget = snapshot.nudgeTarget;
    replaceMap(specialCharEmojiAssignments, snapshot.emojiAssignments);
    selectedSpecialEmojiFile = snapshot.selectedEmoji || "";
    selection.selectedIndex = snapshot.selection.index;
    selection.selectionAnchor = snapshot.selection.anchor;
    selection.selectedSet = new Set(snapshot.selection.indices);
    overlayStrokeStyle = snapshot.strokeStyle;
    overlayLetterCase = snapshot.letterCase;
    currentOverlayLibraryId = snapshot.library || "";
    ttfSize = snapshot.ttfSize;
    if (bfFontSelect) bfFontSelect.value = snapshot.baseChoice || "";
    try {
      localStorage.setItem(OVERLAY_STROKE_STYLE_KEY, overlayStrokeStyle);
      localStorage.setItem(OVERLAY_CASE_KEY, overlayLetterCase);
      localStorage.setItem(OVERLAY_LIBRARY_KEY, currentOverlayLibraryId);
    } catch { /* The working session can still be recovered if preference storage is full. */ }
    syncOverlayStrokeStyleUI();
    syncOverlayCaseUI();
    syncTtfSizeControls();
    clearDynamicPreviewCaches();
    invalidateSpecialEmojiMenuPreviews();
    fontBrowserApi?.setPending(null);
    fontBrowserApi?.refresh();
    bfPickerApi?.refresh();
    swapTargetPickerApi?.refresh();
    swapSourcePickerApi?.refresh();
    syncSpecialEmojiButton();
    const view = snapshot.view || {};
    sheetZoomControl.set(view.sheetZoom || "auto");
    hudZoomControl.set(view.hudZoom || "auto");
    inspectorZoomControl.set(view.inspectorZoom || "auto");
    setEditorColor(view.editorColor || 3);
    setViewMode(view.mode);
    setWorkspacePanel(view.panel);
    setZoomMode(view.zoomMode);
    rebuildResultFont();
    rerenderAll();
    setLoadStatus("Previous session restored", { subtext: "Automatic recovery is saved in this browser." });
  } finally {
    source?.dispose();
    for (const surface of surfaces) surface.inert = false;
  }
}

function showRecoveryOffer(snapshot, invalid = false) {
  if (!recoveryBanner) return;
  recoveryBanner.hidden = !snapshot;
  announcements?.setRecoveryPending(!!snapshot);
  scheduleRerender();
  recoveryRestoreBtn.disabled = invalid;
  recoveryFreshBtn.disabled = false;
  if (!snapshot) return;
  recoveryTitle.textContent = invalid ? "Your saved session could not be read." : "Restore your previous session?";
  recoveryDetails.textContent = invalid
    ? "Choose Start fresh to begin a new session."
    : `Saved ${new Date(snapshot.savedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })} · Stored only in this browser.`;
}

function updateRecoveryStatus(status) {
  if (status === "unavailable") {
    setLoadStatus("Automatic recovery is unavailable", { error: true, subtext: "Export your font to keep your work." });
  }
  if (recoveryStatus) {
    const labels = {
      ready: "Changes are saved automatically in this browser.",
      waiting: "Choose Restore or Start fresh to enable automatic recovery.",
      invalid: "The saved session is unavailable. Choose Start fresh to continue saving.",
      pending: "Saving in this browser…", saving: "Saving in this browser…", saved: "Session saved in this browser.",
      restoring: "Restoring your previous session…",
      "restore-failed": "Could not restore this session. Your saved copy is still available.",
      unavailable: "Automatic recovery is unavailable. Export your font to keep your work.",
    };
    recoveryStatus.dataset.state = status;
    const label = labels[status] || "";
    if (recoveryStatus.textContent !== label) recoveryStatus.textContent = label;
  }
  if (status === "restoring") {
    recoveryRestoreBtn.disabled = true;
    recoveryFreshBtn.disabled = true;
    recoveryBanner.setAttribute("aria-busy", "true");
  } else {
    recoveryBanner?.removeAttribute("aria-busy");
    if (status === "restore-failed") {
      recoveryRestoreBtn.disabled = false;
      recoveryFreshBtn.disabled = false;
      recoveryDetails.textContent = "Could not restore the session. Try again, or choose Start fresh.";
    }
  }
}

/* -----------------------------
   Init
------------------------------ */

function init() {
  // Keep layout stable before any font is loaded.
  setWorkspacePanel(workspacePanel);
  setViewMode(viewMode);
  if (resultGridCanvas) workspaceRenderer.reserveGridCanvasSpace(resultGridCanvas);

  syncNudgeControls();
  setLoadStatus(loadStatusText);
  initSwapUI();
  initTheme();
  renderKofiBadgeIcon();
  initEvents();
  syncDefaultLoadCue();
  initialLoadReady = Promise.allSettled([initSpecialCharUI(), loadOverlayIndex(), loadBetaflightDefaults()]);
  announcements = createAnnouncements({
    banner: document.getElementById("welcomeNotice"), toggle: document.getElementById("announcementsToggle"),
    dismiss: document.getElementById("dismissWelcome"),
    onChange: scheduleRerender,
  });
  sessionRecovery = createSessionRecovery({
    store: createRecoveryStore(), capture: captureSession, restore: restoreSession,
    onOffer: showRecoveryOffer, onStatus: updateRecoveryStatus,
  });
  recoveryRestoreBtn?.addEventListener("click", () => sessionRecovery.restoreSaved());
  recoveryFreshBtn?.addEventListener("click", () => sessionRecovery.startFresh());
  window.addEventListener("pagehide", () => sessionRecovery.flush());
  document.addEventListener("visibilitychange", () => { if (document.hidden) sessionRecovery.flush(); });
  sessionRecovery.init().then(() => announcements.init());
}

init();

