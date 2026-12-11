import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
/* ─────────────────────── 编辑器标签页载体 ─────────────────────── */

import {
    FIXED_EPOCH, LOG_PREFIX, PROTOCOL, SAVE_MANIFEST,
} from '../constants';
import { GameInfo, ResolvedGameResources } from '../types';
import { GAMES } from '../games';
import { getConfiguredReplayDir, getMusicDirs } from '../config';
import { resolveGameResourcesOnce } from '../resources';
import { buildDirectoryGameHtml } from '../html/build-directory';
import { buildSingleFileGameHtml } from '../html/build-single';
import { buildResourceErrorHtml, showResourceError } from '../html/error-page';
import { getResourceRoots } from './resource-roots';
import { collectSaveFilesToImport, getGameSaveDir } from '../saves/collect';
import { bytesFromResponse, isPathInside, normalizeRelativeSavePath } from '../saves/path-utils';
import { errorMessage, log, warn } from '../utils';

export class GamePanel {
    public static readonly viewType = 'touhou.gamePanel';
    /** 每个游戏一个面板实例；切换标签时 reveal 复用，避免重复加载 8MB 资源。 */
    private static readonly panels = new Map<string, GamePanel>();
    private static seq = 0;

    private readonly _panel: vscode.WebviewPanel;
    private readonly _game: GameInfo;
    private readonly _saveRoot: string;
    /** 请求->回调 */
    private readonly _pending = new Map<string | number, { ok: (v: any) => void; fail: (e: any) => void }>();
    private _pausedByBlur = false; // 是否因失焦而暂停
    private _launched = false;
    private _booted = false; // 是否已经startGame
    private _bootStarted = false; // bootstrap 是否已发 boot-started
    private _exitHandled = false;
    private _bootError = '';
    private readonly _bootFallback: NodeJS.Timeout;

    public static async createOrShow(
        context: vscode.ExtensionContext,
        gameArg?: unknown,
    ): Promise<void> {
        // 侧栏点击时传游戏 id；右键/内联菜单可能直接传 TreeItem。
        // 1. 字符串/带 id 的对象/默认第一个游戏
        const requestedId = typeof gameArg === 'string'
            ? gameArg
            : gameArg && typeof gameArg === 'object' && typeof (gameArg as any).id === 'string'
                ? (gameArg as any).id as string
                : GAMES[0].id;
        const game = GAMES.find(g => g.id === requestedId) ?? GAMES[0];
        // 2. 已存在 → reveal 复用，不重复加载
        const existing = GamePanel.panels.get(game.id);
        if (existing) {
            existing._panel.reveal(vscode.ViewColumn.Active);
            GamePanel.syncPauseState();
            return;
        }

        // 3. 资源准备
        let resources: ResolvedGameResources;
        try {
            resources = await vscode.window.withProgress({
                location: vscode.ProgressLocation.Window,
                title: `Touhou: 准备 ${game.id} 资源`,
            }, progress => resolveGameResourcesOnce(context, game, progress));
        } catch (e) {
            warn(`准备 ${game.id} 资源失败:`, e);
            await showResourceError(game, e);
            return;
        }

        // 4. 资源准备期间可能有另一次点击已经创建了面板。
        const raced = GamePanel.panels.get(game.id);
        if (raced) {
            raced._panel.reveal(vscode.ViewColumn.Active);
            GamePanel.syncPauseState();
            return;
        }

        // 5. 创建 webview 面板
        const panel = vscode.window.createWebviewPanel(
            GamePanel.viewType,
            game.title,
            { viewColumn: vscode.ViewColumn.Active, preserveFocus: false },
            {
                enableScripts: true,
                retainContextWhenHidden: true,
                localResourceRoots: getResourceRoots(context, game, resources),
            }
        );
        const instance = new GamePanel(panel, context, game, resources);
        GamePanel.panels.set(game.id, instance);
        GamePanel.syncPauseState();
    }

