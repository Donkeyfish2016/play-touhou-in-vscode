import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { GameInfo, PackageEntry, PackageLayout, ResolvedGameData } from '../types';
import { DATA_MANIFEST, DATA_SCHEMA } from '../constants';
import {
    getRawConfiguredDir, getRuntimeDir, findFileInDir,
} from '../config';
import { hashString, isDirectory, isFile, log, warn } from '../utils';

/** Node 的 filehandle.write 可能只写一部分字节就返回 */
export async function writeFully(
    handle: Awaited<ReturnType<typeof fs.promises.open>>,
    bytes: Buffer,
    position: number,
): Promise<number> {
    let written = 0;
    while (written < bytes.length) {
        const result = await handle.write(bytes, written, bytes.length - written, position + written);
        if (result.bytesWritten <= 0) {
            throw new Error('写入 .data 时没有进展');
        }
        written += result.bytesWritten;
    }
    return written;
}

/** 从 Runtime JS 的 Emscripten loadPackage 元数据中解析 .data 布局。 */
export function parsePackageLayout(runtimeScript: string, gameId: string): PackageLayout {
    // 1. 定位 loadPackage 元数据, marker[1] = files 数组字符串, marker[2] = 总大小字符串
    const marker = /loadPackage\(\{\s*files\s*:\s*(\[[\s\S]*?\])\s*,\s*remote_package_size\s*:\s*(\d+)/.exec(runtimeScript);
    if (!marker) {
        throw new Error(`${gameId}.js 中没有 loadPackage 元数据，无法生成 ${gameId}.data`);
    }

    // 2. 正则逐条匹配 {filename:"...", start:N, end:M}
    const entries: PackageEntry[] = [];
    const pattern = /\{\s*filename\s*:\s*"((?:[^"\\]|\\.)*)"\s*,\s*start\s*:\s*(\d+)\s*,\s*end\s*:\s*(\d+)\s*\}/g;
    for (const match of marker[1].matchAll(pattern)) {
        entries.push({
            filename: JSON.parse(`"${match[1]}"`),
            start: Number(match[2]),
            end: Number(match[3]),
        });
    }
    const total = Number(marker[2]);

    // 3. 布局是合法且连续的校验
    if (entries.length === 0) {
        throw new Error(`${gameId}.js 的 loadPackage 布局为空`);
    }
    if (entries[0].start !== 0) {
        throw new Error(`${gameId}.js 的 loadPackage 布局不是从 0 开始`);
    }
    for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        if (!Number.isSafeInteger(entry.start) || !Number.isSafeInteger(entry.end) || entry.end <= entry.start) {
            throw new Error(`${gameId}.js 的 loadPackage 条目无效：${entry.filename}`);
        }
        if (i > 0 && entry.start !== entries[i - 1].end) {
            throw new Error(`${gameId}.js 的 loadPackage 条目不连续：${entry.filename}`);
        }
        if (!path.basename(entry.filename)) {
            throw new Error(`${gameId}.js 的 loadPackage 条目没有文件名`);
        }
    }
    if (entries[entries.length - 1].end !== total) {
        throw new Error(`${gameId}.js 的 loadPackage 总大小与条目不一致`);
    }

    return {
        entries,
        total,
        hash: hashString(`${gameId}:${JSON.stringify(entries)}:${total}`),
    };
}

/**
 * 解析游戏数据来源：
 *  1. 用户目录中的成品 <game>.data；
 *  2. 按 Runtime 布局从用户 .DAT 拼接生成（缓存到 globalStorage）；
 *  3. 开发环境回退到 media/<game>.data。
 */
