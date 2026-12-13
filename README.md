# play-touhou-in-vscode

本插件能够在提供必须游戏文件的前提下，于 vscode 中游玩部分 TOUHOU 系列游戏（的网页移植版）。该项目完全基于 [eagler-touhou](https://github.com/Ritosa2333/eagler-touhou)，“既然是网页移植那就肯定有办法在 vscode 里面跑”，抱着这样的想法在 AI 大人的全面指导下制作了这个插件。本插件逻辑结构可大致分为六层：数据声明 -> 配置读取 -> 资源解析（游戏DAT、字体、音乐）-> HTML构建（适配规则注入）-> GamePanel构建 -> 接线启动。仓库未上传各作的 eagler-touhou 构建产物，但它们被携带进了 vsix。注意与需求如下：

![演示](./media/example.gif)

#### 字体说明
需要用户在各作字体目录下准备 `msgothic.ttc` 和 `unifont-15.1.05.otf` 字体文件。这两个字体文件的一种获取方式如下 [msgothic.ttc](https://github.com/FSKiller/Microsoft-Fonts/blob/main/msgothic.ttc)、[unifont-15.1.05.otf](https://mirrors.sjtug.sjtu.edu.cn/gnu/unifont/unifont-15.1.05/unifont-15.1.05.otf)。Runtime 打包的派生字符表由 `media\make-font-tables.mjs` 生成并由插件提供。

#### 音乐说明
所有游戏均支持符合要求的逐曲 .ogg 文件。对于除 TH06 外的所有游戏，用户可提供 thbgm.dat 文件，并在设置机子 [FFmepg](https://www.gyan.dev/ffmpeg/builds/) 路径（插件配置或机子环境变量）的情况下，由插件进行 thbgm.dat 到符合要求的音乐文件（通常为逐曲 .ogg；TH07 直接使用 thbgm.dat 不额外生成；TH13 为 thbgm.ogg，我想可能是灵界的原因）。TH06 支持用户提供游戏原生 .wav 或者 .ogg 音乐文件。

#### 数据与存档说明
插件会在每次启动时尝试从设置的存档目录中加载存档文件，并在游戏退出时将存档文件写入设置的存档目录中。存档文件包含 score.dat、replay文件等。游戏数据需由用户提供，请确保提供的th*.dat文件与系列适配。

#### TH06

本作移植属 single-file 型，要求用户在数据目录下提供**日文原版的六个紅魔郷\*.DAT**，若需要音乐，还需在音乐目录下提供原作音乐的 **wav 或 ogg** 文件(对于homo乡来讲至少wav的获取并不困难)。

插件包含的由 eagler-touhou 构建得到的运行时文件如下表，详细构建指南及许可证(GPL-3.0)请参考 [eagler-touhou TH06](https://github.com/Ritosa2333/eagler-touhou/tree/main/ports/th06)。本作在 eagler-touhou 已被标记为适配完成。

| Runtime 文件 | 职能 |
| --- | --- |
| `th06.html` | TH06 单文件 Emscripten 页面入口。 |
| `th06.js` | Emscripten loader、资源装载和 Wasm 启动胶水。 |
| `th06.wasm` | TH06 游戏逻辑及编译后的移植产物。 |

#### TH07

本作移植属 single-file 型，要求用户提供**日文原版的th07.dat**，若需要音乐，还需提供原作音乐的 **thbgm.dat** 文件，插件会直接使用其。

插件包含的由 eagler-touhou 构建得到的运行时文件如下表，详细构建指南及许可证(CC0-1.0)请参考 [eagler-touhou TH07](https://github.com/Ritosa2333/eagler-touhou/tree/main/ports/th07)。本作在 eagler-touhou 已被标记为适配完成。

| Runtime 文件 | 职能 |
| --- | --- |
| `th07.html` | TH07 单文件 Emscripten 页面入口。 |
| `th07.js` | Emscripten loader、DATA 定位和启动胶水。 |
| `th07.wasm` | TH07 游戏逻辑及编译产物。 |

#### TH08

本作移植属 directory-managed 型，要求用户提供**日文原版的th08.dat**，若需要音乐，还需提供原作音乐的 **thbgm.dat** 文件，插件会使用 FFmpeg 将其转换为逐曲 ogg。

插件包含的由 eagler-touhou 构建得到的运行时文件如下表，详细构建指南请参考 [eagler-touhou TH08](https://github.com/Ritosa2333/eagler-touhou/tree/main/ports/th08)。本作曲目布局表来源于[ music-layout.json](https://github.com/Ritosa2333/eagler-touhou/blob/main/ports/th08/web/assets/sdl-native/music-layout.json)。本作在 eagler-touhou 已被标记为适配完成。

| Runtime 文件 | 职能 |
| --- | --- |
| `th08.html` | 目录式 Runtime 顶层页面入口。 |
| `manifest.json` | 协议、功能、构建和版本声明。 |
| `runtime-files.json` | Runtime 文件大小和 SHA-256 清单。 |
| `shell.mjs` | 启动、DATA、存档和资源协议宿主。 |
| `eagler-host.mjs` | 父窗口协议、资源下载和共享资源适配。 |
| `directory-keyboard.mjs` | 目录式键盘输入桥接。 |
| `practice.mjs` | TH08 练习菜单和练习状态宿主。 |
| `practice-config.mjs` | 练习配置参数和持久化逻辑。 |
| `practice-sections.mjs` | 练习关卡/段落元数据和选择逻辑。 |
| `startup-branding.mjs` | 启动界面、构建身份和加载提示。 |
| `motion-replay.mjs` | Replay 动作、时序和回放宿主。 |
| `th08-sdl.mjs` | SDL3/Wasm loader 和浏览器模块胶水。 |
| `th08-sdl.wasm` | TH08 游戏核心、SDL 平台和编译逻辑。 |
| `resources.json` | Runtime 资源清单和资源路径。 |
| `fonts/blend.bin` | 字体混合查表或派生数据。 |
| `fonts/cp932.bin` | CP932 字符映射派生表。 |

#### TH09

本作移植属 directory-managed 型，要求用户提供**日文原版的th09.dat**，若需要音乐，还需提供原作音乐的 **thbgm.dat** 文件，插件会使用 FFmpeg 将其转换为逐曲 ogg。

插件包含的由 eagler-touhou 构建得到的运行时文件如下表，详细构建指南请参考 [eagler-touhou TH09](https://github.com/Ritosa2333/eagler-touhou/tree/main/ports/th09)。本作曲目布局表来源于 thbgm.fmt 解析构造。本作在 eagler-touhou 已被标记为增强仍在进行。

| Runtime 文件 | 职能 |
| --- | --- |
| `th09.html` | TH09 目录式页面入口。 |
| `manifest.json`、`runtime-files.json`、`version.json` | 构建、协议、版本和文件完整性声明。 |
| `shell.mjs` | 启动、配置、存档、联机和资源协议。 |
| `managed.css` | TH09 页面布局和 HUD 样式。 |
| `keyboard.mjs`、`directory-keyboard.mjs` | 键盘事件和目录式输入桥接。 |
| `shared-netplay.mjs` | 联机房间、Relay 和共享网络逻辑。 |
| `motion-replay.mjs` | 动作回放和时序控制。 |
| `auto-replay.mjs` | 自动/受控 Replay 输入逻辑。 |
| `replay-player.mjs` | Replay 播放、寻址和状态恢复。 |
| `spectator-tape.mjs` | 旁观连续录像数据读取/管理。 |
| `spectator-timeline.mjs`、`spectator-timeline-view.mjs` | 旁观时间轴核心和界面。 |
| `playback-clock.mjs` | 回放和逻辑帧时钟。 |
| `startup-branding.mjs` | 启动提示和构建身份。 |
| `th09.mjs` | TH09 Emscripten loader。 |
| `th09.wasm` | TH09 游戏核心和多人移植产物。 |
| `resources.json` | Runtime 资源清单。 |
| `fonts/blend.bin` | 字体混合查表。 |
| `fonts/cp932.bin` | CP932 字符映射派生表。 |

#### TH10

本作移植属 directory-managed 型，要求用户提供**日文原版的th10.dat**，若需要音乐，还需提供原作音乐的 **thbgm.dat** 文件，插件会使用 FFmpeg 将其转换为逐曲 ogg。

插件包含的由 eagler-touhou 构建得到的运行时文件如下表，详细构建指南请参考 [eagler-touhou TH10](https://github.com/Ritosa2333/eagler-touhou/tree/main/ports/th10)。本作曲目布局表来源于[ th10-content-layout.mjs](https://github.com/Ritosa2333/eagler-touhou/blob/main/launcher/lib/th10-content-layout.mjs)。本作在 eagler-touhou 已被标记为适配完成。

| Runtime 文件 | 职能 |
| --- | --- |
| `th10.html` | TH10 页面入口。 |
| `manifest.json`、`runtime-files.json` | 构建和完整性声明。 |
| `shell.mjs` | 启动、DATA、资源、存档和协议宿主。 |
| `eagler-host.mjs` | 父窗口协议与资源适配。 |
| `directory-keyboard.mjs` | 键盘目录桥接。 |
| `practice.mjs`、`practice-config.mjs`、`practice-sections.mjs` | 练习界面、配置和关卡选择。 |
| `motion-replay.mjs` | Replay 动作回放。 |
| `startup-branding.mjs` | 启动提示和构建身份。 |
| `th10-sdl.mjs` | SDL3 loader。 |
| `th10-sdl.wasm` | TH10 游戏核心编译产物。 |
| `resources.json` | Runtime 资源清单。 |
| `fonts/blend.bin` | 字体混合查表。 |
| `fonts/codepages.bin` | 字码页派生表。 |

#### TH11

本作移植属 directory-managed 型，要求用户提供**日文原版的th11.dat**，若需要音乐，还需提供原作音乐的 **thbgm.dat** 文件，插件会使用 FFmpeg 将其转换为逐曲 ogg。

插件包含的由 eagler-touhou 构建得到的运行时文件如下表，详细构建指南和启动器许可证(GPL-3.0)请参考 [eagler-touhou TH11](https://github.com/Ritosa2333/eagler-touhou/tree/main/ports/th11)。本作曲目布局表来源于[ th11-content-layout.mjs](https://github.com/Ritosa2333/eagler-touhou/blob/main/launcher/lib/th11-content-layout.mjs)。本作在 eagler-touhou 已被标记为适配完成。

| Runtime 文件 | 职能 |
| --- | --- |
| `th11.html` | TH11 页面入口。 |
| `manifest.json`、`runtime-files.json` | 构建、协议和完整性声明。 |
| `shell.mjs` | 启动、DATA、资源、存档和协议。 |
| `eagler-host.mjs` | 父窗口协议与资源适配。 |
| `managed.css` | 页面和界面样式。 |
| `keyboard.mjs`、`directory-keyboard.mjs` | 键盘事件和目录式桥接。 |
| `motion-replay.mjs` | Replay 动作回放。 |
| `startup-branding.mjs` | 启动提示和构建身份。 |
| `th11-sdl.mjs` | SDL3 loader。 |
| `th11-sdl.wasm` | TH11 游戏核心编译产物。 |
| `resources.json` | Runtime 资源清单。 |
| `fonts/cp932.bin` | CP932 字符映射派生表。 |

#### TH12

本作移植属特殊类型的 directory-managed 型，要求用户提供**日文原版的th12.dat**，若需要音乐，还需提供原作音乐的 **thbgm.dat** 文件，插件会使用 FFmpeg 将其转换为逐曲 ogg。本作曲目布局表来源于 thbgm.fmt 解析构造。本作在 eagler-touhou 已被标记为适配完成。

插件包含的由 eagler-touhou 构建得到的运行时文件如下表，详细构建指南和许可证(MIT)请参考 [eagler-touhou TH12](https://github.com/Ritosa2333/eagler-touhou/tree/main/ports/th12)。

| Runtime 文件 | 职能 |
| --- | --- |
| `th12.html` | TH12 页面入口。 |
| `manifest.json`、`runtime-files.json`、`crash-code-identities.json` | 构建、协议、完整性和崩溃身份声明。 |
| `game.mjs` | 浏览器 SDL 游戏边界、启动和资源桥接。 |
| `core.mjs` | TH12 Wasm loader 和模块胶水。 |
| `core.wasm` | TH12 游戏核心编译产物。 |
| `managed-data.mjs` | `TH12PK01`/原始 DAT 读取及资源提供。 |
| `managed-shell.mjs` | configure、启动、键盘、存档、Replay 和协议。 |
| `managed-input.mjs`、`touch-input.mjs` | 键盘、手柄和触控输入。 |
| `storage.mjs` | 浏览器存档、录像和同步。 |
| `loader.mjs` | 语言、资源和模块加载。 |
| `bridge.mjs` | 练习和宿主桥接。 |
| `sdl-content.mjs` | SDL 资源挂载和原作资源转换。 |
| `sections.mjs` | 关卡、场景和流程宿主数据。 |
| `menu-resources.mjs` | 菜单、结局、纹理和音乐室元数据。 |
| `native-profile.mjs` | 原版成绩、配置和 profile 格式转换。 |
| `replay.mjs`、`replay-motion.mjs` | Replay 解析、导出和动作时序。 |
| `native-tables.bin` | 弹型、音效、相机和音乐室固定派生表。 |
| `sdl-host-state.mjs`、`sdl-input.mjs`、`sdl-lifecycle.mjs` | 状态快照、输入和生命周期。 |
| `game.css` | 页面布局。 |
| `startup-branding.mjs` | 启动提示和构建身份。 |
| `runtime-crash-reporter.js` | 运行时异常与崩溃报告。 |
| `damage-sources.mjs` | 伤害源和跨关呈现元数据。 |

#### TH13

本作移植属 directory-managed 型，要求用户提供**日文原版的th13.dat**，若需要音乐，还需提供原作音乐的 **thbgm.dat** 文件，插件会使用 FFmpeg 将其转换为完整的连续 PCM/OGG 流 thbgm.ogg （尽管还是保留了逐曲 ogg 转换，但并不使用）。本作曲目布局表来源于 thbgm.fmt 解析构造。本作在 eagler-touhou 已被标记为还原、适配、增强均正在进行。

插件包含的由 eagler-touhou 构建得到的运行时文件如下表，详细构建指南和许可证(MIT)请参考 [eagler-touhou TH13](https://github.com/Ritosa2333/eagler-touhou/tree/main/ports/th13)。

| Runtime 文件 | 职能 |
| --- | --- |
| `th13.html` | TH13 页面入口。 |
| `manifest.json`、`runtime-files.json` | 构建阶段、协议和完整性声明；当前 manifest 标记 integration-in-progress。 |
| `shell.mjs` | DATA 宿主、启动、存档、练习和协议。 |
| `managed.css` | 页面和练习界面样式。 |
| `keyboard.mjs`、`directory-keyboard.mjs` | 键盘事件和目录式桥接。 |
| `runtime-assets.mjs` | `/assets` 清单、连续 OGG 分片拼接和资源装载。 |
| `context-attributes.mjs` | WebGL/context 属性。 |
| `language-pack.mjs` | 本地语言包装载。 |
| `practice-catalog.mjs` | TH13 练习关卡/符卡目录。 |
| `startup-branding.mjs` | 启动提示和构建身份。 |
| `th13-sdl.mjs` | SDL3/浏览器 loader。 |
| `th13-sdl.wasm` | TH13 游戏核心编译产物。 |
| `resources.json` | Runtime 字体表资源清单。 |
| `fonts/cp932.bin` | CP932 字符映射派生表。 |

#### TH14

本作移植属 directory-managed 型，要求用户提供**日文原版 v1.00b 的 th14.dat**。若需要音乐，还需提供原作音乐的 **thbgm.dat** 文件，插件会使用 FFmpeg 将其转换为逐曲 ogg。本作曲目布局表来源于[ th14-content-layout.mjs](https://github.com/Ritosa2333/eagler-touhou/blob/main/launcher/lib/th14-content-layout.mjs)。本作在 eagler-touhou 已被标记为还原与移植适配完成，增强适配仍在进行中。

插件包含由 eagler-touhou 构建得到的运行时文件如下表，详细构建指南请参考 [eagler-touhou TH14](https://github.com/Ritosa2333/eagler-touhou/blob/e6a42f26bc35835b7580bbdfc5859245fe5bf6a0/docs/adaptation/th14.md)（虽然我这边最终是通过 `launcher/scripts/build-runtime-candidate.mjs` 获取的）。游玩时发现本作若符卡倒计时归零瞬间玩家中弹死亡（残机掉完），游戏会卡死，不确定是否是偶然情况。

| Runtime 文件 | 职能 |
| --- | --- |
| `th14.html` | TH14 页面入口。 |
| `manifest.json`、`runtime-files.json` | 构建、协议、版本和完整性声明。 |
| `shell.mjs` | DATA、启动、存档、键盘、练习和资源协议。 |
| `eagler-host.mjs` | 父窗口协议和资源适配。 |
| `managed.css` | 页面和界面样式。 |
| `keyboard.mjs`、`directory-keyboard.mjs` | 键盘事件和目录式输入桥接。 |
| `motion-replay.mjs` | Replay 动作和时序回放。 |
| `runtime-epoch.mjs` | Runtime 会话和启动世代标识。 |
| `runtime-crash-reporter.js`、`crash-code-identities.json` | Runtime 崩溃报告和核心错误身份。 |
| `th14-sdl.mjs`、`th14-sdl.wasm` | pthread 核心的 SDL3/浏览器 loader 和游戏核心编译产物。 |
| `th14-sdl-single.mjs`、`th14-sdl-single.wasm` | 单线程核心的 SDL3/浏览器 loader 和游戏核心编译产物。 |
| `archive-decoder.mjs`、`archive-decoder.wasm` | 浏览器侧原版归档解码器及其 Wasm 模块。 |
| `Th14ArchiveDecodeClient.mjs`、`Th14ArchiveDecodeEndpoint.mjs`、`Th14ArchiveDecodeWorker.mjs`、`Th14ArchiveReadAhead.mjs` | 归档解码客户端、Worker 端点和预读调度。 |
| `Th14AsyncRuntime.mjs` | TH14 异步运行时调度和状态管理。 |
| `Th14StageMemoryClient.mjs`、`Th14StageMemoryWorker.mjs`、`Th14StageMemoryWorker.wasm` | 场景内存客户端、Worker 和其共享编译产物。 |
| `Th14StageRestoreDelivery.mjs`、`Th14StageRestoreProtocol.mjs`、`Th14StageRestoreWorker.mjs` | 场景状态恢复、协议和 Worker 交付。 |
| `Th14SharedSceneCopy.mjs`、`Th14SharedSceneWorker.mjs` | 共享场景复制和 Worker 协调。 |
| `Th14WebGpuCore.mjs`、`Th14WebGpuHost.mjs` | WebGPU 核心和宿主层适配。 |
| `resources.json` | Runtime 资源清文件和资源路径。 |
| `fonts/` | Runtime 字体和字符资源目录。 |

#### TH15

本作移植属 directory-managed 型，要求用户提供**日文原版的th15.dat**，若需要音乐，还需提供原作音乐的 **thbgm.dat** 文件，插件会使用 FFmpeg 将其转换为逐曲 ogg。本作曲目布局表来源于[ th15-content-layout.mjs](https://github.com/Ritosa2333/eagler-touhou/blob/main/launcher/lib/th15-content-layout.mjs)。本作在 eagler-touhou 已被标记为适配完成。

插件包含的由 eagler-touhou 构建得到的运行时文件如下表，详细构建指南和许可证(MIT)请参考 [eagler-touhou TH15](https://github.com/Ritosa2333/eagler-touhou/tree/main/ports/th15)。

| Runtime 文件 | 职能 |
| --- | --- |
| `th15.html` | TH15 页面入口。 |
| `manifest.json`、`runtime-files.json` | 构建和完整性声明。 |
| `shell.mjs` | DATA、启动、存档、练习和资源协议。 |
| `managed.css` | 页面和练习界面样式。 |
| `keyboard.mjs`、`directory-keyboard.mjs` | 键盘事件和目录式桥接。 |
| `startup-branding.mjs` | 启动提示和构建身份。 |
| `th15.mjs` | TH15 Emscripten loader。 |
| `th15.wasm` | TH15 游戏核心编译产物。 |
| `resources.json` | Runtime 资源清单。 |
| `fonts/cp932.bin` | CP932 字符映射派生表。 |

#### TH16

本作移植属 directory-managed 型，要求用户提供**日文原版的th16.dat**，若需要音乐，还需提供原作音乐的 **thbgm.dat** 文件，插件会使用 FFmpeg 将其转换为逐曲 ogg。本作曲目布局表来源于[ th16-content-layout.mjs](https://github.com/Ritosa2333/eagler-touhou/blob/main/launcher/lib/th16-content-layout.mjs)。本作在 eagler-touhou 已被标记为增强正在进行中。

插件包含的由 eagler-touhou 构建得到的运行时文件如下表，详细构建指南请参考 [eagler-touhou TH16](https://github.com/Ritosa2333/eagler-touhou/tree/main/ports/th16)。

| Runtime 文件 | 职能 |
| --- | --- |
| `th16.html` | TH16 页面入口。 |
| `manifest.json`、`runtime-files.json` | 构建、协议、版本和完整性声明。 |
| `shell.mjs` | DATA、启动、存档、练习和资源协议。 |
| `eagler-host.mjs` | 父窗口协议和资源适配。 |
| `directory-keyboard.mjs` | 键盘输入桥接。 |
| `th16-sdl.mjs` | SDL3/浏览器 loader。 |
| `th16-sdl.wasm` | TH16 游戏核心编译产物。 |
| `resources.json` | Runtime 资源清单。 |

#### TH17

本作移植属 directory-managed 型，要求用户提供**日文原版的th17.dat**，若需要音乐，还需提供原作音乐的 **thbgm.dat** 文件，插件会使用 FFmpeg 将其转换为逐曲 ogg。本作曲目布局表来源于[ th17-content-layout.mjs](https://github.com/Ritosa2333/eagler-touhou/blob/main/launcher/lib/th17-content-layout.mjs)。本作在 eagler-touhou 已被标记为适配完成。

插件包含的由 eagler-touhou 构建得到的运行时文件如下表，详细构建指南和启动器许可证(GPL-3.0)请参考 [eagler-touhou TH17](https://github.com/Ritosa2333/eagler-touhou/tree/main/ports/th17)。

| Runtime 文件 | 职能 |
| --- | --- |
| `th17.html` | TH17 页面入口。 |
| `manifest.json`、`runtime-files.json` | 构建、协议和完整性声明。 |
| `shell.mjs` | DATA、启动、存档和资源协议。 |
| `managed.css` | 页面和练习界面样式。 |
| `keyboard.mjs`、`directory-keyboard.mjs` | 键盘事件和目录式桥接。 |
| `gpu-timing.mjs` | GPU 帧时序和健康信息。 |
| `direct-input-bridge.mjs` | 直接输入桥接。 |
| `local-replay.mjs`、`local-replay-native.mjs` | 本地 Replay 管理和 Native 数据交互。 |
| `spectator-playback.mjs` | 旁观播放和时序。 |
| `th17.mjs` | TH17 Emscripten loader。 |
| `th17.wasm` | TH17 游戏核心编译产物。 |
| `resources.json` | Runtime 资源清单。 |
| `fonts/cp932.bin` | CP932 字符映射派生表。 |

#### TH19

本作移植属 directory-managed 型，要求用户提供**日文原版 v1.10c 的th19.dat**（请注意必须是 v1.10c 版本，也就是血枪削了之后、虚无王坝不再的版本，否则会有很多奇异的问题），更新补丁可在[这里](https://touhou-project.news/news/11998/#1)获取。若需要音乐，还需提供原作音乐的 **thbgm.dat** 文件，插件会使用 FFmpeg 将其转换为逐曲 ogg。本作曲目布局表来源于 thbgm.fmt 解析构造。本作在 eagler-touhou 已被标记为还原、适配、增强均正在进行。

插件包含的由 eagler-touhou 构建得到的运行时文件如下表，详细构建指南请参考 [eagler-touhou TH19](https://github.com/Ritosa2333/eagler-touhou/tree/main/ports/th19)。游玩时发现对话时按住Z或Ctrl无法快进（结局也不行），且故事模式打魔理沙的关卡背景可能在本关内常暗，不确定是否是bug或偶然情况。

| Runtime 文件 | 职能 |
| --- | --- |
| `th19.html` | TH19 普通版目录式页面入口。 |
| `manifest.json`、`runtime-files.json` | 普通版构建、协议和完整性声明。 |
| `shell.mjs` | 启动、DATA、多人、存档、键盘和资源协议。 |
| `managed.css` | 页面和多人界面样式。 |
| `keyboard.mjs`、`directory-keyboard.mjs` | 键盘事件和目录式桥接。 |
| `keyboard-owners.mjs`、`keyboard-input-bridge.mjs` | 键盘所有权、冲突解决和输入桥接。 |
| `netplay.mjs` | 房间、Relay、对战同步和网络状态。 |
| `peer-socket.mjs` | Peer/WebRTC socket 适配。 |
| `rollback-session.mjs` | 回滚状态、确认和恢复。 |
| `native-adapter.mjs` | 浏览器与原生 C++ 状态桥接。 |
| `resource-integrity.mjs` | DATA、文件大小和版本完整性校验。 |
| `th19-recording.mjs` | Replay/录制格式和元数据。 |
| `replay-session.mjs` | Replay 播放和旁观会话。 |
| `th19.mjs` | TH19 Emscripten loader。 |
| `th19.wasm` | TH19 普通版游戏核心编译产物。 |

#### TH20

本作移植属 directory-managed 型，要求用户提供**日文原版的th20.dat**，若需要音乐，还需提供原作音乐的 **thbgm.dat** 文件，插件会使用 FFmpeg 将其转换为逐曲 ogg。本作曲目布局表来源于[ th20-content-layout.mjs](https://github.com/Ritosa2333/eagler-touhou/blob/main/launcher/lib/th20-content-layout.mjs)。本作在 eagler-touhou 已被标记为还原和增强尚在进行中。

插件包含的由 eagler-touhou 构建得到的运行时文件如下表，详细构建指南请参考 [eagler-touhou TH20](https://github.com/Ritosa2333/eagler-touhou/tree/main/ports/th20)。

| Runtime 文件 | 职能 |
| --- | --- |
| `th20.html` | TH20 页面入口。 |
| `manifest.json`、`runtime-files.json` | 构建、协议和完整性声明。 |
| `shell.mjs` | DATA、启动、存档、资源和协议。 |
| `eagler-host.mjs` | 父窗口协议和资源适配。 |
| `directory-keyboard.mjs` | 键盘输入桥接。 |
| `startup-branding.mjs` | 启动提示和构建身份。 |
| `motion-replay.mjs` | Replay 动作回放。 |
| `th20-sdl.mjs` | SDL3/浏览器 loader。 |
| `th20-sdl.wasm` | TH20 游戏核心编译产物。 |
| `resources.json` | Runtime 资源清单。 |

#### 其他

插件目前不支持 TH18，也不包含该作的运行时。TH18 在 eagler-touhou 被标记为还原、适配、增强均正在进行。
