import { spawn, spawnSync } from 'child_process';
import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import {
    GameInfo, MusicArchiveConversion, MusicTrackLayout, OggInfo,
} from '../types';
import { MUSIC_CONVERSION_VERSION } from '../constants';
import {
    getGameDataDirs, getGameDirs, getMusicDirs, findFileInDir,
} from '../config';
import { errorMessage, log, warn } from '../utils';

/* ─────────────────── 音乐档案 → OGG（th08） ─────────────────── */

// 记录已经弹过的警告 key
const musicWarnings = new Set<string>();

export function warnMusicOnce(key: string, message: string): void {
    // 1. 同一类型问题只弹一次
    if (musicWarnings.has(key)) { return; }
    musicWarnings.add(key);
    warn(message);
    void vscode.window.showWarningMessage(message);
}

/** 读取 Vorbis 识别头与最后一个音频页的 granule（PCM 采样数）。 */
export async function readOggInfo(filePath: string): Promise<OggInfo | undefined> {
    let handle: Awaited<ReturnType<typeof fs.promises.open>> | undefined;
    try {
        // 1. 打开 OGG 文件句柄并获取大小
        handle = await fs.promises.open(filePath, 'r');
        const stat = await handle.stat();
        if (stat.size < 64) { return undefined; }

        // 2. 读取文件头，定位 Vorbis 识别头并从中获取音频信息
        const headLength = Math.min(stat.size, 4096);
        const head = Buffer.alloc(headLength);
        await handle.read(head, 0, headLength, 0);
        const marker = head.indexOf(Buffer.from('vorbis'));
        if (marker < 10) { return undefined; }
        const channels = head[marker + 10];
        const sampleRate = head.readUInt32LE(marker + 11);
        if (!sampleRate || !channels) { return undefined; }

        // 3. 读取文件尾，定位最后一个音频页的 granule（PCM 采样数）
        const tailLength = Math.min(stat.size, 65536);
        const tail = Buffer.alloc(tailLength);
        await handle.read(tail, 0, tailLength, stat.size - tailLength);
        let frames = -1;
        let searchFrom = tail.length - 4;
        while (searchFrom >= 0) {
            const page = tail.lastIndexOf(Buffer.from('OggS'), searchFrom);
            if (page < 0 || page + 14 > tail.length) { break; }
            const granule = tail.readBigUInt64LE(page + 6);
            if (granule > 0n && granule <= BigInt(Number.MAX_SAFE_INTEGER)) {
                frames = Number(granule);
                break;
            }
            searchFrom = page - 1;
        }
        if (frames < 0) { return undefined; }
        return { sampleRate, channels, frames };
    } catch {
        return undefined;
    } finally {
        // 4. 关闭句柄
        await handle?.close().catch(() => undefined);
    }
}

function trackSampleRate(conversion: MusicArchiveConversion, track: MusicTrackLayout): number {
    return track.sampleRate ?? conversion.sampleRate;
}

/** 每个规范音轨都有对应 OGG，且帧数与原作 PCM 完全一致。 */
export async function hasCompleteOggSet(
    dirs: vscode.Uri[],
    conversion: MusicArchiveConversion,
): Promise<boolean> {
    const bytesPerFrame = conversion.channels * (conversion.bits / 8);
    for (const track of conversion.tracks) {
        // 1. 官方 PCM 长度换算成帧数
        const expectedFrames = track.length / bytesPerFrame;
        let file: string | undefined;
        // 2. 在候选目录中找所需 ogg
        for (const dir of dirs) {
            file = findFileInDir(dir.fsPath, `${track.name}.ogg`);
            if (file) { break; }
        }
        if (!file) { return false; }
        // 3. 找到了就进行校验
        const info = await readOggInfo(file);
        if (!info
            || info.sampleRate !== trackSampleRate(conversion, track)
            || info.channels !== conversion.channels
            || info.frames !== expectedFrames) {
            return false;
        }
    }
    return true;
}

export function findMusicArchive(
    fileName: string,
    dirs: vscode.Uri[],
    gameDataDirs: string[],
): string | undefined {
    // 1. 先在音乐目录中找 thbgm.dat
    for (const dir of dirs) {
        const found = findFileInDir(dir.fsPath, fileName);
        if (found) { return found; }
    }
    // 2. 再在游戏数据目录中找 thbgm.dat
    for (const dir of gameDataDirs) {
        const found = findFileInDir(dir, fileName);
        if (found) { return found; }
    }
    return undefined;
}

