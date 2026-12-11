import * as vscode from 'vscode';

/** 两种 Runtime 页面共用同一套 CSP。 */
export function buildCsp(webview: vscode.Webview): string {
    return [
        `default-src 'none'`,
        `script-src ${webview.cspSource} 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: data:`,
        `style-src ${webview.cspSource} 'unsafe-inline'`,
        `img-src ${webview.cspSource} data: blob:`,
        `font-src ${webview.cspSource} data: blob:`,
        `media-src ${webview.cspSource} data: blob:`,
        `connect-src ${webview.cspSource} data: blob:`,
        `worker-src ${webview.cspSource} 'self' blob: data:`,
    ].join('; ');
}
