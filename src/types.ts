export interface GameMusicFileRule {
    /** 匹配音乐文件名。 */
    pattern: RegExp;
    /** 写入 Runtime 虚拟文件系统的目录，例如 /bgm 或 /bgm-ogg。 */
    mount: string;
}

export interface GameMusicArchive {
    /** 单个音乐档案文件名，例如 thbgm.dat。 */
    fileName: string;
    /** Runtime 期望的虚拟文件系统路径，例如 /thbgm.dat。 */
    path: string;
}

/** 原作 thbgm.dat 中的一条 PCM 音轨；length 为字节数。 */
export interface MusicTrackLayout {
    /** 不含扩展名的规范名称，例如 th08_01 / th08_13b。 */
    name: string;
    offset: number;
    loop: number;
    length: number;
    /** 该曲目的原始采样率；缺省使用 MusicArchiveConversion.sampleRate。 */
    sampleRate?: number;
}

/**
 * 有些目录式 Runtime 只接受 OGG（例如 th08：C++ 侧会校验解码帧数），
 * 但原作以 thbgm.dat 的裸 PCM 形式提供音乐。这里声明档案布局，
 * 扩展可以用 ffmpeg 在本地把它转换成规范命名的 OGG 缓存。
 */
export interface MusicArchiveConversion {
    fileName: string;
    /** 生成文件的挂载目录，例如 /bgm-ogg。 */
    mount: string;
    sampleRate: number;
    channels: number;
    bits: number;
    tracks: MusicTrackLayout[];
    /**
     * 额外生成一条连续 OGG（例如 TH13 的 thbgm.ogg）。
     * 某些 Runtime 不接受逐曲文件，只接受覆盖整个 thbgm.dat PCM 的单流。
     */
    singleFile?: string;
}

/**
 * 各作品的音乐资源约定：
 * - th06：逐曲 /bgm/th06_XX.wav|ogg；
 * - th07：逐曲 OGG 位于 /bgm-ogg，或单个 /thbgm.dat（WAV 模式）；
 * - th08+：只接受 /bgm-ogg/th08_XX.ogg，可由 thbgm.dat 自动转换。
 */
export interface GameMusicLayout {
    ogg?: GameMusicFileRule;
    wav?: GameMusicFileRule;
    archive?: GameMusicArchive;
    archiveConversion?: MusicArchiveConversion;
}

export type GameAdapter = 'single-file' | 'directory-managed';

export interface GameInfo {
    id: string;
    title: string;
    /**
     * 扩展自身提供的 Runtime 文件（相对 media/ 或 media/<gameId>/）。
     * 原作 .data、字体和音乐由用户在设置中指定，不在此列。
     */
    requiredFiles: string[];
    /** 需要用户提供的原作数据提示，用于侧栏与错误信息。 */
    dataHint: string;
    /** single-file：th06/th07 的 Emscripten 预加载包；directory-managed：th08+ 的目录式 Runtime。 */
    adapter: GameAdapter;
    /** directory-managed Runtime 需要的原作档案文件名（例如 th08.dat）。 */
    dataFile?: string;
    /** 也接受的等价档案名（例如 prepare 脚本生成的 th10.data）。 */
    alternateDataFiles?: string[];
    /** directory-managed Runtime 的存档根，用于日志；缺省时从 HTML 探测。 */
    saveRoot?: string;
    /** 音乐资源约定；缺省时接受任意 .ogg/.wav 并挂到 /bgm。 */
    music?: GameMusicLayout;
}

export type GameDirKey = 'gameDataDir' | 'fontDir' | 'musicDir' | 'replayDir';
export type GameDirSettings = Partial<Record<GameDirKey, string>>;
export type ResolvedGameDirs = Record<GameDirKey, string>;

export interface MusicResource {
    url: string; // 物理文件的可访问 URL
    path: string; // 虚拟文件系统里的路径
    size: number;
    mode: 'ogg' | 'wav';
}

export interface ResolvedFonts {
    vanillaFontPath: string; // msgothic.ttc
    unicodeFontPath: string; // unifont
    fontSource: 'configured' | 'bundled';
}

export interface ResolvedGameData {
    dataPath: string;
    dataSource: 'prebuilt' | 'assembled' | 'bundled';
}

export interface ResolvedGameResources extends ResolvedFonts {
    adapter: GameAdapter;
    dataPath: string;
    dataSource: 'prebuilt' | 'assembled' | 'bundled' | 'archive';
    runtimeDirPath: string;
    patchedRuntimeDirPath?: string;
    /** thbgm.dat 转换后写入的本机音乐目录；扫描时优先使用。 */
    preferredMusicDir?: string;
}

export interface PackageEntry {
    filename: string;
    start: number;
    end: number;
}

export interface PackageLayout {
    entries: PackageEntry[];
    total: number;
    hash: string;
}

export interface FontSearchOptions {
    names: string[];
    prefixes?: string[];
    extensions: string[];
    exclude?: string;
}

export interface OggInfo {
    sampleRate: number;
    channels: number;
    frames: number;
}

export interface PatchReport {
    name: string;
    ok: boolean;
}

export interface PatchedRuntime {
    html: string;
    report: PatchReport[];
}

export interface BuiltGameHtml {
    html: string;
    saveRoot: string;
    report: PatchReport[];
}

export interface SaveFileToImport {
    relPath: string;
    absPath: string;
}

