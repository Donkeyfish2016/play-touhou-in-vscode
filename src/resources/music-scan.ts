import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { GameInfo, MusicResource } from '../types';
import { DEFAULT_MUSIC_LAYOUT } from '../games';
import { getConfiguredGameDataDir, findFileInDir } from '../config';
import { log, warn, withCacheBust } from '../utils';

/**
 * 按作品约定扫描音乐文件并映射为游戏协议要求的 resources 条目。
 * th06：/bgm/th06_XX.wav|ogg；th07：/bgm-ogg/th07_XX.ogg 或 /thbgm.dat。
 * 多作品共用目录时，文件名规则会过滤掉其它作品的文件。
 */
export function scanMusicResources(
    webview: vscode.Webview,
    musicDirs: vscode.Uri[],
    game: GameInfo,
): MusicResource[] {
    const layout = game.music ?? DEFAULT_MUSIC_LAYOUT;
    const results: MusicResource[] = [];
    const seen = new Set<string>();

    // 1. 收录一个曲目文件，检查是否存在并添加到结果数组
    const add = (filePath: string, mode: 'ogg' | 'wav', resourcePath: string): void => {
        if (seen.has(resourcePath)) { return; }
        let stat: fs.Stats;
        try {
            stat = fs.statSync(filePath);
        } catch {
            return;
        }
        if (!stat.isFile()) { return; }
        seen.add(resourcePath);
        results.push({
            url: withCacheBust(webview.asWebviewUri(vscode.Uri.file(filePath)), stat.mtimeMs),
            path: resourcePath,
            size: stat.size,
            mode,
        });
    };

    // 2. 按文件名归类
    const classify = (name: string): { mode: 'ogg' | 'wav'; path: string } | undefined => {
        const lower = name.toLowerCase();
        if (layout.ogg && layout.ogg.pattern.test(name)) {
            // 删去 mount 末尾斜杆
            const mount = layout.ogg.mount.replace(/\/+$/, '');
            return { mode: 'ogg', path: `${mount}/${lower}` };
        }
        if (layout.wav && layout.wav.pattern.test(name)) {
            const mount = layout.wav.mount.replace(/\/+$/, '');
            return { mode: 'wav', path: `${mount}/${lower}` };
        }
        // 匹配档案文件(thbgm.dat)
        if (layout.archive && lower === layout.archive.fileName.toLowerCase()) {
            return { mode: 'wav', path: layout.archive.path };
        }
        return undefined;
    };

    // 3. 遍历音乐候选目录
    for (const dir of musicDirs) {
        let names: string[];
        try {
            names = fs.readdirSync(dir.fsPath).sort();
        } catch (e) {
            warn(`无法读取音乐目录 ${dir.fsPath}:`, e);
            continue;
        }
        // 收录文件
        for (const name of names) {
            if (!/^[A-Za-z0-9_.-]+$/.test(name)) { continue; } // 协议只允许 ASCII 文件名
            const rule = classify(name);
            if (!rule) { continue; }
            add(path.join(dir.fsPath, name), rule.mode, rule.path);
        }
    }

    // 原作安装目录常把 thbgm.dat 与 th07.dat 放在一起。音乐目录没设置时，
    // 允许从游戏数据目录补一个音乐档案，避免要求用户重复选择同一目录。
    if (layout.archive && !seen.has(layout.archive.path)) {
        const gameDataDir = getConfiguredGameDataDir(game.id);
        if (gameDataDir) {
            const archive = findFileInDir(gameDataDir, layout.archive.fileName);
            if (archive) {
                add(archive, 'wav', layout.archive.path);
            }
        }
    }

    return results;
}

/** 协议一次最多接受 64 个音乐文件；同时有 OGG/WAV（含 thbgm.dat）时优先 OGG。 */
export function chooseMusicSet(resources: MusicResource[]): {
    mode: 'ogg' | 'wav' | 'none';
    resources: MusicResource[];
} {
    // 1. 分出 OGG 和 WAV/档案
    const ogg = resources.filter(r => r.mode === 'ogg');
    const wav = resources.filter(r => r.mode === 'wav');
    if (ogg.length > 0 && wav.length > 0) {
        log(`同时发现 ${ogg.length} 个 OGG 与 ${wav.length} 个 WAV/档案，优先使用 OGG`);
    }
    // 2. 优先使用 ogg
    if (ogg.length > 0) { return { mode: 'ogg', resources: ogg.slice(0, 64) }; }
    if (wav.length > 0) { return { mode: 'wav', resources: wav.slice(0, 64) }; }
    return { mode: 'none', resources: [] };
}
