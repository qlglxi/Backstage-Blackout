# Backstage Blackout

一款在 Live House 里边踩拍、边突围的像素生存游戏。用爱音的吉他横扫近身敌人，切换祥子用键盘音符拉开距离。普攻、滑步和技能合拍会提升战斗评级。跟着角色身后的光环按空格，攒满能量后按 R，释放爱音的「绯弦瞬闪」或祥子的「星穹返奏」。

**[在线试玩](https://qlglxi.github.io/Backstage-Blackout/)**　·　**[下载离线版 ZIP](https://github.com/qlglxi/Backstage-Blackout/releases/latest/download/Backstage-Blackout-Offline.zip)**　·　[完整游玩指南](docs/guide.md)　·　[更新日志](CHANGELOG.md)　·　[版本记录](https://github.com/qlglxi/Backstage-Blackout/releases)

## v0.5.0 · 星石之塔四人篇

[在线试玩](https://xingshi-tower.surge.sh/)　·　[GitHub Pages](https://qlglxi.github.io/Backstage-Blackout/)　·　[四格连看](https://qlglxi.github.io/Backstage-Blackout/#strips)

网页版同步 Godot 主开发版的前四层个人剧情。点击人物进入选场，点击「进入游戏」从 RiNG 开始登塔。已通关的玩家可从「回顾与日常」查看已归队角色的对话。

| 人物 | 篇名 | 剧场估时 | 日语台词 | 四格 |
| --- | --- | --- | ---: | ---: |
| [高松灯](https://qlglxi.github.io/Backstage-Blackout/#floor1) | 等明天 | 35:20 | 451 | 3 |
| [长崎爽世](https://qlglxi.github.io/Backstage-Blackout/#floor2) | 第六把椅子 | 33:19 | 396 | 3 |
| [椎名立希](https://qlglxi.github.io/Backstage-Blackout/#floor3) | 第一排正中间 | 34:07 | 399 | 2 |
| [三角初华](https://qlglxi.github.io/Backstage-Blackout/#floor4) | 一间双人房 | 33:27 | 358 | 3 |

- 主线共 87 场，含 11 篇四格、1,604 句日语合成配音和中文字幕。另收录 15 段地下室日常，按归队进度开放。估时含旁白与停顿，未计战斗及手动翻页。
- 第 9 波遇见灯，第 25 波不再重复初见。四层守层战均有中途剧情。剧场支持重听、上一句、自动播放，四格支持放大和文字版。
- 网页端保留原战斗、养成和存档体系。各站点独立存档，换网址前请先导出备份。Godot 的回声篇和专属战斗规则未移植。
- 离线游玩请完整解压 ZIP，再打开 index.html。语音按场次载入，联网 Live2D 需要外部服务。

非官方同人项目。日语合成使用 VOICEVOX　春日部つむぎ、四国めたん、中国うさぎ、波音リツ、雨晴はう、ずんだもん。

## v0.4.2 · 电脑和手机共用一个入口

[星石之塔 · 自适应试玩](https://xingshi-tower.surge.sh/)　·　[GitHub 备用入口](https://qlglxi.github.io/Backstage-Blackout/)

电脑浏览器根据窗口和全屏尺寸等比缩放，拖动窗口不会切换操作方式。触屏电脑可点屏幕启用摇杆，移动鼠标到游戏画面或按 WASD 即可切回键鼠。普通链接自动判断，带 mobile 参数的链接保留手动指定模式。

## v0.4.1 · 手机操作

手机浏览器打开试玩页即可。建议横屏，左手拖动摇杆，右手点按技能或滑步。默认瞄准并攻击视野内最近的无遮挡敌人。拖动「攻击」可以手动指定方向，「自动开」可切换为手动开火。两圈重合时点「节拍」，长音要按住。支援键在编入后排后出现。竖屏提供大字对话、技能名称和状态栏。

手机默认逐句播放剧情。可以在剧场切换 Live2D 连播，连播需要网络。电脑仍用键鼠。[强制触控](https://qlglxi.github.io/Backstage-Blackout/?mobile=1) · [强制键鼠](https://qlglxi.github.io/Backstage-Blackout/?mobile=0)

### 同一 Wi-Fi 试玩

电脑已安装 Node.js 18 或更新版本时，解压离线包，在含 index.html 的目录运行 `node dev/phone.js`。多个网卡时按提示选择手机所在网络。用手机浏览器打开命令行显示的地址，按 Ctrl+C 停止。只在可信的家庭网络使用，地址每次启动都会改变。电脑和手机需能互相访问，访客网络的设备隔离可能阻止连接。这个入口不需要访问 GitHub，联网连播和外部编辑器除外。

进度按浏览器和站点分别保存。更换网址或设备前请通过「存档管理」导出，再在目标设备导入。

## v0.4.0 · 地下室基建与潮汐水庭

[在线试玩](https://qlglxi.github.io/Backstage-Blackout/) · [六篇四格](https://qlglxi.github.io/Backstage-Blackout/#strips) · [日常与水庭](https://qlglxi.github.io/Backstage-Blackout/#stories)

第一层拍完合影，回到 RiNG 就能从舞台上方进入「地下室基建」和「星屑食堂」。旧存档可以从基建底部的「日常与水庭」补看剧情。

- 正式探索时靠近木料、石材和金属件即可收集。开通东区、北区，建造排练室、休息室和收藏室，宿舍可从 8 铺扩到 24 铺。
- 安排成员值班或回宿舍休息。食堂提供六种套餐，首餐免费，加成在下一局正式探索生效。
- 第二层「潮汐水庭」加入水流、浮台、薄玻璃和漩涡。穿过 25 波，迎战长崎爽世。
- 新增 13 场中文剧情和 6 篇彩色四格，支持漫画连看、放大和文字版。第一层九场保留日语合成配音，新增场次暂未配音。

## 星石之塔 · 拾遗之森

[九场小剧场](https://qlglxi.github.io/Backstage-Blackout/#theatre)　·　[剧情与合影设定](STORY.md)

进入 RiNG 地下室后，点击左侧的星门开始冒险，点调音台调整设置。新玩家可以先试试墙上的新手教程。点击散步的小人，听听她们想说什么。

第一层共有 25 波。唤醒高松灯、选好带走的强化后，让爱音、灯、祥子和星石一起入镜。回到地下室后，点舞台上方的相册就能翻看三张合影，也可以更换封面。

![拾遗之森的回程合影](assets/maple-album/01.png)

第一层剧情配有中文字幕和日语合成语音。Live2D 连播需要联网访问 sakiko.app。没有网络时选「离线逐句」。存档随浏览器和网址保存，在不同设备或版本间切换前请先导出存档。

## 第一次玩

推荐使用电脑、键盘和鼠标。离线版解压整个 ZIP 后双击 `index.html` 即可游玩，无需安装依赖。

进入编队，选好两名出战角色，按住鼠标左键持续演奏。身后的双圈重合时按空格，每次充能 5%，踩中 20 次即可释放终演技。两位角色共用能量，换人和受伤都会保留。

**按 R 后倒数 3 秒，双圈变金时按空格续拍。** 爱音每接一拍就追斩一次，距离和次数不限。祥子的领域能减慢敌人和飞行物，每接一拍对圈内敌人造成一次伤害。节奏会逐渐加快，断拍或波次结束就收招，祥子被击中也会中断。

普攻、滑步、Q 和 E 每合拍 4 次触发一次场景效果，16 次升至 S 级，直接伤害提高 50%，攻速提高 30%，移速提高 20%。漏拍不扣分。实际掉血会重置评级和四拍进度。

| 按键 | 操作 |
| --- | --- |
| WASD / 方向键 | 移动 |
| 鼠标 / 左键 | 瞄准 / 按住连续攻击 |
| 空格 | 踩拍充能，终演期间用来接拍 |
| Q / E | 角色技能 / 演出技 |
| R | 满能后释放终演技 |
| Shift / Tab | 滑步闪避 / 换人 |
| T / V | 呼叫后排支援 / 切换武器 |
| U / M | 强化图鉴 / 声音开关 |
| Esc / 回车 | 暂停或返回 / 确认或离开商店 |
| 主菜单 B / N | 卡组管理 / 音乐场景卡 |

![战斗评级与身后踩拍光环](docs/shots/stage.png)

## 还可以怎么玩

- **三分钟返场**适合快速体验。连续击倒保镖，跟随箭头在追光圈内停留，争取更高得分。
- **卡组管理**提供 312 张强化卡、100 套预设与 5 个自定义存档位。可以从 12 张传说卡里挑一张，再配两张非传说强化租借开局。
- **Boss 工坊**可从 61 位候选角色里编排四场连战。也能直接单挑第 25、30、35、40 波的专属 Boss。
- **音乐室**内置 8 首合成器乐循环，支持导入可播放的本地音频、估算 BPM、校准第一拍和调整判定偏移。

| 卡组管理 | 音乐场景卡 |
| --- | --- |
| ![卡组管理](docs/shots/decks.png) | ![音乐场景卡](docs/shots/music.png) |

## 存档与音乐

战绩和卡组保存在当前浏览器。在线版与离线版的存档各自独立，可在永久强化商店里导出和导入 JSON 备份。导入的歌曲仅保存在本机浏览器的 IndexedDB 中，备份文件不包含音频。

## 开发与验证

游戏使用原生 JavaScript、Canvas 2D 与 Web Audio。运行时无需后端服务。战斗逻辑以 120 Hz 固定步长更新，节奏判定使用音频时钟。卡牌通过战斗事件触发，音乐场景独立于普通强化池。

| 模块 | 入口 |
| --- | --- |
| 战斗和波次 | [40-run.js](src/40-run.js) · [44-finale.js](src/44-finale.js) · [30-entities.js](src/30-entities.js) |
| 角色动作和 Boss | [31-performance.js](src/31-performance.js) · [32-character-bosses.js](src/32-character-bosses.js) |
| 强化与组卡 | [35-live-cards.js](src/35-live-cards.js) · [58-pools.js](src/58-pools.js) |
| 节奏和音频 | [43-chart.js](src/43-chart.js) · [43-music.js](src/43-music.js) · [60-music-room.js](src/60-music-room.js) |

在项目根目录使用 Node.js 24 运行测试。界面检查还需要 Windows 上的 Edge 或 Chrome。

```sh
node dev/smoke.js
node --test dev/upgrades.js dev/character-bosses.js dev/encore.js dev/slide.js dev/pathing.js dev/live-cards.js dev/decks.js dev/pools.js dev/performance.js dev/finale.js
node dev/diagnose.js --ui
```

在 PowerShell 中生成离线包。

```powershell
./dev/package.ps1 -Destination ../Backstage-Blackout-Offline.zip
```

## 作品说明

本项目是基于《BanG Dream!》的非官方、非商业同人练习作品。角色与世界观相关权利归原权利人所有。开发过程中使用了 AI 辅助编程与美术制作。公开版本不附带商业歌曲录音或个人存档。
