import { FIXED_EPOCH, PROTOCOL } from '../constants';
import { safeJson } from '../utils';

export interface BootstrapCommonContext {
    gameId: string;
    dataUri: string;
    musicMode: string;
    musicResources: unknown[];
    fontVanilla: string;
    fontUnicode: string;
    generation?: string;
    patchReport?: unknown;
    configureRequest?: number | string;
    canAwaitResponse?: boolean;
    /** 目录式 shell 的 bridge 使用普通数组；single-file 使用 Uint8Array。 */
    typedBytes: boolean;
    /** 目录式启动会检查字体响应状态。 */
    checkFontResponseOk: boolean;
}

/**
 * 目录式与 single-file 两种注入脚本的公共骨架。
 *
 * 这里生成的是浏览器侧 JavaScript 字符串，因此 `${...}` 只用于拼接
 * 上述配置值；其余浏览器模板字符串必须保持原样。
 */
export function renderBootstrapCommon(context: BootstrapCommonContext): string {
    const optionalConstants: string[] = [];
    if (context.generation !== undefined) {
        optionalConstants.push(`const GENERATION = ${safeJson(context.generation)};`);
    }
    if (context.patchReport !== undefined) {
        optionalConstants.push(`const PATCH_REPORT = ${safeJson(context.patchReport)};`);
    }
    if (context.configureRequest !== undefined) {
        optionalConstants.push(`const CONFIGURE_REQUEST = ${safeJson(context.configureRequest)};`);
        optionalConstants.push('const CONFIGURE_TIMEOUT_MS = 300000;');
    }
    if (context.canAwaitResponse !== undefined) {
        optionalConstants.push(`const CAN_AWAIT_RESPONSE = ${context.canAwaitResponse ? 'true' : 'false'};`);
    }
    const fontCheck = context.checkFontResponseOk
        ? "if (!vanilla.ok || !unicode.ok) { throw new Error('字体下载失败'); }"
        : '';
    const byteArray = context.typedBytes
        ? `const bytes = new Uint8Array(raw.length);
                        for (let i = 0; i < raw.length; i++) { bytes[i] = raw.charCodeAt(i); }`
        : `const bytes = new Array(raw.length);
                        for (let i = 0; i < raw.length; i++) { bytes[i] = raw.charCodeAt(i); }`;

    return `
                const vscode = acquireVsCodeApi();
                const GAME_ID = ${safeJson(context.gameId)};
                const PROTOCOL = ${safeJson(PROTOCOL)};
                const EPOCH = ${FIXED_EPOCH};
                const DATA_URI = ${safeJson(context.dataUri)};
                const MUSIC_MODE = ${safeJson(context.musicMode)};
                const MUSIC_RESOURCES = ${safeJson(context.musicResources)};
                const FONT_VANILLA = ${safeJson(context.fontVanilla)};
                const FONT_UNICODE = ${safeJson(context.fontUnicode)};
                ${optionalConstants.join('\n                ')}

                // ── 游戏 → 扩展：白名单事件转发（高频事件一律丢弃）──
                const INTERESTING = new Set([
                    'first-frame', 'exit', 'error', 'notice',
                    'music-complete', 'music-incomplete', 'music-error',
                ]);

                const waiters = new Map();
                const awaitResponse = (request, timeoutMs) => new Promise(resolve => {
                    const timer = setTimeout(() => {
                        waiters.delete(request);
                        resolve({ ok: false, error: 'configure 响应超时' });
                    }, timeoutMs);
                    waiters.set(request, result => {
                        clearTimeout(timer);
                        resolve(result);
                    });
                });

                // ── 扩展 → 游戏：宿主消息带 __touhouBridge 标记，
                //    以自消息形式转发进游戏协议（游戏门禁只放行 source===window）。
                //    write 命令的大文件用 base64 传输，避免 VS Code 消息 JSON 化的开销。──
                window.addEventListener('message', event => {
                    const data = event.data;
                    if (!data || data.__touhouBridge !== 1 || !data.msg) { return; }
                    let msg = data.msg;
                    if (typeof msg.bytesBase64 === 'string') {
                        const raw = atob(msg.bytesBase64);
                        ${byteArray}
                        msg = Object.assign({}, msg, { bytes });
                        delete msg.bytesBase64;
                    }
                    window.postMessage(msg, '*');
                });

                /** 拉取共享字体并变成 Blob URL。 */
                async function loadSharedFonts() {
                    const [vanilla, unicode] = await Promise.all([
                        fetch(FONT_VANILLA), fetch(FONT_UNICODE),
                    ]);
                    ${fontCheck}
                    return {
                        fontUrl: URL.createObjectURL(new Blob([await vanilla.arrayBuffer()])),
                        unifontUrl: URL.createObjectURL(new Blob([await unicode.arrayBuffer()])),
                    };
                }

                /** configure 后延迟释放字体 Blob，给 Runtime 留出读取时间。 */
                function revokeSharedFonts(fontUrl, unifontUrl) {
                    setTimeout(() => {
                        if (fontUrl) { URL.revokeObjectURL(fontUrl); }
                        if (unifontUrl) { URL.revokeObjectURL(unifontUrl); }
                    }, 5000);
                }

                function reportBootReady(patches) {
                    try {
                        vscode.postMessage({
                            kind: 'boot-ready',
                            music: MUSIC_MODE,
                            resourceCount: MUSIC_RESOURCES.length,
                            patches,
                        });
                    } catch (_) {}
                }

                function reportBootError(e, patches) {
                    try {
                        vscode.postMessage({
                            kind: 'boot-error',
                            error: String(e && e.message ? e.message : e),
                            patches,
                        });
                    } catch (_) {}
                }
`;
}
