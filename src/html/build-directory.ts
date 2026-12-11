/* ─────────────────────── 游戏 HTML 构建 ─────────────────────── */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { BuiltGameHtml, GameInfo, ResolvedGameResources } from '../types';
import { chooseMusicSet, scanMusicResources } from '../resources/music-scan';
import { hashString, withCacheBust } from '../utils';
import { buildCsp } from './csp';
import { renderBootstrapCommon } from './bootstrap';

export function buildDirectoryGameHtml(
    webview: vscode.Webview,
    game: GameInfo,
    musicDirs: vscode.Uri[],
    resources: ResolvedGameResources,
): BuiltGameHtml {
    // 1. 计算各类 URI
    const runtimeDir = resources.patchedRuntimeDirPath;
    if (!runtimeDir) {
        throw new Error(`${game.id}: 缺少已补丁的 Runtime 目录`);
    }
    const htmlPath = path.join(runtimeDir, `${game.id}.html`);
    let html = fs.readFileSync(htmlPath, 'utf8');
    const runtimeWebviewUri = webview.asWebviewUri(vscode.Uri.file(runtimeDir)).toString();
    // 数据档案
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
    // 音乐资源
    const music = chooseMusicSet(scanMusicResources(webview, musicDirs, game));
    // 缓存代次
    const generation = hashString(
        `${game.id}:${fs.statSync(resources.dataPath).mtimeMs}:${runtimeDir}`,
    ).slice(0, 20);
    // 2. 注入 bootstrap 脚本
    const bootstrap = `
        <base href="${runtimeWebviewUri}/">
        <script>
            (() => {
                ${renderBootstrapCommon({
                    gameId: game.id,
                    dataUri,
                    generation,
                    musicMode: music.mode,
                    musicResources: music.resources,
                    fontVanilla: fontUris.vanilla,
                    fontUnicode: fontUris.unicode,
                    typedBytes: false,
                    checkFontResponseOk: true,
                })}

                window.__touhouRuntimeQuery =
                    'runtimeEpoch=' + EPOCH + '&managedData=1&gameGeneration=' + encodeURIComponent(GENERATION);

                let dataPromise = null;
                window.__eaglerPrepareManagedRuntimeDataV1 = async request => {
                    if (!request || request.game !== GAME_ID) {
                        throw new Error('Unexpected DATA request');
                    }
                    if (!dataPromise) {
                        dataPromise = fetch(DATA_URI).then(response => {
                            if (!response.ok) { throw new Error('DATA download failed: ' + response.status); }
                            return response.arrayBuffer();
                        });
                    }
                    const buffer = await dataPromise;
                    return { buffer, bytes: buffer.byteLength };
                };

                let resolveReady;
                let rejectReady;
                const ready = new Promise((resolve, reject) => {
                    resolveReady = resolve;
                    rejectReady = reject;
                });
                let readyTimer = setTimeout(
                    () => rejectReady(new Error('Runtime ready timeout')), 120000);

                window.addEventListener('message', event => {
                    const data = event.data;
                    if (!data || data.protocol !== PROTOCOL || data.game !== GAME_ID) { return; }
                    // 扩展 → 游戏命令也会被本页面的 self-post 监听到，忽略它们。
                    if (typeof data.command === 'string') { return; }
                    if (data.event) {
                        if (data.event === 'ready') {
                            clearTimeout(readyTimer);
                            resolveReady();
                        } else if (data.event === 'error') {
                            clearTimeout(readyTimer);
                            rejectReady(new Error(data.message || data.error || 'Runtime error'));
                        }
                        if (INTERESTING.has(data.event)) {
                            try { vscode.postMessage({ kind: 'game-event', event: data.event, data }); } catch (_) {}
                        }
                        return;
                    }
                    if (typeof data.request === 'string' && typeof data.ok === 'boolean') {
                        const waiter = waiters.get(data.request);
                        if (waiter) {
                            waiters.delete(data.request);
                            waiter(data);
                        }
                        try {
                            vscode.postMessage({
                                kind: 'game-response', request: data.request, ok: data.ok, data,
                            });
                        } catch (_) {}
                    }
                });

                async function boot() {
                    let fontUrl = '';
                    let unifontUrl = '';
                    try {
                        try { vscode.postMessage({ kind: 'boot-started' }); } catch (_) {}
                        await ready;
                        const fonts = await loadSharedFonts();
                        fontUrl = fonts.fontUrl;
                        unifontUrl = fonts.unifontUrl;
                        const request = 'boot-configure';
                        const pending = awaitResponse(request, 300000);
                        window.postMessage({
                            protocol: PROTOCOL,
                            game: GAME_ID,
                            epoch: EPOCH,
                            request,
                            command: 'configure',
                            sharedResources: [
                                { url: fontUrl, path: '/msgothic.ttc' },
                                { url: unifontUrl, path: '/unifont.otf' },
                            ],
                            music: MUSIC_MODE,
                            resources: MUSIC_RESOURCES,
                            options: { thpracEnabled: false, limitPresentationTo60: true },
                        }, '*');
                        const response = await pending;
                        if (!response.ok) { throw new Error(response.error || 'configure 失败'); }
                        reportBootReady([]);
                    } catch (e) {
                        reportBootError(e, []);
                    } finally {
                        revokeSharedFonts(fontUrl, unifontUrl);
                    }
                }
                window.addEventListener('load', () => setTimeout(boot, 0));
            })();
        </script>
    `;

    html = html.replace(/<head>/i, `<head>${bootstrap}`);
    // 3. 先删旧 CSP、再插新 CSP
    const csp = buildCsp(webview);
    html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/gi, '');
    html = html.replace(/<head>/i, `<head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}">`);

    return {
        html,
        saveRoot: game.saveRoot ?? `/saves${game.id}`,
        report: [{ name: 'directory-host', ok: true }],
    };
}

