# 天智院技术管理门户

**版本**: 1.15.1 | **版本策略**: [SemVer](https://semver.org/lang/zh-CN/)

## 项目概述

天智院技术管理门户——基于公司技术能力图谱（37项能力评估体系），提供技术能力全景可视化、员工能力评估与缺口分析、知识库管理、调研访谈等核心功能。系统包含3大类8子类共37道能力评估问题，支持录音、AI生成访谈纪要和能力打分表。

从 v1.2 起定位从调研工具升级为技术管理门户，首页突出技术服务旭日图（三列布局），能力清单页支持单大类旭日图切换和按能力/按人员双维度评分查询。

> v1.15.1 三个新同事账户（yuliang / zouhongyan / chengjianan）初始密码统一改为 `Tianzhi@2026`：此前三户 password_hash 为空（登录回退全局密码 APP_PASSWORD / VIEWER_PASSWORD），现写入个人密码哈希（与 src/lib/auth.ts 的 hashPersonalPassword 同算法：salt=16 字节随机盐 hex，hash=sha256(salt+明文)，存储 `salt:hash`），must_change_password 保持 true → 首次登录仍强制改密为个人密码；dev/prod 使用同一组固定盐值，同一初始口令两环境通用。dev 库已落库并核验（3 户 role=manager / password_hash 非空 / must_change_password=true），prod 统一脚本 scripts/fix-prod-users-initial-password.sql（upsert 幂等、仅在尚无个人密码时写入初始哈希，不覆盖已自行改密账户），并同步修正 scripts/fix-prod-users-yuliang-zouhongyan.sql 与 scripts/fix-prod-users-chengjianan.sql（原写 password_hash=null，重跑会把初始密码抹回全局密码）。行为变化：三户不再能用管理员全局口令登录（实测 yuliang 用旧全局口令 401）。冒烟：三户登录 role=manager + mustChangePassword=true、错误密码 401、强制改密闭环（登录→以初始密码改密→新密码登录）实测通过。同时更正 v1.15.0 的过时描述：prod 实际已含这三户（15 户，与 dev 一致），并非"prod 仍缺"。详见 docs/changelog.md。

> v1.15.0 新增 chengjianan 账户（manager 权限）：dev 库已落库并核验（username=chengjianan / display_name=Chengjianan / role=manager / password_hash=null / must_change_password=true，首次登录强制改密；该初始状态已被 v1.15.1 覆盖为个人密码哈希）；prod 建号脚本 scripts/fix-prod-users-chengjianan.sql（upsert 幂等、不覆盖已设个人密码）。生产库账户盘点（12 户）：admin / viewer 两个内置账户仍走全局密码（APP_PASSWORD / VIEWER_PASSWORD，代码回退 Havearest20240801 / readonly201501），其余 10 户均已设个人密码（初始默认密码失效）；prod 仍缺 yuliang / zouhongyan，需一并执行 scripts/fix-prod-users-yuliang-zouhongyan.sql，执行后 prod 15 户与 dev 一致。冒烟：chengjianan 登录 role=manager + mustChangePassword=true、错误密码 401、manager 权限边界 /api/vendors 200 与 /api/admin/audit-logs 403。

> v1.14.1 模型下线风险处置：新增 src/lib/llm-model.ts（DEFAULT_LLM_MODEL='doubao-seed-2-0-pro-260215'，可用环境变量 LLM_MODEL 覆盖），把 5 处硬编码模型 ID（访谈纪要/打分表/更新打分表/报告分析）统一改为 LLM_MODEL —— 起因是 SDK 内置默认模型 doubao-seed-1-8-251228 已被平台停运（code=190000000），不显式指定模型即失败；同期定位扣子编程 IDE 会话报错 `[NodeRunError] exceeds max failover attempts --- node path: [node_1, ChatModel]` 为平台侧模型节点故障（会话模型 MiniMax-M3 在网关 not found），非本仓库缺陷。新增 docs/ops-troubleshooting.md 运维处置手册（含 30 秒模型可用性探针）。详见 docs/changelog.md。

> v1.14.0 账户体系与知识库入口调整：新增 yuliang / zouhongyan 两个 manager 账户（默认密码与现有 admin / viewer 账户一致 —— password_hash 留空，登录回退全局密码 APP_PASSWORD / VIEWER_PASSWORD），首次登录强制改密（must_change_password=true，改密接口已支持以全局密码作为旧密码完成首次改密，改密后自动切换为个人密码）；**修正登录角色判定**：此前无个人密码的账户其角色由「所输密码」决定（APP_PASSWORD→admin、VIEWER_PASSWORD→viewer），导致 users 表登记的 role 不生效，现改为「密码只校验口令、角色一律取 users.role 登记值」，manager 权限真正生效（权限收紧：不能再用管理员密码登录 viewer 账户获取 admin）；首页知识库入口关闭：新增 src/lib/feature-flags.ts 的 KNOWLEDGE_ENTRY_ENABLED（默认 false），首页「知识速览」跳转链接与顶部导航「知识库」入口统一置灰不可用并标注「更新中」，页面与数据保留待更新（/knowledge 页面本身不封禁），改开关即恢复；prod 建号脚本 scripts/fix-prod-users-yuliang-zouhongyan.sql。详见 docs/changelog.md。

> v1.13.2 新增员工能力评估记录（徐灏 / 产业发展部 / 资深咨询顾问，2026-08-01 入职）：以简历（assets/徐灏.pdf）证据反推方式完成 32 项能力评分（总分 59、个人均分 1.84），产出访谈纪要 + 能力打分表 + 补充信息；dev 库已落库并通过 dashboard 与访谈记录 API 冒烟验证（覆盖 32 项能力、公司均分 2.8）；prod 库补齐脚本见 scripts/fix-prod-xuhao.sql（按能力项标题动态取 ID、upsert 幂等可重放，**已于 2026-12-01 15:50 在生产库执行并核验**：prod 记录 35 条、公司均分 2.763、覆盖 38 项能力；内嵌文本为 CRLF 换行，转 LF 后与 dev 逐字节一致，必要时可执行 scripts/fix-prod-xuhao-crlf.sql 规整）。详见 docs/changelog.md。

> v1.13.1 供应商能力补充（来源：《【汇总】供应商能力征集表V2.0-202611》）：新增北京万物智见（24项全3分），东方国信新增14项（3分）并补全联系人与案例，原有5项评分保留。落库脚本按能力项标题动态取ID（dev/prod 有4项UUID不同），东方国信用 jsonb 合并语义以保留 prod 独有的"数据平台工具"4分；同时修复 fix-prod-fanwei.sql 的 tags 类型错误，prod 补齐泛微后双库均16家。详见 docs/changelog.md。

> v1.13.0 多部门权限开放：新增 manager 角色和三级权限体系（admin/manager/viewer）；个人密码体系（SHA-256+salt，首次登录强制改密）；员工能力Tab重构为总览+明细展开模式（manager仅看总览，viewer限3分以上，admin全量）；供应商/专家对manager开放编辑权限；报告生成manager/viewer限供应商+专家两类；审计日志补全（users/questions/capability_descriptions/login/password_change）；自动备份（方案B，访问触发，至少保留1份）。详见 docs/changelog.md。

> v1.12.4 新增 experts API（GET/POST 列表路由），补充技术专家库名单 13 位专家（来源：附件1-技术专家库名单.xlsx）；dev 库已通过 API 全量插入，prod 补齐 SQL 见 scripts/fix-prod-experts.sql。详见 docs/changelog.md。

> v1.12.3 修复 v1.12.1 双库供应商数据不一致：seed 脚本第三段仅 UPDATE 已存在历史供应商、不 INSERT 缺失行，导致 dev 缺 4 家、prod 缺泛微。dev 库已补齐东华软件/天津航天信息/新智惠想/北京和利时（ratings UUID 按 dev 映射）；prod 泛微补齐 SQL 见 scripts/fix-prod-fanwei.sql。详见 docs/changelog.md。

> v1.12.2 修复供应商评分更新后首页旭日图不刷新（vendors 写操作后清除 dashboard 缓存）；知识库新增《千问办公部门应用场景地图》（关联"AI应用场景"能力项），dev/prod 双库同步。详见 docs/changelog.md。

> v1.12.1 供应商 Tab 优化：移除"方向"字段（与标签重复），清单视图改为4列表格，档案视图左侧仅显示供应商名称；补充历史供应商缺失信息（泛微/数据易/东华软件/和利时/天津航天信息/新智惠想），dev/prod 双库同步。详见 docs/changelog.md。

> v1.12.0 供应商升级：vendors 表新增 direction/core_products/core_advantages/rating_basis 四列；能力清单-供应商 Tab 新增清单视图（5 列表格，对齐《2026 供应商能力梳理表》）；录入 9 家供应商，评分按市场地位定档（5/4/3），dev/prod 双库同步。详见 docs/changelog.md。

> v1.8.0 结构变更：删除"流通技术"（原数据管理子类），数据管理5项→4项，40项→38项（同步修正实际数据）。

> v1.7.0 结构变更：原"信创方案"（4项）合并到"定制开发"下新增"信创改造"（1项），删除"软件评测"，43项→40项，9子类→8子类。

> 版本变更记录详见 `docs/changelog.md`

## 技术栈

Next.js 16 (App Router) | React 19 | TypeScript 5 | Tailwind CSS 4 | ECharts (echarts-for-react) | Supabase (PostgreSQL + Storage) | coze-coding-dev-sdk (LLM + ASR) | mammoth + pdf-parse (文档解析)

### 核心依赖

| 包名 | 用途 |
|------|------|
| next | 框架 (App Router) |
| react / react-dom | UI 渲染 |
| echarts / echarts-for-react | 旭日图可视化 |
| @supabase/supabase-js | 数据库 + Storage |
| coze-coding-dev-sdk | LLM 生成 + ASR 转写 |
| mammoth | Word 文档解析 |
| pdf-parse | PDF 文档解析 |

## 路由结构

| 路由 | 页面 | 一级目录 |
|------|------|----------|
| `/` | 技术图谱首页（驾驶舱：技术服务大旭日图+左右信息栏） | 技术图谱 |
| `/capability-analysis` | 能力清单（员工/供应商/专家三Tab，单大类旭日图+双维度评分表） | 能力清单 |
| `/knowledge` | 知识库（能力说明+Wiki文档+外部链接+文件上传） | 知识库 |
| `/reports` | 报告生成（4类报告+历史列表+在线展示+PDF下载） | 报告生成 |
| `/survey` | 重定向到 /survey/interview | 调研管理 |
| `/survey/interview` | 调研访谈 | 调研管理 |
| `/survey/records` | 访谈记录 | 调研管理 |
| `/survey/manage` | 问题管理 | 调研管理 |

## 模块索引

根据任务关键词匹配相关模块，按需 `read_file` 加载详细文档。

### 会话续接
- **描述**: 当前进度快照（版本/双库状态/待办/操作纪律/环境变量），上下文压缩或新会话开工时**先读此文件**
- **文件**: docs/context-handoff.md
- **影响**: 只读文档，不影响代码
- **关键词**: 续接、压缩上下文、当前状态、待办、交接

### 全局基础层
- **描述**: 全局样式、API工具(request/authHeaders/downloadFile)、类型定义、认证、导航、缓存、LLM模型配置
- **文件**: globals.css, lib/api.ts, lib/auth.ts, lib/types.ts, lib/cache.ts, lib/llm-model.ts, portal-nav.tsx, use-auth.tsx, proxy.ts
- **影响**: 修改此层文件会影响所有页面
- **详情**: `docs/module-global.md`
- **关键词**: 样式、CSS、API请求、认证、登录、token、类型、导航、401、缓存、LLM模型、模型下线

### 技术图谱层
- **描述**: 首页驾驶舱（三列布局）、能力清单页（单大类旭日图+双维度评分表）、仪表盘API(缓存5min)、能力详情面板（含知识库）、知识库统计API(缓存5min)
- **文件**: app/page.tsx, app/api/dashboard/route.ts, capability-analysis/page.tsx, capability-detail-panel.tsx
- **影响**: 修改此层不影响调研管理和知识库
- **详情**: `docs/module-portal.md`
- **关键词**: 首页、驾驶舱、旭日图、仪表盘、dashboard、能力清单、缺口、评分、可视化、缓存

### 调研管理层
- **描述**: 访谈调研(录音16kbps Opus+评分)、访谈记录(纪要/打分表CRUD/补充信息/更新打分表)、问题管理、录音上传(5min超时直传Storage)、LLM生成(SSE流式)
- **文件**: interview/page.tsx, records/, manage/, api.ts, interview.css, hooks/use-recording.ts, survey/(re-export)
- **影响**: 修改此层不影响技术图谱和知识库
- **详情**: `docs/module-interview.md`
- **关键词**: 访谈、调研、录音、纪要、打分表、问题管理、生成、ASR、SSE、补充信息

### 知识库层
- **描述**: 知识库页面(Wiki/外部链接/文件上传/能力说明/4分类浏览)、能力说明CRUD(upsert)、知识文档CRUD、文件上传+内容提取(mammoth/pdf-parse)、知识统计(缓存5min)、密级体系
- **文件**: knowledge/page.tsx, api/capability-descriptions/route.ts, api/knowledge-docs/route.ts, api/knowledge-docs/[id]/route.ts, api/knowledge-upload/route.ts, api/knowledge-stats/route.ts, lib/storage.ts, lib/markdown.ts, lib/security.ts
- **影响**: 修改此层不影响调研管理；修改API会影响首页知识速览和能力详情面板
- **详情**: `docs/module-knowledge.md`
- **关键词**: 知识库、Wiki、能力说明、文档、外部链接、文件上传、mammoth、pdf-parse、知识速览、密级

### 数据库
- **描述**: 表结构(interview_records/questions/audios/capability_descriptions/knowledge_docs)、开发/生产环境category命名差异、40项问题分类、Storage bucket(knowledge-files/interview-audios)
- **详情**: `docs/database.md`
- **关键词**: 数据库、Supabase、PostgreSQL、category、命名差异、表结构、问题分类

### 评分标准
- **描述**: 5级评分标准(1了解/2参与/3应用/4专家/5资深)、能力类型侧重点(咨询/技术/运维)、技术类严格区分规则、缺口建议行动
- **详情**: `docs/scoring-standard.md`
- **关键词**: 评分、打分、能力等级、评分标准、技术类区分、LLM生成打分表

### API索引
- **描述**: 全部API端点的结构化索引（端点/方法/模块/描述/详情文档映射）
- **详情**: `docs/api-index.md`
- **关键词**: API、端点、接口、route

### 关键设计决策
- **描述**: 首页布局、旭日图规格、评分聚合规则、打分表生成、缓存策略、录音参数、知识库类型、架构约定等
- **详情**: `docs/design-decisions.md`
- **关键词**: 设计决策、架构约定、评分聚合、缓存策略

### 非功能性规范
- **描述**: 性能(缓存/渲染/录音/文件上传)、安全(认证/文件访问/内容安全/密级)、UI规范(主题/字体/旭日图/指标栏)
- **详情**: `docs/non-functional.md`
- **关键词**: 性能、安全、UI规范、缓存、录音、文件上传、密级

### 运维处置
- **描述**: 报错排查 Runbook——IDE会话 Agent 节点报错（exceeds max failover attempts）、模型下线（190000000/190000006）、门户 AI 功能 SSE 报错、日志读取规范、模型可用性探针
- **详情**: `docs/ops-troubleshooting.md`
- **关键词**: 报错、排查、failover、ChatModel、模型停运、模型下线、Runbook、运维、探针

### 角色与权限
- **描述**: 三级角色认证体系（admin/manager/viewer），个人密码+全局密码双模式，数据分级管控
- **角色**:
  - `admin`: 全部权限（调研、管理、数据维护、员工明细全量、全部报告类型）
  - `manager`: 部门管理者——供应商/专家可编辑、员工能力仅看总览（3分以上）、报告限供应商+专家、不可访问调研管理和用户管理
  - `viewer`: 只读——员工明细限3分以上、报告限供应商+专家、不可访问调研管理和管理员功能
- **认证**: 个人密码优先（SHA-256+salt，users.password_hash），无个人密码时回退全局密码；首次登录强制改密（must_change_password）
- **初始口令**: yuliang / zouhongyan / chengjianan 三户的初始个人密码为 `Tianzhi@2026`（v1.15.1 起，不再走全局密码回退），首次登录强制改密；prod 变更脚本 `scripts/fix-prod-users-initial-password.sql`
- **环境变量**: `APP_PASSWORD`(管理员全局密码，代码回退默认值 `Havearest20240801`)、`VIEWER_PASSWORD`(管理者全局密码，代码回退默认值 `readonly201501`)
- **后端校验**: `requireAdminRole(request)` 用于 admin API；`requireManagerOrAdmin(request)` 用于供应商/专家写操作
- **数据过滤**: dashboard API 按 role 过滤 employees 数组——admin 全量，viewer/manager 仅 score>=3
- **审计日志**: login/change-password/users/questions/capability_descriptions/reports 等写操作记录审计日志，admin 可在管理菜单查看
- **自动备份**: 访问 dashboard 时异步触发，距上次备份>24h则执行，上传到 Storage system-backups bucket，至少保留1份
- **文件**: lib/auth.ts, hooks/use-auth.tsx, api/auth/login/route.ts, api/auth/change-password/route.ts, api/admin/audit-logs/route.ts, api/admin/auto-backup/route.ts
- **关键词**: 角色、权限、manager、viewer、admin、403、个人密码、强制改密、审计日志、自动备份

## 模块间依赖关系

```
全局基础层 ←── 技术图谱层（依赖 request, useAuth, types, cache）
全局基础层 ←── 调研管理层（依赖 request, downloadFile, useAuth, types, useRecording）
全局基础层 ←── 知识库层（依赖 request, useAuth, storage, markdown）
技术图谱层 ←── 知识库层（首页知识速览用 knowledge-stats，详情面板用 capability-descriptions + knowledge-docs）
调研管理层 ── 不依赖 ── 技术图谱层（互相独立）
调研管理层 ── 不依赖 ── 知识库层（互相独立）
```

## 构建和测试命令

| 命令 | 说明 |
|------|------|
| `pnpm install` | 安装依赖 |
| `pnpm dev` | 启动开发服务器（端口 5000，HMR） |
| `pnpm build` | 生产构建 |
| `pnpm start` | 启动生产服务器 |
| `pnpm lint` | ESLint 检查 |
| `pnpm lint --quiet` | ESLint 仅输出 error |
| `pnpm ts-check` | TypeScript 类型检查（`tsc -p tsconfig.json`） |

## 代码风格指南

- **组件**: 函数式组件 + `'use client'` 指令，不使用 class 组件
- **样式**: 内联 `style={{}}` 为主，Tailwind CSS 类为辅（仅 layout.tsx 的 className）
- **状态管理**: React `useState`/`useEffect`/`useCallback`/`useMemo`，不引入外部状态库
- **API 请求**: 统一使用 `@/lib/api.ts` 的 `request<T>()` 函数，自动带 auth header
- **类型**: 严格 TypeScript，禁止隐式 any，API 响应必须声明类型
- **图表**: ECharts 通过 `echarts-for-react` 的 `<ReactECharts>` 组件使用
- **导入路径**: 使用 `@/` 别名指向 `src/`
- **包管理**: 仅 pnpm，严禁 npm/yarn
- **日志**: 后端统一使用 `console.info`/`warn`/`error`，不用 `console.log`
