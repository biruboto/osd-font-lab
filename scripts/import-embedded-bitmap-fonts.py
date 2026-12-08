"""Convert the reviewed BDF sources into OSD Font Lab overlays."""
import argparse
from hashlib import sha256
import importlib.util
import json
from pathlib import Path
import re


ROOT = Path(__file__).resolve().parents[1]
LIBRARY = 'embedded-bitmap-fonts'
DATA = ROOT / 'fonts/data' / LIBRARY
MANIFEST = ROOT / 'fonts' / f'manifest-{LIBRARY}.json'

# Use the same baseline and outline placement as the other bitmap library.
spec = importlib.util.spec_from_file_location('hoard_import', ROOT / 'scripts/import-hoard-fonts.py')
hoard = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hoard)
CELL = [hoard.CELL_W, hoard.CELL_H]
IMPORT_CODES = {ord(ch) for ch in hoard.audit.IMPORT_CHARS}


def read_bdf(data):
    # Only the ASCII subset is read from these reviewed Unicode and Latin BDFs.
    header, *blocks = data.decode('latin-1').split('\nSTARTCHAR ')
    metrics = dict(re.findall(r'^(\w+) (.*)$', header, re.MULTILINE))
    encoding = metrics['CHARSET_REGISTRY'].strip('"').lower()
    if encoding not in {'iso8859', 'iso10646'}:
        raise ValueError(f'Unsupported BDF charset: {encoding}')
    size = list(map(int, metrics['FONTBOUNDINGBOX'].split()[:2]))
    style = []
    weight = metrics['WEIGHT_NAME'].strip('"').title()
    if weight not in {'Medium', 'Regular', 'Normal'}:
        style.append(weight)
    if metrics['SLANT'].strip('"').lower() in {'i', 'o'}:
        style.append('Italic')

    glyphs = {}
    for block in blocks:
        properties, bitmap = block.split('\nBITMAP\n', 1)
        fields = dict(re.findall(r'^(\w+) (.*)$', properties, re.MULTILINE))
        code = int(fields['ENCODING'].split()[0])
        if code not in IMPORT_CODES:
            continue
        width, height, left, bottom = map(int, fields['BBX'].split())
        row_text = bitmap.split('ENDCHAR', 1)[0].splitlines()
        padding = -width % 8
        rows = [int(row, 16) >> padding for row in row_text]
        if len(rows) != height or any(row.bit_length() > width for row in rows):
            raise ValueError(f'Malformed BDF bitmap for U+{code:04X}')
        points = [(left + x, bottom + height - 1 - y)
                  for y, row in enumerate(rows) for x in range(width)
                  if row & (1 << (width - 1 - x))]
        if not points and code != 0x20:
            continue
        if points:
            xs, ys = zip(*points)
            bounds = [min(xs), min(ys), max(xs) + 1, max(ys) + 1]
        else:
            bounds = [0, 0, 0, 0]
        if chr(code) in glyphs:
            raise ValueError(f'Duplicate BDF codepoint U+{code:04X}')
        glyphs[chr(code)] = {
            'width': width, 'height': height, 'left': left, 'shift': bottom,
            'advance': int(fields['DWIDTH'].split()[0]), 'bounds': bounds, 'rows': rows,
        }
    return glyphs, size, style, metrics


