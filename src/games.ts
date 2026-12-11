import {
    GameInfo, GameMusicLayout, MusicTrackLayout,
} from './types';


/** 官方 th08 music-layout.json 的 PCM 切分（44100 Hz / 双声道 / 16 bit）。 */
export const TH08_MUSIC_TRACKS: MusicTrackLayout[] = [
    { name: 'th08_01', offset: 16, loop: 989888, length: 12715264 },
    { name: 'th08_00', offset: 12715280, loop: 699904, length: 23128832 },
    { name: 'th08_03', offset: 35844112, loop: 2785280, length: 13762560 },
    { name: 'th08_04', offset: 49606672, loop: 487168, length: 26398720 },
    { name: 'th08_05', offset: 76005392, loop: 4511360, length: 16978176 },
    { name: 'th08_06', offset: 92983568, loop: 2740736, length: 16285696 },
    { name: 'th08_07', offset: 109269264, loop: 4761088, length: 20195840 },
    { name: 'th08_08', offset: 129465104, loop: 1460992, length: 16809984 },
    { name: 'th08_09', offset: 146275088, loop: 2337536, length: 28934144 },
    { name: 'th08_10', offset: 175209232, loop: 1813504, length: 22355968 },
    { name: 'th08_11', offset: 197565200, loop: 1178368, length: 30779648 },
    { name: 'th08_12', offset: 228344848, loop: 534144, length: 21200384 },
    { name: 'th08_13', offset: 249545232, loop: 1665728, length: 15250592 },
    { name: 'th08_14', offset: 264795824, loop: 1235712, length: 31425536 },
    { name: 'th08_13b', offset: 296221360, loop: 12362624, length: 14449664 },
    { name: 'th08_15', offset: 310671024, loop: 6678272, length: 31748096 },
    { name: 'th08_16', offset: 342419120, loop: 3086848, length: 15827456 },
    { name: 'th08_17', offset: 358246576, loop: 3434880, length: 18601216 },
    { name: 'th08_18', offset: 376847792, loop: 881280, length: 28015744 },
    { name: 'th08_19', offset: 404863536, loop: 1334816, length: 31184784 },
    { name: 'th08_20', offset: 436048320, loop: 1104896, length: 13912704 },
];

/** 官方 th10-content-layout.mjs 的 PCM 切分（顺序与 thbgm.dat 一致）。 */
export const TH10_MUSIC_TRACKS: MusicTrackLayout[] = [
    { name: 'th10_02', offset: 16, loop: 3944448, length: 14875136 },
    { name: 'th10_00', offset: 14875152, loop: 2718720, length: 24004608 },
    { name: 'th10_01', offset: 38879760, loop: 243200, length: 7868416 },
    { name: 'th10_03', offset: 46748176, loop: 651776, length: 21412864 },
    { name: 'th10_04', offset: 68161040, loop: 510464, length: 18654720 },
    { name: 'th10_05', offset: 86815760, loop: 3145728, length: 32159232 },
    { name: 'th10_06', offset: 118974992, loop: 1746944, length: 25789696 },
    { name: 'th10_07', offset: 144764688, loop: 1708032, length: 35989504 },
    { name: 'th10_08', offset: 180754192, loop: 1652736, length: 14757376 },
    { name: 'th10_09', offset: 195511568, loop: 532480, length: 32283136 },
    { name: 'th10_10', offset: 227794704, loop: 2565120, length: 31431936 },
    { name: 'th10_11', offset: 259226640, loop: 2197504, length: 11931904 },
    { name: 'th10_12', offset: 271158544, loop: 5085952, length: 28725248 },
    { name: 'th10_15', offset: 299883792, loop: 413952, length: 35376000 },
    { name: 'th10_16', offset: 335259792, loop: 881184, length: 30438976 },
    { name: 'th10_13', offset: 365698768, loop: 8006656, length: 15421952 },
    { name: 'th10_14', offset: 381120720, loop: 11131396, length: 15927716 },
    { name: 'th10_17', offset: 397048436, loop: 1879240, length: 6741184 },
];

