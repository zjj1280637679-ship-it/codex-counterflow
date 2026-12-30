# Levity · 白龙飞行审片 · 飛行の観察

[慢放与逐帧](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=zh#flight) · [Slow motion](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=en#flight) · [コマ送り](https://zjj1280637679-ship-it.github.io/codex-counterflow/?lang=ja#flight)

**A** [Preview 2](https://github.com/zjj1280637679-ship-it/codex-counterflow/tree/v0.12.0-preview.2) · **B** [Preview 3](https://github.com/zjj1280637679-ship-it/codex-counterflow/tree/v0.12.0-preview.3)

The first 12.93 seconds use a simulated lighthouse edit. Fixed targets follow. In both takes, the star responds immediately to the active character. The new dragon finishes a wing stroke even if another line arrives. Try the jump at 17.27 s. The arc had almost the same width before the change.

前半段两版同步播放模拟任务，后半段逐个给出固定目标。看 7.5 秒处文件切换时的反应，再看 17.27 秒处的跳跃。弧线宽度几乎没变，变化在起跳前的压低、翼尖展开的时机和落点后的回稳。

前半は架空の灯台タスク、後半は固定した目標です。7.5 秒付近のファイル切替と 17.27 秒付近のジャンプを見比べてください。星と白竜が動き始める順番や、着地してから翼を閉じるタイミングに注目してください。

## Observations · 观察值 · 観測結果

| Controlled sample · 受控样本 · 固定条件 | A | B |
|---|---:|---:|
| Jump duration in 60 Hz samples · 中跳采样数 · ジャンプのコマ数 | 35 | 57 |
| Distinct poses in that jump · 中跳姿势数 · 異なるポーズ | 1 | 44 |
| Horizontal span · 横向弧宽 · 弧の横幅 (CSS px) | 45.61 | 45.61 |
| Initial dip · 起跳下沉 · 踏み込み (CSS px) | 1.61 | 9.27 |
| Travel past the landing point · 越过落点 · 行き過ぎ (CSS px) | 14.13 | 8.45 |
| Warp during the file switch · 换文件时传送 · ファイル切替時の転移 | Yes | No |

These observations describe the 440 × 760 rehearsal. Run `node tests/flight.cjs` to exercise the current pack at the same fixed targets. The longer jump gives B more time. Pose count alone cannot rate a performance. The 60 fps export does not benchmark a live Codex panel.

以下 21 项是回看画面的线索。参照 [Disney Animation](https://disneyanimation.com/process/animation/) 的角色动画介绍及 [Dermot O’Connor](https://www.youtube.com/watch?v=8J39SslgJsQ) 的扩展讲解。部分项目依赖原视频素材或审美判断，无法由程序判分。

## 21 review cues · 21 项审片线索 · 21 の観察ポイント

| ID | 中文 | English | 日本語 |
|---|---|---|---|
| 01 | 停顿时是否还像在观察 | Does she stay curious at rest? | 静止中も見つめているか |
| 02 | 缩小后仍能认出角和翼 | Do the horns and wings read at small sizes? | 小さくても角と翼が分かるか |
| 03 | 新行进场时星先接手 | The star takes focus as text arrives. | 新しい行では星に注目する |
| 04 | 遮住文字还能辨认意图 | Hide the words and read the gesture. | 文字を隠しても意図が伝わるか |
| 05 | 看收身、展翼、回落的过渡 | Follow the transition from tuck to spread to landing. | 身を縮めてから翼を開き、降りる流れ |
| 06 | 路线预定，翼尖来自视频 | A planned path carries a filmed wing stroke. | 設計した軌道と映像由来の羽ばたき |
| 07 | 先看任务，再看固定目标 | Compare the task with the fixed targets. | タスクと固定目標の違い |
| 08 | 留意中段提速和刹车 | Watch the spacing as she accelerates and brakes. | 加速と減速の間隔 |
| 09 | 光晕变形，脸保持比例 | The halo stretches while the face keeps its proportions. | 光輪は伸び、顔の比率は保つ |
| 10 | 留意起飞和慢飞的弧度 | Trace the lift and drift arcs. | 離陸と滑空の弧 |
| 11 | 光标换字时身体继续原动作 | The body finishes a gesture across cursor changes. | カーソルが動いても身振りは続く |
| 12 | 检查手与翼尖是否混在一起 | Check hand and wing silhouettes. | 手と翼の輪郭が重ならないか |
| 13 | 起跳与制动时倾角改变 | Look for the reversal of the lean. | 離陸と制動で傾きが逆になる |
| 14 | 下压、越过落点、回稳 | Dip, pass the mark, then settle. | 沈んでから目標を越え、戻る |
| 15 | 星向上，重心先向下 | The star rises as the body dips. | 星が上がると体は沈む |
| 16 | 肩胯仍受原素材限制 | The source clip determines shoulder and hip balance. | 肩と腰の姿勢は元の映像に依存 |
| 17 | 比较星与身体的起动时刻 | Which moves first? | 星と体のどちらが先に動くか |
| 18 | 暂无独立肘腕控制 | The elbow and wrist lack independent controls. | 肘と手首の個別制御は未対応 |
| 19 | 落点后翼尖继续收回 | Wing tips continue after arrival. | 到着後も翼が閉じていく |
| 20 | 远距传送时观察纵深和星 | Watch the star as the body recedes. | 奥に消える間の星を追う |
| 21 | 判断蓄力幅度是否足够 | Does the anticipation make the leap clear? | 予備動作で跳躍が伝わるか |

[Choreography](../plugins/gpt-counterflow/packs/white-dragon/choreography.js) · [Timing and tracks](../plugins/gpt-counterflow/packs/white-dragon/config.json) · [Fixed-target regression](../tests/flight.cjs)
