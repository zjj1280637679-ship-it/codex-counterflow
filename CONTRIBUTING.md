# Working on Counterflow

Find the object you want to change, then run the check for that surface. The marketplace in the repository includes the full Levity edition so a clone can be installed without a build step.

| Change | Start here | Check |
| --- | --- | --- |
| Thread scope and incremental reads | [feed.py](plugins/gpt-counterflow/runtime/feed.py), [journal.py](plugins/gpt-counterflow/runtime/journal.py) | Two synthetic threads in [protocol.py](tests/protocol.py) must stay separate. A mismatched binding must stop delivery. |
| Privacy and field selection | [capture.py](plugins/gpt-counterflow/runtime/capture.py), [worklog.py](plugins/gpt-counterflow/runtime/worklog.py) | A disabled event cannot fall back to a raw command. Test with artificial data only. |
| Text layout, concurrent motion | [motion.js](src/renderer/motion.js), [scenes.js](src/renderer/scenes.js) | Unfinished edits must stay visible. Reading must still work with every pack off. |
| Stage and packs | [registry.js](src/renderer/registry.js), [modules.js](src/renderer/modules.js), [packs.py](plugins/gpt-counterflow/runtime/packs.py) | Compare requested assets with mounted nodes in [stage.cjs](tests/stage.cjs). |
| Actor tracking | [playback.js](src/renderer/playback.js), [white-dragon](plugins/gpt-counterflow/packs/white-dragon) | Include every pose in a track, including the reduced-motion still. The actor follows projected geometry. Missing targets end the beam. Removing the actor leaves text intact. |
| UI and translations | [site](site), [captions](site/subs), [fixture](demo) | Check the three languages, narrow screens, playback chapters and download links. The plugin UI currently uses Chinese. |

## Inputs and boundaries

- `editions.json` describes which packs ship with each edition and the starting scene. The strip, environment and actor have separate lifetimes. A preset is a convenient starting selection.
- The selector is deterministic. The native app registers the enabled scripts and their configuration up front. Large texture payloads travel through `counterflow_assets` only when a corresponding pack mounts. The public browser sample fetches the equivalent data from this site. The offline ZIP includes a standalone HTML replay, with textures embedded for file access.
- The complete plugin can hold a larger pack catalog on disk. Activation counts are observable. They do not indicate resident bytes, GPU cost or guaranteed frame rate. The motion clock can trail the event source.
- Modules are trusted executable code. The pack folder is part of the installed plugin. Do not load scripts from a thread, a workspace file or an arbitrary URL. File filters cannot detect every secret.
- No Codex data goes into the website. The optional image decoder in the live plugin uses Pillow. The offline lighthouse story is synthetic. `demo/score.json` is the fixed replay, with embedded sample thumbnails. `demo/story.py` shows how to construct source events from the included pictures.

## Build

Use Python 3.10 or newer. Edit `src/renderer` and `src/expressive`, then rebuild. Commit both the sources and the generated runtime so people installing from Git can use the same files.

```sh
python -B tools/build.py --renderer
python -B tools/build.py --check
python -B tools/build.py
python -B tests/release.py
```

To package a fully offline copy of the gallery after building, use `python -B tools/gallery.py`. Open `dist/gallery/index.html` or distribute `dist/counterflow-gallery.zip`. This step also copies the three films into `dist/` and writes SHA-256 sums for all seven downloads.

The generated files are `runtime/panel.html`, `runtime/terminal.js`, the OPTIONS block of `runtime/selection_policy.py` and the full edition's `packs/enabled.json`. Other runtime files are sources. The full build writes three ZIPs, checksums and a static website under `dist/`. Each ZIP contains a local marketplace, one plugin configuration and preview.html. For a clean publication, use a fresh clone so dist contains no old files.

## Check the boundaries

```sh
python -B tests/release.py --codex
python -m http.server 8000 -d dist/site --bind 127.0.0.1
```

The optional Codex test installs and removes each edition inside a separate temporary CODEX_HOME. It uses an isolated SQLite fixture and does not read a live thread. In another terminal with Node.js, Playwright and Chrome available, run the stage test.

```sh
node tests/stage.cjs http://127.0.0.1:8000/
node tests/flight.cjs
```

The [flight study](docs/flight.md) uses fixed targets. Its Node test exercises the actor script without loading a session, including a moving file header, a lead from the star, an arc and a recovery. The exact pose counts describe this recording. The test allows different pose counts and checks the movement itself.

The three-edition comparison film can be re-rendered with Playwright, Chrome and FFmpeg via `node tools/film.cjs http://127.0.0.1:8000/`. It writes to dist. Its frame clock is synthetic. If you change the timing, update the subtitle cues and video chapters before publishing. For chapter seeking, use a static server supporting byte ranges.

For an issue, include the edition, client version, active pack names and a minimal synthetic example. Keep real session logs, screenshots of other conversations, personal paths and credentials private.

## 项目维护要点

- 改纸带先看 `src/renderer`，改套餐先看 `editions.json`。关闭全部扩展后仍要能独立阅读和改写。人物缺席不影响主流程。
- 变动来源、路径或筛选时，用两个独立模拟会话检验归属。原生观察、协议测试、离线样片分别记录。
- 角色和场景都可从设置中移除。观察当前挂载和贴图请求，另测性能。不要根据模块个数推算显存。
- 只公开为演示编写的数据。请勿上传私人会话、用户配置、密钥或真实工作日志。
