import * as path from 'path';

/** 规范化存档路径 */
export function normalizeRelativeSavePath(value: unknown): string | undefined {
    if (typeof value !== 'string' || !value || value.includes('\\') || value.includes('\0')) {
        return undefined;
    }
    const parts = value.split('/');
    if (parts.some(part => !part || part === '.' || part === '..')) {
        return undefined;
    }
    return parts.join('/');
}

/** 判断 target 是否在 root 内 */
export function isPathInside(root: string, target: string): boolean {
    const relative = path.relative(path.resolve(root), path.resolve(target));
    return !!relative && !relative.startsWith('..') && !path.isAbsolute(relative);
}

/** 字节形态归一化 */
export function bytesFromResponse(value: any): Buffer | undefined {
    if (!value) { return undefined; }
    if (Array.isArray(value)) { return Buffer.from(value); }
    if (value instanceof Uint8Array) { return Buffer.from(value); }
    if (ArrayBuffer.isView(value)) {
        return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
    }
    if (typeof value === 'object' && value.type === 'Buffer' && Array.isArray(value.data)) {
        return Buffer.from(value.data);
    }
    return undefined;
}

/**
 * 旧版本导出时把 “replay/th6_01.rpy” 变成了 “replay_th6_01.rpy”。
 * 这里尽量还原为游戏内的相对路径；无法确认的文件不导入。
 */
export function legacyFlatToRelative(name: string): string | undefined {
    if (/^replay_.+\.rpyx?$/i.test(name)) {
        return normalizeRelativeSavePath(`replay/${name.slice('replay_'.length)}`);
    }
    if (/\.rpyx?$/i.test(name)) {
        return normalizeRelativeSavePath(`replay/${name}`);
    }
    if (/^score\.dat$/i.test(name) || /\.cfg$/i.test(name) || /^ver[0-9a-f]+\.dat$/i.test(name)) {
        return normalizeRelativeSavePath(name);
    }
    return undefined;
}

