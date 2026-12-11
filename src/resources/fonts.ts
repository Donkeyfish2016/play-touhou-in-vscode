import * as fs from 'fs';
import * as path from 'path';
import { FontSearchOptions, ResolvedFonts } from '../types';
import { getRawConfiguredDir } from '../config';
import { isDirectory, isFile } from '../utils';
import { SHARED_FONT_FILES } from '../constants';


/**
 * 在字体目录中按“精确名 → 前缀 → 扩展名”的顺序找一个文件。
 * 找不到时返回 undefined，由调用方给出统一的缺失提示。
 */
export function findFontFile(dir: string, options: FontSearchOptions): string | undefined {
    let entries: fs.Dirent[];
    // 1. 读目录，排除排除项，只留文件并排序
    try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
        return undefined;
    }
    const excluded = options.exclude ? path.resolve(options.exclude) : '';
    const files = entries
        .filter(entry => entry.isFile())
        .map(entry => ({
            name: entry.name,
            lower: entry.name.normalize('NFC').toLowerCase(),
            full: path.join(dir, entry.name),
        }))
        .filter(file => !excluded || path.resolve(file.full) !== excluded)
        .sort((a, b) => a.name.localeCompare(b.name));
    
    // 2.1 精确名匹配
    for (const wanted of options.names) {
        const lower = wanted.normalize('NFC').toLowerCase();
        const hit = files.find(file => file.lower === lower);
        if (hit) { return hit.full; }
    }
    // 2.2 前缀匹配
    for (const prefix of options.prefixes ?? []) {
        const lower = prefix.normalize('NFC').toLowerCase();
        const hit = files.find(file => file.lower.startsWith(lower));
        if (hit) { return hit.full; }
    }
    // 2.3 拓展名匹配
    for (const extension of options.extensions) {
        const lower = extension.toLowerCase();
        const hit = files.find(file => file.lower.endsWith(lower));
        if (hit) { return hit.full; }
    }
    return undefined;
}

/**
 * 字体目录是可选的：优先使用用户目录；开发环境下若 media/ 仍带有
 * 字体，则作为回退，方便直接 F5 调试。
 */
export function resolveFonts(mediaDir: string, gameId: string): ResolvedFonts {
    const rawDir = getRawConfiguredDir(gameId, 'fontDir');
    // 1. 配置字体目录的话，就从里面拉俩字体
    if (rawDir) {
        if (!isDirectory(rawDir)) {
            throw new Error(`字体目录不存在：${rawDir}`);
        }
        const vanilla = findFontFile(rawDir, {
            names: [SHARED_FONT_FILES.vanilla],
            extensions: ['.ttc', '.ttf'],
        });
        const unicode = findFontFile(rawDir, {
            names: ['unifont.otf', SHARED_FONT_FILES.unicode],
            prefixes: ['unifont'],
            extensions: ['.otf', '.ttf'],
            exclude: vanilla,
        });
        const missing: string[] = [];
        if (!vanilla) { missing.push('msgothic.ttc（或任意 .ttc/.ttf）'); }
        if (!unicode) { missing.push('unifont*.otf / unifont*.ttf'); }
        if (missing.length > 0) {
            throw new Error(`字体目录 ${rawDir} 缺少：${missing.join('、')}`);
        }
        return {
            vanillaFontPath: vanilla!,
            unicodeFontPath: unicode!,
            fontSource: 'configured',
        };
    }

    // 2. 没配置的话就从 media/ 中找
    const vanilla = path.join(mediaDir, SHARED_FONT_FILES.vanilla);
    const unicode = path.join(mediaDir, SHARED_FONT_FILES.unicode);
    if (isFile(vanilla) && isFile(unicode)) {
        return { vanillaFontPath: vanilla, unicodeFontPath: unicode, fontSource: 'bundled' };
    }
    throw new Error('未设置字体目录（touhou.fontDir），且扩展 media/ 中没有内置字体。'
        + '请在字体目录中放入 msgothic.ttc 与 Unifont（.otf/.ttf）。');
}

