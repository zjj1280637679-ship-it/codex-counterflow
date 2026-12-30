<div align="center">

[简体中文](README.md)　·　[English](README.en.md)　·　[日本語](README.ja.md)

# Counterflow · 逆流キャンバス

**コードの変化を追って、小さな白い竜が飛ぶ。**

[ブラウザで試す](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=ja#stage)　 ·　 [3 版の比較動画](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=ja#film)　 ·　 [プレビュー版を入手](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/tag/v0.12.0-preview.2)

<a href="https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=ja#stage">
  <picture>
    <source media="(max-width: 620px)" srcset="docs/levity.gif">
    <img src="docs/counterflow.gif" alt="麦畑を蝶が舞い、コードが浮かび上がる。灯台の点灯条件を書き換える行を白い竜の星が指し示す。">
  </picture>
</a>

[オフライン展示 · 3 版のデモと字幕動画](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.2/counterflow-gallery.zip)  ·  **index.html**

</div>

Counterflow はコミュニティが独自に開発した Codex 用の会話パネルです。新しい行は下から浮かび、上端に並びます。書き換え中の行は画面に残ります。読み取り時は原文を走査し、削除は赤、追加は緑で示します。画像も同じ巻物に並び、対応関係が明らかな場合は変更前後を比較できます。

## 三つの版

<p align="center">
<a href="https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=ja&edition=tape#stage"><img width="31%" alt="tape" src="site/media/tape.jpg"></a> &nbsp;
<a href="https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=ja&edition=zephyr#stage"><img width="31%" alt="zephyr" src="site/media/zephyr.jpg"></a> &nbsp;
<a href="https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=ja&edition=levity#stage"><img width="31%" alt="levity" src="site/media/levity.jpg"></a>
</p>

| 版 | 特徴 | ブラウザ | オフライン・プラグイン |
| --- | --- | --- | --- |
| **Tape** | 読み取り、編集、画像に集中できるシンプルな巻物。 | [試す](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=ja&edition=tape#stage) | [ZIP · 0.26 MiB](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.2/counterflow-tape.zip) |
| **Zephyr** | 麦畑と雲、蝶の動き。別の背景と重力ツールも収録。 | [試す](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=ja&edition=zephyr#stage) | [ZIP · 4.31 MiB](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.2/counterflow-zephyr.zip) |
| **Levity** | Zephyr に加え、白い竜と星が編集中の行を追います。 | [試す](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=ja&edition=levity#stage) | [ZIP · 7.73 MiB](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.2/counterflow-levity.zip) |

ZIP を展開して `preview.html` を開きます。オフライン再生にアカウントや Python は不要です。各版の導入方法は同梱の `INSTALL.md` にあります。画面内の操作とサンプルは中国語です。 · [SHA-256](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.2/SHA256SUMS.txt)

## 灯台に明かりを

[![灯台に明かりを](site/media/compare.jpg)](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=ja#film)

三つの画面で同じ架空のタスクを再生します。星が 2 行目を指し、点灯条件が `hour > 20` から `hour >= 18` に変わります。その後、昼と夕方の絵を比較します。ブラウザ上で時刻を制御して 30 fps で収録しました。実機の描画速度は測定していません。日本語、英語、中国語の字幕付きです。

[3 版の比較動画 · 00:27](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=ja#film)　 ·　 [MP4](https://github.com/zjj1280637679-ship-it/codex-counterflow/releases/download/v0.12.0-preview.2/counterflow.mp4)　 ·　 [WebVTT](site/subs/ja.vtt)

[**白竜の三つのしぐさ · 19 秒**](https://zjj1280637679-ship-it.github.io/codex-counterflow/media/levity-motion.mp4)

白竜は 9 秒の待機ループでまばたきをし、翼を伸ばします。読むときは指を上げ、書き換えるときは手のひらを前に出します。映像では一連の動作を通して見られます。プラグインでは手元のコマを進行に合わせて再生し、姿勢を保ったり元に戻したりします。竜だけをオフにもできます。

## Levity の導入

開発プレビュー版です。プラグイン、MCP Apps、会話パネル対応の Codex と、`python` で起動する Python 3.10 以上が必要です。サムネイル表示には同じ環境に Pillow を導入します。

```sh
codex plugin marketplace add zjj1280637679-ship-it/codex-counterflow@v0.12.0-preview.2
codex plugin add gpt-counterflow@counterflow
```

Codex を再起動し、会話の右パネルで「GPT · 逆流画布」を選びます。新しい会話で機密情報のないファイルを読んでください。会話 ID を特定できないときは待機します。

> **画面共有の前に** 歯車 → 取材を確認してください。端末上の作業記録、近くのコード、参照画像を使います。初期状態では複数の項目が有効です。出力の個人情報をすべて除去できる保証はありません。今後の入力を概要だけにするには「仅概况」を選びます。

[導入、プライバシー、削除とトラブル対応](INSTALL.md) · [Codex plugins](https://developers.openai.com/codex/plugins)

## 必要なモジュールだけを起動

MoE の疎な活性化から着想を得ています。設定に応じてモジュールを選び、会話パネルにはまずコードと設定を登録し、選択後にテクスチャを取得します。単一ファイルのオフライン版は素材を埋め込んでいます。追加のモデル呼び出しはありません。

```mermaid
flowchart LR
    A[Codex thread] --> B[Local filter] --> C[Rolling tape]
    C -->|playback| E[Levity]
    D[Pack registry] -->|scene| F[Zephyr]
    D -->|actor| E
    D -.->|standby| G[Mist / Horizon / Gravity]
```

ブラウザの新規環境では Levity が 5 個のモジュールを登録し、最初に長風と白竜の 2 個が動きます。別の背景を選ぶと 3 件目のテクスチャを取得します。背景と竜を外しても編集は続きます。起動数と通信を確認した結果で、GPU やメモリの削減率は測定していません。

## ビルドと検証

```sh
python -B tools/build.py --check
python -B tools/build.py
python -B tests/release.py
python -m http.server 8000 -d dist/site --bind 127.0.0.1
```

`http://127.0.0.1:8000/` を開きます。組み合わせは `editions.json`、描画のソースは `src/renderer/` です。作業の取得は端末内の保存形式に依存し、Windows 以外の実機パネルは未検証です。

[Architecture & tests](CONTRIBUTING.md) · [Apache-2.0](LICENSE) · [Attribution](NOTICE) · [Issues](https://github.com/zjj1280637679-ship-it/codex-counterflow/issues)
