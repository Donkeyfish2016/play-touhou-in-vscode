/**
 * TH13 的特殊运行时补丁。
 *
 * TH13 的原生 Runtime 只认 TH13PK01 prepared DATA，而 store 端希望直接接受用户
 * 的原始 th13.dat。这里在浏览器内把 THA1 档案解成同样的 prepared 容器，再交给
 * 原有 shell 的 prepared 解析路径；不向 Runtime 注入任何原作字节。
 *
 * 音乐侧 TH13 原生 AudioDevice 只打开 /assets/thbgm.ogg，并要求它是与
 * thbgm.fmt 的 PCM 偏移完全一致的一条连续 Vorbis 流；单流由扩展的
 * thbgm.dat 转换路径在本地生成，不在 Runtime 里拼接逐曲 OGG。
 */

export const TH13_ARCHIVE_HELPER = 'th13-retail-archive.mjs';
export const TH13_CONTENT_MODULE = 'th13-retail-content.mjs';

/** 把 THA1 原始档案转成 shell 已支持的 TH13PK01 容器。 */
export const TH13_CONTENT_SOURCE = String.raw`
import { readRetailArchive, readRetailThaEntry } from './th13-retail-archive.mjs';

const MAGIC = 'TH13PK01';
// SHA-256 of the upstream TH13 content layout JSON.
const LAYOUT = 'sha256-9aceb48a8a4c87b1f3d916ae86c8788dee80e271ce42553f3246e699d91a7f18';
const ASSET = /^[a-zA-Z0-9_-]+\.(?:png|anm|ecl|std|sht|msg|wav|rpy|fmt|txt|ver|ogg)$/;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

async function digest(bytes) {
    const raw = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    return Array.from(raw, value => value.toString(16).padStart(2, '0')).join('');
}

export async function ensureTh13Prepared(value) {
    if (!value) throw Error('神灵庙资源为空');
    const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
    if (bytes.byteLength >= 8 && decoder.decode(bytes.subarray(0, 8)) === MAGIC) return value;

    const blob = new Blob([bytes]);
    const entries = await readRetailArchive(blob, 'th13');
    const assets = new Map();
    for (const entry of entries) {
        const name = entry.name.split('/').at(-1);
        if (!name || !ASSET.test(name) || assets.has(name)) continue;
        assets.set(name, await readRetailThaEntry(blob, 'th13', entry, 128 * 1024 * 1024));
    }

    const names = Array.from(assets.keys()).sort();
    if (!names.length) throw Error('th13.dat 中没有可用的资源文件');
    const files = [];
    let payloadBytes = 0;
    for (const name of names) {
        const data = assets.get(name);
        files.push({
            path: 'assets/' + name,
            offset: payloadBytes,
            bytes: data.length,
            sha256: await digest(data),
        });
        payloadBytes += data.length;
    }

    const manifestBytes = encoder.encode(JSON.stringify({
        schema: 'th13-prepared-content/1',
        game: 'th13',
        layout: LAYOUT,
        files,
    }));
    const header = new Uint8Array(12);
    header.set(encoder.encode(MAGIC), 0);
    new DataView(header.buffer).setUint32(8, manifestBytes.length, true);

    const output = new Uint8Array(12 + manifestBytes.length + payloadBytes);
    output.set(header, 0);
    output.set(manifestBytes, 12);
    let at = 12 + manifestBytes.length;
    for (const name of names) {
        const data = assets.get(name);
        output.set(data, at);
        at += data.length;
    }
    return output.buffer;
}
`;

/** 在通用 parent 补丁之前应用 TH13 专属的 raw DATA 注入。 */
export function patchTh13Shell(source: string): string {
    const importAnchor = "import {assembleInstalledMusic, isManagedMusicShard, runtimeAssets, writeManagedMusic} from './runtime-assets.mjs';";
    if (!source.includes(importAnchor)) {
        throw new Error('TH13 shell.mjs 不兼容：未找到 runtime-assets 导入');
    }
    let patched = source.replace(importAnchor, importAnchor
        + "\nimport {ensureTh13Prepared} from './" + TH13_CONTENT_MODULE + "';");

    const bufferPattern = /const \{buffer\} = await parent\.__eaglerPrepareManagedRuntimeDataV1\(\{game, generation: query\.get\('gameGeneration'\), epoch\}\);/;
    if (!bufferPattern.test(patched)) {
        throw new Error('TH13 shell.mjs 不兼容：未找到 DATA provider 调用');
    }
    patched = patched.replace(bufferPattern,
        "const {buffer: sourceBuffer} = await parent.__eaglerPrepareManagedRuntimeDataV1({game, generation: query.get('gameGeneration'), epoch});"
        + "\n    const buffer = await ensureTh13Prepared(sourceBuffer);");

    // 单流 thbgm.ogg 可能超过 Runtime 默认的 64 MiB 附加资源上限。
    const resourceCap = "if (bytes.length > 64 * 1024 * 1024 || (expected != null && bytes.length !== expected)) throw Error('资源大小错误');";
    if (patched.includes(resourceCap)) {
        patched = patched.replace(resourceCap,
            "if (bytes.length > 256 * 1024 * 1024 || (expected != null && bytes.length !== expected)) throw Error('资源大小错误');");
    }
    return patched;
}
