<div align="center">

[简体中文](README.md)　·　[English](README.en.md)　·　[日本語](README.ja.md)

# Counterflow

**A scroll for Codex, with a little dragon that follows your edits.**

[Try in your browser](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=en#stage)　 ·　 [Compare flights](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=en#flight)　 ·　 [Watch the comparison](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=en#film)　 ·　 [Download preview](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/tag/v0.12.0-preview.3)

<a href="https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=en#stage">
  <picture>
    <source media="(max-width: 620px)" srcset="docs/levity.gif">
    <img src="docs/counterflow.gif" alt="A butterfly crosses the field as code rises. Levity’s star tracks the edit to the lighthouse switch.">
  </picture>
</a>

[Offline gallery · 3 demos and captioned video](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.3/counterflow-gallery.zip)  ·  **index.html**

</div>

Counterflow is an independent Codex thread panel. Lines float up from the bottom and dock at the top. An edit stays on the page until it finishes. Read events scan the source. Changes appear in red and green. Images take up space on the same scroll, with a wipe only when a before/after pair is known.

## Choose an edition

<p align="center">
<a href="https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=en&edition=tape#stage"><img width="31%" alt="tape" src="site/media/tape.jpg"></a> &nbsp;
<a href="https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=en&edition=zephyr#stage"><img width="31%" alt="zephyr" src="site/media/zephyr.jpg"></a> &nbsp;
<a href="https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=en&edition=levity#stage"><img width="31%" alt="levity" src="site/media/levity.jpg"></a>
</p>

| Edition | What changes | Browser | Offline + plugin |
| --- | --- | --- | --- |
| **Tape** | A quiet scroll for reading, scans, edits and images. | [Play](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=en&edition=tape#stage) | [ZIP · 0.26 MiB](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.3/counterflow-tape.zip) |
| **Zephyr** | Fields, drifting clouds and a butterfly. Includes alternate scenes and the gravity tool. | [Play](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=en&edition=zephyr#stage) | [ZIP · 4.31 MiB](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.3/counterflow-zephyr.zip) |
| **Levity** | Zephyr plus a dragon who drifts, jumps and warps while her star tracks the cursor. | [Play](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=en&edition=levity#stage) | [ZIP · 7.77 MiB](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.3/counterflow-levity.zip) |

Unzip and open `preview.html`. No account, network or Python is required for offline playback. The included `INSTALL.md` covers registering the selected edition in Codex. The canvas controls and sample content are in Chinese. · [SHA-256](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.3/SHA256SUMS.txt)

## The star moves first

Preview 2 on the left and Preview 3 on the right receive identical cues. Levity dips before she opens her wings. As files change, the star tracks the cursor while she waits for the first line of reading.

[![Side-by-side takeoff with a settling wing stroke on the right](docs/flight.gif)](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=en#flight)

[Slow motion & frame stepping](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=en#flight)　 ·　 [MP4 · 60 fps](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.3/levity-flight.mp4)　 ·　 [21 review notes](docs/flight.md)

At 17.3 seconds, watch the jump between fixed targets. The arc spans about 46 CSS pixels in both versions. The left uses one pose throughout the jump and the right uses 44. This recording uses a controlled clock. It does not measure live frame rate.

## Light the lighthouse

[![Light the lighthouse](site/media/compare.jpg)](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=en#film)

One synthetic task, three simultaneous takes. Watch the star move to line two and highlight the change from `hour > 20` to `hour >= 18`. Compare the day and evening images. Captured in a browser at 30 fps on a controlled clock. This shows the performance, without measuring native frame rate. Chinese, English and Japanese captions are available.

[Watch the comparison · 00:27](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=en#film)　 ·　 [MP4](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.3/counterflow.mp4)　 ·　 [WebVTT](site/subs/en.vtt)

[**Levity in motion · 19 seconds**](https://zjj1280637679-ship-it.github.io/codex-counterflow/media/levity-motion.mp4)

Levity blinks and stretches her wings over a nine-second idle loop. She points as she reads and casts as the edit lands. The film shows each gesture in full. The plugin plays local frames on cue, with separate holds and recoveries. You can switch the dragon off independently.

## Install Levity

Development preview for Codex builds with plugins, MCP Apps and thread panels. Python 3.10+ must be on the desktop process PATH as `python`. Install Pillow in that same environment for image thumbnails.

```sh
codex plugin marketplace add zjj1280637679-ship-it/codex-counterflow@v0.12.0-preview.3
codex plugin add gpt-counterflow@counterflow
```

Restart Codex and choose **GPT · 逆流画布** in the conversation’s right panel. Try reading a non-sensitive file in a new thread. The panel waits if it cannot identify the thread.

> **Before sharing your screen**, check the gear → 取材 (capture). The plugin reads local work records, selected nearby source lines and referenced images. Several fields are initially enabled. Filtering cannot guarantee removal of private data from arbitrary output. Use 仅概况 for summaries of future events.

[Install, privacy, uninstall and troubleshooting](INSTALL.md) · [Codex plugins](https://developers.openai.com/codex/plugins)

## A small active set

Inspired by sparse activation in MoE, a settings-based selector picks the packs. The native panel registers code and configuration first, then requests textures for selected packs. A single-file offline demo embeds its textures so it can work without a server. No extra model call is needed.

```mermaid
flowchart LR
    A[Codex thread] --> B[Local filter] --> C[Rolling tape]
    C -->|playback| E[Levity]
    D[Pack registry] -->|scene| F[Zephyr]
    D -->|actor| E
    D -.->|standby| G[Mist / Horizon / Gravity]
```

In a fresh browser fixture, Levity registers five packs and mounts two. The third texture request arrives after switching scenes. Remove the scene and actor, and the same scroll can still finish an edit. These observations describe requests and mounts. They do not measure GPU or memory savings.

## Build and verify

```sh
python -B tools/build.py --check
python -B tools/build.py
python -B tests/release.py
python -m http.server 8000 -d dist/site --bind 127.0.0.1
```

Visit `http://127.0.0.1:8000/`. The editions share `src/renderer/` and use `editions.json` for composition. Live capture depends on internal local storage and event formats. Native compatibility outside Windows has not been verified.

[Architecture & tests](CONTRIBUTING.md) · [Apache-2.0](LICENSE) · [Attribution](NOTICE) · [Issues](https://github.com/zjj1280637679-ship-it/codex-counterflow/issues)
