<div align="center">

[简体中文](README.md)　·　[English](README.en.md)　·　[日本語](README.ja.md)

# Counterflow · 逆流画布

**在对话旁，看见代码、图像和一只循着光标飞行的白龙。**

[在线试玩](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=zh#stage)　 ·　 [白龙飞行对照](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=zh#flight)　 ·　 [观看三版同屏](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=zh#film)　 ·　 [预览版下载](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/tag/v0.12.0-preview.3)

<a href="https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=zh#stage">
  <picture>
    <source media="(max-width: 620px)" srcset="docs/levity.gif">
    <img src="docs/counterflow.gif" alt="蝴蝶飞过麦田，代码上浮，白龙的浮游星指向正在改写的灯塔开关条件">
  </picture>
</a>

[离线图文站 · 含三版试玩和字幕视频](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.3/counterflow-gallery.zip)  ·  **index.html**

</div>

Counterflow 是一个由社区独立开发的 Codex 侧栏插件。新行从底部上浮，在顶端停靠。旧行写完再离开。读文件时扫过原文，改写时原地红删绿写。图片占用卷轴中的行位，明确知道新旧关系时才显示前后对照。

## 选一套画布

<p align="center">
<a href="https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=zh&edition=tape#stage"><img width="31%" alt="tape" src="site/media/tape.jpg"></a> &nbsp;
<a href="https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=zh&edition=zephyr#stage"><img width="31%" alt="zephyr" src="site/media/zephyr.jpg"></a> &nbsp;
<a href="https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=zh&edition=levity#stage"><img width="31%" alt="levity" src="site/media/levity.jpg"></a>
</p>

| 版本 | 同一引擎上的区别 | 浏览器 | 离线与安装包 |
| --- | --- | --- | --- |
| **Tape** | 纯纸带。文本、扫描、改写、图片，无附加场景。 | [试玩](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=zh&edition=tape#stage) | [ZIP · 0.26 MiB](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.3/counterflow-tape.zip) |
| **Zephyr** | 长风。麦浪、云影和蝶翼。可切换雾岭与云帆麦浪，附力场工具。 | [试玩](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=zh&edition=zephyr#stage) | [ZIP · 4.31 MiB](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.3/counterflow-zephyr.zip) |
| **Levity** | 包含长风版。浮游星对准字符，白龙独立慢飞、跳跃和传送。 | [试玩](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=zh&edition=levity#stage) | [ZIP · 7.77 MiB](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.3/counterflow-levity.zip) |

解压后打开 `preview.html`。离线版无需账号、网络或 Python。压缩包内的 `INSTALL.md` 说明了如何把对应版本接入 Codex。 · [SHA-256](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.3/SHA256SUMS.txt)

## 浮游星先走，白龙随后起飞

左边是预览版 2，右边是预览版 3。两边收到同一组信号。看右边的白龙先压低重心，再展翼跃起。换文件时，星星照常跟随光标，白龙等正文开始阅读才移动。

[![白龙先收身再展翼，两版并排播放](docs/flight.gif)](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=zh#flight)

[慢放与逐帧查看](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=zh#flight)　 ·　 [MP4 · 60 fps](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.3/levity-flight.mp4)　 ·　 [21 项审片记录](docs/flight.md)

约 17.3 秒处是定点跳跃。两版的横向弧宽都约为 46 个 CSS 像素。左边在整段跳跃中用了一个姿势，右边用了 44 个。影片以受控时钟导出，无法用来估算本机实时帧率。

## 点亮灯塔 · 从手记到测试

[![点亮灯塔 · 从手记到测试](site/media/compare.jpg)](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=zh#film)

三版运行同一个虚构任务。浮游星移向第二行，标出代码把开灯条件从 `hour > 20` 改为 `hour >= 18` 的位置，随后画布展示白天与黄昏的图片。视频由浏览器按 30 fps 受控时钟录制，提供中、英、日字幕。它展示演出效果，未测量原生面板帧率。

[观看三版同屏 · 00:27](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=zh#film)　 ·　 [MP4](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.3/counterflow.mp4)　 ·　 [WebVTT](site/subs/zh.vtt)

[**白龙的三段动作 · 19 秒**](https://zjj1280637679-ship-it.github.io/codex-counterflow/media/levity-motion.mp4)

白龙在九秒的待机循环里眨眼、舒展双翼。读到文件时抬指，改写时蓄力推掌，浮游星始终跟随实际落点。视频展示完整动作，插件在本地按事件选帧、停留和收招。可单独关闭角色。

## 安装白龙版

这是开发预览版。需要支持对话侧栏、插件和 MCP 应用的 Codex，以及能用 `python` 启动的 Python 3.10 以上环境。缩略图需在同一环境安装 Pillow。

```sh
codex plugin marketplace add zjj1280637679-ship-it/codex-counterflow@v0.12.0-preview.3
codex plugin add gpt-counterflow@counterflow
```

重启 Codex，打开对话右侧的「GPT · 逆流画布」。在新对话中请 Codex 读取几行无敏感内容的源码。没有可靠会话标识时，面板保持等待。

> **分享屏幕前**，先检查齿轮 → 取材。插件在本机读取当前会话的工作记录、可能的邻近源码和关联图片。默认开放多类字段。过滤无法保证删掉任意输出里的所有个人信息。选「仅概况」可减少后续显示内容。

[安装、隐私、卸载与排查](INSTALL.md) · [Codex plugins](https://developers.openai.com/codex/plugins)

## 让一小部分模块上场

借鉴 MoE 的稀疏激活思路。选择器直接读配置与用户选择。原生面板先登记模块脚本与配置，选中后再取对应贴图。单文件离线预览为免联网内嵌全部所需素材。这里没有额外的模型调用。

```mermaid
flowchart LR
    A[Codex thread] --> B[Local filter] --> C[Rolling tape]
    C -->|playback| E[Levity]
    D[Pack registry] -->|scene| F[Zephyr]
    D -->|actor| E
    D -.->|standby| G[Mist / Horizon / Gravity]
```

新开浏览器样例，白龙版登记 5 个模块，初始挂载长风和白龙 2 个。选另一套绘制场景后才发起第三份贴图请求。卸下场景与角色后，画布可继续改写原来的行。实测项是挂载与请求，未用它们推算内存或 GPU 节省比例。

## 源码与验证

```sh
python -B tools/build.py --check
python -B tools/build.py
python -B tests/release.py
python -m http.server 8000 -d dist/site --bind 127.0.0.1
```

访问 `http://127.0.0.1:8000/`。`editions.json` 定义三个组合，`src/renderer/` 存放分层源码。工作记录读取依赖客户端本地表结构和事件格式，Windows 以外的原生面板兼容性尚未验证。

[Architecture & tests](CONTRIBUTING.md) · [Apache-2.0](LICENSE) · [Attribution](NOTICE) · [Issues](https://github.com/zjj1280637679-ship-it/codex-counterflow/issues)
