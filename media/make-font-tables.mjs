// make-font-tables.mjs
// node make-font-tables.mjs .
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

const out = resolve(process.argv[2] ?? './touhou-fonts');
mkdirSync(out, { recursive: true });

function codepageTable(encoding) {
    const decoder = new TextDecoder(encoding);
    const table = Buffer.alloc(131072);
    for (let n = 0; n < 65536; n++) {
        const bytes = n < 256
            ? Uint8Array.of(n)
            : Uint8Array.of(n >> 8, n & 255);
        const value = decoder.decode(bytes);
        const code = value.length === 1 && value !== '\uFFFD'
            ? value.charCodeAt(0)
            : 0x30fb; // 无法映射时使用中点，和上游脚本一致
        table.writeUInt16LE(code, n * 2);
    }
    return table;
}

const cp932 = codepageTable('shift_jis');
const cp936 = codepageTable('gbk');
writeFileSync(resolve(out, 'cp932.bin'), cp932);
writeFileSync(resolve(out, 'codepages.bin'), Buffer.concat([cp932, cp936]));

// th08/th09 的 5-bit 字体混合表：coverage 0..15，背景 0..31，前景 0..255。
// 结果 0..31；Runtime 只校验尺寸和每个字节 <= 31。
const blend = Buffer.alloc(131072);
for (let alpha = 0; alpha < 16; alpha++) {
    const a8 = alpha * 17; // 0..255
    for (let before = 0; before < 32; before++) {
        for (let target = 0; target < 256; target++) {
            const source = ((target * 31 + 127) / 255) | 0;
            const value = ((before * (255 - a8) + source * a8 + 127) / 255) | 0;
            blend[alpha * 8192 + before * 256 + target] = value;
        }
    }
}
writeFileSync(resolve(out, 'blend.bin'), blend);

for (const name of ['cp932.bin', 'codepages.bin', 'blend.bin']) {
    const bytes = readFileSync(resolve(out, name));
    console.log(name, bytes.length,
        createHash('sha256').update(bytes).digest('hex'));
}