# 天智院技术管理门户

**版本**: 1.6.0 | **版本策略**: [SemVer](https://semver.org/lang/zh-CN/)

## 项目概述

天智院技术管理门户——基于公司技术能力图谱（43项能力评估体系），提供技术能力全景可视化、员工能力评估与缺口分析、知识库管理、调研访谈等核心功能。系统包含3大类9子类共43道能力评估问题，支持录音、AI生成访谈纪要和能力打分表。

从 v1.2 起定位从调研工具升级为技术管理门户，首页突出技术服务旭日图（三列布局），能力清单页支持单大类旭日图切换和按能力/按人员双维度评分查询。

### 版本变更记录

| 版本 | 日期 | 变更内容 |
|------|------|----------|
| v1.6.0 | 2025-04-25 | 打分表has_rating过滤(不评分类目不再评分)；评分双重写入修复(手动评分覆盖打分表Markdown)；纪要生成prompt统一(两路由共用)；补充信息传入generate路由；录音上传413→直传Supabase；预览稳定性修复(删除/pnpm-lockyard+resolution-mode=lowest-direct)；首页指标栏简化(去掉百分比)；生成打分表二次确认；结构化日志(recordId前缀)；API步骤拆分(generate-steps.ts)；useApi hook；清理lint warning和冗余依赖 |
| v1.5.0 | 2025-04-24 | 评分等级重定义(1了解/2参与/3应用/4专家/5资深)；"能力分析"→"能力清单"（导航+Tab）；首页右侧评分等级定义面板+技术类评分说明；供应商/专家擅长能力清单化展示；访谈记录页录音上传功能；纪要Markdown浅色主题；预览弹窗全屏观看；供应商标签保存修复+列表卡片优化 |
| v1.4.1 | 2025-04-23 | 首页加载优化(内存缓存5min)；录音码率优化(16kbps Opus)；录音上传错误处理增强；补充信息+更新打分表；管理员初始化知识库；字体优化(全局字体栈+抗锯齿+旭日图字号)；导航栏字体统一(14px)；大类汇总"最高分"→"能力均分"；能力分析旭日图禁用emphasis；知识库增强(category/Markdown样式/校验) |
| v1.4.0 | 2025-04-22 | P2知识库升级：新增knowledge页面(Wiki编辑/外部链接/文件上传/能力说明编辑)；capability_descriptions+knowledge_docs数据表；5个API路由(capability-descriptions/knowledge-docs/knowledge-upload/knowledge-stats)；43项能力说明预填充；能力详情面板集成知识展示；首页知识速览面板接入真实统计 |
| v1.3.0 | 2025-04-22 | 首页布局优化；导航栏分区重构；小旭日图点击跳转；avgScore→companyScore；隐藏供应商/专家空壳Tab；密级体系基础框架；文件上传服务封装；middleware→proxy迁移；4级/5级评分颜色区分 |
| v1.2.0 | - | 定位升级为技术管理门户，首页三列布局，能力分析双维度 |
| v1.1.0 | - | 基础调研工具，录音访谈，AI生成纪要和打分表 |
| v1.0.0 | - | 初始版本 |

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
| `/survey` | 重定向到 /survey/interview | 调研管理 |
| `/survey/interview` | 调研访谈 | 调研管理 |
| `/survey/records` | 访谈记录 | 调研管理 |
| `/survey/manage` | 问题管理 | 调研管理 |

## 模块索引

根据任务关键词匹配相关模块，按需 `read_file` 加载详细文档。

### 全局基础层
- **描述**: 全局样式、API工具(request/authHeaders/downloadFile)、类型定义、认证、导航、缓存
- **文件**: globals.css, lib/api.ts, lib/auth.ts, lib/types.ts, lib/cache.ts, portal-nav.tsx, use-auth.tsx, proxy.ts
- **影响**: 修改此层文件会影响所有页面
- **详情**: `docs/module-global.md`
- **关键词**: 样式、CSS、API请求、认证、登录、token、类型、导航、401、缓存

### 技术图谱层
- **描述**: 首页驾驶舱（三列布局）、能力清单页（单大类旭日图+双维度评分表）、仪表盘API(缓存5min)、能力详情面板（含知识库）、知识库统计API(缓存5min)
- **文件**: app/page.tsx, app/api/dashboard/route.ts, capability-analysis/page.tsx, capability-detail-panel.tsx
- **影响**: 修改此层不影响调研管理
- **详情**: `docs/module-portal.md`
- **关键词**: 首页、驾驶舱、旭日图、仪表盘、dashboard、能力清单、缺口、评分、可视化、缓存

### 调研管理层
- **描述**: 访谈调研(录音16kbps Opus+评分)、访谈记录(纪要/打分表CRUD/补充信息/更新打分表)、问题管理、录音上传(5min超时)、LLM生成(SSE流式)
- **文件**: interview/page.tsx, records/, manage/, api.ts, interview.css, hooks/use-recording.ts, survey/(re-export)
- **影响**: 修改此层不影响技术图谱
- **详情**: `docs/module-interview.md`
- **关键词**: 访谈、调研、录音、纪要、打分表、问题管理、生成、ASR、SSE、补充信息

### 知识库层
- **描述**: 知识库页面(Wiki/外部链接/文件上传/能力说明/4分类浏览)、能力说明CRUD、知识文档CRUD、文件上传+内容提取(mammoth/pdf-parse)、知识统计
- **文件**: knowledge/page.tsx, api/capability-descriptions/route.ts, api/knowledge-docs/route.ts, api/knowledge-docs/[id]/route.ts, api/knowledge-upload/route.ts, api/knowledge-stats/route.ts, lib/storage.ts, lib/markdown.ts, lib/security.ts
- **影响**: 修改此层不影响调研管理；修改API会影响首页知识速览和能力详情面板
- **关键词**: 知识库、Wiki、能力说明、文档、外部链接、文件上传、mammoth、pdf-parse、知识速览

### 数据库
- **描述**: 表结构(interview_records/questions/audios/capability_descriptions/knowledge_docs)、开发/生产环境category命名差异、43项问题分类、Storage bucket(knowledge-files/interview-audios)
- **详情**: `docs/database.md`
- **关键词**: 数据库、Supabase、PostgreSQL、category、命名差异、表结构、问题分类

### 评分标准
- **描述**: 5级评分标准(1-5)、能力类型侧重点(咨询/技术/运维)、技术类严格区分规则、缺口建议行动
- **详情**: `docs/scoring-standard.md`
- **关键词**: 评分、打分、能力等级、评分标准、技术类区分、LLM生成打分表

### API索引
- **描述**: 全部API端点的结构化索引（端点/方法/模块/描述/详情文档映射）
- **详情**: `docs/api-index.md`
- **关键词**: API、端点、接口、route

## 模块间依赖关系

```
全局基础层 ←── 技术图谱层（依赖 request, useAuth, types, cache）
全局基础层 ←── 调研管理层（依赖 request, downloadFile, useAuth, types, useRecording）
全局基础层 ←── 知识库层（依赖 request, useAuth, storage, markdown）
技术图谱层 ←── 知识库层（首页知识速览用 knowledge-stats，详情面板用 capability-descriptions + knowledge-docs）
调研管理层 ── 不依赖 ── 技术图谱层（互相独立）
调研管理层 ── 不依赖 ── 知识库层（互相独立）
```

## 关键设计决策

| 决策 | 说明 |
|------|------|
| 首页三列布局 | `grid: 1fr auto 1fr`，中列 `aspect-ratio: 1/1` 自动正方形，技术服务突出 |
| 旭日图字号 | 首页大图 11/10px+emphasis；能力清单 8/7px+disabled emphasis |
| 旭日图定位 | ECharts 绝对定位铺满灰色框，标题浮层半透明覆盖在图表上方 |
| 能力清单双维度 | "按能力"表格内联人员评分+可展开详情；"按人员"左右分栏选人查分 |
| 评分聚合规则 | 公司能力 = 各能力项得分最高员工的得分；大类均分 = 各能力项公司得分的平均值；未收集信息=不打分(不计入) |
| 评分数据来源 | 优先 answers.rating，回退 score_table_md 解析；生成评分表时自动回写 rating |
| 评分标签 | 大类汇总用"能力均分"；单个能力项用"最高分" |
| 首页缓存 | dashboard + knowledge-stats 内存缓存5分钟，数据变更时主动清除 |
| 录音参数 | Opus 16kbps 单声道 16kHz，15分钟≈1.8MB，分片10s |
| 录音上传 | 5分钟超时，兼容代理超时/非标准响应，错误提示含可能原因 |
| 知识库文档类型 | wiki(自建Markdown)、extracted(文件提取)、link(外部链接)、file(纯文件) |
| 知识分类 | knowledge_category: 工作方法/相关案例/政策标准/其他资料 |
| 文件上传限制 | 仅Word(.docx)/PDF(.pdf)/Markdown(.md)，50MB上限 |
| 能力说明upsert | ON CONFLICT (question_id) DO UPDATE，每个能力项只有一条说明 |
| 导航栏样式 | 核心功能+常用工具统一14px字号，即将上线项灰色降级 |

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
