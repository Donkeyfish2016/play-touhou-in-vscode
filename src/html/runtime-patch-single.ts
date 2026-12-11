import { GameInfo, PatchReport, PatchedRuntime } from '../types';

/**
 * 补丁尽量使用不依赖压缩后具体变量名的正则，以便同一套逻辑适用于
 * 其它作品由 eagler-touhou 生成的 Runtime。
 */
export function applyRuntimePatches(source: string): PatchedRuntime {
    const report: PatchReport[] = [];
    let html = source;

    // 1. 记录补丁是否命中的辅助函数
    const apply = (
        name: string,
        pattern: RegExp,
        replacer: (substring: string, ...args: any[]) => string,
    ): void => {
        const before = html;
        html = html.replace(pattern, replacer as any);
        // 字符串变了表示命中
        report.push({ name, ok: html !== before });
    };

    // ── 补丁 1：epoch 固定为 1（扩展注入消息 epoch:1 需与运行时 n 匹配）──
    apply(
        'epoch',
        /([A-Za-z_$][\w$]*)\s*=\s*Number\(\s*([A-Za-z_$][\w$]*)\.get\(\s*"runtimeEpoch"\s*\)\s*\)\s*,\s*([A-Za-z_$][\w$]*)\s*=\s*Number\.isSafeInteger\(\s*\1\s*\)\s*&&\s*\1\s*>\s*0\s*;/,
        (_m, epochVar: string, _paramsVar: string, flagVar: string) =>
            `${epochVar}=1,${flagVar}=true;`,
    );

    // ── 补丁 2：消息门禁。l=false 时原门禁直接 return，改为只接受来自本窗口
    //    （扩展注入脚本经自消息转发）的消息。切勿恢复旧的 l=true 补丁。──
    apply(
        'message-gate',
        /if\s*\(\s*!\s*[A-Za-z_$][\w$]*\s*\|\|\s*([A-Za-z_$][\w$]*)\.source\s*!==\s*window\.parent\s*\|\|\s*[A-Za-z_$][\w$]*\.origin\s*!==\s*location\.origin\s*\)\s*return\s*;/,
        (_m, eventVar: string) => `if(${eventVar}.source!==window)return;`,
    );

    // ── 补丁 3：阻止 onRuntimeInitialized 抢跑启动；改为通知扩展“运行时就绪”。
    //    启动统一由扩展在恢复存档之后发送 launch。──
    apply(
        'runtime-ready',
        /[A-Za-z_$][\w$]*\s*\?\s*\(\s*d\.textContent\s*=\s*"Ready"\s*,\s*[A-Za-z_$][\w$]*\s*\(\s*"ready"\s*,\s*\{[^}]*\}\s*\)\s*\)\s*:\s*[A-Za-z_$][\w$]*\s*\(\s*\)/,
        () => 'd.textContent="Ready";try{window.__touhouRuntimeReady&&window.__touhouRuntimeReady()}catch(_){}',
    );

    // ── 补丁 4：给事件上报函数挂钩子。只转发白名单低频事件，
    //    绝不转发 frame-health/audio-health 等逐帧事件（否则掉帧问题复发）。──
    apply(
        'event-hook',
        /([A-Za-z_$][\w$]*)\s*=\s*\(\s*([A-Za-z_$][\w$]*)\s*,\s*([A-Za-z_$][\w$]*)\s*=\s*\{\}\s*\)\s*=>\s*\{\s*([A-Za-z_$][\w$]*)\s*&&\s*window\.parent\.postMessage\(\s*\{\s*protocol\s*:\s*([A-Za-z_$][\w$]*)\s*,\s*game\s*:\s*([A-Za-z_$][\w$]*)\s*,\s*epoch\s*:\s*([A-Za-z_$][\w$]*)\s*,\s*event\s*:/,
        (_m, fn: string, eventVar: string, dataVar: string, flagVar: string,
            protocolVar: string, gameVar: string, epochVar: string) =>
            `${fn}=(${eventVar},${dataVar}={})=>{` +
            `try{window.__touhouEventHook&&window.__touhouEventHook(${eventVar},${dataVar})}catch(_){}` +
            `${flagVar}&&window.parent.postMessage({protocol:${protocolVar},game:${gameVar},epoch:${epochVar},event:`,
    );

    // ── 补丁 5：给请求应答函数挂钩子，使 list/read/write 等
    //    请求-应答协议对扩展可用（存档导入导出依赖）。──
    apply(
        'response-hook',
        /([A-Za-z_$][\w$]*)\s*=\s*\(\s*([A-Za-z_$][\w$]*)\s*,\s*([A-Za-z_$][\w$]*)\s*,\s*([A-Za-z_$][\w$]*)\s*=\s*\{\}\s*\)\s*=>\s*\{\s*([A-Za-z_$][\w$]*)\s*&&\s*window\.parent\.postMessage\(\s*\{\s*protocol\s*:\s*([A-Za-z_$][\w$]*)\s*,\s*game\s*:\s*([A-Za-z_$][\w$]*)\s*,\s*epoch\s*:\s*([A-Za-z_$][\w$]*)\s*,\s*request\s*:\s*([A-Za-z_$][\w$]*)\s*,\s*ok\s*:\s*([A-Za-z_$][\w$]*)/,
        (_m, fn: string, requestVar: string, okVar: string, dataVar: string, flagVar: string,
            protocolVar: string, gameVar: string, epochVar: string,
            requestValue: string, okValue: string) =>
            `${fn}=(${requestVar},${okVar},${dataVar}={})=>{` +
            `try{window.__touhouResponseHook&&window.__touhouResponseHook(${requestVar},${okVar},${dataVar})}catch(_){}` +
            `${flagVar}&&window.parent.postMessage({protocol:${protocolVar},game:${gameVar},epoch:${epochVar},request:${requestValue},ok:${okValue}`,
    );

    // ── 补丁 6：Runtime 只接受与页面同源的资源 URL。VS Code Webview 通过
    //    asWebviewUri 提供的文件位于 vscode-cdn 源，会被同源检查拒绝，
    //    导致 configure（字体、音乐）整体失败。扩展是唯一的本地资源来源，
    //    因此这里只放行 URL，不改变 CSP 与路径校验。──
    apply(
        'cross-origin-url',
        /if\s*\(\s*new URL\([^)]*\)\.origin\s*!==\s*location\.origin\s*\)\s*throw new Error\(\s*"cross-origin [^"]*"\s*\);/g,
        () => '/* touhou-vscode: Webview 本地资源允许跨源 */;',
    );
    apply(
        'cross-origin-var',
        /if\s*\(\s*[A-Za-z_$][\w$]*\.origin\s*!==\s*location\.origin\s*\)\s*throw new Error\(\s*"cross-origin [^"]*"\s*\);/g,
        () => ';',
    );

    return { html, report };
}

/** 从 Runtime 外壳中读取普通存档根（忽略 multiplayer 变体）。 */
export function detectSaveRoot(html: string, game: GameInfo): string {
    const roots = [...html.matchAll(/["'](\/savesth[0-9A-Za-z_-]+)["']/g)].map(m => m[1]);
    return roots.find(root => !root.endsWith('-multiplayer')) ?? `/saves${game.id}`;
}

