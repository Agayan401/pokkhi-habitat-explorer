"""Assemble only audited public assets; unpack checksum-verified illustration packs."""
import base64
import hashlib
import json
import os
import re
import shutil
import sys
from pathlib import Path

src = Path(__file__).parent
out = Path(sys.argv[1])
out.mkdir(exist_ok=False)
checksums = json.loads((src / 'checksums.json').read_text())
photo_catalogue_name = 'bird-photo-catalogue.js'
photo_catalogue_prefix = 'window.PokkhiPhotoCatalogue = '
photo_files = {}
photo_paths = set()

# The catalogue authenticates each unpacked JPEG in addition to the whole pack.
if photo_catalogue_name in checksums:
    catalogue_path = src / 'web' / photo_catalogue_name
    catalogue_bytes = catalogue_path.read_bytes()
    if hashlib.sha256(catalogue_bytes).hexdigest() != checksums[photo_catalogue_name]:
        raise ValueError(photo_catalogue_name)
    catalogue_text = catalogue_bytes.decode('utf-8').strip()
    if not catalogue_text.startswith(photo_catalogue_prefix) or not catalogue_text.endswith(';'):
        raise ValueError('Invalid photo catalogue')
    records = json.loads(catalogue_text[len(photo_catalogue_prefix):-1])
    for scientific_name, record in records.items():
        photo = record['thumb']
        if not re.fullmatch(r'bird-photos/[a-z-]+\.jpg', photo):
            raise ValueError(photo)
        if photo in photo_files or not re.fullmatch(r'[a-f0-9]{64}', record['sha256']):
            raise ValueError('Duplicate or invalid photo catalogue record: ' + scientific_name)
        photo_files[photo] = record['sha256']

def unpack_photos(pack_bytes):
    pack = json.loads(pack_bytes)
    if not isinstance(pack, dict):
        raise ValueError('Expected a photo pack object')
    for filename, encoded in pack.items():
        if not re.fullmatch(r'[a-z-]+\.jpg', filename):
            raise ValueError('Invalid photo filename')
        rel = 'bird-photos/' + filename
        if rel not in photo_files or rel in photo_paths:
            raise ValueError('Uncatalogued or duplicate illustration: ' + rel)
        data = base64.b64decode(encoded, validate=True)
        if not 1000 <= len(data) <= 150000 or not data.startswith(b'\xff\xd8') or not data.endswith(b'\xff\xd9'):
            raise ValueError('Invalid JPEG thumbnail: ' + rel)
        if hashlib.sha256(data).hexdigest() != photo_files[rel]:
            raise ValueError('Illustration checksum mismatch: ' + rel)
        target = out / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        photo_paths.add(rel)

for rel, digest in checksums.items():
    path = Path(rel)
    if path.is_absolute() or '..' in path.parts:
        raise ValueError(rel)
    source = path if path.parts[0] == 'data' else src / 'web' / path
    if path.parts[0] == 'data' and path.parts[1] not in ('habitat_tiles', 'habitat_900m_v1'):
        raise ValueError(rel)
    contents = source.read_bytes()
    if hashlib.sha256(contents).hexdigest() != digest:
        raise ValueError(rel)
    # Source packs are never sent to a visitor. Only their audited individual
    # photographs are emitted, so a search does not download unrelated photos.
    if path.parts[0] == 'bird-photo-packs':
        if len(path.parts) != 2 or not re.fullmatch(r'pack-[0-9]{3}\.json', path.name):
            raise ValueError(rel)
        unpack_photos(contents)
        continue
    target = out / path
    target.parent.mkdir(parents=True, exist_ok=True)
    try:
        os.link(source, target)
    except OSError:
        shutil.copyfile(source, target)

if photo_files.keys() != photo_paths:
    raise ValueError('Photo catalogue and assembled thumbnails do not match')
