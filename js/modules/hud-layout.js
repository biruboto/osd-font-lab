import { maxFittingZoom, rasterScaleForZoom, sizePixelCanvas } from "./pixel-canvas.js";

export const HUD_COLUMNS = 30;
export const HUD_ROWS = 16;

export function calculateHudLayout({ availableWidth, availableHeight = Infinity, glyphWidth = 12, glyphHeight = 18, zoom = "auto", pixelRatio = 1 }) {
  const availableScale = Math.min(availableWidth / (HUD_COLUMNS * glyphWidth), availableHeight / (HUD_ROWS * glyphHeight));
  const maxScale = maxFittingZoom(1, 3, availableScale, pixelRatio);
  const requested = Number(zoom);
  const scale = Number.isInteger(requested) && requested >= 1 ? Math.min(requested, maxScale) : maxScale;
  const rasterScale = rasterScaleForZoom(scale, pixelRatio);
  const cellWidth = glyphWidth * rasterScale;
  const cellHeight = glyphHeight * rasterScale;
  return { scale, rasterScale, maxScale, columns: HUD_COLUMNS, rows: HUD_ROWS, cellWidth, cellHeight,
    width: HUD_COLUMNS * cellWidth, height: HUD_ROWS * cellHeight };
}

// The fixed HUD grid can scroll on a viewport narrower than its minimum width.
export function fitHudCanvas(canvas, ctx, font, zoom = "auto") {
  const wrapper = canvas.parentElement;
  if (!wrapper?.clientWidth || !canvas.getClientRects().length) return null;
  const panel = canvas.closest('.panel-result');
  const current = canvas.getBoundingClientRect();
  const panelBounds = panel?.getBoundingClientRect();
  const overhead = panelBounds ? panelBounds.height - current.height : 0;
  const top = (panelBounds?.top ?? current.top) + window.scrollY;
  const viewportHeight = window.visualViewport?.height || window.innerHeight;
  const pixelRatio = window.devicePixelRatio || 1;
  const layout = calculateHudLayout({ availableWidth: wrapper.clientWidth,
    availableHeight: viewportHeight - top - overhead - 12,
    glyphWidth: font?.width || 12, glyphHeight: font?.height || 18, zoom, pixelRatio });
  sizePixelCanvas(canvas, layout.width, layout.height, pixelRatio);
  canvas.dataset.scale = String(layout.scale);
  canvas.dataset.maxScale = String(layout.maxScale);
  canvas.dataset.columns = String(layout.columns);
  canvas.dataset.rows = String(layout.rows);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  return layout;
}
