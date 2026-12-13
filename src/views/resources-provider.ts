/* ─────────────────────── 侧栏：资源目录 ─────────────────────── */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { GAMES, DEFAULT_MUSIC_LAYOUT } from '../games';
import { GameDirKey, GameInfo } from '../types';
import { SHARED_FONT_FILES } from '../constants';
import { findFontFile } from '../resources/fonts';
import {
    getGameDirs, getGameDataDirs, getMusicDirs, getRuntimeDir, getRuntimeFileList,
    findFileInDir,
} from '../config';
import { fmtSize, isDirectory, isFile } from '../utils';

interface ResNode { item: vscode.TreeItem; children?: ResNode[]; }

export class ResourcesProvider implements vscode.TreeDataProvider<ResNode> {
    private readonly _emitter = new vscode.EventEmitter<ResNode | undefined>();
    readonly onDidChangeTreeData = this._emitter.event;
    refresh(): void { this._emitter.fire(undefined); }

    constructor(private readonly _context: vscode.ExtensionContext) {}

    getTreeItem(el: ResNode): vscode.TreeItem { return el.item; }

    getChildren(el?: ResNode): ResNode[] {
        if (el) { return el.children ?? []; }
        return [
            this.ffmpegNode(), // FFmpeg 状态
            ...GAMES.map(game => this.gameSection(game)), // 每个游戏的资源配置树
            this.gameResources(), // 内置 Runtime 文件清单(只读)
        ];
    }

    /** 从 vscode 配置获取 FFmpeg 路径*/
    private ffmpegNode(): ResNode {
        const configured = (vscode.workspace.getConfiguration('touhou')
            .get<string>('ffmpegPath') ?? '').trim();
        const valid = configured === '' || isFile(configured);
        const item = new vscode.TreeItem('FFmpeg（thbgm.dat 转换）');
        item.iconPath = new vscode.ThemeIcon(valid ? (configured ? 'check' : 'terminal') : 'warning');
        item.description = configured || '使用环境变量 PATH 中的 ffmpeg';
        item.tooltip = configured
            ? `${configured}${valid ? '' : '（文件不存在）'}\n点击修改`
            : '未配置 touhou.ffmpegPath，将在 PATH 中查找 ffmpeg。\n点击选择本机 ffmpeg。';
        item.command = { command: 'touhou.setFfmpegPath', title: '设置 FFmpeg 路径' };
        return { item };
    }


    /** 从本机文件系统获取文件节点 */
    private fileNode(uri: vscode.Uri): ResNode {
        const exists = fs.existsSync(uri.fsPath);
        const item = new vscode.TreeItem(path.basename(uri.fsPath));
        item.resourceUri = uri; // 自动获得文件类型图标
        item.description = exists ? fmtSize(fs.statSync(uri.fsPath).size) : '缺失';
        item.tooltip = uri.fsPath;
        return { item };
    }

    /** 获取游戏资源配置树 */
    private gameResources(): ResNode {
        const media = vscode.Uri.joinPath(this._context.extensionUri, 'media');
        const children: ResNode[] = [];
        for (const game of GAMES) {
            const runtimeDir = getRuntimeDir(media, game);
            const gameNode = new vscode.TreeItem(
                `${game.id} Runtime`, vscode.TreeItemCollapsibleState.Collapsed);
            gameNode.iconPath = new vscode.ThemeIcon('package');
            gameNode.tooltip = runtimeDir.fsPath;
            children.push({
                item: gameNode,
                children: getRuntimeFileList(game, runtimeDir)
                    .map(f => this.fileNode(vscode.Uri.joinPath(runtimeDir, ...f.split('/')))),
            });
        }
        const item = new vscode.TreeItem('Runtime（扩展 media 目录）', vscode.TreeItemCollapsibleState.Collapsed);
        item.iconPath = new vscode.ThemeIcon('folder');
        item.tooltip = media.fsPath;
        return { item, children };
    }

