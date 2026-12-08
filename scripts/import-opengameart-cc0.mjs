// Recover the native bitmaps from the reviewed pixel fonts. This does not use
// the browser's rescaling path for user-imported outline fonts.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '../js/vendor/opentype-2.0.0/opentype.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const id = 'opengameart-cc0';
const dataDir = path.join(root, 'fonts/data', id);
const review = JSON.parse(readFileSync(path.join(root, 'fonts/opengameart-cc0-sources.json'), 'utf8'));
const cell = [12, 18];
const [width, height] = cell;
const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const lower = 'abcdefghijklmnopqrstuvwxyz';
const digits = '0123456789';
const alphabet = ` !"#%&'()*+,-./${digits}:;<=>?@${upper}[\\]^_${lower}`;
const flatCapitals = 'HEILMNTXZ';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const glyphKey = ch => `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
const median = values => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];

function readFace(file) {
  const data = Uint8Array.from(readFileSync(file));
  const font = parse(data.buffer);
  const names = font.names.windows ?? font.names.macintosh ?? Object.values(font.names)[0];
  const name = field => names[field]?.en ?? Object.values(names[field] ?? {})[0];
  const glyphs = new Map();
  for (const ch of alphabet) {
    if (font.charToGlyphIndex(ch) > 0) glyphs.set(ch, font.charToGlyph(ch));
  }
  return { name, glyphs, unitsPerEm: font.unitsPerEm, hash: sha(data) };
}

function nativeGrid(glyphs, em) {
  const commands = [...glyphs.values()].flatMap(glyph => glyph.path.commands);
  if (commands.some(({ type }) => !['M', 'L', 'Z'].includes(type))) return undefined;
  const coordinates = [...new Set(commands.flatMap(({ type, x, y }) => type === 'Z' ? [] : [x, y]))];
  // The fonts use either an integer pixel step or an em divided by the native
  // size and quantized to font units. Use the coarsest matching grid.
  for (let size = 4; size <= 48; size++) {
    const ideal = em / size;
    const steps = [...new Set([ideal, Math.floor(ideal), Math.round(ideal)])];
    const fits = steps.map(step => {
      const errors = coordinates.map(n => Math.abs(n / step - Math.round(n / step)));
      return { step, worst: Math.max(...errors), total: errors.reduce((sum, error) => sum + error, 0) };
    }).filter(({ worst }) => worst < 1 / 12).sort((a, b) => a.total - b.total);
    if (fits.length) return { size, step: fits[0].step };
  }
}

function rasterize(glyph, step) {
  const edges = [];
  let first, last;
  for (const command of glyph.path.commands) {
    if (command.type === 'M') {
      first = last = [Math.round(command.x / step), Math.round(command.y / step)];
      continue;
    }
    const next = command.type === 'Z' ? first : [Math.round(command.x / step), Math.round(command.y / step)];
    if (last[0] !== next[0] && last[1] !== next[1]) throw new Error('Diagonal outline edge');
    if (last[1] !== next[1]) edges.push({ x: last[0], from: last[1], to: next[1] });
    last = next;
  }
  if (!edges.length) return undefined;
  const minX = Math.min(...edges.map(edge => edge.x));
  const maxX = Math.max(...edges.map(edge => edge.x));
  const minY = Math.min(...edges.flatMap(edge => [edge.from, edge.to]));
  const maxY = Math.max(...edges.flatMap(edge => [edge.from, edge.to]));
  const pixels = [];
  // An outline edge lies between pixels. Fill each pixel center by its winding
  // number so letter counters and overlapping contours retain their shapes.
  for (let y = maxY - 1; y >= minY; y--) {
    const crossings = edges.filter(({ from, to }) => Math.min(from, to) <= y && y < Math.max(from, to));
    for (let x = minX; x < maxX; x++) {
      const winding = crossings.reduce((n, edge) => edge.x > x ? n + Math.sign(edge.to - edge.from) : n, 0);
      if (winding) pixels.push([x, y]);
    }
  }
  return bitmapFromPixels(pixels, Math.round(glyph.advanceWidth / step));
}

function bitmapFromPixels(pixels, advance) {
  if (!pixels.length) return undefined;
  const left = Math.min(...pixels.map(([x]) => x));
  const right = Math.max(...pixels.map(([x]) => x)) + 1;
  const bottom = Math.min(...pixels.map(([, y]) => y));
  const top = Math.max(...pixels.map(([, y]) => y)) + 1;
  return { pixels, left, right, bottom, top, advance };
}

function recoverOutlineBody(bitmap, ch, shadowDepth) {
  const { left, right, bottom, top, pixels, advance } = bitmap;
  const minX = left - 1, maxX = right;
  const minY = bottom - 1, maxY = top;
  const pixelKey = (x, y) => `${x},${y}`;
  const stroke = new Set(pixels.map(([x, y]) => pixelKey(x, y)));
  const exterior = new Set([pixelKey(minX, minY)]);
  const queue = [[minX, minY]];
  // The glyph body is transparent inside this font's one-pixel ring. Use
  // four-way flood fill because some diagonals are only closed at the corners.
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;
      const key = pixelKey(nx, ny);
      if (stroke.has(key) || exterior.has(key)) continue;
      exterior.add(key);
      queue.push([nx, ny]);
    }
  }
  const body = [];
  for (let y = bottom; y < top; y++) {
    for (let x = left; x < right; x++) {
      const key = pixelKey(x, y);
      if (!stroke.has(key) && !exterior.has(key)) body.push([x, y]);
    }
  }
  // ThickPixels has a drop shadow extending one pixel below the ring.
  const bordersBody = ([x, y]) => body.some(([bx, by]) =>
    Math.abs(bx - x) <= 1 && by - y >= -1 && by - y <= 1 + shadowDepth);
  if (!body.length || !pixels.every(bordersBody)) {
    throw new Error(`Unexpected outline or shadow around ${JSON.stringify(ch)}`);
  }
  return bitmapFromPixels(body, advance);
}

function layout(face, grid, outline) {
  const raster = new Map();
  for (const [ch, glyph] of face.glyphs) {
    const bitmap = rasterize(glyph, grid.step);
    if (bitmap) raster.set(ch, outline ? recoverOutlineBody(bitmap, ch, outline.shadowDepth ?? 0) : bitmap);
  }
  const missing = [...upper + digits].filter(ch => !raster.has(ch));
  if (missing.length) return { reason: 'missing uppercase or digits', characters: missing.join('') };

  const capitals = [...flatCapitals].map(ch => raster.get(ch));
  const standingLine = median(capitals.map(glyph => glyph.bottom));
  const capHeight = median(capitals.map(glyph => glyph.top - standingLine));
  const baseline = Math.floor((height + capHeight) / 2);
  const startX = glyph => Math.floor((width - glyph.advance) / 2) + glyph.left;
  const capCenter = median(capitals.map(glyph => startX(glyph) + (glyph.right - glyph.left) / 2));
  const shift = Math.round(width / 2 - capCenter);
  const glyphs = {};
  const overflow = [];
  for (const [ch, bitmap] of raster) {
    const w = bitmap.right - bitmap.left;
    const h = bitmap.top - bitmap.bottom;
    const y = baseline - (bitmap.top - standingLine);
    if (w > width - 2 || y < 1 || y + h > height - 1) {
      overflow.push(ch);
      continue;
    }
    const x = Math.max(1, Math.min(width - w - 1, startX(bitmap) + shift));
    const rows = Array(h).fill(0);
    for (const [inkX, inkY] of bitmap.pixels) rows[bitmap.top - inkY - 1] |= 1 << (bitmap.right - inkX - 1);
    glyphs[glyphKey(ch)] = { offset: [x, y], size: [w, h], rows };
  }
  if (overflow.length) return { reason: 'outline exceeds the cell', characters: overflow.join('') };
  if (!raster.has(' ') && face.glyphs.has(' ')) {
    glyphs[glyphKey(' ')] = { offset: [width / 2 - 1, baseline - 1], size: [1, 1], rows: [0] };
  }
  return { baseline, glyphs: Object.fromEntries(Object.entries(glyphs).sort()), hasLower: [...lower].every(ch => raster.has(ch)) };
}

function sourceFor(relative, face, dir) {
  if (Object.hasOwn(review.nimble.fonts, relative)) {
    const author = review.nimble.fonts[relative];
    if (author === null) return undefined;
    return { author, url: review.nimble.url, name: path.basename(relative, '.ttf') };
  }
  if (relative.startsWith('NotJamFontPack/')) {
    const license = path.join(dir, path.dirname(relative), 'Licence.txt');
    if (existsSync(license) && sha(readFileSync(license).toString('utf8').replace(/\r\n/g, '\n')) === review.notJam.licenseSha256) {
      return { author: 'Not Jam', url: review.notJam.url, name: review.notJam.names[path.basename(relative)] };
    }
  }
  if (!relative.includes('/') && face.name('designer') === 'SpicyGame Studios' && face.name('license')?.startsWith('Creative Commons Zero v1.0')) {
    return { author: 'SpicyGame Studios', url: review.spicy.url };
  }
}

function writeOutput(filename, text, check) {
  if (check) {
    if (!existsSync(filename) || readFileSync(filename, 'utf8').replace(/\r\n/g, '\n') !== text) {
      throw new Error(`Stale output ${path.relative(root, filename)}`);
    }
  } else {
    mkdirSync(path.dirname(filename), { recursive: true });
    writeFileSync(filename, text);
  }
}

function main(dir, check) {
  const license = readFileSync(path.join(dir, review.notJam.licenseSample), 'utf8').replace(/\r\n/g, '\n');
  if (sha(license) !== review.notJam.licenseSha256) throw new Error('Unexpected CC0 source notice');
  const sources = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.toLowerCase().endsWith('.ttf'))
    .map(entry => path.relative(dir, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'))
    .sort();
  const candidates = [], results = new Map();
  for (const relative of sources) {
    const face = readFace(path.join(dir, relative));
    const source = sourceFor(relative, face, dir);
    if (!source) {
      results.set(relative, { omitted: 'CC0 provenance pending' });
      continue;
    }
    const grid = nativeGrid(face.glyphs, face.unitsPerEm);
    if (!grid) {
      results.set(relative, { omitted: 'no native pixel grid confirmed' });
      continue;
    }
    const outline = review.outlineOnly[relative];
    if (outline && face.hash !== outline.sha256) throw new Error(`Unreviewed outline source ${relative}`);
    const fitted = layout(face, grid, outline);
    if (fitted.reason) {
      results.set(relative, { omitted: fitted.reason, characters: fitted.characters, nativeEm: grid.size });
      continue;
    }
    const name = source.name ?? (face.name('fullName') ?? path.basename(relative, '.ttf')).replace(/ (Medium|Regular)$/, '');
    candidates.push({ relative, name, source, hash: face.hash, grid, fitted, outline });
  }

  const outputs = new Map(), seen = new Map(), manifest = [], credits = new Map();
  candidates.sort((a, b) => a.grid.size - b.grid.size || a.relative.localeCompare(b.relative, 'en'));
  for (const { relative, name, source, hash, grid, fitted, outline } of candidates) {
    const { glyphs, baseline, hasLower } = fitted;
    const match = sha(JSON.stringify(glyphs));
    if (seen.has(match)) {
      results.set(relative, { omitted: 'identical OSD glyphs', sameAs: seen.get(match), nativeEm: grid.size });
      continue;
    }
    const fontId = path.basename(relative, '.ttf').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const file = `${fontId}.json`;
    if (outputs.has(file)) throw new Error(`Duplicate overlay filename ${file}`);
    const licenseFile = 'cc0.txt';
    const restoration = outline ? { outlineRemoved: true } : {};
    if (outline?.shadowDepth) restoration.shadowRemoved = true;
    const provenance = { path: relative, sha256: hash, author: source.author, url: source.url,
      license: 'CC0-1.0', licenseFile: `licenses/${licenseFile}`, nativeEm: grid.size, baseline, ...restoration };
    outputs.set(file, { name, cell, glyphs, _source: provenance });
    seen.set(match, relative);
    manifest.push({ id: fontId, file, name, cell, glyphCount: Object.keys(glyphs).length,
      hasUpper: true, hasLower, hasDigits: true, licenseFile });
    credits.set(name, source);
    results.set(relative, { imported: file, nativeEm: grid.size, ...restoration });
  }

  if (!manifest.length) throw new Error('No reviewed fonts qualified');
  for (const dirent of existsSync(dataDir) ? readdirSync(dataDir, { withFileTypes: true }) : []) {
    if (dirent.isFile() && dirent.name.endsWith('.json') && !outputs.has(dirent.name)) {
      throw new Error(`Stale overlay ${dirent.name}`);
    }
  }
  const serialize = (value, indent) => `${JSON.stringify(value, null, indent)}\n`;
  manifest.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
  for (const [file, value] of outputs) writeOutput(path.join(dataDir, file), serialize(value), check);
  writeOutput(path.join(root, 'fonts', `manifest-${id}.json`), serialize(manifest, 2), check);
  writeOutput(path.join(root, 'docs', `${id}-audit.json`), serialize(Object.fromEntries(sources.map(src => [src, results.get(src)])), 2), check);

  const notice = 'OpenGameArt CC0 in OSD Font Lab\n\nThe following faces are published under CC0 1.0 Universal.\nhttps://creativecommons.org/publicdomain/zero/1.0/\n\n' +
    'OSD Font Lab recovered the supported Latin glyphs at native pixel size and placed them in 12 x 18 OSD cells.\n\n' +
    'OSD Font Lab recovered the glyph bodies inside the original outlines of Nano Square Outline and ThickPixels so it can draw its own stroke. ThickPixels also had its drop shadow removed.\n\n' +
    manifest.map(({ name }) => {
      const { author, url } = credits.get(name);
      return `${name} by ${author}\n${url}`;
    }).join('\n\n') + '\n\nCC0 1.0 Universal legal code\n\n' + license.trimEnd() + '\n';
  writeOutput(path.join(dataDir, 'licenses/cc0.txt'), notice, check);
  console.log(`${manifest.length} of ${sources.length} font files in OpenGameArt CC0`);
}

const args = process.argv.slice(2);
const dir = args.find(arg => arg !== '--check') ?? path.join(root, 'cc0 pixel');
main(path.resolve(dir), args.includes('--check'));
