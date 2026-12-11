/* ─────────────────────── 侧栏：游戏列表 ─────────────────────── */

import * as vscode from 'vscode';
import * as path from 'path';
import { GAMES } from '../games';
import { getRuntimeDir, getRuntimeFileList } from '../config';
import { isFile } from '../utils';

export class GamesProvider implements vscode.TreeDataProvider<vscode.TreeItem> {
    private readonly _emitter = new vscode.EventEmitter<void>();
    readonly onDidChangeTreeData = this._emitter.event;
    refresh(): void { this._emitter.fire(); }

    constructor(private readonly _extensionUri: vscode.Uri) {}

    getTreeItem(el: vscode.TreeItem): vscode.TreeItem { return el; }

    getChildren(): vscode.TreeItem[] {
        const media = vscode.Uri.joinPath(this._extensionUri, 'media');
        return GAMES.map(game => {
            const runtimeDir = getRuntimeDir(media, game);
            // 第二层获取运行时文件清单
            const missing = getRuntimeFileList(game, runtimeDir)
                .filter(f => !isFile(path.join(runtimeDir.fsPath, f)));
            const item = new vscode.TreeItem(game.title, vscode.TreeItemCollapsibleState.None);
            item.id = game.id;
            item.iconPath = new vscode.ThemeIcon(missing.length ? 'warning' : 'play');
            item.description = missing.length ? `缺失 ${missing.length} 项 Runtime` : '就绪';
            item.tooltip = missing.length
                ? `缺少：${missing.join(', ')}\n请将这些文件放入\n${runtimeDir.fsPath}`
                : `${path.join(runtimeDir.fsPath, `${game.id}.html`)}\n点击开始游戏`;
            item.contextValue = 'game';
            item.command = { command: 'touhou.play', title: '开始游戏', arguments: [game.id] };
            return item;
        });
    }
}

