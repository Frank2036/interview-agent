# 天智院技术管理门户

**版本**: 1.2.0 | **版本策略**: [SemVer](https://semver.org/lang/zh-CN/) (MAJOR.MINOR.PATCH)

## 项目概述

天智院技术管理门户，基于公司技术能力图谱（43项能力评估体系），提供技术能力全景可视化、员工能力评估、缺口分析等核心功能。系统包含3大类9子类共43道能力评估问题，每道问题都配有详细的概念说明和回答示例，支持录音、AI生成访谈纪要和能力打分表。

## 功能特点

### 技术图谱首页 (/)
- 驾驶舱风格设计：深色背景（#0f172a → #1e293b）、环形进度指标
- 三个独立旭日图并排：规划设计咨询(7项)/技术服务(33项)/运营运维服务(3项)
- 评分颜色映射：深色=高分，浅色=低分，灰色=无数据
- 概览指标：能力项总数(43)、已调研员工数+完成率(÷30)、已调研供应商(0)、已调研外部专家(0)
- 能力缺口TOP5：最低评分能力项红色警示
- 覆盖情况：已覆盖/缺口(<3分)/未覆盖统计 + 团队均分
- 最新动态：最近完成的访谈记录
- 能力详情面板：点击能力项弹出侧边栏（评分分布、员工列表、评分标准）

### 能力分析页 (/capability-analysis)
- 三个一级Tab：员工能力分析/供应商能力分析/外部专家能力分析
- 员工Tab：大类概览卡片、整体旭日图、缺口分析（缺口项+建议行动）、全部能力项评分表
- 供应商/专家Tab：暂未开放（预留占位）
- 按大类筛选缺口和评分列表
- 每个缺口项显示建议行动（内部培养/引入专家/采购供应商）
- 评分标准说明

### 调研管理 (/survey)
- 全局导航一级目录，含子导航栏（调研访谈/访谈记录/问题管理）
- 子页面复用 /interview 下的页面组件（re-export方式）
- /survey → 自动重定向到 /survey/interview

### 访谈调研页 (/interview)
- 新建访谈：填写员工基础信息（访谈日期、员工姓名、部门、职位、入职时间、访谈人）
- 开始调研：点击后自动启动录音，录制整个访谈过程
- 结束调研：停止录音，弹出生成纪要对话框
- 逐题访谈：包含问题导航、回答记录、能力评分、录音功能
- LLM生成：基于录音和记录自动生成专业访谈纪要、能力打分表
- 问题列表：可折叠的分类树形导航

### 访谈记录页 (/interview/records)
- 简洁表格布局，员工信息一行展示
- 按录音→纪要→打分表顺序排列操作链接
- 预览/编辑弹窗支持Markdown渲染和在线编辑
- 筛选：按员工姓名/部门/日期
- 操作：播放/下载录音、查看/编辑/下载纪要和打分表、删除

### 问题管理页 (/interview/manage)
- 查看和编辑问题列表（按分类组织）
- 一级分类：支持重命名、删除、上下移动排序
- 二级问题：支持添加、删除、上下移动排序
- 每个分类下方直接提供"添加问题"入口
- 点击问题进入右侧编辑面板

### 登录认证
- 密码验证弹窗，登录后token存储在localStorage
- Authorization: Bearer header方式传递token
- 防暴力破解：5次失败锁定15分钟

## 界面风格

- **全局导航**：紫色渐变顶部导航栏（#667eea → #764ba2）
- **首页风格**：驾驶舱深色背景（#0f172a → #1e293b）+ 环形进度指标
- **能力分析**：驾驶舱深色背景，与首页风格一致
- **调研管理**：子导航Tab栏 + 访谈页面紫色渐变背景
- **全局导航**：紫色渐变顶部导航栏（#667eea → #764ba2），3个一级目录（技术图谱/能力分析/调研管理）
- **卡片样式**：
  - 问题卡片：粉橙渐变背景
  - 概念卡片：青粉渐变背景
  - 示例卡片：紫黄渐变背景
- **按钮样式**：渐变背景、悬停阴影效果
- **评分选项**：圆形按钮，选中高亮效果

## 数据库表结构

### interview_records（访谈记录表）
| 字段 | 类型 | 说明 |
|-----|------|------|
| id | varchar(36) | 主键(UUID) |
| employee_name | varchar(128) | 员工姓名 |
| department | varchar(128) | 部门 |
| position | varchar(128) | 职位 |
| join_date | varchar(32) | 入职时间 |
| interview_date | varchar(32) | 访谈日期 |
| interviewer | varchar(128) | 访谈人 |
| status | varchar(32) | 状态(in_progress/completed) |
| answers | jsonb | 回答数据 |
| summary_md | text | 生成的访谈纪要 |
| score_table_md | text | 能力评估打分表 |
| audio_zip_path | varchar(512) | 完整录音存储路径 |
| created_at | timestamp | 创建时间 |
| updated_at | timestamp | 更新时间 |

### interview_questions（问题表）
| 字段 | 类型 | 说明 |
|-----|------|------|
| id | varchar(36) | 主键(UUID) |
| category | varchar(128) | 问题分类 |
| section | varchar(128) | 分类名称（兼容） |
| category_order | integer | 分类顺序 |
| question_order | integer | 题目序号 |
| title | varchar(256) | 问题标题 |
| question | text | 问题内容 |
| concept | text | 相关概念 |
| example | text | 回答示例 |
| has_rating | boolean | 是否需要评分 |
| has_priority | boolean | 是否有优先级（已弃用，统一为false） |
| priority | varchar(10) | 优先级（已弃用，统一为null） |
| created_at | timestamp | 创建时间 |
| updated_at | timestamp | 更新时间 |

### interview_audios（录音文件表）
| 字段 | 类型 | 说明 |
|-----|------|------|
| id | varchar(36) | 主键(UUID) |
| record_id | varchar(36) | 访谈记录ID |
| question_id | varchar(36) | 问题ID |
| file_name | varchar(256) | 文件名 |
| storage_path | varchar(512) | 存储路径 |
| created_at | timestamp | 创建时间 |

## 访谈问题分类（43项）

### 一、规划设计咨询 (7项)
- 战略规划咨询、AI导入咨询、数据治理咨询
- 基础架构咨询、项目全过程咨询、项目监理、评估认证

### 二、技术服务 (33项)
1. **基础设施** (3项): 计算与存储设施、网络与连接设施、安全与治理
2. **数据管理** (5项): 采集技术、存储技术、流通技术、数据治理、数据应用
3. **人工智能** (4项): AI模型算法、AI平台工具、AI数据和知识管理、AI应用场景
4. **应用系统** (9项): 政府与公共事业应用、研发管理、客户和销售管理、生产管理、企业经营与财务管理、协同办公、办公软件和专用系统、共性平台、其它
5. **行业方案** (5项): 政府和公共事业、制造企业、能源行业、金融行业、其他行业
6. **定制开发** (3项): 系统集成、软件开发、软件评测
7. **信创方案** (4项): 基础硬件、基础软件、应用软件、信息安全

### 三、运营运维服务 (3项)
- 运维服务、数据授权运营、持续交付

## API端点

### 认证（公开，无需登录）
- `POST /api/auth/login` - 登录验证（密码 + 防暴力破解）
- `GET /api/auth/session` - 检查当前登录状态
- `POST /api/auth/logout` - 登出（清除cookie）

### 仪表盘
- `GET /api/dashboard` - 首页仪表盘数据
  - overview: 能力项总数、已调研员工数+完成率(÷30)、供应商数(0)、专家数(0)、均分、缺口数、未覆盖数
  - sunburstCharts: 3个独立旭日图数据（规划设计咨询/技术服务/运营运维服务）
  - categories: 分类列表（供详情面板等使用）
  - gapTop5: 缺口TOP5
  - recentActivity: 最新动态
  - questionScores: 各问题评分详情（均分、分布、员工列表）

### 访谈记录
- `GET /api/interviews` - 获取访谈记录列表（支持筛选）
- `POST /api/interviews` - 创建访谈记录
- `GET /api/interviews/[id]` - 获取单个访谈记录
- `PUT /api/interviews/[id]` - 更新访谈记录
- `DELETE /api/interviews/[id]` - 删除访谈记录

### 问题管理
- `GET /api/questions` - 获取所有问题
- `POST /api/questions` - 创建问题
- `PUT /api/questions` - 批量导入问题（先删后插）
- `GET /api/questions/[id]` - 获取单个问题
- `PUT /api/questions/[id]` - 更新问题
- `DELETE /api/questions/[id]` - 删除问题
- `POST /api/questions/batch` - 批量更新问题排序/分类
- `DELETE /api/questions/category?name=xxx` - 删除整个分类及下所有问题
- `PUT /api/questions/category` - 重命名分类（body: {oldName, newName}）

### 录音管理
- `POST /api/audios` - 上传录音文件
- `GET /api/audios/[recordId]` - 获取某访谈的所有录音

### 生成
- `POST /api/generate` - 生成访谈纪要和能力打分表（SSE流式输出）
  - **生成流程**：录音ASR转写 → LLM生成访谈纪要 → LLM从纪要生成打分表
  - **SSE事件类型**：`status`(进度)、`summary_chunk`(纪要流式)、`score_chunk`(打分表流式)、`complete`(完成)
  - 优先级：用户手动输入的回答和评分 > ASR录音转写内容
  - 打分表由LLM从纪要中推断生成，包含评分依据列
  - ASR支持WebM→MP3格式转换（使用ffmpeg）

## 技术栈

- **Framework**: Next.js 16 (App Router)
- **Core**: React 19
- **Language**: TypeScript 5
- **UI**: Tailwind CSS 4 + 原生CSS（第一版风格）
- **可视化**: ECharts (echarts-for-react)
- **数据库**: Supabase (PostgreSQL)
- **存储**: Supabase Storage
- **LLM**: coze-coding-dev-sdk (豆包模型 doubao-seed-2-0-pro-260215)
- **ASR**: coze-coding-dev-sdk (ASRClient, 语音转文字)

## 评分标准

| 等级 | 分值 | 描述 |
|------|------|------|
| 专家级 | 5 | 能独立主导复杂项目，具备丰富的行业沉淀，可输出方法论并赋能团队，过往交付成果被客户高度认可 |
| 熟练级 | 4 | 精通对应技术能力项，能独立负责核心模块交付，具备多个成功项目经验，可指导初级员工解决问题 |
| 应用级 | 3 | 熟练掌握对应技术能力项，能独立完成常规任务，具备1-2个相关项目经验，遇到复杂问题需上级或专家协助 |
| 了解级 | 2 | 了解对应技术能力项的基础操作，能在指导下完成简单任务，缺乏独立项目经验 |
| 未知 | 1 | 对对应技术能力项仅有基础认知，无法独立开展工作，需要全程指导 |

### 能力类型评分侧重点

- **咨询类**（规划设计咨询）：侧重方法论输出、客户沟通、行业洞察、方案交付质量。"独立完成"指能独立输出咨询方案并获得客户认可
- **技术类**（技术服务）：侧重技术实现和技术管理能力，包括系统开发、架构设计、技术选型、代码编写、系统部署、集成调试、故障排查等。"独立完成"指能独立完成技术交付工作（系统开发/部署/调试等），而非仅完成方案编制
- **运维类**（运营运维服务）：侧重流程规范、稳定保障、应急响应、持续优化。"独立完成"指能独立处理运维事件并保障系统稳定运行

### 技术类能力严格区分规则

技术类能力（技术服务下的所有子类）评估的是**技术实现和技术管理能力**，不是方案编制能力：

- 如果员工仅有方案编制/规划咨询/售前支持经验，而没有实际技术实现经验，该技术能力项应给1分（未知）
- "做过行业方案"不等于"具备该行业的技术实现能力"。例如：能编写政府信息化规划方案，不等于能独立完成政府信息系统的技术开发和部署
- 如果纪要中明确提到"仅有咨询/方案编制经验，缺乏技术实现经验"，该技术能力项应给1分（未知），不可给2分或更高
- 售前对接、标书制作、项目投标等支持性工作不属于技术实现经验，不能作为技术能力的评分依据

## 文件命名规范

- 访谈纪要：`{员工姓名}_{访谈日期}_访谈纪要.md`
- 能力打分表：`{员工姓名}_{访谈日期}_能力打分表.md`
- 录音文件：`{员工姓名}_{访谈日期}_{问题ID}.webm`
- 完整录音：`{员工姓名}_{访谈日期}_完整录音.webm`

## 目录结构

```
├── public/                 # 静态资源
├── scripts/                # 构建与启动脚本
├── src/
│   ├── app/                # 页面路由与布局
│   │   ├── page.tsx       # 首页（技术图谱驾驶舱+三旭日图）
│   │   ├── layout.tsx     # 全局布局（PortalNav）
│   │   ├── capability-analysis/  # 能力分析页面（三Tab）
│   │   ├── survey/         # 调研管理（子导航+re-export）
│   │   │   ├── layout.tsx # 子导航布局
│   │   │   ├── interview/ # 调研访谈（re-export自/interview）
│   │   │   ├── records/   # 访谈记录（re-export自/interview/records）
│   │   │   └── manage/    # 问题管理（re-export自/interview/manage）
│   │   ├── interview/      # 访谈原始页面（survey复用）
│   │   │   ├── page.tsx   # 访谈调研
│   │   │   ├── api.ts     # 访谈模块API（独立于lib/api.ts）
│   │   │   ├── interview.css # 访谈模块样式（独立于globals.css）
│   │   │   ├── records/   # 访谈记录
│   │   │   └── manage/    # 问题管理
│   │   └── api/            # API路由
│   │       ├── dashboard/  # 仪表盘数据API（三旭日图+驾驶舱指标）
│   │       ├── auth/       # 认证API
│   │       ├── interviews/ # 访谈记录API
│   │       ├── questions/  # 问题管理API
│   │       ├── audios/     # 录音管理API
│   │       └── generate/   # 生成API
│   ├── components/
│   │   ├── ui/             # Shadcn UI 组件库
│   │   ├── portal/         # 门户组件
│   │   │   └── capability-detail-panel.tsx
│   │   ├── interview/      # 访谈组件
│   │   └── portal-nav.tsx  # 全局导航（3个一级目录）
│   ├── hooks/              # 自定义 Hooks
│   ├── lib/                # 工具库
│   │   ├── utils.ts       # 通用工具函数 (cn)
│   │   ├── api.ts         # 通用API客户端（request+authHeaders+downloadFile）
│   │   ├── auth.ts        # 认证工具库
│   │   ├── types.ts       # TypeScript类型定义
│   │   └── markdown.ts    # Markdown渲染
│   └── storage/            # 存储相关
├── next.config.ts          # Next.js 配置
├── package.json            # 项目依赖管理
└── tsconfig.json           # TypeScript 配置
```

## 模块隔离架构

项目按功能模块拆分，确保修改门户时不误伤访谈模块，修改访谈时不影响门户：

### 全局基础层（修改范围：所有页面）
- `globals.css` - 全局基础样式（~90行：reset、body、动画、markdown、scrollbar）
- `lib/api.ts` - 通用API工具（request、authHeaders、downloadFile、formatDate、formatDateTime）
- `lib/types.ts` - 全局类型定义
- `components/portal-nav.tsx` - 全局导航

### 技术图谱层（修改范围：首页+能力分析）
- `app/page.tsx` - 首页驾驶舱
- `app/api/dashboard/route.ts` - 仪表盘API
- `app/capability-analysis/page.tsx` - 能力分析页
- `components/portal/capability-detail-panel.tsx` - 能力详情面板

### 调研管理层（修改范围：访谈相关）
- `app/interview/page.tsx` - 访谈调研页
- `app/interview/records/page.tsx` - 访谈记录页
- `app/interview/manage/page.tsx` - 问题管理页
- `app/interview/api.ts` - 访谈模块API（interviewApi、questionApi、audioApi）
- `app/interview/interview.css` - 访谈模块样式（~800行）
- `app/survey/` - 调研管理入口（子导航+re-export，不包含业务逻辑）

## 数据库命名差异

开发和生产环境的数据库category字段命名不同：
- **开发环境**：子类无前缀（如"基础设施"、"数据管理"）
- **生产环境**：子类带"技术能力-"前缀（如"技术能力-基础设施"），另有"工作背景与职责"和"其他"分类

Dashboard API的`getMajorCategory`函数同时兼容两种命名，使用`TECH_SERVICE_SUBS`数组匹配技术服务子类。
`getSubCategoryName`函数处理"技术能力-"前缀的去除。

## 包管理规范

**仅允许使用 pnpm** 作为包管理器，**严禁使用 npm 或 yarn**。
