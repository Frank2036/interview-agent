# 会话续接快照（Context Handoff）

> **用途**：上下文被压缩、或开启新会话时，**先读本文件**，即可一次恢复工作现场。
> **权威性**：长期规范以 `AGENTS.md` 为准，变更历史以 `docs/changelog.md` 为准，接口定位以 `docs/api-index.md` 为准。本文件只记录「当前进度、待办、操作纪律」，可能随任务推进过时。

---

## 1. 版本与代码状态

| 项 | 值 |
|----|----|
| 当前版本 | v1.15.1（2026-12-01，三个新同事账户初始密码统一改为 `Tianzhi@2026`） |
| 分支 | `main` |
| 最新提交 | v1.15.1 变更（见 `git log -1`，文件变更尚未提交时以工作区为准） |
| 工作区 | `scripts/fix-prod-users-initial-password.sql`（三个账户初始密码 prod 统一脚本，待人工执行）；`scripts/fix-prod-users-yuliang-zouhongyan.sql`、`scripts/fix-prod-users-chengjianan.sql` 已同步为写入同一初始密码哈希；`src/lib/feature-flags.ts` 为知识库入口开关（默认关闭）；`src/lib/llm-model.ts` 为 LLM 模型集中配置（可用 `LLM_MODEL` 环境变量覆盖） |
| 预览 | 主仓预览常驻，端口 `5000`（`DEPLOY_RUN_PORT`），改代码走 HMR，无需重启 |
| 源码规模 | `src/` 下 90 个 ts/tsx 文件，46 个 API 路由 |

## 2. 数据库双库现状

**已双库同步**（dev = 开发库，prod = 生产库）：

- 供应商：双库均 **16 家**（v1.13.1 补齐北京万物智见 24 项×3分、东方国信新增 14 项×3分并补全联系人与案例）
- 技术专家：dev 全量 **13 位**；prod 已补齐 3 位存量 + 10 位新增（`scripts/fix-prod-experts.sql`）
- 知识文档 / 能力说明：双库同步
- 访谈记录：dev **17 条**（含徐灏 v1.13.2，id `5393dfee-80ca-4824-bfec-caa594d23c2b`）；prod **35 条**（v1.13.2 的 `scripts/fix-prod-xuhao.sql` 已于 2026-12-01 15:50 执行并核验，均分 2.763）
  - 该脚本已【原样】在 dev 端到端执行通过（同一文件、同一执行通道）：四个文本字段 md5 执行前后完全一致、created_at 不变、updated_at 刷新 → 幂等且内容零漂移；prod 32 个能力项标题实测 100% 命中，落库后公司均分 2.579 → 2.763
- 账户（`public.users`）：dev **15 个**、prod **15 个**（双库一致）。内置账户 admin / viewer 走全局密码（APP_PASSWORD / VIEWER_PASSWORD）；其余 13 户均已设个人密码。**v1.15.1 起**：yuliang / zouhongyan / chengjianan 三户（manager）的初始个人密码统一为 `Tianzhi@2026`（dev 已落库并核验；prod 需执行 `scripts/fix-prod-users-initial-password.sql`，执行前三户 password_hash 仍为空 → 登录回退全局密码）
- **生产库账户现状（2026-12-01 复核）**：prod 15 户，与 dev 一致 —— admin（管理员）/ viewer（只读）两个内置账户无个人密码，仍用全局密码（APP_PASSWORD / VIEWER_PASSWORD；生产未配置环境变量时代码回退 `Havearest20240801` / `readonly201501`，并会在启动日志打 WARN）；yuliang / zouhongyan / chengjianan 三户为个人密码哈希（初始密码 `Tianzhi@2026`，待执行初始密码脚本）；其余 10 户个人密码均已生效，初始默认密码失效；prod 与 dev 的 must_change_password 在 lixiuyi / wujingcheng / kongxianjun 三户上不一致（改密进度差异，非权限问题）

**⚠️ 关键陷阱（务必记住）**：

