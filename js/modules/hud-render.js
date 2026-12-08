// js/modules/hud-render.js
import { fitHudCanvas, HUD_COLUMNS, HUD_ROWS } from './hud-layout.js?v=20261207-device-pixels';
export const HUD_BACKGROUND_SHADE = 'rgba(0,0,0,0.15)';
export const HUD_LAYOUT_DEFAULTS = Object.freeze({
  // User-defined default HUD layout.
  crosshair: { col: 14, row: 6 },
  compass: { col: 10, row: 7 },
  rssi: { col: 1, row: 11 },
  link_quality: { col: 1, row: 12 },
  main_voltage: { col: 23, row: 11 },
  throttle: { col: 26, row: 10 },
  current_draw: { col: 0, row: 11 },
  mah_drawn: { col: 2, row: 12 },
  gps_sats: { col: 10, row: 7 },
  vtx_channel: { col: 1, row: 0 },
  home_distance: { col: 2, row: 3 },
  speed: { col: 10, row: 7 },
  flight_mode: { col: 25, row: 0 },
  flight_time: { col: 23, row: 12 },
  on_time: { col: 22, row: 12 },
  warnings: { col: 11, row: 10 },
  pilot_name: { col: 10, row: 7 },
  craft_name: { col: 12, row: 12 },
});

export function cloneHudLayoutDefaults() {
  return Object.fromEntries(
    Object.entries(HUD_LAYOUT_DEFAULTS).map(([id, p]) => [id, { col: p.col, row: p.row }]),
  );
}