export function getFfmpegCommand(): string {
    let command = (vscode.workspace.getConfiguration('touhou')
        .get<string>('ffmpegPath') ?? '').trim();
    // 去掉外层双引号
    if (/^".*"$/.test(command)) { command = command.slice(1, -1); }
    return command || 'ffmpeg';
}

// 模块级缓存: 探测本机 ffmpeg 是否可用，并避免重复探测
let ffmpegCheck: { command: string; available: boolean } | undefined;
export function resetFfmpegCheck(): void { ffmpegCheck = undefined; }
export function hasFfmpeg(): boolean {
    // 1. 缓存命令与当前命令一致时，返回缓存的可用状态
    const command = getFfmpegCommand();
    if (ffmpegCheck?.command === command) { return ffmpegCheck.available; }
    // 2. 不一致时，重新检测是否可用
    let available = false;
    try {
        // 2.1 尝试执行 ffmpeg 版本查询，退出码为0即可用
        const result = spawnSync(command, ['-hide_banner', '-version'], {
            encoding: 'utf8',
            windowsHide: true,
        });
        available = result.status === 0;
    } catch {
        available = false;
    }
    // 3. 更新缓存
    ffmpegCheck = { command, available };
    return available;
}

/** 把 thbgm.dat 中的一段裸 PCM 交给 ffmpeg 编码为 OGG。 */
export function encodeOggTrack(
    archivePath: string,
    track: MusicTrackLayout,
    outputPath: string,
    conversion: MusicArchiveConversion,
): Promise<void> {
    return new Promise((resolve, reject) => {
        // 2. 读取标准输入的 PCM 数据
        const child = spawn(getFfmpegCommand(), [
            '-hide_banner', '-loglevel', 'error',
            '-f', 's16le',                              // 输入格式 = 有符号 16 位小端裸 PCM
            '-ar', String(trackSampleRate(conversion, track)), // 该曲目的原始采样率
            '-ac', String(conversion.channels),         // 声道数
            '-i', 'pipe:0',                             // 从 stdin 读
            '-c:a', 'libvorbis',                        // 编码器 = Vorbis
            '-q:a', '5',                                // 质量 5
            '-f', 'ogg',
            'pipe:1',                                   // 输出 ogg 到 stdout
        ], { windowsHide: true });
        const chunks: Buffer[] = [];
        let stderr = '';
        let settled = false;
        const fail = (error: Error): void => {
            if (settled) { return; }
            settled = true;
            reject(error);
        };
        // 3. 挂事件
        child.on('error', fail);
        // ffmpeg 提前退出时 stdin 可能触发 EPIPE；由 close/error 统一处理
        child.stdin.on('error', () => undefined);
        child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
        child.stderr.on('data', (chunk: Buffer) => {
            if (stderr.length < 8192) { stderr += chunk.toString(); }
        });
        child.on('close', (code: number | null) => {
            if (settled) { return; }
            if (code !== 0) {
                fail(new Error(`ffmpeg 编码 ${track.name} 失败（${code}）：${stderr.trim()}`));
                return;
            }
            const bytes = Buffer.concat(chunks);
            if (bytes.length === 0) {
                fail(new Error(`ffmpeg 编码 ${track.name} 返回空文件`));
                return;
            }
            settled = true;
            // 写出完整 ogg 文件
            fs.promises.writeFile(outputPath, bytes).then(resolve, reject);
        });

        // 1. 切片 thbgm.dat 的该曲区间并进 stdin
        const input = fs.createReadStream(archivePath, {
            start: track.offset,
            end: track.offset + track.length - 1,
        });
        input.on('error', fail);
        input.pipe(child.stdin);
    });
}

/**
 * 把 thbgm.dat 的整段 PCM 编码成一条连续 OGG。
 * TH13 这类 Runtime 会校验单流的总 PCM 帧数，逐曲 OGG 不能直接使用。
 */
