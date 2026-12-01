/**
 * LLM 模型配置（集中管理，全站唯一入口）
 *
 * 背景：平台模型网关会下线旧模型。SDK 内置默认模型 doubao-seed-1-8-251228 已停运，
 * 调用返回 code=190000000「当前使用模型已停运，请切换至其他在线模型」；
 * 而 IDE 对话侧使用已不存在的模型 ID 时，表现为
 * `[NodeRunError] exceeds max failover attempts --- node path: [node_1, ChatModel]`。
 *
 * 因此：所有 LLM 调用必须**显式**指定在线模型，且模型 ID 只在本文件维护一处，
 * 平台再次下线时改一处（或设置 LLM_MODEL 环境变量）即可全站生效。
 */

/** 默认 LLM 模型：访谈纪要生成、能力打分表生成、报告分析共用 */
export const DEFAULT_LLM_MODEL = 'doubao-seed-2-0-pro-260215';

/**
 * 实际使用的模型。
 * 可通过环境变量 `LLM_MODEL` 覆盖（如需切到 doubao-seed-2-1-turbo-260628、
 * qwen-3-5-plus-260215、glm-5-2-260617 等在线模型），无需改代码。
 */
export const LLM_MODEL = process.env.LLM_MODEL || DEFAULT_LLM_MODEL;