    /**
     * 窗口重载后由序列化器恢复。
     * 序列化器拿不到 GamePanel 的内存状态，因此按标签标题映射回游戏注册表。
     */
    public static async revive(
        panel: vscode.WebviewPanel,
        context: vscode.ExtensionContext,
    ): Promise<void> {
        const game = GAMES.find(g => g.title === panel.title) ?? GAMES[0];
        let resources: ResolvedGameResources;
        try {
            resources = await resolveGameResourcesOnce(context, game);
        } catch (e) {
            warn(`恢复 ${game.id} 面板时资源不可用:`, e);
            panel.webview.options = { ...panel.webview.options };
            panel.webview.html = buildResourceErrorHtml(game, errorMessage(e));
            void showResourceError(game, e);
            return;
        }
        panel.webview.options = {
            ...panel.webview.options,
            localResourceRoots: getResourceRoots(context, game, resources),
        };
        const instance = new GamePanel(panel, context, game, resources);
        GamePanel.panels.set(game.id, instance);
    }

    /**
     * 标签页/窗口焦点变化时的自动暂停：
     * 游戏标签不再是活动标签，或整个 VS Code 窗口失焦 → 注入一次 ESC。
     */
    public static syncPauseState(): void {
        for (const instance of GamePanel.panels.values()) {
            if (!instance._launched) { continue; }
            const input = vscode.window.tabGroups.activeTabGroup?.activeTab?.input;
            const gameActive = input instanceof vscode.TabInputWebview && input.viewType === GamePanel.viewType;
            const windowFocused = vscode.window.state.focused;
            if (gameActive && windowFocused) {
                instance._pausedByBlur = false;
                continue;
            }
            if (!instance._pausedByBlur) {
                instance._pausedByBlur = true;
                instance.sendEsc();
            }
        }
    }

    private constructor(
        panel: vscode.WebviewPanel,
        context: vscode.ExtensionContext,
        game: GameInfo,
        resources: ResolvedGameResources,
    ) {
        this._panel = panel;
        this._game = game;

        // 1. 组装音乐目录(第三层)
        const musicDirs = [
            ...(resources.preferredMusicDir
                ? [vscode.Uri.file(resources.preferredMusicDir)]
                : []),
            ...getMusicDirs(context.extensionUri, game),
        ];
        // 2. 构建 HTML(第四层)
        const built = game.adapter === 'directory-managed'
            ? buildDirectoryGameHtml(panel.webview, game, musicDirs, resources)
            : buildSingleFileGameHtml(
                panel.webview, context.extensionUri, game, musicDirs, resources);
        this._saveRoot = built.saveRoot;
        for (const patch of built.report) {
            if (!patch.ok) {
                warn(`${game.id}: Runtime 补丁未命中 -> ${patch.name}`);
            }
        }
        const critical = new Set(['epoch', 'message-gate', 'runtime-ready', 'event-hook']);
        const missingCritical = built.report.filter(p => !p.ok && critical.has(p.name));
        if (missingCritical.length > 0) {
            void vscode.window.showWarningMessage(
                `Touhou: ${game.id} Runtime 与当前补丁不兼容（${missingCritical.map(p => p.name).join(', ')}），游戏可能无法正常启动。`);
        }

        log(`加载 ${game.id}，存档根 ${built.saveRoot}，补丁 ${built.report.filter(p => p.ok).length}/${built.report.length}`);
        // 3. 设置 html + 绑定消息
        this._panel.webview.html = built.html;
        this._panel.webview.onDidReceiveMessage(msg => this.onMessage(msg));

        // 注入脚本如果完全没有启动（例如补丁失配导致页面异常），避免游戏永远停在
        // 未 launch 的状态。开始 configure 后由页面自己的超时负责，不再兜底。
        this._bootFallback = setTimeout(() => {
            if (!this._booted && !this._bootStarted) {
                this._bootError = '等待 Runtime 就绪超时';
                void this.startGame(true);
            }
        }, 30000);

        this._panel.onDidDispose(() => {
            clearTimeout(this._bootFallback);
            GamePanel.panels.delete(game.id);
            for (const pending of this._pending.values()) { pending.fail(new Error('webview 已关闭')); }
            this._pending.clear();
        });
    }

    /* ── 消息处理 ── */

