// js/modules/workspace-render.js
import { calculateSheetLayout, sheetPointToIndex } from "./sheet-layout.js?v=20261207-device-pixels";
import { maxFittingZoom, rasterScaleForZoom, sizePixelCanvas } from "./pixel-canvas.js";

export function createWorkspaceRenderer({
  getSheetZoom = () => "auto",
  getInspectorZoom = () => "auto",
  cssVar,
  pxColorViewer,
  getAccentColor = () => "#ffffff",
}) {
  const sheetLayouts = new WeakMap();

  function sizeSheetCanvas(canvas, width = 12, height = 18, glyphCount = 256) {
    const wrapper = canvas.parentElement;
    if (!wrapper?.clientWidth || !canvas.getClientRects().length) return null;
    // Header wrapping changes the sheet's top position on smaller laptops.
    // Budget from that position instead of a fixed header-height estimate.
    const viewportHeight = window.visualViewport?.height || window.innerHeight;
    const top = wrapper.getBoundingClientRect().top + window.scrollY;
    const availableHeight = Math.max(280, Math.floor(viewportHeight - top - 24));
    const maxHeight = `${availableHeight}px`;
    if (wrapper.style.maxHeight !== maxHeight) wrapper.style.maxHeight = maxHeight;
    const pixelRatio = window.devicePixelRatio || 1;
    const layout = calculateSheetLayout({ availableWidth: wrapper.clientWidth, availableHeight,
      glyphWidth: width, glyphHeight: height, glyphCount, zoom: getSheetZoom(), pixelRatio });
    sizePixelCanvas(canvas, layout.width, layout.height, pixelRatio);
    canvas.dataset.columns = String(layout.columns);
    canvas.dataset.rows = String(layout.rows);
    canvas.dataset.scale = String(layout.scale);
    // Match the visible sheet edges, including centered spare space and gutter.
    const panel = canvas.closest(".panel-result");
    const leftInset = Math.max(0, (wrapper.clientWidth - layout.width / pixelRatio) / 2);
    const insets = { "--sheet-left-inset": leftInset,
      "--sheet-right-inset": wrapper.offsetWidth - wrapper.clientWidth + leftInset };
    for (const [property, pixels] of Object.entries(insets)) {
      const value = `${pixels}px`;
      if (panel && panel.style.getPropertyValue(property) !== value) panel.style.setProperty(property, value);
    }
    sheetLayouts.set(canvas, layout);
    return layout;
  }

  function drawCellGridOverlay(ctx, layout) {
    const { cellWidth: cellW, cellHeight: cellH, columns: cols, rows } = layout;

    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 1;

    for (let c = 0; c <= cols; c++) {
      const x = (c === cols) ? (ctx.canvas.width - 0.5) : (c * cellW + 0.5);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ctx.canvas.height);
      ctx.stroke();
    }

    for (let r = 0; r <= rows; r++) {
      const y = (r === rows) ? (ctx.canvas.height - 0.5) : (r * cellH + 0.5);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(ctx.canvas.width, y);
      ctx.stroke();
    }

    ctx.restore();
  }

  function renderPlaceholderGrid(ctx, canvas, width = 12, height = 18, { showGrids } = {}) {
    const layout = sizeSheetCanvas(canvas, width, height);
    if (!layout) return;

    const matte = cssVar("--osd-matte", "#1f232b");
    ctx.fillStyle = matte;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (showGrids) {
      drawCellGridOverlay(ctx, layout);
    }
  }

  function reserveGridCanvasSpace(canvas, width = 12, height = 18) {
    sizeSheetCanvas(canvas, width, height);
  }

  function renderGrid(ctx, canvas, font, { showGrids, selectedSet } = {}) {
    const { glyphs, width, height } = font;
    const layout = sizeSheetCanvas(canvas, width, height, glyphs.length);
    if (!layout) return;
    const { rasterScale: scale, columns: cols } = layout;

    const matte = cssVar("--osd-matte", "#1f232b");
    ctx.fillStyle = matte;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    glyphs.forEach((glyph, i) => {
      const gx = i % cols;
      const gy = Math.floor(i / cols);
      const ox = gx * width * scale;
      const oy = gy * height * scale;

      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const v = glyph[y * width + x];
          ctx.fillStyle = pxColorViewer(v);
          ctx.fillRect(ox + x * scale, oy + y * scale, scale, scale);
        }
      }
    });

    if (showGrids) drawCellGridOverlay(ctx, layout);

    if (selectedSet && selectedSet.size) {
      ctx.save();
      ctx.strokeStyle = getAccentColor();
      ctx.lineWidth = 1;
      for (const idx of selectedSet) {
        const sgx = idx % cols;
        const sgy = Math.floor(idx / cols);
        const sx = sgx * font.width * scale;
        const sy = sgy * font.height * scale;
        const x = sx + 0.5;
        const y = sy + 0.5;
        let w = font.width * scale - 1;
        let h = font.height * scale - 1;

        // Keep outlines fully inside the canvas so edge-cell selection
        // doesn't appear clipped on the right/bottom at some sizes.
        const maxW = (canvas.width - 0.5) - x;
        const maxH = (canvas.height - 0.5) - y;
        if (w > maxW) w = maxW;
        if (h > maxH) h = maxH;
        if (w > 0 && h > 0) ctx.strokeRect(x, y, w, h);
      }
      ctx.restore();
    }
  }

  function drawZoomPixelGrid(ctx, cellW, cellH, zoomScale) {
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = 1;

    for (let x = 0; x <= cellW; x++) {
      const xx = x * zoomScale + 0.5;
      ctx.beginPath();
      ctx.moveTo(xx, 0);
      ctx.lineTo(xx, cellH * zoomScale);
      ctx.stroke();
    }

    for (let y = 0; y <= cellH; y++) {
      const yy = y * zoomScale + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, yy);
      ctx.lineTo(cellW * zoomScale, yy);
      ctx.stroke();
    }

    ctx.restore();
  }

  function snapZoomCanvasToIntegerScale(canvas, font) {
    if (!canvas || !font || !canvas.getClientRects().length) return;
    const wrapper = canvas.parentElement;
    const wrapperStyle = getComputedStyle(wrapper);
    const maxWidth = parseFloat(wrapperStyle.getPropertyValue("--inspector-max-width")) || Infinity;
    const available = wrapper.clientWidth - parseFloat(wrapperStyle.paddingLeft) - parseFloat(wrapperStyle.paddingRight);
    const targetW = Math.max(1, Math.floor(Math.min(available, maxWidth)));
    // Ignore hidden/unstable layout passes (e.g. switching from HUD mode)
    // so we don't shrink the inspector from an invalid width measurement.
    if (targetW <= font.width) return;
    const requested = getInspectorZoom();
    const inspector = canvas.closest(".sidecar");
    const bounds = inspector.getBoundingClientRect();
    const overhead = bounds.height - canvas.getBoundingClientRect().height;
    const viewportHeight = window.visualViewport?.height || window.innerHeight;
    const availableHeight = viewportHeight - (bounds.top + window.scrollY) - overhead - 24;
    const pixelRatio = window.devicePixelRatio || 1;
    const availableScale = Math.min(targetW / font.width, availableHeight / font.height);
    const maxScale = maxFittingZoom(4, 20, availableScale, pixelRatio);
    // Manual zoom must respect the same width and height budget as Auto.
    const cssScale = requested === "auto" ? maxScale : Math.max(4, Math.min(maxScale, Math.floor(Number(requested)) || 4));
    const rasterScale = rasterScaleForZoom(cssScale, pixelRatio);
    sizePixelCanvas(canvas, font.width * rasterScale, font.height * rasterScale, pixelRatio);
    canvas.dataset.scale = String(cssScale);
    canvas.dataset.maxScale = String(maxScale);
    return rasterScale;
  }

  function renderZoom(ctx, canvas, font, index, { showGrids } = {}) {
    const zoomScale = snapZoomCanvasToIntegerScale(canvas, font);
    if (!zoomScale) return;

    const { glyphs, width, height } = font;
    const glyph = glyphs[index];

    const matte = cssVar("--osd-matte", "#1f232b");
    ctx.fillStyle = matte;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const v = glyph[y * width + x];
        ctx.fillStyle = pxColorViewer(v);
        ctx.fillRect(x * zoomScale, y * zoomScale, zoomScale, zoomScale);
      }
    }

    if (showGrids) drawZoomPixelGrid(ctx, width, height, zoomScale);
  }

  function gridClickToIndex(e, canvas) {
    const layout = sheetLayouts.get(canvas);
    if (!layout) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    const x = (e.clientX - rect.left) * sx;
    const y = (e.clientY - rect.top) * sy;

    return sheetPointToIndex(x, y, layout);
  }

  function renderFontToSheetCanvas(font, exportScale = 3) {
    const W = font.width;
    const H = font.height;
    const gridCols = 16;
    const gridRows = 16;

    const canvas = document.createElement("canvas");
    canvas.width = gridCols * W * exportScale;
    canvas.height = gridRows * H * exportScale;

    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;

    const GRAY = "#808080";
    const WHITE = "#ffffff";
    const BLACK = "#000000";

    ctx.fillStyle = GRAY;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < 256; i++) {
      const g = font.glyphs[i];
      const gx = i % gridCols;
      const gy = Math.floor(i / gridCols);
      const ox = gx * W * exportScale;
      const oy = gy * H * exportScale;

      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const v = g[y * W + x];
          if (v === 1) continue;
          if (v === 2) ctx.fillStyle = WHITE;
          else if (v === 0 || v === 3) ctx.fillStyle = BLACK;
          else continue;
          ctx.fillRect(ox + x * exportScale, oy + y * exportScale, exportScale, exportScale);
        }
      }
    }

    return canvas;
  }

  return {
    getSheetLayout: (canvas) => sheetLayouts.get(canvas),
    gridClickToIndex,
    renderFontToSheetCanvas,
    renderGrid,
    renderPlaceholderGrid,
    renderZoom,
    reserveGridCanvasSpace,
    reserveZoomCanvasSpace: (canvas) => snapZoomCanvasToIntegerScale(canvas, { width: 12, height: 18 }),
  };
}