def convert(data, family_name, *, x_shift=0):
    glyphs, size, style, metrics = read_bdf(data)
    missing = [ch for ch in hoard.audit.ALL_CASES if ch not in glyphs]
    if missing:
        return None, f'missing letters or digits ({"".join(missing)})'
    anchor = hoard.lettering_baseline(glyphs)
    cap_height = hoard.capital_height({'glyphs': glyphs, 'anchor': anchor})
    baseline = (CELL[1] + cap_height) // 2
    converted = {ch: hoard.convert_glyph(glyph, anchor, baseline) for ch, glyph in glyphs.items()}
    overflow = [ch for ch, glyph in converted.items() if glyph is None]
    if overflow:
        return None, f'outline exceeds the cell ({"".join(overflow)})'

    if x_shift:
        margin = hoard.STROKE_MARGIN
        for ch, glyph in converted.items():
            if not any(glyph['rows']):
                continue
            x = glyph['offset'][0] + x_shift
            if not margin <= x <= CELL[0] - margin - glyph['size'][0]:
                raise ValueError(f'{family_name} horizontal shift clips the outline for {ch!r}')
            glyph['offset'][0] = x

    # Fixed-width fonts may have bounding boxes wider than their advance.
    width = glyphs['H']['advance'] if metrics.get('SPACING', '').strip('"').lower() in {'m', 'c'} else size[0]
    label = ' '.join([family_name, *style, f'{width}×{size[1]}'])
    return {
        'name': label, 'cell': CELL,
        'glyphs': {f'U+{ord(ch):04X}': converted[ch] for ch in sorted(converted)},
        '_source': {'font': metrics['FONT'], 'bitmapSize': size, 'baseline': baseline,
                    'copyright': metrics.get('COPYRIGHT', '').strip('"')},
    }, None


def json_bytes(value, *, compact=False):
    options = {'separators': (',', ':')} if compact else {'indent': 2}
    return (json.dumps(value, ensure_ascii=False, **options) + '\n').encode('utf-8')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkout', type=Path, help='Local checkout of the pinned upstream revision')
    parser.add_argument('--check', action='store_true', help='Verify the existing JSON files')
    args = parser.parse_args()
    config = json.loads((ROOT / 'fonts/embedded-bitmap-sources.json').read_text(encoding='utf-8'))
    upstream = config['repository']
    commit = config['commit']
    manifest, outputs, seen = [], {}, {}
    for family, review in config['families'].items():
        license_file = f'{family}.txt'
        if not (DATA / 'licenses' / license_file).is_file():
            raise SystemExit(f'Missing reviewed notice: {license_file}')
        for source, entry in review['sources'].items():
            source_path = f'fonts/bitmap/{family}/{source}'
            data = (args.checkout / source_path).read_bytes().replace(b'\r\n', b'\n')
            if sha256(data).hexdigest() != entry['sha256']:
                raise SystemExit(f'{source_path} differs from the reviewed upstream bitmap')
            x_shift = entry.get('xShift', 0)
            font, rejection = convert(data, entry.get('name', review['name']), x_shift=x_shift)
            if rejection:
                print(f'Excluded {family}/{source}: {rejection}')
                continue
            glyph_key = json_bytes(font['glyphs'], compact=True)
            if glyph_key in seen:
                print(f'Excluded {family}/{source}: same overlay as {seen[glyph_key]}')
                continue
            seen[glyph_key] = source_path
            font_id = f'{family}-{Path(source).stem.lower()}'
            filename = f'{font_id}.json'
            target = DATA / filename
            if target in outputs:
                raise SystemExit(f'Duplicate output filename: {filename}')
            font['_source'].update({
                'path': source_path, 'commit': commit, 'repository': upstream,
                'license': review['license'], 'licenseFile': f'licenses/{license_file}',
            })
            if x_shift:
                font['_source']['xShift'] = x_shift
            manifest.append({'id': font_id, 'file': filename, 'name': font['name'], 'cell': CELL,
                             'glyphCount': len(font['glyphs']), 'hasUpper': True, 'hasLower': True,
                             'hasDigits': True, 'licenseFile': license_file})
            outputs[target] = json_bytes(font, compact=True)

    outputs[MANIFEST] = json_bytes(sorted(manifest, key=lambda entry: entry['name'].casefold()))
    extra = set(DATA.glob('*.json')) - outputs.keys()
    if extra:
        raise SystemExit(f'Stale overlay files: {", ".join(sorted(path.name for path in extra))}')
    for path, data in outputs.items():
        if args.check:
            if not path.is_file() or path.read_bytes().replace(b'\r\n', b'\n') != data:
                raise SystemExit(f'Stale generated file: {path.relative_to(ROOT)}')
        else:
            path.write_bytes(data)
    print(f'{len(manifest)} Embedded Bitmap Fonts')


if __name__ == '__main__':
    main()
