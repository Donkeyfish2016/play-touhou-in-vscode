/* ─────────────────────── 存档文件工具 ─────────────────────── */

import * as fs from 'fs';
import * as path from 'path';
import { SaveFileToImport } from '../types';
import { SAVE_MANIFEST } from '../constants';
import { normalizeRelativeSavePath, legacyFlatToRelative } from './path-utils';
import { isDirectory, warn } from '../utils';

export function getGameSaveDir(replayDir: string, gameId: string): string {
    return path.basename(replayDir).toLowerCase() === gameId.toLowerCase()
        ? replayDir
        : path.join(replayDir, gameId);
}

/** 递归收集存档文件 */
export function collectSaveFilesToImport(replayDir: string, gameId: string): SaveFileToImport[] {
    const result = new Map<string, string>();
    const canonical = getGameSaveDir(replayDir, gameId);

    if (isDirectory(canonical)) {
        const walk = (relDir: string): void => {
            let entries: fs.Dirent[];
            try {
                entries = fs.readdirSync(path.join(canonical, relDir), { withFileTypes: true });
            } catch (e) {
                warn(`无法读取存档目录 ${path.join(canonical, relDir)}:`, e);
                return;
            }
            for (const entry of entries) {
                const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
                if (entry.isDirectory()) {
                    walk(rel);
                    continue;
                }
                if (!entry.isFile() || rel === SAVE_MANIFEST) { continue; }
                if (rel.split('/').some(segment => segment.startsWith('.'))) { continue; }
                // 用户直接把游戏子目录设为 replayDir 时，根层可能仍是旧版扁平文件。
                const mapped = relDir === '' ? legacyFlatToRelative(entry.name) : undefined;
                const safeRel = normalizeRelativeSavePath(mapped ?? rel);
                if (safeRel) {
                    result.set(safeRel, path.join(canonical, ...safeRel.split('/')));
                }
            }
        };
        walk('');
    }

    // 兼容旧版直接导出到 replayDir 根目录的扁平文件。
    // 新布局已经有文件时只补录像是为了迁移旧数据；score.dat / 配置在多作品
    // 之间同名，不能从共用根目录盲目导回另一个作品的存档。
    const hasCanonicalFiles = result.size > 0;
    if (isDirectory(replayDir)) {
        let entries: fs.Dirent[];
        try {
            entries = fs.readdirSync(replayDir, { withFileTypes: true });
        } catch (e) {
            warn(`无法读取存档目录 ${replayDir}:`, e);
            entries = [];
        }
        for (const entry of entries) {
            if (!entry.isFile() || entry.name.startsWith('.')) { continue; }
            const rel = legacyFlatToRelative(entry.name);
            if (!rel || result.has(rel)) { continue; }
            if (hasCanonicalFiles && !rel.startsWith('replay/')) { continue; }
            result.set(rel, path.join(replayDir, entry.name));
        }
    }

    return [...result.entries()].map(([relPath, absPath]) => ({ relPath, absPath }));
}


