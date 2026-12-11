import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { GameInfo, ResolvedGameResources } from '../types';
import {
    getConfiguredFontDir, getGameDataDirs, getRuntimeDir, findFileInDir,
} from '../config';
import { resolveFonts } from './fonts';
import { resolveGameData } from './data-package';
import { preparePatchedDirectoryRuntime } from './runtime-patch-directory';
import { prepareArchiveMusic } from './music-convert';

export async function resolveGameResources(
    context: vscode.ExtensionContext,
    game: GameInfo,
    progress?: vscode.Progress<{ message?: string; increment?: number }>,
): Promise<ResolvedGameResources> {
    // 1. 定位基础资源路径
    const mediaUri = vscode.Uri.joinPath(context.extensionUri, 'media');
    const mediaDir = path.join(context.extensionUri.fsPath, 'media');
    const runtimeDir = getRuntimeDir(mediaUri, game);
    const fonts = resolveFonts(mediaDir, game.id);

    // 2. 按照适配类型分流
    if (game.adapter === 'directory-managed') {
        // 2.1 (th08+) 数据目录和候选档案名(先dataFile再候选)
        const gameDataDirs = getGameDataDirs(context.extensionUri, game);
        const dataFiles = [
            game.dataFile ?? `${game.id}.dat`,
            ...(game.alternateDataFiles ?? []),
        ];
        // 2.2 找符合要求的档案文件
        let archive: string | undefined;
        for (const dir of gameDataDirs) {
            for (const name of dataFiles) {
                archive = findFileInDir(dir, name);
                if (archive) { break; }
            }
            if (archive) { break; }
        }
        // 2.3 未？找。。到！
        if (!archive) {
            throw new Error(
                `未找到 ${dataFiles.join(' 或 ')}。请设置游戏数据目录，或把它放到 `
                + `${path.join(context.extensionUri.fsPath, 'media', game.id, 'data')} 等位置。`);
        }
        // 2.4 文件大小校验
        const size = (await fs.promises.stat(archive)).size;
        // th20 的主档案约 151 MiB；th11/th20 的宿主允许到 512 MiB。
        if (size < 16 || size > 512 * 1024 * 1024) {
            throw new Error(`${path.basename(archive)} 大小异常：${size} 字节`);
        }
        // 2.5 准备目录补丁和音乐
        progress?.report({ message: `准备 ${game.id} Runtime 补丁` });
        const patchedRuntimeDirPath = await preparePatchedDirectoryRuntime(context, game, runtimeDir);
        const preferredMusicDir = await prepareArchiveMusic(context, game, progress);
        return {
            ...fonts,
            adapter: 'directory-managed',
            dataPath: archive,
            dataSource: 'archive',
            runtimeDirPath: runtimeDir.fsPath,
            patchedRuntimeDirPath,
            preferredMusicDir,
        };
    }

    // 2.6 (th06/07) 单文件
    const data = await resolveGameData(context, game, getConfiguredFontDir(game.id), progress);
    return {
        ...fonts,
        adapter: 'single-file',
        dataPath: data.dataPath,
        dataSource: data.dataSource,
        runtimeDirPath: runtimeDir.fsPath,
    };
}

/** 防止连续点击 Play 时并发生成同一个 .data。 */
// 游戏id -> 进行中的解析
const resolvingGames = new Map<string, Promise<ResolvedGameResources>>();

export function resolveGameResourcesOnce(
    context: vscode.ExtensionContext,
    game: GameInfo,
    progress?: vscode.Progress<{ message?: string; increment?: number }>,
): Promise<ResolvedGameResources> {
    const running = resolvingGames.get(game.id);
    if (running) { return running; }
    const promise = resolveGameResources(context, game, progress)
        .finally(() => { resolvingGames.delete(game.id); });
    resolvingGames.set(game.id, promise);
    return promise;
}

