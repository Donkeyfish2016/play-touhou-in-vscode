import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { GameInfo } from '../types';
import { DIRECTORY_RUNTIME_PATCH_VERSION } from '../constants';
import { hashString, isFile } from '../utils';
import {
    TH13_ARCHIVE_HELPER, TH13_CONTENT_MODULE, TH13_CONTENT_SOURCE, patchTh13Shell,
} from './th13-runtime';

/**
 * 目录式 Runtime（th08+）在官方启动器里以 iframe + 父窗口 DATA provider 运行。
 * VS Code Webview 无法直接提供同源 iframe，因此这里把 Runtime 复制到
 * globalStorage，做最小补丁后作为顶层页面加载：
 *  - shell.mjs 从全局变量读取 query，而不是 location.search；
 *  - eagler-host.mjs 用 document.baseURI 解析相对资源，并允许扩展提供的 blob 字体。
 * Runtime 的 data provider 仍由注入页在 window 上实现，parent === window。
 */
export function patchDirectoryShell(source: string): string {
    // 1. query来源: 优先从全局变量读启动参数
    let patched = source.replace(
        /new URLSearchParams\(location\.search\)/g,
        'new URLSearchParams(globalThis.__touhouRuntimeQuery||location.search)',
    );
    if (patched === source) {
        throw new Error('目录式 Runtime 的 shell.mjs 不兼容：未找到 location.search 查询解析');
    }
    // 官方 Runtime 运行在 Launcher 的同源 iframe 中，使用 parent 作为协议对端。
    // VS Code Webview 的 parent 是跨源的宿主窗口，因此把协议对端改为自身窗口。
    patched = patched
        .replace(/\bparent\.postMessage/g, 'window.postMessage')
        // 顶层 Webview 文档的 origin 可能是 vscode-webview:// 或 opaque；
        // 既然对端就是自己窗口，用 '*' 作为 targetOrigin 最稳妥。
        .replace(/,location\.origin\)/g, ",'*')")
        .replace(/\b(event|e)\.source\s*!==\s*parent\b/g, '$1.source!==window')
        .replace(/parentWindow\s*:\s*parent/g, 'parentWindow:window')
        // 顶层页面不存在 Launcher 宿主；hosted / borrowed audio 分支全部关闭。
        .replace(/parent\s*!==\s*window/g, 'false')
        .replace(/parent\s*===\s*window/g, 'false')
        .replace(/\bparent\.__([A-Za-z0-9]+AudioContext)/g, 'window.__$1')
        .replace(/\bparent\.__eaglerPrepareManagedRuntimeDataV1/g,
            'window.__eaglerPrepareManagedRuntimeDataV1')
        .replace(/\bparent\.location\.search/g, 'location.search')
        // th09 / th15 / th17 自带资源下载器，显式用 location.href 作为基准；
        // 顶层页面需要改为 <base> 指向的 Runtime 目录。
        .replace(/new URL\(r\.url\s*,\s*location\.href\)/g,
            'new URL(r.url,document.baseURI)')
        .replace(/new URL\(pack\.url\s*,\s*location\.href\)/g,
            'new URL(pack.url,document.baseURI)')
        .replace(/\bu\.origin\s*!==\s*location\.origin/g,
            'u.origin!==new URL(document.baseURI).origin')
        .replace(/\burl\.origin\s*!==\s*location\.origin/g,
            'url.origin!==new URL(document.baseURI).origin')
        .replace(/new URL\(pack\.url\s*,\s*document\.baseURI\)\.origin\s*!==\s*location\.origin/g,
            'new URL(pack.url,document.baseURI).origin!==new URL(document.baseURI).origin')
        // th09/th15/th17 的共享字体以 blob: URL 传入；它们的 resource()
        // 原来要求与 location 同源，会拒绝页面创建的 Blob。与 eagler-host 一致：
        // 只要求 http/https 同源，blob 直接放行。
        .replace(
            /if\s*\(\s*u\.origin\s*!==\s*new URL\(document\.baseURI\)\.origin\s*\|\|\s*!\s*\[\s*['"]http:['"]\s*,\s*['"]https:['"]\s*,\s*['"]blob:['"]\s*\]\.includes\(\s*u\.protocol\s*\)\s*\)\s*throw\s+Error\(\s*['"]资源来源无效['"]\s*\);/g,
            "if(!['http:','https:','blob:'].includes(u.protocol)||(u.protocol!=='blob:'&&u.origin!==new URL(document.baseURI).origin))throw Error('资源来源无效');")
        .replace(
            /if\s*\(\s*u\.origin\s*!==\s*new URL\(document\.baseURI\)\.origin\s*\)\s*throw\s+Error\(\s*['"]资源来源无效['"]\s*\);/g,
            "if(!['http:','https:','blob:'].includes(u.protocol)||(u.protocol!=='blob:'&&u.origin!==new URL(document.baseURI).origin))throw Error('资源来源无效');");
    if (/\bparent\.(?:postMessage|__[A-Za-z0-9]*|location)\b/.test(patched)
        || /(?:event|e)\.source\s*!==\s*parent\b/.test(patched)
        || /parentWindow\s*:\s*parent\b/.test(patched)) {
        throw new Error('目录式 Runtime 的 shell.mjs 仍有未处理的 parent 引用');
    }
    return patched;
}

export function patchDirectoryHost(source: string): string {
    // 1. 资源基准改为 document.baseURI
    let patched = source.replace(
        /base\s*=\s*globalThis\.location\?\.href/g,
        'base=globalThis.document?.baseURI||globalThis.location?.href',
    );
    if (patched === source) {
        throw new Error('目录式 Runtime 的 eagler-host.mjs 不兼容：未找到 location.href 基准');
    }
    // 2. http/https 同源、blob 放行
    const before = patched;
    patched = patched.replace(
        /if\s*\(\s*url\.origin\s*!==\s*new URL\(base\)\.origin\s*\|\|\s*!\s*\[\s*['"]http:['"]\s*,\s*['"]https:['"]\s*,\s*['"]blob:['"]\s*\]\.includes\(url\.protocol\)\s*\)\s*throw\s+(?:new\s+)?Error\(\s*['"]Resource must be same-origin['"]\s*\);/,
        "if(!['http:','https:','blob:'].includes(url.protocol)||(url.protocol!=='blob:'&&url.origin!==new URL(base).origin))throw Error('Resource must be local');",
    );
    if (patched === before) {
        throw new Error('目录式 Runtime 的 eagler-host.mjs 不兼容：未找到资源同源校验');
    }
    return patched;
}

/**
 * TH12 不使用 shell.mjs，而是由 managed-shell.mjs 安装协议层。
 * 官方版本运行在 Launcher 的同源 iframe 中；顶层 Webview 中把 parent 换成自身，
 * query 从页面注入的全局变量读取，消息 targetOrigin 用 '*'。
 */
export function patchTh12ManagedShell(source: string): string {
    if (!/new URL\(environment\.location\.href\)\.searchParams\.get\('runtimeEpoch'\)/.test(source)) {
        throw new Error('TH12 managed-shell.mjs 不兼容：未找到 runtimeEpoch 查询解析');
    }
    let patched = source
        .replace(/new URL\(environment\.location\.href\)\.searchParams\.get\('runtimeEpoch'\)/g,
            "new URLSearchParams(globalThis.__touhouRuntimeQuery||'').get('runtimeEpoch')")
        .replace(/environment\.parent\.postMessage/g, 'environment.postMessage')
        .replace(/,environment\.location\.origin\)/g, ",'*')")
        .replace(/event\.source\s*!==\s*environment\.parent/g, 'event.source!==environment')
        .replace(/environment\.parent\s*===\s*environment/g, 'false');
    // 顶层页面没有可用的 parent；还有残留引用说明构建结构与补丁不符。
    if (/environment\.parent/.test(patched)) {
        throw new Error('TH12 managed-shell.mjs 仍有未处理的 parent 引用');
    }
    return patched;
}

/**
 * TH12 的 RuntimeAssets 用 location.href / parent 解析资源与 DATA provider。
 * 顶层 Webview 中基准改为 <base>，query 改为注入的全局变量，provider 指向自身；
 * 共享字体是 blob: URL，因此资源同源检查要像 eagler-host 一样放行 blob。
 */
export function patchTh12ManagedData(source: string): string {
    if (!/this\.base\s*=\s*environment\.location\.href/.test(source)) {
        throw new Error('TH12 managed-data.mjs 不兼容：未找到资源基准');
    }
    let patched = source
        .replace(/this\.base\s*=\s*environment\.location\.href/g,
            'this.base=environment.document?.baseURI||environment.location.href')
        .replace(/this\.query\s*=\s*new URL\(this\.base\)\.searchParams/g,
            "this.query=new URLSearchParams(globalThis.__touhouRuntimeQuery||'')")
        .replace(/parentWindow\s*=\s*environment\.parent/g, 'parentWindow=environment')
        .replace(/parentWindow\s*===\s*environment/g, 'false')
        .replace(
            /if\s*\(\s*url\.origin\s*!==\s*origin\s*\|\|\s*!\s*\[\s*'http:'\s*,\s*'https:'\s*,\s*'blob:'\s*\]\.includes\(\s*url\.protocol\s*\)\s*\)\s*throw\s+Error\('附加资源来源无效'\);/g,
            "if(!['http:','https:','blob:'].includes(url.protocol)||(url.protocol!=='blob:'&&url.origin!==origin))throw Error('附加资源来源无效');");
    if (/environment\.parent/.test(patched)) {
        throw new Error('TH12 managed-data.mjs 仍有未处理的 parent 引用');
    }
    return patched;
}

/**
 * TH19 的持久化不只有 scoreth19.dat：原生进度写在
 * th19-progress-xxxxxxxx.bin / th19-notices-xxxxxxxx.bin /
 * th19-character-clear.bin，原版兼容备份是 scoreth19bak.dat。
 * 原 shell 的 path() 白名单没有这些文件，导致 list 永远为空。
 */
export function patchTh19Shell(source: string): string {
    const oldPattern = "/^(?:scoreth19\\.dat|th19\\.cfg|replay\\/th19_(?:\\d{2}|ud[a-z0-9]{4})\\.rpy)$/";
    const newPattern = "/^(?:scoreth19(?:bak)?\\.dat|th19\\.cfg|th19-(?:progress|notices)-[a-f0-9]{8}\\.bin|th19-character-clear\\.bin|replay\\/th19_(?:\\d{2}|ud[a-z0-9]{4})\\.rpy)$/";
    if (!source.includes(oldPattern)) {
        throw new Error('TH19 shell.mjs 不兼容：未找到存档路径白名单');
    }
    return source.replace(oldPattern, newPattern);
}

/** 编排上面俩文件的修改 + 缓存 */
export async function preparePatchedDirectoryRuntime(
    context: vscode.ExtensionContext,
    game: GameInfo,
    runtimeDir: vscode.Uri,
): Promise<string> {
    // 1. 计算身份 + 签名
    const manifestPath = path.join(runtimeDir.fsPath, 'runtime-files.json');
    let identity = '';
    try {
        const manifest = JSON.parse(await fs.promises.readFile(manifestPath, 'utf8'));
        identity = JSON.stringify(manifest.files ?? manifest);
    } catch {
        identity = `${fs.statSync(runtimeDir.fsPath).mtimeMs}`;
    }
    const signature = hashString(`${DIRECTORY_RUNTIME_PATCH_VERSION}:${game.id}:${identity}`).slice(0, 20);
    // 2. 缓存命中
    const cacheRoot = path.join(context.globalStorageUri.fsPath, 'runtimes', game.id, signature);
    const marker = path.join(cacheRoot, '.touhou-patched');
    if (isFile(marker)) {
        return cacheRoot;
    }

    // 3. 重新打补丁
    const temporary = `${cacheRoot}.tmp-${process.pid}-${Date.now()}`;
    await fs.promises.mkdir(path.dirname(cacheRoot), { recursive: true });
    await fs.promises.rm(temporary, { recursive: true, force: true });
    try {
        // 3.1 复制整个 Runtime 然后打补丁
        await fs.promises.cp(runtimeDir.fsPath, temporary, { recursive: true });
        const shellPath = path.join(temporary, 'shell.mjs');
        // TH12 没有 shell.mjs，协议层和 DATA 资源都在 managed-shell.mjs / managed-data.mjs 中。
        const managedShellPath = path.join(temporary, 'managed-shell.mjs');
        const managedDataPath = path.join(temporary, 'managed-data.mjs');
        if (isFile(shellPath)) {
            let shellSource = await fs.promises.readFile(shellPath, 'utf8');
            if (game.id === 'th13') {
                // TH13 原生只认 TH13PK01；在浏览器内把原始 th13.dat 转成等价容器。
                // 音乐单流由扩展的 thbgm.dat 转换路径生成，Runtime 不拼接逐曲 OGG。
                const archiveReader = path.join(
                    context.extensionUri.fsPath, 'media', 'th12', 'touhou-archive.mjs');
                if (!isFile(archiveReader)) {
                    throw new Error('TH13 补丁缺少 THA1 档案读取器 media/th12/touhou-archive.mjs');
                }
                await fs.promises.copyFile(
                    archiveReader, path.join(temporary, TH13_ARCHIVE_HELPER));
                await fs.promises.writeFile(
                    path.join(temporary, TH13_CONTENT_MODULE), TH13_CONTENT_SOURCE);
                shellSource = patchTh13Shell(shellSource);
            }
            if (game.id === 'th19') {
                shellSource = patchTh19Shell(shellSource);
            }
            await fs.promises.writeFile(shellPath, patchDirectoryShell(shellSource));
        } else if (isFile(managedShellPath) && isFile(managedDataPath)) {
            await fs.promises.writeFile(managedShellPath,
                patchTh12ManagedShell(await fs.promises.readFile(managedShellPath, 'utf8')));
            await fs.promises.writeFile(managedDataPath,
                patchTh12ManagedData(await fs.promises.readFile(managedDataPath, 'utf8')));
        } else {
            throw new Error('目录式 Runtime 既没有 shell.mjs，也没有 TH12 的 managed-shell.mjs / managed-data.mjs');
        }
        // th09/th15/th17 的 shell 自带 managed data 与资源下载器，没有 eagler-host.mjs。
        const hostPath = path.join(temporary, 'eagler-host.mjs');
        if (isFile(hostPath)) {
            await fs.promises.writeFile(hostPath,
                patchDirectoryHost(await fs.promises.readFile(hostPath, 'utf8')));
        }
        // marker 必须写在临时目录里，rename 后才会随目录一起出现在 cacheRoot。
        await fs.promises.writeFile(path.join(temporary, '.touhou-patched'),
            `${new Date().toISOString()}\n`);
        // 3.2 删旧缓存和原子替换
        await fs.promises.rm(cacheRoot, { recursive: true, force: true });
        await fs.promises.rename(temporary, cacheRoot);
        return cacheRoot;
    } catch (e) {
        await fs.promises.rm(temporary, { recursive: true, force: true }).catch(() => undefined);
        throw e;
    }
}