/** 官方 th11-content-layout.mjs（44100 Hz / 双声道 / 16 bit）。 */
export const TH11_MUSIC_TRACKS: MusicTrackLayout[] = [
    { name: 'th11_00', offset: 16, loop: 343552, length: 13745536 },
    { name: 'th11_01', offset: 13745552, loop: 413056, length: 17480064 },
    { name: 'th11_02', offset: 31225616, loop: 815104, length: 9795712 },
    { name: 'th11_03', offset: 41021328, loop: 670208, length: 19677696 },
    { name: 'th11_05', offset: 60699024, loop: 591872, length: 19525120 },
    { name: 'th11_06', offset: 80224144, loop: 586368, length: 20531840 },
    { name: 'th11_07', offset: 100755984, loop: 1054464, length: 19082240 },
    { name: 'th11_08', offset: 119838224, loop: 1431040, length: 24717056 },
    { name: 'th11_10', offset: 144555280, loop: 638464, length: 22038656 },
    { name: 'th11_12', offset: 166593936, loop: 708008, length: 31862904 },
    { name: 'th11_13', offset: 198456840, loop: 542208, length: 17896704 },
    { name: 'th11_14', offset: 216353544, loop: 616448, length: 20619264 },
    { name: 'th11_16', offset: 236972808, loop: 633088, length: 29937152 },
    { name: 'th11_15', offset: 266909960, loop: 1103744, length: 33688704 },
    { name: 'th11_17', offset: 300598664, loop: 4111616, length: 27210240 },
    { name: 'th11_18', offset: 327808904, loop: 781824, length: 12770304 },
    { name: 'th11_19', offset: 340579208, loop: 5381088, length: 14921664 },
    { name: 'th10_17', offset: 355500872, loop: 1879240, length: 6741184 },
];

/** 官方 th15-content-layout.mjs。 */
export const TH15_MUSIC_TRACKS: MusicTrackLayout[] = [
    { name: 'th15_01', offset: 16, loop: 1198848, length: 26032976 },
    { name: 'th15_02', offset: 26032992, loop: 815744, length: 19631744 },
    { name: 'th15_04', offset: 45664736, loop: 2504592, length: 18350992 },
    { name: 'th15_03', offset: 64015728, loop: 483584, length: 20543808 },
    { name: 'th15_05', offset: 84559536, loop: 3187840, length: 21549440 },
    { name: 'th15_06', offset: 106108976, loop: 610560, length: 27529664 },
    { name: 'th15_07', offset: 133638640, loop: 4198460, length: 30687744 },
    { name: 'th15_08', offset: 164326384, loop: 4370560, length: 30731904 },
    { name: 'th15_09', offset: 195058288, loop: 1059712, length: 30572736 },
    { name: 'th15_10', offset: 225631024, loop: 1252736, length: 36904320 },
    { name: 'th15_11', offset: 262535344, loop: 4703232, length: 42335232 },
    { name: 'th15_12', offset: 304870576, loop: 9413376, length: 27134976 },
    { name: 'th15_13', offset: 332005552, loop: 1079296, length: 50151168 },
    { name: 'th15_16', offset: 382156720, loop: 2041344, length: 37691904 },
    { name: 'th15_17', offset: 419848624, loop: 2032256, length: 39581184 },
    { name: 'th15_14', offset: 459429808, loop: 486288, length: 8952976 },
    { name: 'th15_15', offset: 468382784, loop: 1771008, length: 15317760 },
    { name: 'th128_08', offset: 483700544, loop: 1879240, length: 6741184 },
];

/** 官方 th16-content-layout.mjs(并非) */
export const TH16_MUSIC_TRACKS: MusicTrackLayout[] = [
    { name: 'th16_01', offset: 16, loop: 1174528, length: 15562752 },
    { name: 'th16_02', offset: 15562768, loop: 633712, length: 18885832 },
    { name: 'th16_03', offset: 34448600, loop: 1070848, length: 19214720 },
    { name: 'th16_04', offset: 53663320, loop: 1124608, length: 20704640 },
    { name: 'th16_05', offset: 74367960, loop: 2286080, length: 18132224 },
    { name: 'th16_06', offset: 92500184, loop: 571888, length: 22818424 },
    { name: 'th16_07', offset: 115318608, loop: 7488468, length: 23333564 },
    { name: 'th16_08', offset: 138652172, loop: 844640, length: 29527840 },
    { name: 'th16_09', offset: 168180012, loop: 979792, length: 18599504 },
    { name: 'th16_10', offset: 186779516, loop: 1026560, length: 31159680 },
    { name: 'th16_11', offset: 217939196, loop: 3568512, length: 24244736 },
    { name: 'th16_13', offset: 242183932, loop: 2349680, length: 18632336 },
    { name: 'th16_12', offset: 260816268, loop: 1159520, length: 33597984 },
    { name: 'th16_14', offset: 294414252, loop: 5175040, length: 10191872 },
    { name: 'th16_15', offset: 304606124, loop: 9743488, length: 14056832 },
    { name: 'th16_16', offset: 318662956, loop: 588800, length: 31469568 },
    { name: 'th16_17', offset: 350132524, loop: 1133056, length: 32003072 },
    { name: 'th128_08', offset: 382135596, loop: 1879240, length: 6741184 },
];