export function encodeOggArchive(
    archivePath: string,
    conversion: MusicArchiveConversion,
    totalBytes: number,
    outputPath: string,
): Promise<void> {
    return new Promise((resolve, reject) => {
        const child = spawn(getFfmpegCommand(), [
            '-hide_banner', '-loglevel', 'error',
            '-f', 's16le',
            '-ar', String(conversion.sampleRate),
            '-ac', String(conversion.channels),
            '-i', 'pipe:0',
            '-c:a', 'libvorbis',
            '-q:a', '5',
            '-f', 'ogg',
            'pipe:1',
        ], { windowsHide: true });
        const chunks: Buffer[] = [];
        let stderr = '';
        let settled = false;
        const fail = (error: Error): void => {
            if (settled) { return; }
            settled = true;
            reject(error);
        };
        child.on('error', fail);
        child.stdin.on('error', () => undefined);
        child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
        child.stderr.on('data', (chunk: Buffer) => {
            if (stderr.length < 8192) { stderr += chunk.toString(); }
        });
        child.on('close', (code: number | null) => {
            if (settled) { return; }
            if (code !== 0) {
                fail(new Error(`ffmpeg 编码连续 OGG 失败（${code}）：${stderr.trim()}`));
                return;
            }
            const bytes = Buffer.concat(chunks);
            if (bytes.length === 0) {
                fail(new Error('ffmpeg 编码连续 OGG 返回空文件'));
                return;
            }
            settled = true;
            fs.promises.writeFile(outputPath, bytes).then(resolve, reject);
        });
        // 原作 PCM 可能从文件头 0 开始有少量头字节；整段编码能保证
        // thbgm.fmt 中的 offset 与解码后的 PCM 帧一一对应。
        // TH13 的 22050 Hz 曲目仍按原字节写入这条 44100 Hz 流，
        // Runtime 会根据 fmt 的 rate 在播放时保持原曲时长。
        const input = fs.createReadStream(archivePath, {
            start: 0,
            end: Math.max(0, totalBytes - 1),
        });
        input.on('error', fail);
        input.pipe(child.stdin);
    });
}

function singleOutputName(game: GameInfo, conversion: MusicArchiveConversion): string | undefined {
    // TH13 的 Runtime 原生只接受 /assets/thbgm.ogg；布局补上后自动生成。
    return conversion.singleFile ?? (game.id === 'th13' ? 'thbgm.ogg' : undefined);
}

/**
 * 确保存在与 thbgm.fmt 总帧数匹配的单流 OGG。
 * 逐曲转换仍保留；这里额外生成 Runtime 实际打开的文件。
 */
async function ensureSingleArchive(
    game: GameInfo,
    conversion: MusicArchiveConversion,
    archivePath: string,
    destination: string,
): Promise<boolean> {
    const name = singleOutputName(game, conversion);
    if (!name) { return true; }
    const target = path.join(destination, name);
    const totalBytes = conversion.tracks.reduce(
        (max, track) => Math.max(max, track.offset + track.length), 0);
    const bytesPerFrame = conversion.channels * (conversion.bits / 8);
    const expectedFrames = totalBytes / bytesPerFrame;
    const old = await readOggInfo(target);
    if (old
        && old.sampleRate === conversion.sampleRate
        && old.channels === conversion.channels
        && old.frames === expectedFrames) {
        return true;
    }
    if (!hasFfmpeg()) {
        warnMusicOnce(
            `${game.id}:ffmpeg-single`,
            `${game.id} 需要单流 OGG，但找不到 ffmpeg（当前使用 ${getFfmpegCommand()}）。`);
        return false;
    }
    const temporary = path.join(
        destination, `.${name}.tmp-${process.pid}-${Date.now()}`);
    try {
        await fs.promises.rm(temporary, { force: true });
        await encodeOggArchive(archivePath, conversion, totalBytes, temporary);
        const info = await readOggInfo(temporary);
        if (!info
            || info.sampleRate !== conversion.sampleRate
            || info.channels !== conversion.channels
            || info.frames !== expectedFrames) {
            throw new Error(
                `${name} 的帧数与 thbgm.fmt 不符`
                + `（${info?.frames ?? '未知'}/${expectedFrames}）。`);
        }
        await fs.promises.rm(target, { force: true });
        await fs.promises.rename(temporary, target);
        log(`${game.id}: 已生成连续 OGG ${target}`);
        return true;
    } catch (e) {
        await fs.promises.rm(temporary, { force: true }).catch(() => undefined);
        warn(`${game.id}: 生成连续 OGG 失败:`, e);
        return false;
    }
}