export async function resolveGameData(
    context: vscode.ExtensionContext,
    game: GameInfo,
    fontDir: string,
    progress?: vscode.Progress<{ message?: string; increment?: number }>,
): Promise<ResolvedGameData> {
    // 1. 解析路径，读 JS 并解析布局
    const mediaUri = vscode.Uri.joinPath(context.extensionUri, 'media');
    const runtimeDir = getRuntimeDir(mediaUri, game);
    const runtimePath = path.join(runtimeDir.fsPath, `${game.id}.js`);

    let runtimeScript: string;
    try {
        runtimeScript = await fs.promises.readFile(runtimePath, 'utf8');
    } catch {
        throw new Error(`找不到 Runtime 文件：${runtimePath}`);
    }
    const layout = parsePackageLayout(runtimeScript, game.id);

    // 2. 校验数据目录，走"成品/内置"快捷路径
    const rawGameDataDir = getRawConfiguredDir(game.id, 'gameDataDir');
    if (rawGameDataDir && !isDirectory(rawGameDataDir)) {
        throw new Error(`游戏数据目录不存在：${rawGameDataDir}`);
    }

    if (rawGameDataDir) {
        // 成品 <game>.data
        const prebuilt = findFileInDir(rawGameDataDir, `${game.id}.data`);
        if (prebuilt) {
            const size = (await fs.promises.stat(prebuilt)).size;
            if (size === layout.total) {
                progress?.report({ message: `使用 ${path.basename(prebuilt)}` });
                return { dataPath: prebuilt, dataSource: 'prebuilt' };
            }
            warn(`${prebuilt} 大小 ${size} 与 Runtime 期望 ${layout.total} 不符，尝试从 .DAT 重新生成`);
        }
    } else {
        // 开发内置 media/<game>.data
        const bundled = path.join(runtimeDir.fsPath, `${game.id}.data`);
        if (isFile(bundled) && (await fs.promises.stat(bundled)).size === layout.total) {
            return { dataPath: bundled, dataSource: 'bundled' };
        }
        throw new Error('未设置游戏数据目录（touhou.gameDataDir）。'
            + '扩展只提供 Runtime（html/js/wasm），请指定包含原作 .DAT 的目录。');
    }

    // 3. 收集源 .DAT 文件
    interface SourceEntry {
        entry: PackageEntry; // 布局段
        path: string;
        size: number;
        mtimeMs: number;
    }
    const sources: SourceEntry[] = [];
    const missing: string[] = [];
    for (const entry of layout.entries) {
        // 3.1 取文件名，尝试在数据/字体目录找并记录缺失
        const base = path.basename(entry.filename);
        const sourcePath = findFileInDir(rawGameDataDir, base)
            ?? (fontDir ? findFileInDir(fontDir, base) : undefined);
        if (!sourcePath) {
            missing.push(base);
            continue;
        }
        // 3.2 大小校验
        const stat = await fs.promises.stat(sourcePath);
        const expected = entry.end - entry.start;
        if (stat.size !== expected) {
            throw new Error(`${base} 大小不符：Runtime 需要 ${expected} 字节，实际 ${stat.size} 字节。`
                + '请使用与当前 Runtime 匹配的原作版本。');
        }
        sources.push({ entry, path: sourcePath, size: stat.size, mtimeMs: stat.mtimeMs });
    }
    if (missing.length > 0) {
        throw new Error(`游戏数据目录 ${rawGameDataDir} 缺少文件：${missing.join('、')}`);
    }

    // 4. 算签名 + 尝试复用缓存
    const cacheRoot = path.join(context.globalStorageUri.fsPath, 'games', game.id);
    await fs.promises.mkdir(cacheRoot, { recursive: true });
    const dataPath = path.join(cacheRoot, `${game.id}.data`); // 缓存目标 .data
    const manifestPath = path.join(cacheRoot, DATA_MANIFEST); // 缓存清单 .touhou-data.json
    const signature = hashString(JSON.stringify({
        schema: DATA_SCHEMA,
        game: game.id,
        layout: layout.hash,
        total: layout.total,
        sources: sources.map(source => ({
            name: path.basename(source.entry.filename),
            path: source.path,
            size: source.size,
            mtimeMs: source.mtimeMs, // 源文件修改时间
        })),
    }));

    try {
        // schema 对、signature 对、.data 大小对时复用缓存
        const manifest = JSON.parse(await fs.promises.readFile(manifestPath, 'utf8'));
        const stat = await fs.promises.stat(dataPath);
        if (manifest?.schema === DATA_SCHEMA
            && manifest.signature === signature
            && stat.size === layout.total) {
            progress?.report({ message: `复用已生成的 ${game.id}.data` });
            return { dataPath, dataSource: 'assembled' };
        }
    } catch {
        // 没有缓存或缓存已失效，继续重新生成
    }

    // 5. 重新拼接 .data
    const tmpPath = `${dataPath}.${process.pid}.${Date.now()}.tmp`;
    let handle: Awaited<ReturnType<typeof fs.promises.open>> | undefined;
    try {
        // 5.1 打开临时文件
        handle = await fs.promises.open(tmpPath, 'w');
        let offset = 0;
        for (let i = 0; i < sources.length; i++) {
            const source = sources[i];
            const expected = source.entry.end - source.entry.start;
            progress?.report({
                message: `生成 ${game.id}.data：${path.basename(source.entry.filename)} (${i + 1}/${sources.length})`,
                increment: 100 / sources.length,
            });
            // 生成后再重读校验
            const bytes = await fs.promises.readFile(source.path);
            if (bytes.length !== expected) {
                throw new Error(`${path.basename(source.entry.filename)} 读取后大小不符：${bytes.length}/${expected}`);
            }
            // 按偏移顺序写入
            await writeFully(handle, bytes, offset);
            offset += bytes.length;
        }
        // 5.2 关避、校验总大小、删旧缓存并原子替换
        await handle.close();
        handle = undefined;
        if (offset !== layout.total) {
            throw new Error(`生成的 ${game.id}.data 总大小不符：${offset}/${layout.total}`);
        }
        await fs.promises.rm(dataPath, { force: true });
        await fs.promises.rename(tmpPath, dataPath);
    } catch (e) {
        // 清理句柄和临时文件
        if (handle) { await handle.close().catch(() => undefined); }
        await fs.promises.rm(tmpPath, { force: true }).catch(() => undefined);
        throw e;
    }

    // 6. 写缓存清单 .touhou-data.json
    await fs.promises.writeFile(manifestPath, JSON.stringify({
        schema: DATA_SCHEMA,
        game: game.id,
        layoutHash: layout.hash,
        signature,
        total: layout.total,
        generatedAt: new Date().toISOString(),
        sources: sources.map(source => ({
            name: path.basename(source.entry.filename),
            path: source.path,
            size: source.size,
        })),
    }, null, 2));

    log(`已为 ${game.id} 生成 ${dataPath}`);
    return { dataPath, dataSource: 'assembled' };
}

