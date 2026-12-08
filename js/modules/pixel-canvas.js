// Convert nominal CSS zoom to whole device pixels per glyph pixel.
export function rasterScaleForZoom(zoom, pixelRatio) {
  return Math.max(1, Math.round(zoom * pixelRatio));
}

export function maxFittingZoom(min, max, availableScale, pixelRatio) {
  const limit = availableScale * pixelRatio;
  while (max > min && rasterScaleForZoom(max, pixelRatio) > limit) max--;
  return max;
}

export function sizePixelCanvas(canvas, width, height, pixelRatio) {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  // Match the display box to the backing raster to avoid a fractional paint scale.
  // Round up at subpixel precision so layout quantization can't shorten an edge.
  const cssSize = pixels => `${Math.ceil(pixels / pixelRatio * 64) / 64}px`;
  canvas.style.width = cssSize(width);
  canvas.style.height = cssSize(height);
  // Centered canvases can land between device pixels even at the correct size.
  canvas.style.position = "relative";
  canvas.style.left = "0";
  canvas.style.top = "0";
  const { left, top } = canvas.getBoundingClientRect();
  const snap = position => (Math.round(position * pixelRatio) - position * pixelRatio) / pixelRatio;
  canvas.style.left = `${snap(left)}px`;
  canvas.style.top = `${snap(top)}px`;
}