/** 官方 th17-content-layout.mjs。 */
export const TH17_MUSIC_TRACKS: MusicTrackLayout[] = [
    { name: 'th17_01', offset: 16, loop: 4759360, length: 15609472 },
    { name: 'th17_03', offset: 15609488, loop: 2680704, length: 23455104 },
    { name: 'th17_04', offset: 39064592, loop: 1182184, length: 15052888 },
    { name: 'th17_05', offset: 54117480, loop: 3588096, length: 25946368 },
    { name: 'th17_06', offset: 80063848, loop: 2123392, length: 21388992 },
    { name: 'th17_07', offset: 101452840, loop: 2498256, length: 30014432 },
    { name: 'th17_08', offset: 131467272, loop: 1711952, length: 25495152 },
    { name: 'th17_09', offset: 156962424, loop: 4265472, length: 34272896 },
    { name: 'th17_10', offset: 191235320, loop: 367232, length: 29732800 },
    { name: 'th17_11', offset: 220968120, loop: 893824, length: 27352832 },
    { name: 'th17_12', offset: 248320952, loop: 4284036, length: 24696052 },
    { name: 'th17_14', offset: 273017004, loop: 6478080, length: 20846976 },
    { name: 'th17_13', offset: 293863980, loop: 5278080, length: 41262592 },
    { name: 'th17_17', offset: 335126572, loop: 4542592, length: 32427008 },
    { name: 'th17_18', offset: 367553580, loop: 4545472, length: 40405760 },
    { name: 'th17_15', offset: 407959340, loop: 4389120, length: 9723648 },
    { name: 'th17_16', offset: 417682988, loop: 16085760, length: 20538880 },
    { name: 'th128_08', offset: 438221868, loop: 1879240, length: 6741184 },
];

/** 官方 th20-content-layout.mjs。 */
export const TH20_MUSIC_TRACKS: MusicTrackLayout[] = [
    { name: 'th20_01', offset: 16, loop: 358112, length: 17292480 },
    { name: 'th20_02', offset: 17292496, loop: 2471040, length: 23001472 },
    { name: 'th20_03', offset: 40293968, loop: 498432, length: 17432128 },
    { name: 'th20_04', offset: 57726096, loop: 874016, length: 24779200 },
    { name: 'th20_05', offset: 82505296, loop: 2365856, length: 24280896 },
    { name: 'th20_06', offset: 106786192, loop: 1154704, length: 25786592 },
    { name: 'th20_07', offset: 132572784, loop: 453440, length: 23677952 },
    { name: 'th20_08', offset: 156250736, loop: 872192, length: 29884160 },
    { name: 'th20_09', offset: 186134896, loop: 5001472, length: 31100672 },
    { name: 'th20_10', offset: 217235568, loop: 2756864, length: 31494144 },
    { name: 'th20_11', offset: 248729712, loop: 629248, length: 26837376 },
    { name: 'th20_13', offset: 275567088, loop: 362048, length: 17296768 },
    { name: 'th20_12', offset: 292863856, loop: 2210240, length: 34336192 },
    { name: 'th20_17', offset: 327200048, loop: 622336, length: 32871936 },
    { name: 'th20_18', offset: 360071984, loop: 362464, length: 31570240 },
    { name: 'th20_15', offset: 391642224, loop: 3290976, length: 8438912 },
    { name: 'th20_14', offset: 400081136, loop: 494528, length: 12913664 },
    { name: 'th20_16', offset: 412994800, loop: 132224, length: 10054800 },
    { name: 'th128_08', offset: 423049600, loop: 1879240, length: 6741184 },
];

export const DEFAULT_MUSIC_LAYOUT: GameMusicLayout = {
    ogg: { pattern: /\.ogg$/i, mount: '/bgm' },
    wav: { pattern: /\.wav$/i, mount: '/bgm' },
};

