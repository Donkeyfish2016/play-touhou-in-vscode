import * as crypto from 'crypto';
import * as vscode from 'vscode';
import * as fs from 'fs';
import { LOG_PREFIX } from './constants';

// 工具函数
export function log(...args: any[]): void {
    console.log(LOG_PREFIX, ...args);
}

/** 给 Webview 资源 URI 追加版本参数，避免文件更新后仍命中旧缓存。 */
export function withCacheBust(uri: vscode.Uri, version: number): string {
    const suffix = `v=${Math.floor(version)}`;
    return uri.with({ query: uri.query ? `${uri.query}&${suffix}` : suffix }).toString();
}

export function warn(...args: any[]): void {
    console.warn(LOG_PREFIX, ...args);
}

export function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

/** 把任意字符串算成 64 位十六进制哈希 */
export function hashString(value: string): string {
    return crypto.createHash('sha256').update(value).digest('hex');
}

export function isDirectory(dir: string): boolean {
    try {
        return fs.statSync(dir).isDirectory();
    } catch {
        return false;
    }
}

export function isFile(file: string): boolean {
    try {
        return fs.statSync(file).isFile();
    } catch {
        return false;
    }
}

/** 注入脚本里使用的 JSON 序列化，避免 `</script>` 提前结束。 */
export function safeJson(value: any): string {
    return JSON.stringify(value).replace(/</g, '\\u003c');
}

/** 人类可读的文件大小，侧栏与日志共用。 */
export function fmtSize(n: number): string {
    return n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1024).toFixed(0)} KB`;
}