/** OGG 转换结果写入配置的音乐目录；未配置时优先已有音乐子目录，其次档案目录。 */
export function chooseMusicDestination(
    game: GameInfo,
    dirs: vscode.Uri[],
    archivePath: string,
): string {
    // 1. 优先用音乐目录
    const configured = getGameDirs(game.id).musicDir;
    if (configured) { return configured; }
    // 2. 若 thbgm.dat 所在目录本身就在扫描目录里 → 写到档案目录
    const archiveDir = path.dirname(archivePath);
    if (dirs.some(dir => path.resolve(dir.fsPath) === path.resolve(archiveDir))) {
        return archiveDir;
    }
    // 3. 在 dirs 里找 basename 为 music / bgm-ogg / bgm 的目录
    const musicDir = dirs.find(dir => {
        const name = path.basename(dir.fsPath).toLowerCase();
        return name === 'music' || name === 'bgm-ogg' || name === 'bgm';
    });
    // 4. 若找到，写入该目录；否则写入档案目录
    return musicDir?.fsPath ?? archiveDir;
}

/** 转换主循环 */
export async function convertMusicArchive(
    game: GameInfo,
    conversion: MusicArchiveConversion,
    archivePath: string,
    dirs: vscode.Uri[],
    progress?: vscode.Progress<{ message?: string; increment?: number }>,
): Promise<string | undefined> {
    // 1. 档案所需最小字节
    const totalBytes = conversion.tracks.reduce(
        (max, track) => Math.max(max, track.offset + track.length), 0);
    // 2. 校验档案存在与大小
    let stat: fs.Stats;
    try {
        stat = await fs.promises.stat(archivePath);
    } catch (e) {
        warn(`无法读取音乐档案 ${archivePath}:`, e);
        return undefined;
    }
    if (stat.size < totalBytes) {
        warnMusicOnce(
            `${game.id}:archive-size`,
            `${game.id} 的 ${path.basename(archivePath)} 大小与官方布局不符（${stat.size}/${totalBytes}），无法自动转换音乐。`);
        return undefined;
    }
    // 3. 校验 ffmpeg
    if (!hasFfmpeg()) {
        const command = getFfmpegCommand();
        warnMusicOnce(
            `${game.id}:ffmpeg`,
            `${game.id} 需要 OGG 音乐，但找不到 ffmpeg（当前使用 ${command}）。`
            + '请通过 “Touhou: 设置 FFmpeg 路径” 选择本机 ffmpeg，或把它加入 PATH；'
            + `也可以从 ${path.basename(archivePath)} 手动转换为规范命名的 bgm-ogg。`);
        return undefined;
    }

    // 4. 确定并创建目标目录
    const destination = chooseMusicDestination(game, dirs, archivePath);
    try {
        await fs.promises.mkdir(destination, { recursive: true });
    } catch (e) {
        warnMusicOnce(
            `${game.id}:music-destination`,
            `${game.id} 无法创建音乐目录 ${destination}：${errorMessage(e)}`);
        return undefined;
    }

    // 5. 逐曲转换
    const bytesPerFrame = conversion.channels * (conversion.bits / 8);
    let converted = 0;
    let activeTemporary: string | undefined;
    try {
        const total = conversion.tracks.length;
        for (let i = 0; i < total; i++) {
            const track = conversion.tracks[i];
            const expectedFrames = track.length / bytesPerFrame;
            let existing: string | undefined;
            // 5.1 跳过已存在的曲目
            for (const dir of dirs) {
                existing = findFileInDir(dir.fsPath, `${track.name}.ogg`);
                if (existing) { break; }
            }
            if (existing) {
                const info = await readOggInfo(existing);
                if (info
                    && info.sampleRate === trackSampleRate(conversion, track)
                    && info.channels === conversion.channels
                    && info.frames === expectedFrames) {
                    continue;
                }
            }
            // 5.2 更新进度，生成临时文件名并清理残留
            progress?.report({
                message: `转换 ${game.id} 音乐 ${i + 1}/${total}：${track.name}`,
                increment: 100 / total,
            });
            const target = path.join(destination, `${track.name}.ogg`);
            activeTemporary = path.join(
                destination, `.${track.name}.ogg.tmp-${process.pid}-${Date.now()}`);
            await fs.promises.rm(activeTemporary, { force: true });
            // 5.3 编码到临时文件，然后再校验
            await encodeOggTrack(archivePath, track, activeTemporary, conversion);
            const info = await readOggInfo(activeTemporary);
            if (!info
                || info.sampleRate !== trackSampleRate(conversion, track)
                || info.channels !== conversion.channels
                || info.frames !== expectedFrames) {
                throw new Error(
                    `${track.name}.ogg 转换结果不符合 Runtime 帧数要求`
                    + `（${info?.frames ?? '未知'}/${expectedFrames}）。`);
            }
            // 5.4 移动临时文件到目标位置
            await fs.promises.rm(target, { force: true });
            await fs.promises.rename(activeTemporary, target);
            activeTemporary = undefined;
            converted++;
        }
        // 6. Runtime 需要单流时，额外生成一条连续 OGG；逐曲文件仍保留。
        await ensureSingleArchive(game, conversion, archivePath, destination);
        // 7. 写清单
        await fs.promises.writeFile(path.join(destination, '.touhou-music.json'), JSON.stringify({
            schema: 'touhou-vscode/music-conversion/1',
            version: MUSIC_CONVERSION_VERSION,
            game: game.id,
            source: archivePath,
            sourceBytes: stat.size,
            sourceMtimeMs: stat.mtimeMs,
            tracks: conversion.tracks.map(track => track.name),
            convertedAt: new Date().toISOString(),
        }, null, 2));
        log(`${game.id}: 已从 ${path.basename(archivePath)} 转换 ${converted} 首 OGG 音乐到 ${destination}`);
        return destination;
    } catch (e) {
        // 8. 异常时清理残留
        if (activeTemporary) {
            await fs.promises.rm(activeTemporary, { force: true }).catch(() => undefined);
        }
        warn(`${game.id}: 自动转换音乐失败:`, e);
        warnMusicOnce(
            `${game.id}:convert-failed`,
            `${game.id} 音乐自动转换失败：${errorMessage(e)}。`
            + '请检查 ffmpeg 路径与该音乐目录的写入权限。');
        return undefined;
    }
}