/**
 * 游戏注册表：后续新增游戏只需在此追加一项，并在 media/ 放入对应资源。
 * 与具体作品相关的信息在这里声明；single-file 的 存档根和 Runtime 元数据会从该作的
 * HTML / JS 中自动探测，避免写死 th06/th07 的路径。
 */
export const GAMES: GameInfo[] = [
    {
        id: 'th06',
        title: '东方红魔乡 ～ the Embodiment of Scarlet Devil',
        requiredFiles: ['th06.html', 'th06.js', 'th06.wasm'],
        dataHint: '需要六个 紅魔郷*.DAT',
        adapter: 'single-file',
        music: {
            ogg: { pattern: /^th06_\d{2}[a-z]?\.ogg$/i, mount: '/bgm' },
            wav: { pattern: /^th06_\d{2}[a-z]?\.wav$/i, mount: '/bgm' },
        },
    },
    {
        id: 'th07',
        title: '东方妖妖梦 ～ Perfect Cherry Blossom',
        requiredFiles: ['th07.html', 'th07.js', 'th07.wasm'],
        dataHint: '需要 th07.dat',
        adapter: 'single-file',
        music: {
            ogg: { pattern: /^th07_[0-9]{2}[a-z]?\.ogg$/i, mount: '/bgm-ogg' },
            archive: { fileName: 'thbgm.dat', path: '/thbgm.dat' },
        },
    },
    {
        id: 'th08',
        title: '东方永夜抄 ～ Imperishable Night',
        requiredFiles: [
            'th08.html', 'manifest.json', 'runtime-files.json',
            'shell.mjs', 'th08-sdl.wasm',
        ],
        dataHint: '需要 th08.dat；BGM 可用 bgm-ogg/th08_*.ogg，或提供 thbgm.dat 由扩展自动转换',
        adapter: 'directory-managed',
        dataFile: 'th08.dat',
        saveRoot: '/savesth08',
        music: {
            ogg: { pattern: /^th08_(?:[0-9]{2}|13b)\.ogg$/i, mount: '/bgm-ogg' },
            archiveConversion: {
                fileName: 'thbgm.dat',
                mount: '/bgm-ogg',
                sampleRate: 44100,
                channels: 2,
                bits: 16,
                tracks: TH08_MUSIC_TRACKS,
            },
        },
    },
    {
        id: 'th10',
        title: '东方风神录 ～ Mountain of Faith',
        requiredFiles: [
            'th10.html', 'manifest.json', 'runtime-files.json',
            'shell.mjs', 'th10-sdl.wasm',
        ],
        dataHint: '需要 th10.dat（或 th10.data）；BGM 可用 bgm-ogg/th10_*.ogg，或提供 thbgm.dat 自动转换',
        adapter: 'directory-managed',
        dataFile: 'th10.dat',
        alternateDataFiles: ['th10.data'],
        saveRoot: '/savesth10',
        music: {
            ogg: { pattern: /^th10_\d{2}\.ogg$/i, mount: '/bgm-ogg' },
            archiveConversion: {
                fileName: 'thbgm.dat',
                mount: '/bgm-ogg',
                sampleRate: 44100,
                channels: 2,
                bits: 16,
                tracks: TH10_MUSIC_TRACKS,
            },
        },
    },
    {
        id: 'th09',
        title: '东方花映塚 ～ Phantasmagoria of Flower View',
        requiredFiles: [
            'th09.html', 'manifest.json', 'runtime-files.json',
            'shell.mjs', 'th09.wasm',
        ],
        dataHint: '需要 th09.dat（或 th09.data）；BGM 用 music/*.ogg',
        adapter: 'directory-managed',
        dataFile: 'th09.dat',
        alternateDataFiles: ['th09.data'],
        saveRoot: '/savesth09',
        music: {
            // TH09 的曲目集包含 th07/th08 借用的文件名，运行时接受任意 /music/*.ogg。
            ogg: { pattern: /\.ogg$/i, mount: '/music' },
        },
    },
    {
        id: 'th11',
        title: '东方地灵殿 ～ Subterranean Animism',
        requiredFiles: [
            'th11.html', 'manifest.json', 'runtime-files.json',
            'shell.mjs', 'th11-sdl.wasm',
        ],
        dataHint: '需要 th11.dat（或 th11.data）；BGM 用 music/th11_*.ogg，或提供 thbgm.dat 自动转换',
        adapter: 'directory-managed',
        dataFile: 'th11.dat',
        alternateDataFiles: ['th11.data'],
        saveRoot: '/savesth11',
        music: {
            ogg: { pattern: /^(?:th11_\d{2}|th10_17)\.ogg$/i, mount: '/music' },
            archiveConversion: {
                fileName: 'thbgm.dat',
                mount: '/music',
                sampleRate: 44100,
                channels: 2,
                bits: 16,
                tracks: TH11_MUSIC_TRACKS,
            },
        },
    },
    {
        id: 'th15',
        title: '东方绀珠传 ～ Legacy of Lunatic Kingdom',
        requiredFiles: [
            'th15.html', 'manifest.json', 'runtime-files.json',
            'shell.mjs', 'th15.wasm',
        ],
        dataHint: '需要 th15.dat（或 th15.data）；BGM 用 music/th15_*.ogg，或提供 thbgm.dat 自动转换',
        adapter: 'directory-managed',
        dataFile: 'th15.dat',
        alternateDataFiles: ['th15.data'],
        saveRoot: '/savesth15',
        music: {
            ogg: { pattern: /^(?:th15_\d{2}|th128_08)\.ogg$/i, mount: '/music' },
            archiveConversion: {
                fileName: 'thbgm.dat',
                mount: '/music',
                sampleRate: 44100,
                channels: 2,
                bits: 16,
                tracks: TH15_MUSIC_TRACKS,
            },
        },
    },
    {
        id: 'th16',
        title: '东方天空璋 ～ Hidden Star in Four Seasons',
        requiredFiles: [
            'th16.html',
            'manifest.json',
            'runtime-files.json',
            'shell.mjs',
            'directory-keyboard.mjs',
            'eagler-host.mjs',
            'th16-sdl.mjs',
            'th16-sdl.wasm',
            'resources.json',
        ],
        dataHint: '需要 th16.dat；BGM 可用 bgm-ogg/*.ogg，或提供 thbgm.dat 自动转换',
        adapter: 'directory-managed',
        dataFile: 'th16.dat',
        saveRoot: '/savesth16',
        music: {
            ogg: {
                pattern: /^(?:th16_(?:\d{2})|th128_08)\.ogg$/i,
                mount: '/bgm-ogg',
            },
            archiveConversion: {
                fileName: 'thbgm.dat',
                mount: '/bgm-ogg',
                sampleRate: 44100,
                channels: 2,
                bits: 16,
                tracks: TH16_MUSIC_TRACKS,
            },
        },
    },
    {
        id: 'th17',
        title: '东方鬼形兽 ～ Wily Beast and Weakest Creature',
        requiredFiles: [
            'th17.html', 'manifest.json', 'runtime-files.json',
            'shell.mjs', 'th17.wasm',
        ],
        dataHint: '需要 th17.dat（或 th17.data）；BGM 用 music/th17_*.ogg，或提供 thbgm.dat 自动转换',
        adapter: 'directory-managed',
        dataFile: 'th17.dat',
        alternateDataFiles: ['th17.data'],
        saveRoot: '/savesth17',
        music: {
            ogg: { pattern: /^(?:th17_\d{2}|th128_08)\.ogg$/i, mount: '/music' },
            archiveConversion: {
                fileName: 'thbgm.dat',
                mount: '/music',
                sampleRate: 44100,
                channels: 2,
                bits: 16,
                tracks: TH17_MUSIC_TRACKS,
            },
        },
    },
    {
        id: 'th20',
        title: '东方锦上京 ～ Fossilized Wonders',
        requiredFiles: [
            'th20.html', 'manifest.json', 'runtime-files.json',
            'shell.mjs', 'th20-sdl.wasm',
        ],
        dataHint: '需要 th20.dat（或 th20.data）；BGM 用 bgm-ogg/th20_*.ogg，或提供 thbgm.dat 自动转换',
        adapter: 'directory-managed',
        dataFile: 'th20.dat',
        alternateDataFiles: ['th20.data'],
        saveRoot: '/savesth20',
        music: {
            ogg: { pattern: /^(?:th20_\d{2}|th128_08)\.ogg$/i, mount: '/bgm-ogg' },
            archiveConversion: {
                fileName: 'thbgm.dat',
                mount: '/bgm-ogg',
                sampleRate: 44100,
                channels: 2,
                bits: 16,
                tracks: TH20_MUSIC_TRACKS,
            },
        },
    },
];