- `interview_questions` 的 UUID 在 dev/prod **有 4 项不同**（数据平台工具、安全与治理、网络与连接设施、计算与存储设施）。落库脚本**必须按【能力项标题】动态取 ID**，不要硬编码 UUID。
- prod 侧不可写：`exec_sql` 在 product 环境**仅支持 SELECT**。任何 prod 数据变更 → 生成**幂等 SQL 脚本**（`scripts/fix-prod-*.sql`）交由人工在生产库执行。
- `exec_sql` **报错时返回空输出**（不显示错误信息），不要把"空结果"当成"查询成功"；用 `select cast('x' as int)` 这类探针可确认是否报错。
- `exec_sql` 返回的 **"UPDATE rows=2" / "INSERT rows=1" 也不能当作执行成功的证据** —— 实测把列名写错（`mec_change_password` 而非 `must_change_password`）时，它照样返回 "UPDATE rows=2"，实际语句已报错回滚（随后 SELECT 返回空）。**唯一可信的验证是用 SELECT 回查目标行的真实字段值。**
- `exec_sql` 对**含显式 `begin;` / `commit;` 的多语句脚本不会真正提交**（DO 块、单独一条 DML 可以落库）。验证生产脚本时请用单条语句或 DO 块执行；确需原样执行整个 `.sql` 文件，可在 dev 库建临时 `SECURITY DEFINER` 函数 + 临时 API route 走 `rpc` 执行，**验证完必须删除**（route 文件与库函数都要清）。
- 落库脚本尽量用 `ON CONFLICT(id) DO UPDATE` 代替 `DELETE` + `INSERT`：前者无破坏性语句，不会被数据库工具的"破坏性操作"安全提示拦截，也更安全。
- 写入 `vendors` / `experts` / `questions` / `capability_descriptions` 后必须 `clearCache(CACHE_KEYS.DASHBOARD)`，否则首页旭日图 10 分钟内存缓存不刷新。

## 3. 权限体系现状（v1.13.0 起）

- 三级角色：`admin`（全部）/ `manager`（部门管理者）/ `viewer`（只读）
- 认证：个人密码优先（SHA-256 + salt，`users.password_hash`），无个人密码时回退全局密码；`must_change_password` 触发首次登录强制改密
- 后端守卫：`requireAdminRole(request)` 用于 admin API；`requireManagerOrAdmin(request)` 用于供应商/专家写操作
- 数据分级：dashboard API 按角色过滤 employees —— admin 全量，viewer/manager 仅 `score >= 3`
- 审计日志覆盖：login / change-password / users / questions / capability_descriptions / reports
- 自动备份：dashboard 访问触发，距上次 > 24h 异步执行，上传 Storage `system-backups` bucket，至少保留 1 份
- **v1.14.0 角色判定修正**：原 `api/auth/login` 在 `password_hash` 为空时用 `verifyPassword()` 返回值决定角色，而该函数只可能返回 `admin` / `viewer` → 库中登记的 `role` 失效，manager 账户拿不到 manager 权限。现改为**口令只校验口令、角色一律取 `users.role` 登记值**（非法值才回退全局密码角色）。新增 manager 账户应写入 `password_hash = null`（沿用全局密码）或写入个人密码哈希。
- **首次登录强制改密**（v1.14.0）：`must_change_password = true` 的账户登录后前端弹出强制改密弹窗；`api/auth/change-password` 支持两种旧密码来源 —— 已有个人密码走个人密码校验，**无个人密码时允许以全局密码（APP_PASSWORD / VIEWER_PASSWORD）作为旧密码**完成首次改密（否则会报「当前账户未设置个人密码」造成死循环），改密成功后写入个人密码并清除 `must_change_password`。

## 4. 待办 / 未完成项

