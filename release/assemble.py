"""Assemble only audited public assets. No archive or observation tile fallback."""
import os,hashlib,shutil,json,sys
from pathlib import Path
src=Path(__file__).parent
out=Path(sys.argv[1])
out.mkdir(exist_ok=False)
for rel,digest in json.loads((src/'checksums.json').read_text()).items():
    path=Path(rel)
    if path.is_absolute() or '..' in path.parts:raise ValueError(rel)
    source=path if path.parts[0]=='data' else src/'web'/path
    if path.parts[0]=='data' and path.parts[1] not in ('habitat_tiles','habitat_900m_v1'):raise ValueError(rel)
    if hashlib.sha256(source.read_bytes()).hexdigest()!=digest:raise ValueError(rel)
    target=out/path
    target.parent.mkdir(parents=True,exist_ok=True)
    try: os.link(source,target)
    except OSError: shutil.copyfile(source,target)
