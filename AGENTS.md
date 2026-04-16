# 员工访谈调研系统

## 项目概述

员工访谈调研辅助系统，帮助企业高效开展员工能力评估访谈工作。系统基于第一版设计，包含完整的39道问题，每道问题都配有详细的概念说明和回答示例。

## 功能特点

### 主页面 (/)
- 新建访谈：填写员工基础信息（访谈日期、员工姓名、部门、职位、入职时间、访谈人）
- 开始调研：点击后自动启动录音，录制整个访谈过程
- 结束调研：停止录音，弹出生成纪要对话框
- 逐题访谈：包含问题导航、回答记录、能力评分、录音功能
- LLM生成：基于录音和记录自动生成专业访谈纪要、能力打分表
- 问题列表：可折叠的分类树形导航，显示优先级标签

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

## 界面风格

- **主题色**：紫色渐变背景（#667eea → #764ba2）
- **布局**：左侧280px问卷导航面板 + 右侧问题详情/访谈记录面板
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
| has_priority | boolean | 是否有优先级 |
| priority | varchar(10) | 优先级（高/中/低） |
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

## 访谈问题分类（39道）

1. **工作背景与职责** (2道)
   - 当前主要职责
   - 参与过的重点项目（近2年）

2. **规划设计咨询能力** (7道)
   - 战略规划咨询、AI导入咨询、数据治理咨询
   - 基础架构咨询、项目全过程咨询、项目监理、评估认证

3. **技术能力-基础设施类** (3道)
   - 计算与存储设施（高优先级）
   - 网络与连接设施（中优先级）
   - 安全与治理（低优先级）

4. **技术能力-数据管理类** (7道)
   - 数据治理（高优先级）、数据资产化（中优先级）
   - 数据架构、数据开发、数据质量管理、数据分析、数据安全

5. **技术能力-应用系统类** (7道)
   - 应用系统开发（高优先级）、业务系统建设（高优先级）、数据中台（中优先级）
   - 微服务架构、GIS应用、CIM应用、移动应用

6. **技术能力-人工智能类** (3道)
   - AI技术基础（高优先级）、AI行业应用（中优先级）
   - AI项目管理

7. **技术能力-应用交付类** (6道)
   - 需求分析（高优先级）、方案设计（高优先级）、实施交付（中优先级）
   - 系统测试、运维支持、持续交付

8. **发展意愿与培训需求** (3道)
   - 希望强化的能力、希望拓展的新能力、培训意愿

9. **其他建议** (1道)
   - 其他建议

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
- `POST /api/generate` - 生成访谈纪要（调用LLM，基于录音和记录分析）

## 技术栈

- **Framework**: Next.js 16 (App Router)
- **Core**: React 19
- **Language**: TypeScript 5
- **UI**: Tailwind CSS 4 + 原生CSS（第一版风格）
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
- 录音文件：`{员工姓名}_{访谈日期}_{问题ID}.webm`
- 完整录音：`{员工姓名}_{访谈日期}_完整录音.webm`

## 目录结构

```
├── public/                 # 静态资源
├── scripts/                # 构建与启动脚本
├── src/
│   ├── app/                # 页面路由与布局
│   │   ├── page.tsx       # 主页（访谈界面）
│   │   ├── records/        # 记录管理页面
│   │   ├── manage/         # 问题管理页面
│   │   └── api/            # API路由
│   ├── components/ui/      # Shadcn UI 组件库
│   ├── hooks/              # 自定义 Hooks
│   ├── lib/                # 工具库
│   │   ├── utils.ts       # 通用工具函数 (cn)
│   │   ├── api.ts         # API客户端
│   │   └── types.ts       # TypeScript类型定义
│   └── storage/            # 存储相关
├── next.config.ts          # Next.js 配置
├── package.json            # 项目依赖管理
└── tsconfig.json           # TypeScript 配置
```

## 包管理规范

**仅允许使用 pnpm** 作为包管理器，**严禁使用 npm 或 yarn**。
