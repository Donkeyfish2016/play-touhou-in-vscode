/** Runtime 与启动器的通信协议名 */
export const PROTOCOL = 'eagler-touhou/1';
/** 扩展注入的消息固定使用 epoch 1；运行时会被补丁改成同样的值。 */
export const FIXED_EPOCH = 1;
/** 拓展日志前缀 */
export const LOG_PREFIX = '[touhou]';
/** 导出目录中的清单文件，记录每个文件在游戏存档根下的相对路径。 */
export const SAVE_MANIFEST = '.touhou-saves.json';
/** 本地生成的 .data 旁边的清单，用于判断是否可以复用缓存。 */
export const DATA_MANIFEST = '.touhou-data.json';
/** .data 清单的 schema 标识，防止旧缓存被复用 */
export const DATA_SCHEMA = 'touhou-vscode/game-data/1';
/** 目录式 Runtime 的宿主补丁版本；补丁逻辑变化时递增。 */
export const DIRECTORY_RUNTIME_PATCH_VERSION = 4;
/** thbgm.dat → OGG 缓存版本；转换布局或编码参数变化时递增。 */
export const MUSIC_CONVERSION_VERSION = 1;

/** 俩字体文件 */
export const SHARED_FONT_FILES = {
    vanilla: 'msgothic.ttc',
    unicode: 'unifont-15.1.05.otf',
} as const;