export function createHudRenderer({
  cssVar,
  getHudZoom = () => "auto",
  backgroundImagePath = "",
  requestRerender = () => {},
}) {
  const HUD_COLS = HUD_COLUMNS;
  const C = String.fromCharCode;
  const HUD_TEXT_SAMPLES = Object.freeze({
    rssi: { glyph: `${C(0x01)}99`, fallback: "RSSI 99", col: 1, row: 1 },
    main_voltage: { glyph: `${C(0x95)}3.29${C(0x06)}`, fallback: "BAT 3.29V", col: 21, row: 1 },
    throttle: { glyph: `${C(0x04)}52`, fallback: "THR 52", col: 21, row: 2 },
    link_quality: { glyph: `${C(0x7B)}2:99`, fallback: "LQ 2:99", col: 1, row: 2 },
    current_draw: { glyph: `3.4${C(0x9A)}`, fallback: "3.4A", col: 23, row: 2 },
    mah_drawn: { glyph: `${C(0x07)}1290`, fallback: "MAH 1290", col: 22, row: 3 },
    gps_sats: { glyph: `${C(0x1E)}${C(0x1F)}13`, fallback: "SAT 13", col: 1, row: 3 },
    vtx_channel: { glyph: "R:1:25", fallback: "R:1:25", col: 1, row: 4 },
    home_distance: { glyph: `${C(0x05)}245${C(0x0C)}`, fallback: "HOME 245M", col: 21, row: 4 },
    speed: { glyph: `${C(0x70)}57${C(0x9E)}`, fallback: "SPD 57KPH", col: 1, row: 12 },
    flight_mode: { glyph: "ACRO", fallback: "ACRO", col: 5, row: 1 },
    flight_time: { glyph: `${C(0x9C)}03:21`, fallback: "FLY 03:21", col: 1, row: 14 },
    on_time: { glyph: `${C(0x9B)}04:09`, fallback: "ON 04:09", col: 20, row: 14 },
    warnings: { glyph: "LOW BATT", fallback: "LOW BATT", col: 11, row: 11 },
  });
  let bgImage = null;
  let bgReady = false;
  let bgTried = false;
  const reusableElementRects = Object.create(null);
  const reusableElementOrder = [];
  const reusableGrid = {
    cols: HUD_COLS,
    rows: HUD_ROWS,
    originX: 0,
    originY: 0,
    hudW: 0,
    hudH: 0,
    cellW: 0,
    cellH: 0,
    rowStep: 0,
    safeRows: HUD_ROWS,
    safeTopRows: 0,
  };
  let cachedLabelPilotRaw = "";
  let cachedLabelCraftRaw = "";
  let cachedLabelPilot = "PILOT";
  let cachedLabelCraft = "ICARUS";

  function hudPixelColor(v) {
    // HUD preview should mimic in-goggles output: black/white/transparent only.
    if (v === 2) return "#ffffff";
    if (v === 0 || v === 3) return "#000000";
    return "rgba(0,0,0,0)";
  }

  function drawGlyph(ctx, font, glyphIndex, ox, oy, scale) {
    const glyph = font?.glyphs?.[glyphIndex];
    if (!glyph) return;
    const w = font.width;
    const h = font.height;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const v = glyph[y * w + x];
        if (v === 1) continue;
        const c = hudPixelColor(v);
        if (c === "rgba(0,0,0,0)") continue;
        ctx.fillStyle = c;
        ctx.fillRect(ox + x * scale, oy + y * scale, scale, scale);
      }
    }
  }

  function drawText(ctx, font, text, col, row, scale, originX, originY, rowToGrid = null) {
    if (!font || !text) return;
    const glyphW = font.width * scale;
    const glyphH = font.height * scale;
    const baseX = originX + col * glyphW;
    const mappedRow = rowToGrid ? rowToGrid(row) : row;
    const baseY = originY + mappedRow * glyphH;

    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i) & 0xff;
      drawGlyph(ctx, font, code, baseX + i * glyphW, baseY, scale);
    }
  }

  function drawFallbackText(ctx, text, col, row, originX, originY, cellW, cellH, rowToGrid) {
    const mappedRow = rowToGrid ? rowToGrid(row) : row;
    const x = originX + col * cellW;
    const y = originY + mappedRow * cellH;
    const fontSize = Math.max(10, Math.floor(cellH * 0.45));
    ctx.save();
    ctx.font = `bold ${fontSize}px monospace`;
    ctx.textBaseline = "top";
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillText(text, x + 1, y + 1);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawGuides(
    ctx,
    width,
    height,
    cellW,
    cellH,
    originX,
    originY,
    safeTopRows = 0,
    safeRows = HUD_ROWS,
  ) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 1;

    for (let c = 0; c <= HUD_COLS; c++) {
      const x = originX + c * cellW + 0.5;
      ctx.beginPath();
      ctx.moveTo(x, originY);
      ctx.lineTo(x, originY + height);
      ctx.stroke();
    }

    for (let r = 0; r <= safeRows; r++) {
      const y = originY + (safeTopRows + r) * cellH + 0.5;
      ctx.beginPath();
      ctx.moveTo(originX, y);
      ctx.lineTo(originX + width, y);
      ctx.stroke();
    }

    const safeY = originY + safeTopRows * cellH + 0.5;
    const safeH = safeRows * cellH - 1;
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(originX + 0.5, safeY, width - 1, safeH);
    ctx.setLineDash([]);

    ctx.restore();
  }

  function ensureBackgroundImage() {
    if (!backgroundImagePath || bgTried) return;
    bgTried = true;
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      bgImage = img;
      bgReady = true;
      requestRerender();
    };
    img.onerror = () => {
      bgImage = null;
      bgReady = false;
    };
    img.src = backgroundImagePath;
  }

  function drawFallbackBackdrop(ctx, x, y, w, h) {
    const skyTop = cssVar("--bg-0", "#122235");
    const skyBottom = cssVar("--bg-2", "#304d6a");
    const ground = cssVar("--bg-3", "#3a2a20");

    const grad = ctx.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, skyTop);
    grad.addColorStop(0.62, skyBottom);
    grad.addColorStop(0.621, ground);
    grad.addColorStop(1, cssVar("--bg-1", "#1f1f1f"));
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);

    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = cssVar("--text-1", "#ffffff");
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.62);
    ctx.lineTo(x + w, y + h * 0.55);
    ctx.stroke();
    ctx.restore();
  }

  function drawImageCover(ctx, canvas, x, y, w, h) {
    if (!bgReady || !bgImage) {
      drawFallbackBackdrop(ctx, x, y, w, h);
      return;
    }

    const iw = bgImage.naturalWidth || bgImage.width;
    const ih = bgImage.naturalHeight || bgImage.height;
    if (!iw || !ih) {
      drawFallbackBackdrop(ctx, x, y, w, h);
      return;
    }

    const scale = Math.max(w / iw, h / ih);
    const dw = Math.round(iw * scale);
    const dh = Math.round(ih * scale);
    const dx = Math.floor(x + (w - dw) / 2);
    const dy = Math.floor(y + (h - dh) / 2);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(bgImage, dx, dy, dw, dh);
    ctx.fillStyle = HUD_BACKGROUND_SHADE;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  function renderHud(
    ctx,
    canvas,
    font,
    { showGuides = true, showBackground = true, enabledElements = null, videoFormat = "PAL", layout = null, labels = null } = {},
  ) {
    if (!ctx || !canvas) return;
    const frame = fitHudCanvas(canvas, ctx, font, getHudZoom());
    if (!frame) return null;

    if (showBackground) ensureBackgroundImage();

    const safeRows = videoFormat === "NTSC" ? 13 : 16;
    const safeTopRows = videoFormat === "NTSC" ? 1 : 0;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const rowToGrid = (row) => safeTopRows + clamp(Math.round(row), 0, safeRows - 1);

    const renderScale = frame.rasterScale;
    const cellW = frame.cellWidth;
    const cellH = frame.cellHeight;
    const hudW = frame.width;
    const originX = 0;
    const originY = 0;
    const safeY = originY + safeTopRows * cellH;
    const safeH = safeRows * cellH;
    const matte = cssVar("--osd-matte", "#1f232b");
    ctx.fillStyle = matte;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(originX, safeY, hudW, safeH);
    ctx.clip();
    if (showBackground) {
      drawImageCover(ctx, canvas, originX, safeY, hudW, safeH);
    } else {
      ctx.fillStyle = cssVar("--osd-1", "#808080");
      ctx.fillRect(originX, safeY, hudW, safeH);
    }
    ctx.restore();
    for (let i = 0; i < reusableElementOrder.length; i++) {
      delete reusableElementRects[reusableElementOrder[i]];
    }
    reusableElementOrder.length = 0;
    const elementRects = reusableElementRects;
    const elementOrder = reusableElementOrder;
    const resolvedLayout = layout || HUD_LAYOUT_DEFAULTS;
    const formatHudLabel = (value, fallback) => {
      const text = String(value ?? "")
        .toUpperCase()
        .replace(/[\r\n\t]+/g, " ")
        .replace(/\s+/g, " ");
      return (text || fallback).slice(0, 16);
    };
    const pilotRaw = String(labels?.pilot_name ?? "");
    const craftRaw = String(labels?.craft_name ?? "");
    if (pilotRaw !== cachedLabelPilotRaw) {
      cachedLabelPilotRaw = pilotRaw;
      cachedLabelPilot = formatHudLabel(pilotRaw, "PILOT");
    }
    if (craftRaw !== cachedLabelCraftRaw) {
      cachedLabelCraftRaw = craftRaw;
      cachedLabelCraft = formatHudLabel(craftRaw, "ICARUS");
    }
    const pilotLabel = cachedLabelPilot;
    const craftLabel = cachedLabelCraft;

    if (showGuides) {
      drawGuides(ctx, hudW, safeH, cellW, cellH, originX, safeY, 0, safeRows);
    }

    const has = (id) => !enabledElements || enabledElements.has(id);
    const pos = (id, fallbackCol, fallbackRow) => {
      const p = resolvedLayout[id] || { col: fallbackCol, row: fallbackRow };
      return {
        col: clamp(Math.round(p.col), 0, HUD_COLS - 1),
        row: clamp(Math.round(p.row), 0, safeRows - 1),
      };
    };
    const registerRect = (id, col, row, cellsWide = 1, cellsHigh = 1) => {
      const topRow = safeTopRows + row;
      const bottomRow = topRow + cellsHigh;
      const x = originX + col * cellW;
      const y = originY + topRow * cellH;
      const w = cellsWide * cellW;
      const h = Math.max(2, (bottomRow - topRow) * cellH);
      elementRects[id] = {
        x,
        y,
        w,
        h,
        col,
        row,
        cellsWide,
        cellsHigh,
      };
      elementOrder.push(id);
    };

    const drawHUDText = (id, glyphText, fallbackText, fallbackCol, fallbackRow) => {
      if (!has(id)) return;
      const p = pos(id, fallbackCol, fallbackRow);
      registerRect(id, p.col, p.row, glyphText.length, 1);
      if (font) {
        drawText(ctx, font, glyphText, p.col, p.row, renderScale, originX, originY, rowToGrid);
      } else {
        drawFallbackText(ctx, fallbackText, p.col, p.row, originX, originY, cellW, cellH, rowToGrid);
      }
    };

    drawHUDText("rssi", HUD_TEXT_SAMPLES.rssi.glyph, HUD_TEXT_SAMPLES.rssi.fallback, HUD_TEXT_SAMPLES.rssi.col, HUD_TEXT_SAMPLES.rssi.row);
    drawHUDText("main_voltage", HUD_TEXT_SAMPLES.main_voltage.glyph, HUD_TEXT_SAMPLES.main_voltage.fallback, HUD_TEXT_SAMPLES.main_voltage.col, HUD_TEXT_SAMPLES.main_voltage.row);
    drawHUDText("throttle", HUD_TEXT_SAMPLES.throttle.glyph, HUD_TEXT_SAMPLES.throttle.fallback, HUD_TEXT_SAMPLES.throttle.col, HUD_TEXT_SAMPLES.throttle.row);
    drawHUDText("link_quality", HUD_TEXT_SAMPLES.link_quality.glyph, HUD_TEXT_SAMPLES.link_quality.fallback, HUD_TEXT_SAMPLES.link_quality.col, HUD_TEXT_SAMPLES.link_quality.row);
    drawHUDText("current_draw", HUD_TEXT_SAMPLES.current_draw.glyph, HUD_TEXT_SAMPLES.current_draw.fallback, HUD_TEXT_SAMPLES.current_draw.col, HUD_TEXT_SAMPLES.current_draw.row);
    drawHUDText("mah_drawn", HUD_TEXT_SAMPLES.mah_drawn.glyph, HUD_TEXT_SAMPLES.mah_drawn.fallback, HUD_TEXT_SAMPLES.mah_drawn.col, HUD_TEXT_SAMPLES.mah_drawn.row);
    drawHUDText("gps_sats", HUD_TEXT_SAMPLES.gps_sats.glyph, HUD_TEXT_SAMPLES.gps_sats.fallback, HUD_TEXT_SAMPLES.gps_sats.col, HUD_TEXT_SAMPLES.gps_sats.row);
    drawHUDText("vtx_channel", HUD_TEXT_SAMPLES.vtx_channel.glyph, HUD_TEXT_SAMPLES.vtx_channel.fallback, HUD_TEXT_SAMPLES.vtx_channel.col, HUD_TEXT_SAMPLES.vtx_channel.row);
    drawHUDText("home_distance", HUD_TEXT_SAMPLES.home_distance.glyph, HUD_TEXT_SAMPLES.home_distance.fallback, HUD_TEXT_SAMPLES.home_distance.col, HUD_TEXT_SAMPLES.home_distance.row);
    drawHUDText("speed", HUD_TEXT_SAMPLES.speed.glyph, HUD_TEXT_SAMPLES.speed.fallback, HUD_TEXT_SAMPLES.speed.col, HUD_TEXT_SAMPLES.speed.row);
    drawHUDText("flight_mode", HUD_TEXT_SAMPLES.flight_mode.glyph, HUD_TEXT_SAMPLES.flight_mode.fallback, HUD_TEXT_SAMPLES.flight_mode.col, HUD_TEXT_SAMPLES.flight_mode.row);
    drawHUDText("flight_time", HUD_TEXT_SAMPLES.flight_time.glyph, HUD_TEXT_SAMPLES.flight_time.fallback, HUD_TEXT_SAMPLES.flight_time.col, HUD_TEXT_SAMPLES.flight_time.row);
    drawHUDText("on_time", HUD_TEXT_SAMPLES.on_time.glyph, HUD_TEXT_SAMPLES.on_time.fallback, HUD_TEXT_SAMPLES.on_time.col, HUD_TEXT_SAMPLES.on_time.row);
    drawHUDText("warnings", HUD_TEXT_SAMPLES.warnings.glyph, HUD_TEXT_SAMPLES.warnings.fallback, HUD_TEXT_SAMPLES.warnings.col, HUD_TEXT_SAMPLES.warnings.row);
    drawHUDText("pilot_name", pilotLabel, pilotLabel, 12, 13);
    drawHUDText("craft_name", craftLabel, craftLabel, 12, 14);

    if (has("compass")) {
      const p = pos("compass", 12, 0);
      registerRect("compass", p.col, p.row, 7, 1);
      if (font) {
        drawText(ctx, font, `${C(0x18)}${C(0x1C)}${C(0x1A)}${C(0x1C)}${C(0x19)}${C(0x1C)}${C(0x1B)}`, p.col, p.row, renderScale, originX, originY, rowToGrid);
      } else {
        drawFallbackText(ctx, "N - E - S - W", p.col - 2, p.row, originX, originY, cellW, cellH, rowToGrid);
      }
    }

    if (has("crosshair")) {
      const p = pos("crosshair", 15, 8);
      registerRect("crosshair", p.col - 1, p.row, 3, 1);
      if (font) {
        const midCol = p.col;
        const midRow = rowToGrid(p.row);
        drawGlyph(ctx, font, 0x72, originX + (midCol - 1) * cellW, originY + midRow * cellH, renderScale);
        drawGlyph(ctx, font, 0x73, originX + midCol * cellW, originY + midRow * cellH, renderScale);
        drawGlyph(ctx, font, 0x74, originX + (midCol + 1) * cellW, originY + midRow * cellH, renderScale);
      } else {
        drawFallbackText(ctx, "+", p.col, p.row, originX, originY, cellW, cellH, rowToGrid);
      }
    }

    reusableGrid.rows = safeRows;
    reusableGrid.originX = originX;
    reusableGrid.originY = originY;
    reusableGrid.hudW = hudW;
    reusableGrid.hudH = safeH;
    reusableGrid.cellW = cellW;
    reusableGrid.cellH = cellH;
    reusableGrid.rowStep = cellH;
    reusableGrid.safeRows = safeRows;
    reusableGrid.safeTopRows = safeTopRows;

    return {
      elementOrder,
      elementRects,
      grid: reusableGrid,
    };
  }

  return {
    renderHud,
  };
}
