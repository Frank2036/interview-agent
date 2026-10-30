# 数据库表结构与命名差异

> 关键词：数据库、Supabase、PostgreSQL、category、命名差异、开发环境、生产环境

## 表结构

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
| answers | jsonb | 回答数据，结构: `{[questionId]: {knowledgeExperience?: string, rating?: number}}` |
| summary_md | text | 生成的访谈纪要(Markdown) |
| score_table_md | text | 能力评估打分表(Markdown) |
| audio_zip_path | varchar(512) | 完整录音存储路径 |
| created_at | timestamp | 创建时间 |
| updated_at | timestamp | 更新时间 |

### vendors（供应商表）

| 字段 | 类型 | 说明 |
|-----|------|------|
| id | varchar(36) | 主键(UUID) |
| company_name | varchar(256) | 供应商工商全称（2026 梳理表口径） |
| qualification | varchar(128) | 资质等级（C级/甲级等，历史字段） |
| field | varchar(256) | 擅长领域（历史字段，保留） |
| direction | text | **v1.12.0 新增** 供应商方向（AI/数据/MES实施/研发/其他），2026 供应商能力梳理表口径 |
| core_products | text | **v1.12.0 新增** 核心产品（公开产品线表述） |
| core_advantages | text | **v1.12.0 新增** 核心优势（市场地位与交付能力概述） |
| rating_basis | text | **v1.12.0 新增** 评分依据（市场地位定档 5/4/3 的公开资料依据） |
| ratings | jsonb | 能力项评分映射，结构: `{[questionId]: number(1-5)}`，即"技术图谱补位" |
| tags | jsonb | 标签数组（与方向一致） |
| cases | text | 代表案例（历史字段，保留） |
| description | text | 备注；2026 梳理表外供应商标注"未纳入 2026 供应商能力梳理表（保留）" |
| contact_person | varchar(128) | 联系人 |
| contact_phone | varchar(64) | 联系电话 |
| contact_email | varchar(128) | 联系邮箱 |
| security_level | varchar(32) | 密级（public/internal/confidential），现有记录均为 internal |
| created_by | varchar(64) | 创建人 |
| created_at | timestamp | 创建时间 |
| updated_at | timestamp | 更新时间 |

> v1.12.0：依据《2026 供应商能力梳理表》录入 9 家供应商（金蝶/腾讯/钉钉千问办公/火山引擎/东方国信/天大智图/耘和/华天/泰达数智），评分按市场地位定档（5 技术领先全国高占有 / 4 主流方案 / 3 特定市场充分能力）。`ratings` 承载"技术图谱补位"映射，首页供应商层叠加取各能力项供应商最高分，不影响公司能力分（companyScore 仅取员工评分）。

### interview_questions（问题表）

| 字段 | 类型 | 说明 |
|-----|------|------|
| id | varchar(36) | 主键(UUID) |
| category | varchar(128) | 问题分类（命名见下方差异说明） |
| section | varchar(128) | 分类名称（兼容字段） |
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
| record_id | varchar(36) | 访谈记录ID（外键→interview_records.id） |
| question_id | varchar(36) | 问题ID（外键→interview_questions.id） |
| file_name | varchar(256) | 文件名 |
| storage_path | varchar(512) | Supabase Storage存储路径 |
| created_at | timestamp | 创建时间 |

## Category 字段命名差异（重要）

开发和生产环境的 `interview_questions.category` 字段命名不同：

| 环境 | 规划设计咨询 | 技术服务子类示例 | 额外分类 |
|------|-------------|-----------------|----------|
| 开发 | "规划设计咨询" | "基础设施"、"数据管理"、"人工智能"... | 无 |
| 生产 | "规划设计咨询" | "技术能力-基础设施"、"技术能力-数据管理"... | "工作背景与职责"、"其他" |

### 兼容处理

Dashboard API (`src/app/api/dashboard/route.ts`) 中的兼容逻辑：

1. **`getMajorCategory(category)`** - 判断问题属于哪个大类
   - `category === '规划设计咨询'` → 规划设计咨询
   - `category === '运营运维服务'` → 运营运维服务
   - `TECH_SERVICE_SUBS.includes(category)` 或 `category.startsWith('技术能力-')` → 技术服务
   - 其他 → 排除

2. **`getSubCategoryName(category)`** - 去除"技术能力-"前缀
   - `"技术能力-基础设施"` → `"基础设施"`
   - `"基础设施"` → `"基础设施"`（开发环境无变化）

3. **`EXCLUDED_CATEGORIES`** - 排除非评估分类
   - `["工作背景与职责", "其他"]`（仅生产环境存在）

### 开发环境数据

- 开发环境访谈记录较少（~1条），生产环境较多（~6条已完成）
- 这是环境差异，非代码bug，部署后生产环境会正确显示

## 访谈问题分类（39项）

### 一、规划设计咨询 (7项)
- 战略规划咨询、AI导入咨询、数据治理咨询
- 基础架构咨询、项目全过程咨询、项目监理、评估认证

### 二、技术服务 (29项)
1. **基础设施** (3项): 计算与存储设施、网络与连接设施、安全与治理
2. **数据管理** (4项): 采集技术、存储技术、数据治理、数据应用
3. **人工智能** (4项): AI模型算法、AI平台工具、AI数据和知识管理、AI应用场景
4. **应用系统** (9项): 政府与公共事业应用、研发管理、客户和销售管理、生产管理、企业经营与财务管理、协同办公、办公软件和专用系统、共性平台、其它
5. **行业方案** (5项): 政府和公共事业、制造企业、能源行业、金融行业、其他行业
6. **定制开发** (3项): 系统集成、软件开发、信创改造

### 三、运营运维服务 (3项)
- 运维服务、数据授权运营、持续交付

> **v1.7.0 结构变更**：原"信创方案"（4项：基础硬件/基础软件/应用软件/信息安全）合并到"定制开发"下的"信创改造"（1项），原"软件评测"已删除。43项→40项。

> **v1.8.0 结构变更**：删除"流通技术"（原数据管理子类），数据管理5项→4项。40项→39项。

## 数据库客户端

- 使用 `src/storage/database/supabase-client.ts` 中的 `getSupabaseClient()` 获取 Supabase 客户端
- 所有 API Route 通过此客户端访问数据库
