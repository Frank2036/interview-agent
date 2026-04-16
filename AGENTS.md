# 员工访谈调研系统

## 项目概述

员工访谈调研辅助系统，帮助企业高效开展员工能力评估访谈工作。

## 功能特点

### 主页面 (/)
- 新建访谈：填写员工基础信息开始访谈
- 继续访谈：从历史记录中选择继续
- 逐题访谈：包含问题导航、回答记录、能力评分、录音功能
- LLM生成：访谈完成后自动生成专业访谈纪要

### 记录管理页面 (/records)
- 查看历史访谈记录
- 按员工姓名/部门/日期筛选
- 预览和下载访谈纪要、能力评估打分表
- 删除记录

### 问题管理页面 (/manage)
- 查看和编辑问题列表（按分类组织）
- 添加分类和问题
- 编辑/删除问题
- 导出/导入问题数据为JSON

## 数据库表结构

### interview_records（访谈记录表）
| 字段 | 类型 | 说明 |
|-----|------|------|
| id | varchar(36) | 主键(UUID) |
| employee_name | varchar(128) | 员工姓名 |
| department | varchar(128) | 部门 |
| position | varchar(128) | 职位 |
| interview_date | varchar(32) | 访谈日期 |
| interviewer | varchar(128) | 访谈人 |
| status | varchar(32) | 状态(in_progress/completed) |
| answers | jsonb | 回答数据 |
| summary_md | text | 生成的访谈纪要 |
| score_table_md | text | 能力评估打分表 |
| created_at | timestamp | 创建时间 |
| updated_at | timestamp | 更新时间 |

### interview_questions（问题表）
| 字段 | 类型 | 说明 |
|-----|------|------|
| id | varchar(36) | 主键(UUID) |
| category | varchar(128) | 问题分类 |
| category_order | integer | 分类顺序 |
| question_order | integer | 题目序号 |
| title | varchar(256) | 问题标题 |
| concept | text | 相关概念 |
| example | text | 回答示例 |

### interview_audios（录音文件表）
| 字段 | 类型 | 说明 |
|-----|------|------|
| id | varchar(36) | 主键(UUID) |
| record_id | varchar(36) | 访谈记录ID |
| question_id | varchar(36) | 问题ID |
| file_name | varchar(256) | 文件名 |
| storage_path | varchar(512) | 存储路径 |
| created_at | timestamp | 创建时间 |

## API端点

### 访谈记录
- `GET /api/interviews` - 获取访谈记录列表（支持筛选）
- `POST /api/interviews` - 创建访谈记录
- `GET /api/interviews/[id]` - 获取单个访谈记录
- `PUT /api/interviews/[id]` - 更新访谈记录
- `DELETE /api/interviews/[id]` - 删除访谈记录

### 问题管理
- `GET /api/questions` - 获取所有问题
- `POST /api/questions` - 创建问题
- `PUT /api/questions` - 批量导入问题
- `GET /api/questions/[id]` - 获取单个问题
- `PUT /api/questions/[id]` - 更新问题
- `DELETE /api/questions/[id]` - 删除问题

### 录音管理
- `POST /api/audios` - 上传录音文件
- `GET /api/audios/[recordId]` - 获取某访谈的所有录音

### 生成
- `POST /api/generate` - 生成访谈纪要（调用LLM）

## 技术栈

- **Framework**: Next.js 16 (App Router)
- **Core**: React 19
- **Language**: TypeScript 5
- **UI**: Tailwind CSS 4 + 原生CSS
- **数据库**: Supabase (PostgreSQL)
- **存储**: Supabase Storage
- **LLM**: coze-coding-dev-sdk (豆包模型)

## 评分标准

| 等级 | 分值 | 定义 |
|------|------|------|
| 专家级 | 5 | 能独立主导复杂项目，具备丰富的行业沉淀，可输出方法论并赋能团队 |
| 熟练级 | 4 | 精通对应技术能力项，能独立负责核心模块交付，可指导初级员工 |
| 应用级 | 3 | 熟练掌握对应技术能力项，能独立完成常规任务 |
| 了解级 | 2 | 了解对应技术能力项的基础操作，能在指导下完成简单任务 |
| 未知 | 1 | 对应技术能力项仅有基础认知，需要全程指导 |

## 文件命名规范

- 访谈纪要：`{员工姓名}_{访谈日期}_访谈纪要.md`
- 能力打分表：`{员工姓名}_{访谈日期}_能力打分表.md`
- 录音打包：`{员工姓名}_{访谈日期}_录音.zip`

### 版本技术栈

- **Framework**: Next.js 16 (App Router)
- **Core**: React 19
- **Language**: TypeScript 5
- **UI 组件**: shadcn/ui (基于 Radix UI)
- **Styling**: Tailwind CSS 4

## 目录结构

```
├── public/                 # 静态资源
├── scripts/                # 构建与启动脚本
│   ├── build.sh            # 构建脚本
│   ├── dev.sh              # 开发环境启动脚本
│   ├── prepare.sh          # 预处理脚本
│   └── start.sh            # 生产环境启动脚本
├── src/
│   ├── app/                # 页面路由与布局
│   ├── components/ui/      # Shadcn UI 组件库
│   ├── hooks/              # 自定义 Hooks
│   ├── lib/                # 工具库
│   │   └── utils.ts        # 通用工具函数 (cn)
│   └── server.ts           # 自定义服务端入口
├── next.config.ts          # Next.js 配置
├── package.json            # 项目依赖管理
└── tsconfig.json           # TypeScript 配置
```

- 项目文件（如 app 目录、pages 目录、components 等）默认初始化到 `src/` 目录下。

## 包管理规范

**仅允许使用 pnpm** 作为包管理器，**严禁使用 npm 或 yarn**。
**常用命令**：
- 安装依赖：`pnpm add <package>`
- 安装开发依赖：`pnpm add -D <package>`
- 安装所有依赖：`pnpm install`
- 移除依赖：`pnpm remove <package>`

## 开发规范

### 编码规范

- 默认按 TypeScript `strict` 心智写代码；优先复用当前作用域已声明的变量、函数、类型和导入，禁止引用未声明标识符或拼错变量名。
- 禁止隐式 `any` 和 `as any`；函数参数、返回值、解构项、事件对象、`catch` 错误在使用前应有明确类型或先完成类型收窄，并清理未使用的变量和导入。

### next.config 配置规范

- 配置的路径不要写死绝对路径，必须使用 path.resolve(__dirname, ...)、import.meta.dirname 或 process.cwd() 动态拼接。

### Hydration 问题防范

1. 严禁在 JSX 渲染逻辑中直接使用 typeof window、Date.now()、Math.random() 等动态数据。**必须使用 'use client' 并配合 useEffect + useState 确保动态内容仅在客户端挂载后渲染**；同时严禁非法 HTML 嵌套（如 <p> 嵌套 <div>）。
2. **禁止使用 head 标签**，优先使用 metadata，详见文档：https://nextjs.org/docs/app/api-reference/functions/generate-metadata
   1. 三方 CSS、字体等资源可在 `globals.css` 中顶部通过 `@import` 引入或使用 next/font
   2. preload, preconnect, dns-prefetch 通过 ReactDOM 的 preload、preconnect、dns-prefetch 方法引入
   3. json-ld 可阅读 https://nextjs.org/docs/app/guides/json-ld

## UI 设计与组件规范 (UI & Styling Standards)

- 模板默认预装核心组件库 `shadcn/ui`，位于`src/components/ui/`目录下
- Next.js 项目**必须默认**采用 shadcn/ui 组件、风格和规范，**除非用户指定用其他的组件和规范。**
