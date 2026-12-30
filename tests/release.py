"""Exercise each distribution in its own temporary Codex home. Never read the user's threads."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT/"dist"
PRESETS = json.loads((ROOT/"editions.json").read_text("utf-8"))


def check(key, spec, use_cli):
    archive = DIST/("counterflow-"+key+".zip")
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    assert digest + "  " + archive.name in (DIST/"SHA256SUMS.txt").read_text("utf-8").splitlines()
    with tempfile.TemporaryDirectory(dir=DIST) as tmp:
        root, home = Path(tmp)/"release", Path(tmp)/"codex"
        home.mkdir()
        with zipfile.ZipFile(archive) as z:
            assert all(not Path(s).is_absolute() and ".." not in Path(s).parts for s in z.namelist())
            z.extractall(root)
        env = dict(os.environ, CODEX_HOME=str(home), LOCALAPPDATA=str(home/"Local"), PYTHONDONTWRITEBYTECODE="1")
        env.pop("CODEX_THREAD_ID", None)
        def codex(*args):
            data = subprocess.check_output(["codex", *args, "--json"], cwd=root, env=env, timeout=45)
            return json.loads(data)
        plugin = root/"plugins/gpt-counterflow"
        if use_cli:
            assert codex("plugin","marketplace","add",".")["marketplaceName"] == "counterflow"
            info = codex("plugin","add","gpt-counterflow@counterflow")
            plugin = Path(info["installedPath"])
            assert plugin.resolve().is_relative_to(home.resolve())
            server = next(s for s in codex("mcp","list") if s["name"]=="gpt_counterflow")
            assert Path(server["transport"]["cwd"]).resolve() == plugin.resolve() and server["enabled"]
        packs = plugin/"packs"
        assert json.loads((packs/"enabled.json").read_text("utf-8")) == spec["packs"]
        assert sorted(p.name for p in packs.iterdir() if p.is_dir()) == sorted(spec["packs"])
        preview = (root/"preview.html").read_text("utf-8")
        assert "counterflow_read" not in preview and "tools/call" not in preview and "fetch(" not in preview
        assert 'data-default="'+spec["skin"]+'"' in preview
        subprocess.run([sys.executable,"-B",str(ROOT/"tests/protocol.py"),str(plugin)], env=env,
                       cwd=root,check=True,timeout=35)
        if use_cli:
            codex("plugin","remove","gpt-counterflow@counterflow")
            codex("plugin","marketplace","remove","counterflow")
        print("OK",key,archive.stat().st_size)


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--codex",action="store_true",help="Also register, install, and remove in a fresh CODEX_HOME")
    args=parser.parse_args()
    for key, spec in PRESETS.items():
        check(key,spec,args.codex)