    private onMessage(msg: any): void {
        if (!msg || typeof msg !== 'object') { return; }
        if (msg.kind === 'game-event') {
            this.onGameEvent(String(msg.event), msg.data);
        } else if (msg.kind === 'game-response') {
            const pending = this._pending.get(msg.request);
            if (pending) {
                this._pending.delete(msg.request);
                msg.ok ? pending.ok(msg.data) : pending.fail(msg.data);
            }
        } else if (msg.kind === 'boot-started') {
            this._bootStarted = true;
        } else if (msg.kind === 'boot-ready') {
            log(`configure 完成（音乐 ${msg.music}，${msg.resourceCount} 首）`);
            void this.startGame(false);
        } else if (msg.kind === 'boot-error') {
            this._bootError = String(msg.error ?? '未知错误');
            warn('游戏初始化失败:', msg.error, msg.patches);
            void this.startGame(true);
        }
    }

    private onGameEvent(event: string, data: any): void {
        switch (event) {
            case 'first-frame':
                this._launched = true;
                log('首帧已呈现');
                break;
            case 'exit':
                void this.handleExit(data);
                break;
            case 'error':
                console.error(`${LOG_PREFIX} 游戏错误:`, data);
                break;
            case 'notice':
                log('游戏提示:', data);
                break;
            case 'music-complete':
                log('音乐资源加载完成:', data);
                break;
            case 'music-incomplete':
                warn('部分音乐资源加载失败:', data);
                break;
            case 'music-error':
                warn('音乐资源加载失败:', data);
                break;
        }
    }

    /**
     * 运行时就绪后：先把 replayDir 中的存档写回游戏的虚拟文件系统，
     * 再发送 launch。这样游戏启动菜单读取到的就是恢复后的存档。
     */
    private async startGame(afterBootError: boolean): Promise<void> {
        // 1. 放重入
        if (this._booted) { return; }
        this._booted = true;
        clearTimeout(this._bootFallback);

        if (afterBootError) {
            void vscode.window.showWarningMessage(
                `游戏资源初始化未完全成功：${this._bootError}。游戏仍会启动，但字体或音乐可能不可用。`);
        }

        try {
            await this.importSaves();
        } catch (e) {
            warn('恢复存档失败:', e);
            void vscode.window.showWarningMessage(`恢复存档失败：${errorMessage(e)}`);
        }

        // 2. 若写入存档期间退出，不启动
        if (this._exitHandled) { return; }
        log('发送 launch...');
        this.postGameCommand('launch', { launchSerial: 1 });
    }

    /** 向游戏协议发送命令（经 __touhouBridge 自消息转发），不等待应答。 */
    private postGameCommand(command: string, extra: Record<string, any> = {}): void {
        const msg = {
            protocol: PROTOCOL,
            game: this._game.id,
            epoch: FIXED_EPOCH,
            command,
            ...extra,
        };
        try {
            this._panel.webview.postMessage({ __touhouBridge: 1, msg });
        } catch (e) {
            warn(`发送 ${command} 失败:`, e);
        }
    }

