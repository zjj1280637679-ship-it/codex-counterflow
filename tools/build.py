"""Build the public renderer, three installable local marketplaces, and the demo site."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
PLUGIN = ROOT / "plugins/gpt-counterflow"
RT = PLUGIN / "runtime"
ART = PLUGIN / "packs"
SRC = ROOT / "src/renderer"
OUT = ROOT / "dist"
SITE = OUT / "site"
sys.path[:0] = list(map(str, [SRC, RT, ROOT / "demo"]))
import render_policy
import bridge
import packs


def read(file):
    return file.read_text("utf-8")


def write(file, data):
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(data, encoding="utf-8", newline="\n")


def join(names):
    return "\n".join(read(SRC / name) for name in names.split())


def insert(text, marker, value):
    if text.count(marker) != 1:
        raise ValueError(f"Expected one {marker}")
    return text.replace(marker, value, 1)


def render():
    js = join("surface.js choices.js settings.js media.js scenes.js playback.js motion.js")
    stage = join("depth.js primitives.js gravity.js modules.js crystal.js passage.js")
    fog = insert(read(SRC / "atmosphere.js"), "/* DEFAULT_ATMOSPHERE */",
                 packs.literal(json.loads(read(ART / "atmosphere.json"))))
    panel = read(SRC / "panel.html")
    for name, value in {
        "DISPLAY_STYLE": join("display.css"),
        "STAGE_STYLE": join("depth.css gravity.css choices.css"),
        "PACK_REGISTRY": "\n".join([render_policy.assemble(), join("registry.js"), fog]),
        "DEPTH_SCRIPT": stage,
    }.items():
        panel = insert(panel, "/* " + name + " */", value)
    # The Python reader consumes the same source limits as the panel.
    policy = RT / "selection_policy.py"
    head, tail = read(policy).split("# BEGIN OPTIONS\n")
    tail = tail.split("# END OPTIONS", 1)[1]
    rows = []
    for key, rule in render_policy.schema()["source"].items():
        bounds = rule["default"], rule["min"], rule["max"]
        rows.append(f"    {key!r}: {bounds!r},")
    selection = head + "# BEGIN OPTIONS\nOPTIONS = {\n" + "\n".join(rows) + "\n}\n# END OPTIONS" + tail
    return {RT/"terminal.js": js, RT/"panel.html": panel, policy: selection}


def default_skin(panel, spec):
    result, count = re.subn(r'data-default="[a-z-]+"', f'data-default="{spec["skin"]}"', panel)
    if count != 1:
        raise ValueError("Missing or ambiguous default skin")
    return result


def demo(folder, key, spec, online):
    # Remove the entire MCP transport before adding synthetic input.
    html = bridge.page(folder, offline=not online).rsplit("<script>", 1)[0]
    if "counterflow_read" in html or "tools/call" in html:
        raise RuntimeError("Unexpected transport in the public demo")
    html = default_skin(html, spec)
    html = insert(html, '<html lang="zh-CN"', f'<html lang="zh-CN" data-example="preview-{key}"')
    html = insert(html, '<title>GPT · 逆流画布</title>', f'<title>Counterflow / {key} · Demo</title>')
    if online:
        source = read(ROOT / "demo/assets.js")
        html = insert(html, "const captureBook=", source + "\nconst captureBook=")
    score = read(ROOT / "demo/score.json")
    if "</" in score or "<!--" in score:
        raise ValueError("Unsafe fixture")
    return html + "<script>\nconst score=" + score + "\n" + read(ROOT / "demo/play.js") + "\n</script></body></html>\n"


def archive(name, files):
    dest = OUT / (name + ".zip")
    with zipfile.ZipFile(dest, "w") as z:
        for key, data in sorted(files.items()):
            info = zipfile.ZipInfo(key)
            info.external_attr = 0o100644 << 16
            z.writestr(info, data, zipfile.ZIP_DEFLATED, 9)
    return dest


def catalog():
    editions = json.loads(read(ROOT / "editions.json"))
    ids = {f.parent.name for f in ART.glob("*/pack.json")}
    for spec in editions.values():
        selected = set(spec["packs"])
        if not selected <= ids or spec["skin"] not in selected | {"none"}:
            raise ValueError("Unknown pack or skin")
    return editions


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--check", action="store_true", help="Check generated files without writing")
    ap.add_argument("--renderer", action="store_true", help="Rebuild only the checked-in renderer")
    args = ap.parse_args()
    editions = catalog()
    generated = render()
    panel = generated[RT / "panel.html"]
    generated[RT / "panel.html"] = default_skin(panel, editions["levity"])
    generated[ART / "enabled.json"] = json.dumps(editions["levity"]["packs"], indent=2) + "\n"
    for path, data in generated.items():
        if args.check:
            if not path.exists() or read(path) != data:
                raise SystemExit(f"Rebuild required: {path.name}")
        else:
            write(path, data)
    if args.check or args.renderer:
        return
    OUT.mkdir(exist_ok=True)
    shutil.copytree(ROOT/"site", SITE, dirs_exist_ok=True)
    report, sums = {}, []
    market = ".agents/plugins/marketplace.json"
    prefix = "plugins/gpt-counterflow/"
    common = {market: (ROOT/market).read_bytes()}
    for file in [PLUGIN/"LICENSE", PLUGIN/"NOTICE", PLUGIN/".codex-plugin/plugin.json", PLUGIN/".mcp.json",
                 *RT.glob("*.py"), *RT.glob("*.js"), RT/"capture.json", ART/"atmosphere.json"]:
        common[file.relative_to(ROOT).as_posix()] = file.read_bytes()
    for file in ["LICENSE", "NOTICE", "INSTALL.md"]:
        common[file] = (ROOT/file).read_bytes()
    for key, spec in editions.items():
        files = dict(common)
        files[prefix+"runtime/panel.html"] = default_skin(panel, spec).encode()
        with tempfile.TemporaryDirectory() as td:
            folder = Path(td).resolve()
            shutil.copyfile(ART/"atmosphere.json", folder/"atmosphere.json")
            write(folder/"enabled.json", json.dumps(spec["packs"]) + "\n")
            for pack in spec["packs"]:
                shutil.copytree(ART/pack, folder/pack)
                if (folder/pack/"assets.json").exists():
                    write(SITE/"play/packs"/(pack+".json"), read(folder/pack/"assets.json"))
            found = [m["id"] for _,m,_ in packs.registered(folder)]
            if found != spec["packs"]:
                raise RuntimeError(f"Pack registration mismatch: {found}")
            for file in folder.rglob("*"):
                if file.is_file() and file.suffix in (".js",".json",".css",".html"):
                    files[prefix+"packs/"+file.relative_to(folder).as_posix()] = file.read_bytes()
            files["preview.html"] = demo(folder, key, spec, False).encode()
            write(SITE/"play"/(key+".html"), demo(folder, key, spec, True))
        result = archive("counterflow-" + key, files)
        digest = hashlib.sha256(result.read_bytes()).hexdigest()
        sums.append(digest + "  " + result.name)
        report[key] = {**spec, "bytes":result.stat().st_size, "sha256":digest}
        print(key, result.stat().st_size, "bytes", digest[:12])
    write(OUT/"SHA256SUMS.txt", "\n".join(sums)+"\n")
    write(SITE/"editions.json", json.dumps(report, indent=2) + "\n")
    write(SITE/".nojekyll", "")


if __name__ == "__main__":
    main()
