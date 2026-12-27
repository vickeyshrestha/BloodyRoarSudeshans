"""Builds the itch.io browser version: one zip with index.html at its root.

    python scripts/build_itch.py                 -> Downloads/SudeshansRoar-itch/SudeshansRoar-web-<version>.zip
    python scripts/build_itch.py --out <dir>     -> <dir>/SudeshansRoar-web-<version>.zip (used by the itch workflow)

Same files as the Cloudflare web build (.assetsignore cuts), minus what only Cloudflare needs and minus
the single sprite files that are already inside the sprite bundles (assets/sprites/packs): the web build
reads sprites from the bundles, so the singles are never requested. That keeps the zip far under
itch.io's limits for HTML games (about 1,000 files and 500 MB unpacked). For the same reason each fighter's
story voice lines go in as one file, assets/story/<id>/voices.bin (read by story.js when BR_VOICE_PACKS is set).
Paths inside the zip always use forward slashes (itch.io serves from Linux).
"""
import json
import os
import re
import struct
import sys
import zipfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT_DIR = os.path.join(os.path.expanduser('~'), 'Downloads', 'SudeshansRoar-itch')

# already-compressed media: stored as is (deflating them only costs time)
STORED = {'.mp4', '.webp', '.jpg', '.jpeg', '.png', '.mp3', '.glb', '.bin', '.ktx2', '.woff2', '.gz'}
# never part of the itch build (in addition to .assetsignore)
EXTRA_SKIP = {'.cfpages', '.wrangler', '.claude', '.vscode', '.idea', '__pycache__'}


def load_ignore():
    pats = []
    with open(os.path.join(ROOT, '.assetsignore'), encoding='utf-8') as fh:
        for line in fh:
            line = line.strip()
            if line and not line.startswith('#'):
                pats.append(line.strip('/'))
    return pats


def skipped(rel, pats):
    parts = rel.split('/')
    if parts[0] in EXTRA_SKIP or any(p in EXTRA_SKIP for p in parts):
        return True
    for p in pats:
        if '/' in p:
            if rel == p or rel.startswith(p + '/'):
                return True
        elif p in parts:
            return True
    return False


def voice_pack(rels):
    index, blob = {}, b''
    for rel in rels:
        with open(os.path.join(ROOT, rel), 'rb') as fh:
            data = fh.read()
        index[os.path.basename(rel)] = [len(blob), len(data)]
        blob += data
    head = json.dumps(index, separators=(',', ':')).encode()
    return struct.pack('<I', len(head)) + head + blob


def main():
    with open(os.path.join(ROOT, 'index.html'), encoding='utf-8') as fh:
        m = re.search(r"BR_VERSION\s*=\s*'([^']+)'", fh.read())
    version = m.group(1) if m else 'dev'
    with open(os.path.join(ROOT, 'assets', 'sprites', 'packs', 'index.json'), encoding='utf-8') as fh:
        packed = set(json.load(fh)['keys'])

    out_dir = os.path.abspath(sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else OUT_DIR)
    pats = load_ignore()
    files = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        rel_dir = os.path.relpath(dirpath, ROOT).replace(os.sep, '/')
        rel_dir = '' if rel_dir == '.' else rel_dir
        dirnames[:] = sorted(d for d in dirnames if not skipped((rel_dir + '/' + d).lstrip('/'), pats)
                             and os.path.abspath(os.path.join(dirpath, d)) != out_dir)
        for name in sorted(filenames):
            rel = (rel_dir + '/' + name).lstrip('/')
            if skipped(rel, pats):
                continue
            # top-level game files only at the root (no repo docs / configs / scripts)
            if not rel_dir and not (name == 'index.html' or name.endswith('.js') or name.endswith('.css')):
                continue
            if rel_dir == 'assets/sprites' and name in packed:
                continue
            files.append(rel)

    # the story voices: one file per fighter (only when this release's story.js can read it)
    voices = {}
    story = os.path.join(ROOT, 'story.js')
    if os.path.exists(story) and 'BR_VOICE_PACKS' in open(story, encoding='utf-8').read():
        for rel in files:
            m = re.match(r'assets/story/(\w+)/\w+\.m4a$', rel)
            if m and m.group(1) != 'sfx':
                voices.setdefault(m.group(1), []).append(rel)
    inside = {rel for rels in voices.values() for rel in rels}
    count = len(files) - len(inside) + len(voices)

    total = sum(os.path.getsize(os.path.join(ROOT, f)) for f in files)
    biggest = max(files, key=lambda f: os.path.getsize(os.path.join(ROOT, f)))
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, f'SudeshansRoar-web-{version}.zip')
    with zipfile.ZipFile(out, 'w') as z:
        for who, rels in voices.items():
            z.writestr(f'assets/story/{who}/voices.bin', voice_pack(rels), compress_type=zipfile.ZIP_STORED)
        for rel in files:
            if rel in inside:
                continue
            if rel == 'index.html' and voices:
                with open(os.path.join(ROOT, rel), encoding='utf-8') as fh:
                    html = fh.read()
                if html.count('<head>') != 1:
                    raise SystemExit('index.html: no <head>')
                z.writestr(rel, html.replace('<head>', '<head>\n  <script>window.BR_VOICE_PACKS = 1;</script>'), compress_type=zipfile.ZIP_DEFLATED)
                continue
            ext = os.path.splitext(rel)[1].lower()
            z.write(os.path.join(ROOT, rel), rel,
                    compress_type=zipfile.ZIP_STORED if ext in STORED else zipfile.ZIP_DEFLATED)
    print(f'{count} files, {total / 1048576:.0f} MB unpacked, zip {os.path.getsize(out) / 1048576:.0f} MB')
    print(f'largest file: {biggest} ({os.path.getsize(os.path.join(ROOT, biggest)) / 1048576:.0f} MB)')
    print(out)
    if count > 1000 or total > 500 * 1048576:
        print('WARNING: over itch.io HTML limits (1,000 files / 500 MB)', file=sys.stderr)
        sys.exit(1)


if __name__ == '__main__':
    main()