    /** 发送需要应答的命令（list/read/write/sync）。 */
    private sendGameCommand(
        command: string,
        extra: Record<string, any> = {},
        timeoutMs = 10000,
    ): Promise<any> {
        // th06/th07 shell 用数字请求；th08+ shell 只在 request 为字符串时回执。
        const request: string | number = this._game.adapter === 'directory-managed'
            ? `req-${++GamePanel.seq}`
            : ++GamePanel.seq;
        const msg = {
            protocol: PROTOCOL,
            game: this._game.id,
            epoch: FIXED_EPOCH,
            command,
            request,
            ...extra,
        };
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                if (this._pending.delete(request)) {
                    reject(new Error(`${command} 响应超时`));
                }
            }, timeoutMs);
            // 请求->回调注册
            this._pending.set(request, {
                ok: (v: any) => { clearTimeout(timer); resolve(v); },
                fail: (e: any) => { clearTimeout(timer); reject(e); },
            });
            try {
                this._panel.webview.postMessage({ __touhouBridge: 1, msg });
            } catch (e) {
                clearTimeout(timer);
                this._pending.delete(request);
                reject(e);
            }
        });
    }

    /** 注入 ESC（down 后 80ms up），等价于玩家按一次 Escape。 */
    private sendEsc(): void {
        const base = {
            code: 'Escape', key: 'Escape', keyCode: 27, location: 0, inputSource: 'virtual',
        };
        this.postGameCommand('keyboard', { ...base, down: true });
        setTimeout(() => {
            if (this._exitHandled) { return; }
            this.postGameCommand('keyboard', { ...base, down: false });
        }, 80);
    }

    /**
     * 启动时把导出目录中的存档/Replay 恢复到游戏虚拟文件系统。
     * 保留相对目录结构（th06 的录像位于 replay/ 子目录）。
     */
    private async importSaves(): Promise<void> {
        const replayDir = getConfiguredReplayDir(this._game.id);
        if (!replayDir) {
            log('未设置 replayDir，跳过存档恢复');
            return;
        }
        const files = collectSaveFilesToImport(replayDir, this._game.id);
        if (files.length === 0) {
            log(`存档目录 ${replayDir} 中没有可恢复的文件`);
            return;
        }

        log(`开始恢复 ${files.length} 个存档文件...`);
        for (const file of files) {
            let data: Buffer;
            try {
                data = fs.readFileSync(file.absPath);
            } catch (e) {
                warn(`读取 ${file.absPath} 失败:`, e);
                continue;
            }
            await this.sendGameCommand('write', {
                path: file.relPath,
                bytesBase64: data.toString('base64'),
            }, 30000);
        }
        await this.sendGameCommand('sync', {}, 30000);
        log(`已恢复 ${files.length} 个存档文件到 ${this._saveRoot}`);
    }

    /**
     * 退出时把游戏存档（含 replay/ 子目录）导出到本地目录：
     *   <replayDir>/<gameId>/  保留游戏内相对路径
     * 并写入清单，供启动恢复时核对。
     */
    private async exportSaves(): Promise<void> {
        const replayDir = getConfiguredReplayDir(this._game.id);
        if (!replayDir) {
            log('未设置 replayDir，跳过存档导出');
            return;
        }

        // list 虚拟文件系统所有存档
        const response = await this.sendGameCommand('list', {}, 15000);
        const files = Array.isArray(response?.files) ? response.files : [];
        if (files.length === 0) {
            log('存档根为空，没有可导出的文件');
            return;
        }

        const gameDir = getGameSaveDir(replayDir, this._game.id);
        fs.mkdirSync(gameDir, { recursive: true });
        const exported: { path: string; size: number }[] = [];
        for (const file of files) {
            const relPath = normalizeRelativeSavePath(file?.path);
            if (!relPath) { continue; }
            try {
                // 逐个 read
                const result = await this.sendGameCommand('read', { path: file.path }, 15000);
                const bytes = bytesFromResponse(result?.bytes);
                if (!bytes) { continue; }
                const target = path.join(gameDir, ...relPath.split('/'));
                if (!isPathInside(gameDir, target)) { continue; }
                fs.mkdirSync(path.dirname(target), { recursive: true });
                // write 存档
                fs.writeFileSync(target, bytes);
                exported.push({ path: relPath, size: bytes.length });
            } catch (e) {
                warn(`导出 ${relPath} 失败:`, e);
            }
        }

        const manifest = {
            schema: 'touhou-vscode/saves/1',
            game: this._game.id,
            saveRoot: this._saveRoot,
            exportedAt: new Date().toISOString(),
            files: exported,
        };
        // write 清单
        fs.writeFileSync(path.join(gameDir, SAVE_MANIFEST), JSON.stringify(manifest, null, 2));
        log(`已导出 ${exported.length} 个存档文件到 ${gameDir}`);
    }

    /** 游戏内 Quit 后：先尽力导出存档，再关闭标签页。 */
    private async handleExit(data: any): Promise<void> {
        if (this._exitHandled) { return; }
        this._exitHandled = true;
        log('游戏退出事件:', data);
        try {
            await Promise.race([
                this.exportSaves(),
                new Promise<void>(resolve => setTimeout(resolve, 30000)),
            ]);
        } catch (e) {
            warn('退出时导出存档失败:', e);
        } finally {
            try { this._panel.dispose(); } catch (_) {}
        }
    }
}

