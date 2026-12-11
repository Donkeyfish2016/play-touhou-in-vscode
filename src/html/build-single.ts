/* ─────────────────────── 游戏 HTML 构建 ─────────────────────── */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { BuiltGameHtml, GameInfo, ResolvedGameResources } from '../types';
import { getRuntimeDir } from '../config';
import { chooseMusicSet, scanMusicResources } from '../resources/music-scan';
import { log, withCacheBust } from '../utils';
import { applyRuntimePatches, detectSaveRoot } from './runtime-patch-single';
import { buildCsp } from './csp';
import { renderBootstrapCommon } from './bootstrap';

export function buildSingleFileGameHtml(
    webview: vscode.Webview,
    extensionUri: vscode.Uri,
    game: GameInfo,
    musicDirs: vscode.Uri[],
    resources: ResolvedGameResources,
): BuiltGameHtml {
    const mediaUri = vscode.Uri.joinPath(extensionUri, 'media');
    const runtimeDir = getRuntimeDir(mediaUri, game);
    const htmlPath = path.join(runtimeDir.fsPath, `${game.id}.html`);
    // single-file: 打补丁 + 探测存档根
    const source = fs.readFileSync(htmlPath, 'utf8');
    const saveRoot = detectSaveRoot(source, game);
    const patched = applyRuntimePatches(source);

    const runtimeWebviewUri = webview.asWebviewUri(runtimeDir).toString();
    const dataUri = withCacheBust(
        webview.asWebviewUri(vscode.Uri.file(resources.dataPath)),
        fs.statSync(resources.dataPath).mtimeMs,
    );
    const fontUris = {
        vanilla: withCacheBust(
            webview.asWebviewUri(vscode.Uri.file(resources.vanillaFontPath)),
            fs.statSync(resources.vanillaFontPath).mtimeMs,
        ),
        unicode: withCacheBust(
            webview.asWebviewUri(vscode.Uri.file(resources.unicodeFontPath)),
            fs.statSync(resources.unicodeFontPath).mtimeMs,
        ),
    };
    const music = chooseMusicSet(scanMusicResources(webview, musicDirs, game));
    const responseHookOk = patched.report.find(p => p.name === 'response-hook')?.ok ?? false;

    log(`${game.id} 数据来源: ${resources.dataSource} -> ${resources.dataPath}`);
    log(`${game.id} 字体来源: ${resources.fontSource} -> ${path.basename(resources.vanillaFontPath)}, ${path.basename(resources.unicodeFontPath)}`);
    log(`${game.id} 音乐: ${music.mode} (${music.resources.length} 首)`);

    const injectHead = `
        <base href="${runtimeWebviewUri}/">
        <script>
            (() => {
                ${renderBootstrapCommon({
                    gameId: game.id,
                    dataUri,
                    patchReport: patched.report,
                    configureRequest: -1,
                    canAwaitResponse: responseHookOk,
                    musicMode: music.mode,
                    musicResources: music.resources,
                    fontVanilla: fontUris.vanilla,
                    fontUnicode: fontUris.unicode,
                    typedBytes: true,
                    checkFontResponseOk: false,
                })}

                // ── 用户资源 .data：Runtime 通过 Module.locateFile 获取它。
                //    扩展只提供 html/js/wasm，.data 位于用户目录或 globalStorage。──
                window.__touhouDataUri = DATA_URI;
                (() => {
                    const dataName = GAME_ID + '.data';
                    let moduleValue;
                    const wrap = value => {
                        if (!value || typeof value !== 'object') { return value; }
                        const original = value.locateFile;
                        if (typeof original === 'function' && !original.__touhouDataAware) {
                            const wrapped = function (name, prefix) {
                                try {
                                    if (DATA_URI && typeof name === 'string'
                                        && (name === dataName || name.endsWith('/' + dataName))) {
                                        return DATA_URI;
                                    }
                                } catch (_) {}
                                return original.call(this, name, prefix);
                            };
                            wrapped.__touhouDataAware = true;
                            value.locateFile = wrapped;
                        }
                        return value;
                    };
                    try {
                        moduleValue = wrap(window.Module);
                        Object.defineProperty(window, 'Module', {
                            configurable: true,
                            enumerable: true,
                            get() { return moduleValue; },
                            set(value) { moduleValue = wrap(value); },
                        });
                    } catch (_) {
                        if (window.Module) { wrap(window.Module); }
                    }
                })();

                // webview 不支持 alert/prompt；wasm 的 Abort/Retry/Ignore 会调用它
                window.alert = msg => console.log('【ALERT】:', msg);
                window.prompt = () => 'i';

                // ── 游戏 → 扩展：白名单事件转发（高频事件一律丢弃）──
                window.__touhouEventHook = (event, data) => {
                    if (!INTERESTING.has(event)) { return; }
                    try { vscode.postMessage({ kind: 'game-event', event, data }); } catch (_) {}
                };

                // ── 游戏 → 扩展：请求应答转发；同时供本页启动流程等待 configure 回执 ──
                window.__touhouResponseHook = (request, ok, data) => {
                    const waiter = waiters.get(request);
                    if (waiter) {
                        waiters.delete(request);
                        waiter(ok ? { ok: true, data } : {
                            ok: false,
                            error: (data && data.error) || '游戏拒绝了请求',
                        });
                    }
                    if (request !== CONFIGURE_REQUEST) {
                        try { vscode.postMessage({ kind: 'game-response', request, ok, data }); } catch (_) {}
                    }
                };
                // ── 运行时就绪信号：onRuntimeInitialized 补丁触发 ──
                let resolveRuntimeReady;
                const runtimeReady = new Promise(resolve => { resolveRuntimeReady = resolve; });
                window.__touhouRuntimeReady = () => { resolveRuntimeReady(); };
                const readyFallback = setTimeout(() => resolveRuntimeReady(), 20000);

                // ── 启动：拉字体 → configure（含音乐资源）→ 告知扩展，由扩展恢复存档并 launch ──
                window.addEventListener('load', () => {
                    setTimeout(async () => {
                        let fontUrl = '';
                        let unifontUrl = '';
                        try {
                            await runtimeReady;
                            clearTimeout(readyFallback);
                            try { vscode.postMessage({ kind: 'boot-started' }); } catch (_) {}
                            console.log('【注入】运行时就绪，开始拉取字体...');
                            const fonts = await loadSharedFonts();
                            fontUrl = fonts.fontUrl;
                            unifontUrl = fonts.unifontUrl;

                            console.log('【注入】发送 configure（音乐模式: ' + MUSIC_MODE + '，' + MUSIC_RESOURCES.length + ' 首）...');
                            const status = document.getElementById('status');
                            if (status) { status.textContent = '正在加载字体与音乐…'; }
                            const responsePromise = CAN_AWAIT_RESPONSE
                                ? awaitResponse(CONFIGURE_REQUEST, CONFIGURE_TIMEOUT_MS)
                                : new Promise(resolve => setTimeout(() => resolve({ ok: true }), 15000));
                            window.postMessage({
                                protocol: PROTOCOL,
                                game: GAME_ID,
                                epoch: EPOCH,
                                request: CONFIGURE_REQUEST,
                                command: 'configure',
                                sharedResources: [
                                    { url: fontUrl, path: '/msgothic.ttc' },
                                    { url: unifontUrl, path: '/unifont.otf' },
                                ],
                                options: { thpracEnabled: false, limitPresentationTo60: true },
                                music: MUSIC_MODE,
                                resources: MUSIC_RESOURCES,
                                thpracCatalog: [],
                            }, '*');

                            const response = await responsePromise;
                            if (!response.ok) {
                                throw new Error(response.error || 'configure 失败');
                            }
                            console.log('【注入】configure 已应用');
                            reportBootReady(PATCH_REPORT);
                        } catch (e) {
                            console.error('【注入】初始化失败:', e);
                            const status = document.getElementById('status');
                            if (status) {
                                status.textContent = '初始化失败: ' + (e && e.message ? e.message : e);
                            }
                            reportBootError(e, PATCH_REPORT);
                        } finally {
                            revokeSharedFonts(fontUrl, unifontUrl);
                        }
                    }, 0);
                });
            })();
        </script>
    `;

    let html = patched.html.replace(/<head>/i, `<head>${injectHead}`);

    // ── CSP ──
    const csp = buildCsp(webview);

    html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/gi, '');
    html = html.replace(/<head>/i, `<head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}">`);

    return { html, saveRoot, report: patched.report };
}