/**
 * 目录式 Runtime（th08/th10/th11/th15/th17/th20）只读取 OGG，并会校验帧数。
 * 如果现有 OGG 集不完整/帧数不符，就从 thbgm.dat 转换到本机音乐目录。
 */
export async function prepareArchiveMusic(
    context: vscode.ExtensionContext,
    game: GameInfo,
    progress?: vscode.Progress<{ message?: string; increment?: number }>,
): Promise<string | undefined> {
    // 1. 不需要转换直接返回
    const conversion = game.music?.archiveConversion;
    if (!conversion) { return undefined; }
    // 2. 查找音乐档案并确定目标目录
    const dirs = getMusicDirs(context.extensionUri, game);
    const archivePath = findMusicArchive(
        conversion.fileName, dirs, getGameDataDirs(context.extensionUri, game));
    const destination = archivePath
        ? chooseMusicDestination(game, dirs, archivePath)
        : undefined;
    const destinationOutside =
        !!destination
        && !dirs.some(dir => path.resolve(dir.fsPath) === path.resolve(destination));
    // 扫描时会把“转换写入目录”放在最前；校验顺序必须与它一致，
    // 否则前面的无效 OGG 会遮蔽后面已经正确的文件。
    const scanDirs = destination
        ? [
            vscode.Uri.file(destination),
            ...dirs.filter(dir => path.resolve(dir.fsPath) !== path.resolve(destination)),
        ]
        : dirs;
    // 2.1 已经提供了符合总帧数的单流 thbgm.ogg 时无需再转换。
    const singleName = singleOutputName(game, conversion);
    if (singleName) {
        const totalBytes = conversion.tracks.reduce(
            (max, track) => Math.max(max, track.offset + track.length), 0);
        const expectedFrames = totalBytes / (conversion.channels * (conversion.bits / 8));
        for (const dir of scanDirs) {
            const file = findFileInDir(dir.fsPath, singleName);
            if (!file) { continue; }
            const info = await readOggInfo(file);
            if (info
                && info.sampleRate === conversion.sampleRate
                && info.channels === conversion.channels
                && info.frames === expectedFrames) {
                log(`${game.id}: 已找到可用的连续 OGG ${singleName}`);
                return destinationOutside ? destination : undefined;
            }
        }
    }
    // 3. 逐曲 OGG 已齐全时，仍要确保 TH13 这类 Runtime 需要的单流文件存在。
    if (await hasCompleteOggSet(scanDirs, conversion)) {
        log(`${game.id}: 已找到完整且帧数匹配的 OGG 音乐`);
        if (archivePath) {
            await ensureSingleArchive(game, conversion, archivePath, destination!);
        }
        return destinationOutside ? destination : undefined;
    }
    if (!archivePath) {
        warn(`${game.id}: 未找到 ${conversion.fileName}，无法自动准备 OGG 音乐`);
        return undefined;
    }
    // 4. 转换音乐档案
    progress?.report({ message: `检查 ${game.id} 音乐档案` });
    return convertMusicArchive(game, conversion, archivePath, scanDirs, progress);
}