| # | 事项 | 状态 |
|---|------|------|
| 1 | prod 补齐徐灏能力评估记录 | ✅ **已执行并核验**（2026-12-01 15:50）：prod 记录 35 条、均分 2.763、覆盖 38 项能力、32 项评分与依据逐条正确；唯一差异是内嵌纪要/打分表/补充信息为 CRLF 换行（转 LF 后 md5 与 dev 完全一致），功能无影响，如需字节级一致可执行可选脚本 `scripts/fix-prod-xuhao-crlf.sql` |
| 1.1 | prod 应用缓存刷新 | ⏳ **待确认**：prod 写入后需等 dashboard 内存缓存过期（5~10 分钟）或重启应用，首页旭日图与能力清单才会出现徐灏 |
| 2 | 徐灏入职后公司内项目参与情况 | **待补充**：简历无 2026-08 至今公司内项目记录，补充后需复核评分（尤其技术类 1 分项） |
| 3 | 徐灏待补证项 | 金融行业 3 分缺金融客户明示；AI 导入咨询 2 分仅映射"工业互联网平台诊断模型" |
| 4 | `docs/api-index.md` 补全 46/46 端点 | ✅ 已完成 |
| 5 | 代码库状态 | 干净可交付，无进行中的编码任务 |
| 6 | prod 新增 yuliang / zouhongyan / chengjianan 账户 | ✅ **已确认存在**（2026-12-01 复核 prod 为 15 户，三户均在库，password_hash 为空）—— 该状态已被 v1.15.1 取代，见第 14 项 |
| 6.1 | prod 三户初始密码改 `Tianzhi@2026` | ⏳ **待人工执行** `scripts/fix-prod-users-initial-password.sql`（upsert 幂等、仅在尚无个人密码时写入初始哈希、不覆盖已自行改密的账户；dev 已原样执行验证幂等） |
| 7 | yuliang / zouhongyan 显示名 | ✅ **已确认**：保持拼音（`Yuliang` / `Zouhongyan`），不改中文名 |
| 8 | 新账户首次登录强制改密 | ✅ **已确认并实现**：`must_change_password = true`（dev 已落库，prod 脚本已同步）；改密接口已支持「无个人密码时以全局密码作为旧密码」完成首次改密，避免强制改密死循环 |
| 9 | `/knowledge` 页面封禁 | ✅ **已确认**：**不封禁**，仅关闭入口（首页「进入知识库」+ 顶部导航「知识库」置灰显示"更新中"），页面与数据保留可直接访问 |
| 10 | prod 首页开关生效 | ⏳ prod 部署后需等应用重启 / 缓存过期（5~10 分钟）才能在首页看到"更新中"置灰态 |
| 11 | 知识库开关位置 | `src/lib/feature-flags.ts` → `KNOWLEDGE_ENTRY_ENABLED`（默认 `false`，改 `true` 即同时开放导航项与首页入口） |
| 12 | LLM 模型集中配置 | ✅ **v1.14.1 已实现**：`src/lib/llm-model.ts` → `LLM_MODEL`（默认 `doubao-seed-2-0-pro-260215`，可用环境变量 `LLM_MODEL` 覆盖）；SDK 内置默认模型 `doubao-seed-1-8-251228` 已停运，**任何 LLM 调用必须显式传 model**，禁止再依赖 SDK 默认值 |
| 13 | 模型可用性自检 | ✅ 提供 30 秒探针命令（见 `docs/ops-troubleshooting.md` 第 1 节），探针日志写入 `/app/work/logs/bypass/llm-probe.log` |
| 14 | 三户初始密码统一 `Tianzhi@2026` | ✅ **dev 已落库并核验**（yuliang / zouhongyan / chengjianan 登录 → role=manager + mustChangePassword=true；错误密码 401；旧全局管理员口令对三户已失效；强制改密闭环实测通过）；⏳ prod 待执行 `scripts/fix-prod-users-initial-password.sql` |

## 5. 常用命令

```bash
pnpm install          # 安装依赖（仅 pnpm，禁止 npm/yarn）
pnpm dev              # 开发服务器（端口 5000，HMR）
pnpm build            # 生产构建（走 scripts/build.sh）
pnpm ts-check         # TypeScript 类型检查
pnpm lint             # ESLint
pnpm validate         # ts-check + lint 并行
```

