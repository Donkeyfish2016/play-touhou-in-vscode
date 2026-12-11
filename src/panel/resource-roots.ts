import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { GameInfo, ResolvedGameResources } from '../types';
import {
    getConfiguredFontDir, getGameDataDirs, getMusicDirs, getRuntimeDir,
} from '../config';
import { isDirectory } from '../utils';

/** Webview 资源访问白名单 */
export function getResourceRoots(
    context: vscode.ExtensionContext,
    game: GameInfo,
    resolved: ResolvedGameResources,
): vscode.Uri[] {
    try {
        fs.mkdirSync(context.globalStorageUri.fsPath, { recursive: true });
    } catch {
        // Webview 根即使不存在也不会影响后续错误提示
    }
    const mediaUri = vscode.Uri.joinPath(context.extensionUri, 'media');
    const roots: vscode.Uri[] = [
        mediaUri,
        getRuntimeDir(mediaUri, game),
        context.globalStorageUri,
        vscode.Uri.file(path.dirname(resolved.dataPath)),
        ...getMusicDirs(context.extensionUri, game),
    ];
    if (resolved.patchedRuntimeDirPath) {
        roots.unshift(vscode.Uri.file(resolved.patchedRuntimeDirPath));
    }
    if (resolved.preferredMusicDir) {
        roots.unshift(vscode.Uri.file(resolved.preferredMusicDir));
    }
    for (const gameDataDir of getGameDataDirs(context.extensionUri, game)) {
        if (isDirectory(gameDataDir)) { roots.push(vscode.Uri.file(gameDataDir)); }
    }
    const fontDir = getConfiguredFontDir(game.id);
    if (fontDir) { roots.push(vscode.Uri.file(fontDir)); }

    const seen = new Set<string>();
    return roots.filter(uri => {
        const key = uri.fsPath;
        if (seen.has(key)) { return false; }
        seen.add(key);
        return true;
    });
}

