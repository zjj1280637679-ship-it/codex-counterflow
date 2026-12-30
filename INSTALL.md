# Counterflow · 逆流画布

[中文](#中文) · [English](#english) · [日本語](#日本語) · [GitHub](https://github.com/zjj1280637679-ship-it/codex-counterflow) · [Demo](https://zjj1280637679-ship-it.github.io/codex-counterflow/)

## 中文

**离线试玩**　完整解压任一发行包，双击 `preview.html`。这是循环播放的虚构灯塔任务，无须安装 Codex、Python 或联网。齿轮可调明暗和行数。场景版可切换皮肤，白龙版可卸下角色。

**对话侧栏**　面向本机运行的 Codex，需要支持插件、MCP 应用和对话面板的客户端。开发验证环境为 Windows。先确认 Codex 的启动环境能找到 `python`（3.10 以上），并且有 `codex plugin` 命令。图片缩略图可选装 Pillow。仅有 `python3` 命令时，可在注册前修改解压目录内 `plugins/gpt-counterflow/.mcp.json` 的 command 为该命令或 Python 的完整路径。

在含有本说明与 `.agents` 的解压目录，运行下方两条命令。三个版本使用相同插件标识，选一个安装，保留源目录。重启 Codex，在对话右侧的打开菜单中选择「GPT · 逆流画布」。首次测试请在新对话中读取一段无敏感内容的代码。只有兼容的客户端传入当前会话标识、且本地工作记录可用时，实时纸带才会收到数据。侧栏没有信号时不会伪造工作。

**隐私**　插件只读本地工作记录和部分相关文件，默认显示多种字段。代码、终端输出或缩略图仍可能暴露私人信息。投屏前检查齿轮 → 取材 → 仅概况或全关。更改取材从下一批起生效。敏感时关闭面板，勿把过滤当作保密保证。偏好设置单独保存在本机。勿安装不受信任的脚本包。

## English

**Offline**　Extract a release ZIP and open `preview.html`. A fictional lighthouse task plays locally in a loop. No Python, Codex, account or network is needed. The gear changes the theme and row count. The panel UI and sample task are in Chinese.

**Live**　Use a desktop build with plugins, MCP Apps and thread panels. The development environment was Windows. The Codex process must find Python 3.10+ as `python`. Pillow is optional for thumbnails. With only `python3` on your PATH, change the command in `plugins/gpt-counterflow/.mcp.json` before registration. Run the two commands below in the extracted directory containing this file and `.agents`. Keep the directory. Install one edition at a time. Restart Codex, open the conversation’s right panel and select **GPT · 逆流画布**. Try reading a non-sensitive file in a new conversation. A real thread ID and compatible local work records are required. The live panel never substitutes the demo for missing input.

**Privacy**　The live plugin reads local work records and selected files referenced by events. Commands, source and thumbnails can reveal private information despite filtering. Before sharing, inspect the gear → 取材 (capture) → 仅概况 (summary) or 全关 (off). Changes affect future batches. Close the view if sensitive content is already visible. Preferences are saved separately on this machine. Install only trusted packs.

## 日本語

**オフライン**　配布 ZIP を展開して `preview.html` を開くと、架空の灯台タスクを繰り返し再生します。Codex、Python、ネット接続は不要です。歯車で昼夜や行数を変えられます。画面内の操作とサンプルは中国語です。

**会話パネル**　プラグイン、MCP Apps、会話パネル対応のデスクトップ版が必要です。開発環境は Windows です。Codex から `python` で Python 3.10 以上を起動できるようにしてください。画像のサムネイルには Pillow を使います。`python3` のみの場合は登録前に `plugins/gpt-counterflow/.mcp.json` の command を変更できます。展開したフォルダー内で下の二つのコマンドを実行し、元のフォルダーを残してください。同時に導入するのは一つの版です。Codex を再起動し、会話の右パネルから「GPT · 逆流画布」を開きます。新しい会話で機密情報のないファイルを読み、動作を確認します。実際の会話 ID と互換性のあるローカル履歴が必要です。入力がない場合にデモで代用することはありません。

**プライバシー**　ローカルの作業記録と関連ファイルの一部を読み込みます。コマンド出力、コード、画像には個人情報が残る場合があります。画面共有の前に歯車 → 取材 → 仅概况（概要のみ）または 全关（オフ）を確認してください。変更は次の入力から適用されます。設定は端末に保存されます。信頼できるパックだけを使用してください。

## ZIP → Codex

```sh
codex plugin marketplace add .
codex plugin add gpt-counterflow@counterflow
```

## 可选图片支持 · Optional thumbnails · 画像の表示

```sh
python -m pip install Pillow
```

## 检查 · Check · 確認

```sh
python --version
codex plugin list
codex mcp list
```

Look for **gpt_counterflow**. The app uses display-only tools, so a CLI installation alone cannot display the panel. Inspect your current conversation, the availability of the right-side app entry point and the capture settings before reporting an issue.

## 卸载或换版前 · Remove or switch · 削除・切替

```sh
codex plugin remove gpt-counterflow@counterflow
codex plugin marketplace remove counterflow
```

This leaves other marketplaces and your local preferences alone. This preview uses the Codex storage files `thread_history_1.sqlite`, `state_5.sqlite` and session records when available. Field selections are stored in `Counterflow-Preview/choices` under the local application data directory. Display settings use the panel's local storage.

[Codex plugins](https://developers.openai.com/codex/plugins) · [Report a problem](https://github.com/zjj1280637679-ship-it/codex-counterflow/issues)
