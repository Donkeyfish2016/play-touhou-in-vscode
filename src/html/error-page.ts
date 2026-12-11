import * as vscode from 'vscode';
import { GameInfo } from '../types';
import { errorMessage } from '../utils';

export function escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[char] ?? char);
}

/** 静态错误页 */
export function buildResourceErrorHtml(game: GameInfo, message: string): string {
    return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
<style>
body{font:14px/1.7 var(--vscode-font-family,sans-serif);color:var(--vscode-foreground);
background:var(--vscode-editor-background);padding:2rem;max-width:760px;margin:0 auto}
h1{font-size:1.25rem;margin:0 0 1rem}
pre{white-space:pre-wrap;word-break:break-all;background:var(--vscode-textCodeBlock-background);
padding:0.8rem;border-radius:4px}
li{margin:0.25rem 0}
</style>
</head>
<body>
<h1>${escapeHtml(game.title)} 无法启动</h1>
<pre>${escapeHtml(message)}</pre>
<p>请在命令面板中运行以下命令，指定用户本地资源后重新打开游戏：</p>
<ul>
<li><b>Touhou: 设置游戏数据目录</b>：包含原作数据的目录（TH06 六个 <code>紅魔郷*.DAT</code>、TH07 <code>th07.dat</code>、TH08 <code>th08.dat</code>）</li>
<li><b>Touhou: 设置字体目录</b>：包含 <code>msgothic.ttc</code> 与 Unifont 的目录</li>
<li><b>Touhou: 设置音乐目录</b>：包含该作音乐文件的目录（OGG 优先）</li>
</ul>
</body>
</html>`;
}

/** 弹出 VS Code 错误提示 */
export async function showResourceError(game: GameInfo, error: unknown): Promise<void> {
    const actions = ['设置游戏数据目录', '设置字体目录', '设置音乐目录'] as const;
    const choice = await vscode.window.showErrorMessage(
        `无法加载 ${game.title} 所需的用户资源：${errorMessage(error)}`,
        ...actions,
    );
    if (choice === actions[0]) {
        await vscode.commands.executeCommand('touhou.setGameDataDir', game.id);
    } else if (choice === actions[1]) {
        await vscode.commands.executeCommand('touhou.setFontDir', game.id);
    } else if (choice === actions[2]) {
        await vscode.commands.executeCommand('touhou.setMusicDir', game.id);
    }
}