    /** 获取配置目录节点 */
    private dirNode(
        game: GameInfo,
        key: GameDirKey,
        label: string,
        command: string,
        tooltip: string,
    ): ResNode {
        const dir = getGameDirs(game.id)[key];
        const valid = dir !== '' && isDirectory(dir);
        const item = new vscode.TreeItem(label);
        item.iconPath = new vscode.ThemeIcon(dir ? (valid ? 'folder' : 'warning') : 'edit');
        item.description = !dir
            ? '未设置（点击选择）'
            : valid ? dir : `${dir}（不存在）`;
        item.tooltip = `${dir || '点击选择目录'}\n${tooltip}\n本作独立配置；未设置时回退旧版全局设置。`;
        item.command = { command, title: label, arguments: [game.id] };
        return { item };
    }

    private dataStatusNode(game: GameInfo): ResNode {
        const dataDir = getGameDirs(game.id).gameDataDir;
        const valid = dataDir !== '' && isDirectory(dataDir);
        const item = new vscode.TreeItem(
            game.adapter === 'directory-managed'
                ? (game.dataFile ?? `${game.id}.dat`)
                : `${game.id}.data`);
        if (game.adapter === 'directory-managed') {
            const files = [
                game.dataFile ?? `${game.id}.dat`,
                ...(game.alternateDataFiles ?? []),
            ];
            let found: string | undefined;
            for (const dir of getGameDataDirs(this._context.extensionUri, game)) {
                for (const file of files) {
                    found = findFileInDir(dir, file);
                    if (found) { break; }
                }
                if (found) { break; }
            }
            if (found) {
                item.iconPath = new vscode.ThemeIcon('check');
                item.description = fmtSize(fs.statSync(found).size);
                item.tooltip = `${found}${dataDir ? '' : '\n（从 media/<game>/data 自动发现）'}`;
            } else {
                item.iconPath = new vscode.ThemeIcon('warning');
                item.description = '缺失';
                item.tooltip = `目录式 Runtime 直接读取 ${files.join(' 或 ')}，不会生成新的 .data。`;
            }
            return { item };
        }

        const prebuilt = valid ? findFileInDir(dataDir, `${game.id}.data`) : undefined;
        const cached = path.join(
            this._context.globalStorageUri.fsPath, 'games', game.id, `${game.id}.data`);
        if (prebuilt) {
            item.iconPath = new vscode.ThemeIcon('file-binary');
            item.description = `使用成品 ${fmtSize(fs.statSync(prebuilt).size)}`;
            item.tooltip = prebuilt;
        } else if (isFile(cached)) {
            item.iconPath = new vscode.ThemeIcon('check');
            item.description = `已生成 ${fmtSize(fs.statSync(cached).size)}`;
            item.tooltip = cached;
        } else {
            item.iconPath = new vscode.ThemeIcon(valid ? 'sync' : 'warning');
            item.description = dataDir
                ? (valid ? '启动时生成' : '数据目录无效')
                : '未配置数据目录';
            item.tooltip = '启动游戏时从用户原作文件生成，结果缓存在 globalStorage。';
        }
        return { item };
    }

    private fontStatusNode(label: string, filePath: string | undefined): ResNode {
        const item = new vscode.TreeItem(label);
        if (filePath) {
            item.iconPath = new vscode.ThemeIcon('check');
            item.description = path.basename(filePath);
            item.tooltip = filePath;
        } else {
            item.iconPath = new vscode.ThemeIcon('warning');
            item.description = '缺失';
        }
        return { item };
    }

