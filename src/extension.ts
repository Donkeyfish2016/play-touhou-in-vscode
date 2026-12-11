import * as vscode from 'vscode';
import { GAMES } from './games';
import {
    GameDirKey, GameDirSettings, GameInfo,
} from './types';
import { GamePanel } from './panel/game-panel';
import { GamesProvider } from './views/games-provider';
import { ResourcesProvider } from './views/resources-provider';
import { resetFfmpegCheck } from './resources/music-convert';
import { isFile } from './utils';

/* ─────────────────────── 激活入口 ─────────────────────── */

async function pickDirectory(title: string): Promise<string | undefined> {
    // 1. 目录选择框, 返回绝对路径字符串, 取消时返回 undefined
    const picked = await vscode.window.showOpenDialog({
        canSelectFolders: true,
        canSelectFiles: false,
        canSelectMany: false,
        title,
    });
    return picked?.[0]?.fsPath;
}

async function resolveGameArg(gameArg?: unknown): Promise<GameInfo | undefined> {
    // 1. 提取游戏 id
    const id = typeof gameArg === 'string'
        ? gameArg
        : gameArg && typeof gameArg === 'object' && typeof (gameArg as any).id === 'string'
            ? (gameArg as any).id as string
            : '';
    // 2. 直查注册表 GAMES
    const direct = GAMES.find(game => game.id === id);
    if (direct) { return direct; }
    // 3. 兜底弹快速选择列表列出所有游戏
    const picked = await vscode.window.showQuickPick(
        GAMES.map(game => ({ label: game.title, description: game.id, game })),
        { title: '选择要配置的游戏' },
    );
    return picked?.game;
}

async function updateGameDirectory(
    game: GameInfo,
    key: GameDirKey,
    dir: string,
): Promise<void> {
    // 1. 浅拷贝整个 gameDirs
    const configuration = vscode.workspace.getConfiguration('touhou');
    const all = { ...(configuration.get<Record<string, GameDirSettings>>('gameDirs') ?? {}) };
    // 2. 只覆盖目标游戏 all[game.id] 需修改的键
    all[game.id] = { ...(all[game.id] ?? {}), [key]: dir };
    await configuration.update('gameDirs', all, vscode.ConfigurationTarget.Global);
}

export function activate(context: vscode.ExtensionContext): void {
    // 1. 实例化两个侧栏数据提供者
    const gamesProvider = new GamesProvider(context.extensionUri);
    const resourcesProvider = new ResourcesProvider(context);

    context.subscriptions.push(
        // 2. 注册侧栏视图
        vscode.window.registerTreeDataProvider('touhou.games', gamesProvider),
        vscode.window.registerTreeDataProvider('touhou.resources', resourcesProvider),

        // 3. 注册"开始游戏"命令
        vscode.commands.registerCommand('touhou.play', (gameArg?: unknown) =>
            GamePanel.createOrShow(context, gameArg)),

        // 4. 注册5个"设置目录"命令
        vscode.commands.registerCommand('touhou.setGameDataDir', async (gameArg?: unknown) => {
            const game = await resolveGameArg(gameArg);
            if (!game) { return; }
            const dir = await pickDirectory(`选择 ${game.title} 的原作数据目录`);
            if (!dir) { return; }
            await updateGameDirectory(game, 'gameDataDir', dir);
            resourcesProvider.refresh();
            vscode.window.showInformationMessage(`${game.id} 游戏数据目录已更新。`);
        }),

        vscode.commands.registerCommand('touhou.setFontDir', async (gameArg?: unknown) => {
            const game = await resolveGameArg(gameArg);
            if (!game) { return; }
            const dir = await pickDirectory(`选择 ${game.title} 的字体目录（msgothic.ttc + Unifont）`);
            if (!dir) { return; }
            await updateGameDirectory(game, 'fontDir', dir);
            resourcesProvider.refresh();
            vscode.window.showInformationMessage(`${game.id} 字体目录已更新，下次启动游戏时生效。`);
        }),

        vscode.commands.registerCommand('touhou.setMusicDir', async (gameArg?: unknown) => {
            const game = await resolveGameArg(gameArg);
            if (!game) { return; }
            const dir = await pickDirectory(`选择 ${game.title} 的音乐目录`);
            if (!dir) { return; }
            await updateGameDirectory(game, 'musicDir', dir);
            resourcesProvider.refresh();
            vscode.window.showInformationMessage(`${game.id} 音乐目录已更新，重新启动游戏后生效。`);
        }),

        vscode.commands.registerCommand('touhou.setReplayDir', async (gameArg?: unknown) => {
            const game = await resolveGameArg(gameArg);
            if (!game) { return; }
            const dir = await pickDirectory(`选择 ${game.title} 的 Replay/存档目录`);
            if (!dir) { return; }
            await updateGameDirectory(game, 'replayDir', dir);
            resourcesProvider.refresh();
            vscode.window.showInformationMessage(`${game.id} 存档目录已更新，下次启动游戏时自动恢复。`);
        }),

        vscode.commands.registerCommand('touhou.setFfmpegPath', async () => {
            const picked = await vscode.window.showOpenDialog({
                canSelectFiles: true,
                canSelectFolders: false,
                canSelectMany: false,
                title: '选择本机 ffmpeg 可执行文件',
            });
            const file = picked?.[0];
            if (!file) { return; }
            if (!isFile(file.fsPath)) {
                void vscode.window.showWarningMessage(`不是有效的 ffmpeg 文件：${file.fsPath}`);
                return;
            }
            await vscode.workspace.getConfiguration('touhou').update(
                'ffmpegPath', file.fsPath, vscode.ConfigurationTarget.Global);
            resetFfmpegCheck();
            resourcesProvider.refresh();
            vscode.window.showInformationMessage(
                `FFmpeg 路径已更新：${file.fsPath}。下次启动游戏时会用于 thbgm.dat 转换。`);
        }),

        // 5. 注册"刷新侧栏"命令
        vscode.commands.registerCommand('touhou.refreshSidebar', () => {
            gamesProvider.refresh();
            resourcesProvider.refresh();
        }),

        // 6. 游戏标签页重载后原地恢复
        vscode.window.registerWebviewPanelSerializer(GamePanel.viewType, {
            deserializeWebviewPanel: async (panel: vscode.WebviewPanel) => {
                await GamePanel.revive(panel, context);
            },
        }),

        // 7. 自动暂停：标签切换 / 窗口焦点变化
        vscode.window.tabGroups.onDidChangeTabs(() => GamePanel.syncPauseState()),
        vscode.window.onDidChangeWindowState(() => GamePanel.syncPauseState()),

        // 8. 配置变更监听
        vscode.workspace.onDidChangeConfiguration(e => {
            if (e.affectsConfiguration('touhou.ffmpegPath')) { resetFfmpegCheck(); }
            if (e.affectsConfiguration('touhou')) { resourcesProvider.refresh(); }
        })
    );
}

export function deactivate(): void {}
