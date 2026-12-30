"""Pack the gallery for file:// use. Build the three editions first."""
from pathlib import Path
import hashlib
import json
import shutil
import zipfile
import urllib.parse

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
SITE = DIST / "site"
OUT = DIST / "gallery"


def write(name, data):
    file = OUT / name
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_bytes(data if isinstance(data, bytes) else data.encode("utf8"))
    return file


def main():
    data = json.loads((SITE / "editions.json").read_text("utf8"))
    files = []
    for key in data:
        with zipfile.ZipFile(DIST / f"counterflow-{key}.zip") as bundle:
            files.append(write(f"play/{key}.html", bundle.read("preview.html")))
    # Browsers block fetch and external subtitle requests across opaque file origins.
    # Keep the video as a separate seekable file, and inline just the small resources.
    code = (SITE / "site.js").read_text("utf8")
    marker = "fetch('editions.json').then(r=>r.json())"
    if code.count(marker) != 1:
        raise RuntimeError("Review the site's catalog loader")
    files.append(write("site.js", code.replace(marker, "Promise.resolve("+json.dumps(data)+")")))
    doc = (SITE / "index.html").read_text("utf8")
    for cue in (SITE/"subs").glob("*.vtt"):
        url = "data:text/vtt;charset=utf-8," + urllib.parse.quote(cue.read_text("utf8"))
        doc = doc.replace('src="subs/'+cue.name+'"', 'src="'+url+'"')
    files.append(write("index.html",doc))
    for f in ["copy.js","style.css","mark.svg"]:
        files.append(write(f,(SITE/f).read_bytes()))
    for f in (SITE/"media").glob("*"):
        if f.suffix in (".mp4",".jpg"):
            files.append(write("media/"+f.name,f.read_bytes()))
    for f in ["LICENSE","NOTICE"]:
        files.append(write(f,(ROOT/f).read_bytes()))
    output = DIST/"counterflow-gallery.zip"
    with zipfile.ZipFile(output,"w") as z:
        for file in sorted(files):
            item = zipfile.ZipInfo(file.relative_to(OUT).as_posix())
            item.external_attr = 0o100644 << 16
            z.writestr(item,file.read_bytes(),zipfile.ZIP_DEFLATED,7)
    # Ship exactly the films used by the gallery, even on a build without a local recording.
    films = [DIST/"counterflow.mp4", DIST/"levity-motion.mp4", DIST/"levity-flight.mp4"]
    for film in films:
        shutil.copyfile(SITE/"media"/film.name, film)
    assets = [DIST/f"counterflow-{key}.zip" for key in data] + [output, *films]
    sums = [hashlib.sha256(file.read_bytes()).hexdigest()+"  "+file.name for file in assets]
    (DIST/"SHA256SUMS.txt").write_bytes(("\n".join(sums)+"\n").encode())
    print(output.name, output.stat().st_size, "bytes")


if __name__=="__main__":
    main()
