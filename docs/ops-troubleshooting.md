# 运维处置手册（报错排查 Runbook）

> 面向使用者与值班人：遇到报错先按本文定位，再决定是「重试即可」「改配置」还是「代码修复」。
> 日志目录统一在 `/app/work/logs/bypass/`（`app.log` 后端、`console.log` 浏览器、`dev.log` 补充）。

---

## 1. 编码会话报错：`[NodeRunError] exceeds max failover attempts --- node path: [node_1, ChatModel]`

### 含义
扣子编程 IDE 里**对话本身**的模型节点（ChatModel）连续重试仍失败，运行时放弃并抛出该错误。
它发生在「模型网关 → IDE Agent」这一层，**不是本仓库代码缺陷**，不会写坏仓库。

### 典型根因（2026-12-01 已实证）
会话所选模型在平台侧**不可用**：
- 模型 ID 已下线 → `code=190000000 当前使用模型已停运，请切换至其他在线模型`
- 模型 ID 不存在 → `code=190000006 not found model not found`

实例：会话选的是 `MiniMax-M3`，而平台在线清单里 MiniMax 系列为 `minimax-m2-5-260212` / `minimax-m2-7-260318`，`MiniMax-M3` 直接 `not found` → 节点反复失败 → 重试耗尽。

### 处置步骤（按顺序）
1. **先确认仓库没被写坏**：`git status --short` + `git log --oneline -5`。失败会话不会产生半成品改动，已完成的改动都已在提交里。
2. **切模型重试**：把对话框右下角模型换成平台在线模型再重发。可选（2026-12-01 实测在线）：
   `doubao-seed-2-1-turbo-260628`、`doubao-seed-2-0-pro-260215`、`doubao-seed-2-0-lite-260215`、`doubao-seed-2-0-mini-260215`、`glm-5-2-260617`、`minimax-m2-7-260318`、`qwen-3-5-plus-260215`。
3. **新开会话再试**：长会话 + 大附件（如 600KB+ 的 PDF）会显著抬高超时概率；把需求拆成小段、新会话只带必要附件。
4. **模型清单以技能为准**：`/skills/public/prod/llm` 的「Available Models」是当前环境的权威在线清单，不要凭印象写模型名。

### 自检命令（探针，30 秒内出结果）
在项目根目录执行，用与线上相同的 SDK 与凭据：

```bash
cd ${COZE_WORKSPACE_PATH} && timeout 60 node -e '
const { LLMClient, Config } = require("coze-coding-dev-sdk");
(async () => {
  const client = new LLMClient(new Config(), {});
  const stream = client.stream([{ role: "user", content: "回复：正常" }], { model: "doubao-seed-2-0-pro-260215", streaming: true });
  let text = "";
  for await (const chunk of stream) { if (chunk && chunk.content) text += chunk.content; }
  console.log("PROBE_OK", text.slice(0, 40));
})().catch(e => console.log("PROBE_FAIL", e && e.message));
' 2>&1 | tee -a /app/work/logs/bypass/llm-probe.log
```

> 注意：`coze-coding-dev-sdk` **内置默认模型 `doubao-seed-1-8-251228` 已停运**，任何不显式传 `model` 的调用都会报 190000000。项目内所有 LLM 调用已统一走 `src/lib/llm-model.ts` 的 `LLM_MODEL`，不再依赖 SDK 默认值。

---

## 2. 门户内 AI 功能报错（纪要 / 打分表 / 报告分析）

门户的 AI 生成走 SSE 流式接口，失败时前端会收到 `type: 'error'` 事件：

| 现象 | 定位 | 处置 |
|------|------|------|
| SSE 报 `code=190000000 当前使用模型已停运` | 模型被下线 | 改 `src/lib/llm-model.ts` 的 `DEFAULT_LLM_MODEL`，或设环境变量 `LLM_MODEL`，重启应用 |
| SSE 报 `code=190000006 not found model not found` | 模型名写错 | 同上，换成在线模型 ID |
| SSE 中途断流、`app.log` 出现 `生成失败:` | 网关超时/限流 | 先重试；持续失败查 `app.log` 对应时间点 |
| ASR 转写为空、报 `ASR转写失败` | 录音文件/转写端点问题 | 检查 `interview-audios` 桶文件与 16kbps 单声道 mp3 转换日志 |

模型切换影响面（v1.14.1 起统一）：`api/generate/generate-steps.ts`（纪要 + 打分表）、`api/generate/update-score/route.ts`（更新打分表）、`api/reports/generate-analysis-stream/route.ts`（报告分析）。

---

## 3. 通用排查顺序（所有报错通用）

1. **看报错原文**：`code=19xxxxxx` 是平台模型网关错误码；`HTTP 500` 是本项目后端异常；`401/403` 是登录态或角色权限问题。
2. **定位日志**：前端问题看 `console.log`；后端/服务问题看 `app.log`；信息不足再看 `dev.log`。单次读取 ≤ 50 行，先 `grep -n` 定位行号再 `sed -n` 取片段。
3. **区分平台侧 vs 项目侧**：
   - 平台侧：模型网关、IDE Agent 节点报错 —— 本仓库代码无需改动，按第 1 节处置。
   - 项目侧：`app.log` 里出现 `src/app/api/**` 堆栈 —— 需要改代码，走「先读后写 → 改 → test_run 冒烟」流程。
4. **不要用「伪造成功响应」掩盖平台故障**：集成调用失败只做真实错误处理与降级提示。

---

## 4. 近期事件记录

| 日期 | 事件 | 结论 / 处置 |
|------|------|-------------|
| 2026-12-01 | IDE 两个会话（徐灏 PDF 打分建议）报 `exceeds max failover attempts`，node `[node_1, ChatModel]` | 会话模型 `MiniMax-M3` 在平台 `not found`；切在线模型或新会话即可。门户自身无异常：`app.log` 无对应错误，仓库干净，无半成品改动 |
| 2026-12-01 | SDK 默认模型 `doubao-seed-1-8-251228` 停运（190000000） | 新增 `src/lib/llm-model.ts` 集中模型配置（v1.14.1），5 处硬编码改为 `LLM_MODEL` |