数据库变更脚本集中在 `scripts/`：`seed-vendors-*.sql`、`fix-prod-experts.sql`、`fix-prod-fanwei.sql`、`fix-prod-xuhao.sql`、`fix-prod-xuhao-crlf.sql`（可选，CRLF→LF 规整）、`fix-prod-users-initial-password.sql`（三个新同事账户初始密码 `Tianzhi@2026`，upsert 幂等）、`fix-prod-users-yuliang-zouhongyan.sql` / `fix-prod-users-chengjianan.sql`（建号脚本，已同步为写入同一初始哈希）、`sync-prod-to-dev.mjs`、`publish-knowledge-doc.js`。

## 6. 环境变量

| 变量 | 用途 |
|------|------|
| `COZE_SUPABASE_URL` / `COZE_SUPABASE_ANON_KEY` / `COZE_SUPABASE_SERVICE_ROLE_KEY` | 数据库与 Storage 访问 |
| `APP_PASSWORD` | 管理员全局密码（代码回退默认值 `Havearest20240801`） |
| `VIEWER_PASSWORD` | 管理者全局密码（代码回退默认值 `readonly201501`） |
| `LLM_MODEL` | LLM 模型 ID（可选，覆盖 `src/lib/llm-model.ts` 的默认值；平台下线模型时改这里） |
| `APP_SECRET` | 加密/签名盐 |
| `DEPLOY_RUN_PORT` | 服务监听端口（主仓 5000），**禁止硬编码** |
| `COZE_PROJECT_ENV` | `DEV` / `PROD` |

## 7. 操作纪律（改数据前必读）

1. **先读后写**：改任何表结构/数据前，先 `read_file` 读对应 `route.ts` 与 `docs/database.md`，确认字段与两库命名差异。
2. **双库同步闭环**：dev 落库 → 核验数量 → 生成 prod 幂等脚本 → 核验 prod 数量一致 → 更新 `docs/changelog.md` 与 `AGENTS.md` 版本号。
3. **写操作必清缓存**（dashboard 缓存 5~10min）。
4. **不伪造数据**：集成调用结果必须来自真实接口响应，失败只做真实错误处理，不允许 mock 成功响应。
5. **改完必须验证**：`test_run` 跑静态检查 + 对每个新增/改动 API 做 curl 冒烟（HTTP 200 ≠ 通过，需核对响应体业务字段）。
6. **账户与角色**（v1.14.0）：`users.role` 是唯一权限来源，登录后角色一律取库中登记值；新增账户必须显式写 `role`（admin / manager / viewer），仅给 `password_hash` 为空时走全局口令回退。建号脚本一律用 `ON CONFLICT (username) DO UPDATE` 且**不覆盖已有 password_hash**。
7. **功能开关**：对外入口的开放状态集中在 `src/lib/feature-flags.ts`，不要在页面里散落硬编码布尔值。
8. **模型 ID**：LLM 调用一律从 `src/lib/llm-model.ts` 取 `LLM_MODEL`，禁止硬编码模型名、禁止依赖 SDK 默认模型（默认模型已被平台停运）。

## 8. 文档地图

| 文件 | 内容 |
|------|------|
| `AGENTS.md` | 项目总纲、模块索引、权限说明（**每次开工必读**） |
| `docs/module-global.md` | 全局层：样式、API 工具、认证、类型、缓存 |
| `docs/module-portal.md` | 技术图谱层：首页驾驶舱、能力清单、旭日图、dashboard 缓存 |
| `docs/module-interview.md` | 调研管理层：录音、纪要生成、打分表、SSE 流式 |
| `docs/module-knowledge.md` | 知识库层：Wiki、文件上传、密级、能力说明 |
| `docs/database.md` | 表结构、dev/prod 差异、能力项分类 |
| `docs/api-index.md` | 46 个 API 端点索引（按模块分组） |
| `docs/scoring-standard.md` | 5 级评分标准、能力类型侧重点 |
| `docs/design-decisions.md` | 关键设计决策与架构约定 |
| `docs/non-functional.md` | 性能、安全、UI 规范 |
| `docs/ops-troubleshooting.md` | 运维处置手册（报错排查 Runbook、模型探针） |
| `docs/changelog.md` | 全部版本变更历史 |
