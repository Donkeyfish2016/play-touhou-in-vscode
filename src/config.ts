import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import {
    GameDirKey, GameDirSettings, GameInfo, ResolvedGameDirs,
} from './types';
import { isDirectory, isFile } from './utils';

/**
 * Runtime 可能直接放在 media/ 下（th06），也可能放在 media/<gameId>/ 下（th07）。
 * 优先使用带对应 HTML 的子目录，否则回退到 media/。
 */
export function getRuntimeDir(mediaUri: vscode.Uri, game: GameInfo): vscode.Uri {
    // 1. 定位 Runtime 目录
    const nested = vscode.Uri.joinPath(mediaUri, game.id);
    if (isFile(path.join(nested.fsPath, `${game.id}.html`))) {
        return nested;
    }
    return mediaUri;
}

/**
 * 获取 Runtime 文件清单，侧栏"Runtime 就绪"校验用这个函数来判断 media/ 里的文件是否齐全
 */
export function getRuntimeFileList(game: GameInfo, runtimeDir: vscode.Uri): string[] {
    try {
        // 1. 目录式 Runtime 自带 runtime-files.json
        const manifest = JSON.parse(
            fs.readFileSync(path.join(runtimeDir.fsPath, 'runtime-files.json'), 'utf8'));
        const names = Object.keys(manifest?.files ?? {});
        if (names.length > 0) { return names; }
    } catch {
        // 2. 单文件 Runtime 没有 runtime-files.json
    }
    return game.requiredFiles;
}

/**
 * 每个游戏可以配置独立的四类目录：
 *   touhou.gameDirs[gameId] = {gameDataDir, fontDir, musicDir, replayDir}
 * 未配置的键回退到旧版全局设置，保证已有用户配置不失效。
 */
export function getGameDirs(gameId: string): ResolvedGameDirs {
    // 1. 从配置文件读取当前游戏目录设置
    const configuration = vscode.workspace.getConfiguration('touhou');
    const all = configuration.get<Record<string, GameDirSettings>>('gameDirs') ?? {};
    const own = all[gameId] ?? {};
    // 2. 返回最终生效的目录字符串，优先游戏独立配置，否则回退全局配置
    const pick = (key: GameDirKey): string => {
        const specific = typeof own[key] === 'string' ? own[key]!.trim() : '';
        if (specific) { return specific; }
        return (configuration.get<string>(key) ?? '').trim();
    };
    // 3. 返回四目录对象
    return {
        gameDataDir: pick('gameDataDir'),
        fontDir: pick('fontDir'),
        musicDir: pick('musicDir'),
        replayDir: pick('replayDir'),
    };
}

/** 音乐目录候选列表 */
export function getMusicDirs(extensionUri: vscode.Uri, game: GameInfo): vscode.Uri[] {
    const dirs: vscode.Uri[] = [];
    const seen = new Set<string>();
    // 1. 去重加入结果数组
    const push = (dir: string): void => {
        if (!dir || !isDirectory(dir)) { return; }
        const key = path.resolve(dir);
        if (seen.has(key)) { return; }
        seen.add(key);
        dirs.push(vscode.Uri.file(dir));
    };
    // 2. 用户选择原作安装目录时，音乐通常在根/这些子目录中。
    const addBase = (base: string): void => {
        push(base);
        for (const subdir of ['bgm', 'bgm-ogg', 'music']) {
            push(path.join(base, subdir));
        }
    };

    // 3. 挂三个候选位置
    const configured = getGameDirs(game.id).musicDir;
    if (configured) { addBase(configured); }

    const projectMedia = path.join(extensionUri.fsPath, 'media');
    addBase(path.join(projectMedia, game.id));
    push(path.join(projectMedia, 'music'));

    // F5 开发时扩展根目录是仓库中的子目录，资源常放在其上一层的 media/。
    // 安装后的扩展一般不存在该路径，检查失败无副作用。
    const siblingMedia = path.join(path.dirname(extensionUri.fsPath), 'media');
    addBase(path.join(siblingMedia, game.id));
    push(path.join(siblingMedia, 'music'));

    return dirs;
}

export function getConfiguredReplayDir(gameId: string): string {
    return getGameDirs(gameId).replayDir;
}

/** 直接取任意资源路径 */
export function getRawConfiguredDir(gameId: string, key: GameDirKey): string {
    return getGameDirs(gameId)[key];
}

export function getConfiguredGameDataDir(gameId: string): string {
    const dir = getRawConfiguredDir(gameId, 'gameDataDir');
    return dir && isDirectory(dir) ? dir : '';
}

/**
 * 数据目录候选：显式配置优先，其次是媒体目录中的 <game>/data 和 <game>/。
 * 与音乐目录一样，F5 开发时也检查仓库上一层（扩展根目录的父目录）。
 */
export function getGameDataDirs(extensionUri: vscode.Uri, game: GameInfo): string[] {
    const dirs: string[] = [];
    const seen = new Set<string>();
    // 1. 去重加入结果数组
    const push = (dir: string): void => {
        if (!dir) { return; }
        const key = path.resolve(dir);
        if (seen.has(key)) { return; }
        seen.add(key);
        dirs.push(dir);
    };
    // 2.1 用户配置的 gameDataDir
    const configured = getRawConfiguredDir(game.id, 'gameDataDir');
    if (configured) { push(configured); }
    // 2.2 媒体目录中的 <game>/data 和 <game>/
    const projectMedia = path.join(extensionUri.fsPath, 'media');
    const siblingMedia = path.join(path.dirname(extensionUri.fsPath), 'media');
    for (const media of [projectMedia, siblingMedia]) {
        push(path.join(media, game.id, 'data'));
        push(path.join(media, game.id));
    }
    return dirs;
}

export function getConfiguredFontDir(gameId: string): string {
    const dir = getRawConfiguredDir(gameId, 'fontDir');
    return dir && isDirectory(dir) ? dir : '';
}

export function findFileInDir(dir: string, name: string): string | undefined {
    try {
        // 1. 拼接完整文件路径并检查是否存在
        const direct = path.join(dir, name);
        if (isFile(direct)) { return direct; }
        // 2. NFC + 大小写不敏感的扫描
        const wanted = name.normalize('NFC').toLowerCase();
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (!entry.isFile()) { continue; }
            if (entry.name.normalize('NFC').toLowerCase() === wanted) {
                return path.join(dir, entry.name);
            }
        }
    } catch {
        // 目录不可读时交给调用方给出统一的缺失提示
    }
    return undefined;
}