    private fontNodes(game: GameInfo): ResNode[] {
        const dir = getGameDirs(game.id).fontDir;
        if (dir && isDirectory(dir)) {
            const vanilla = findFontFile(dir, {
                names: [SHARED_FONT_FILES.vanilla],
                extensions: ['.ttc', '.ttf'],
            });
            const unicode = findFontFile(dir, {
                names: ['unifont.otf', SHARED_FONT_FILES.unicode],
                prefixes: ['unifont'],
                extensions: ['.otf', '.ttf'],
                exclude: vanilla,
            });
            return [
                this.fontStatusNode('msgothic.ttc', vanilla),
                this.fontStatusNode('Unifont', unicode),
            ];
        }
        const media = path.join(this._context.extensionUri.fsPath, 'media');
        const bundled = isFile(path.join(media, SHARED_FONT_FILES.vanilla))
            && isFile(path.join(media, SHARED_FONT_FILES.unicode));
        const note = new vscode.TreeItem(
            bundled ? '当前回退到扩展 media 内置字体' : '未配置字体目录，游戏无法启动',
            vscode.TreeItemCollapsibleState.None);
        note.iconPath = new vscode.ThemeIcon(bundled ? 'info' : 'warning');
        note.contextValue = 'note';
        return [{ item: note }];
    }

    private musicStatusNode(game: GameInfo): ResNode {
        const layout = game.music ?? DEFAULT_MUSIC_LAYOUT;
        const archiveNames = new Set<string>();
        if (layout.archive) { archiveNames.add(layout.archive.fileName.toLowerCase()); }
        if (layout.archiveConversion) {
            archiveNames.add(layout.archiveConversion.fileName.toLowerCase());
        }
        let count = 0;
        let archiveFound = false;
        for (const dir of getMusicDirs(this._context.extensionUri, game)) {
            try {
                for (const name of fs.readdirSync(dir.fsPath)) {
                    const lower = name.toLowerCase();
                    if (layout.ogg?.pattern.test(name) || layout.wav?.pattern.test(name)) {
                        count++;
                    } else if (archiveNames.has(lower)) {
                        archiveFound = true;
                    }
                }
            } catch {
                // 目录不可读时忽略
            }
        }
        if (archiveFound) { count++; }
        const item = new vscode.TreeItem('音乐文件');
        item.iconPath = new vscode.ThemeIcon(count > 0 ? 'music' : 'warning');
        item.description = count > 0
            ? `${count} 个匹配文件${archiveFound ? '（含 thbgm.dat）' : ''}`
            : '未找到匹配文件';
        item.tooltip = archiveFound && layout.archiveConversion
            ? `发现 ${layout.archiveConversion.fileName}，启动时会按官方布局转换成 OGG（需要 ffmpeg）。`
            : '同时存在 OGG 与 WAV 时优先 OGG；OGG/WAV 需要按该作的 /bgm 或 /bgm-ogg 命名。';
        return { item };
    }

    private gameSection(game: GameInfo): ResNode {
        const item = new vscode.TreeItem(
            `${game.id} 资源配置`, vscode.TreeItemCollapsibleState.Collapsed);
        item.iconPath = new vscode.ThemeIcon('settings-gear');
        item.tooltip = `${game.title}\n每个游戏独立配置资源、字体、音乐和存档目录。`;
        const children: ResNode[] = [
            this.dirNode(game, 'gameDataDir', '原作数据目录',
                'touhou.setGameDataDir', game.dataHint),
            this.dataStatusNode(game), // 区分两种 adapter
            this.dirNode(game, 'fontDir', '字体目录',
                'touhou.setFontDir', '需要 msgothic.ttc（或 .ttc/.ttf）与 Unifont。'),
            ...this.fontNodes(game),
            this.dirNode(game, 'musicDir', '音乐目录',
                'touhou.setMusicDir', '扫描目录本身及 bgm/、bgm-ogg/、music/ 子目录。'),
            this.musicStatusNode(game),
            this.dirNode(game, 'replayDir', 'Replay/存档目录',
                'touhou.setReplayDir', '退出时导出到 <目录>/<游戏 id>/，启动时自动恢复。'),
        ];
        const note = new vscode.TreeItem('用户资源只在本机读取，不会上传');
        note.iconPath = new vscode.ThemeIcon('info');
        note.contextValue = 'note';
        children.push({ item: note });
        return { item, children };
    }
}
