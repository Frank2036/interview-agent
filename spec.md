# 天智院技术管理门户 - 产品规格说明书

**版本**: 1.5.0 | **更新日期**: 2025-04-24

---

## 1. 产品定位

天智院技术管理门户——基于公司技术能力图谱（43项能力评估体系），提供**技术能力全景可视化**、**员工能力评估与缺口分析**、**知识库管理**、**调研访谈**四大核心功能。

从 v1.2 起定位从调研工具升级为技术管理门户，突出技术服务能力，支持多维度评分查询和知识沉淀。

## 2. 用户角色

| 角色 | 权限 |
|------|------|
| 管理员 | 全部功能 + 知识库初始化 + 问题管理 |
| 访谈员 | 调研访谈 + 访谈记录查看 + 能力分析查看 |
| 普通用户 | 技术图谱查看 + 能力分析查看 + 知识库浏览 |

## 3. 功能模块

### 3.1 技术图谱（首页驾驶舱）

**路由**: `/`

三列布局驾驶舱：

| 区域 | 内容 | 宽度 |
|------|------|------|
| 左列 | 规划设计咨询小旭日图 + 运营运维服务小旭日图 | `1fr` |
| 中列 | 技术服务大旭日图（正方形 aspect-ratio 1/1，radius 150%） | `auto` |
| 右列 | 知识速览面板 + 最新动态面板 | `1fr` |

旭日图特性：
- 首页技术服务大图支持 emphasis 高亮（focus: ancestor）
- 能力分析页旭日图禁用 emphasis（避免点击变形）
- 每个旭日图上方浮层显示：类别名 + 能力项数 + 能力均分
- 颜色映射：4/5级绿色系，1-3级橙红色系

### 3.2 能力分析

**路由**: `/capability-analysis`

三 Tab 结构：
- **员工能力分析**（主 Tab）：单大类旭日图 + 双维度评分
- **供应商清单**（隐藏，数据为空）
- **专家资源**（隐藏，数据为空）

双维度评分：
- **按能力**：表格展示各能力项，内联人员评分，可展开详情
- **按人员**：左右分栏，左侧选人，右侧查看各能力评分

评分展示规则：
- 大类汇总标签为"能力均分"（各能力项最高分的平均值）
- 单个能力项标签为"最高分"（该能力项所有员工中的最高评分）
- 颜色：5级=深绿，4级=浅绿，3级=黄色，2级=橙色，1级=红色，未评分=灰色

### 3.3 知识库

**路由**: `/knowledge`

四大内容类型：

| 类型 | 说明 | 来源 |
|------|------|------|
| 能力说明 | 43项能力的描述文本 | 手动编辑/预填充 |
| Wiki文档 | 自建Markdown文档 | 在线编辑器 |
| 外部链接 | 指向外部知识源 | 手动录入URL |
| 文件上传 | Word/PDF/Markdown文件 | 本地上传，自动提取内容 |

知识分类（knowledge_category）：
- 工作方法 / 相关案例 / 政策标准 / 其他资料

文件上传限制：
- 格式：.docx / .pdf / .md
- 大小：50MB 上限
- 提取：mammoth.js (Word→HTML→Markdown) + pdf-parse (PDF→文本)
- 存储：Supabase Storage bucket `knowledge-files`

### 3.4 调研管理

**路由**: `/survey` → 重定向到 `/survey/interview`

| 子路由 | 功能 |
|--------|------|
| `/survey/interview` | 调研访谈（录音+评分+纪要生成） |
| `/survey/records` | 访谈记录（纪要/打分表CRUD + 补充信息 + 更新打分表） |
| `/survey/manage` | 问题管理（43道问题的增删改） |

访谈流程：
1. 输入员工姓名 + 日期 + 部门
2. 逐题回答：文本描述 + 能力评分(1-5) + 录音（可选）
3. 结束调研 → 上传录音 → SSE流式生成纪要 + 打分表
4. 评分自动回写到 answers

录音技术参数：
- 编码：Opus (audio/webm;codecs=opus)
- 码率：16kbps（语音识别专用，15分钟≈1.8MB）
- 采样：16kHz 单声道
- 分片：10秒/次
- 上传超时：5分钟

## 4. 能力评估体系

### 4.1 体系结构

| 大类 | 子类数 | 能力项数 |
|------|--------|---------|
| 规划设计咨询 | 2 | 7 |
| 技术服务 | 5 | 33 |
| 运营运维服务 | 2 | 3 |
| **合计** | **9** | **43** |

### 4.2 评分标准

| 等级 | 描述 | 颜色 |
|------|------|------|
| 5 | 行业领先 | 深绿 #059669 |
| 4 | 体系完善 | 浅绿 #10b981 |
| 3 | 基本具备 | 黄色 #eab308 |
| 2 | 初步建设 | 橙色 #f97316 |
| 1 | 未起步 | 红色 #ef4444 |

评分聚合规则：
- 公司能力 = 各能力项得分最高员工的得分
- 大类均分 = 该大类下所有能力项公司得分的平均值
- 未收集信息 = 不打分（不计入统计）

## 5. 数据模型

### 5.1 核心表

| 表名 | 用途 | 关键字段 |
|------|------|---------|
| interview_records | 访谈记录 | id, employee_name, summary_md, score_table_md, additional_info |
| questions | 评估问题 | id, category, subcategory, title, question_text |
| answers | 评分回答 | id, record_id, question_id, rating, response_text |
| interview_audios | 录音文件 | id, record_id, question_id, storage_path, duration |
| capability_descriptions | 能力说明 | question_id (unique), description |
| knowledge_docs | 知识文档 | id, question_id, knowledge_category, doc_type, title, content |

### 5.2 存储

| Bucket | 用途 | 公开性 |
|--------|------|--------|
| knowledge-files | 知识库文件 | 私有 |
| interview-audios | 录音文件 | 私有 |

## 6. API 端点

| 端点 | 方法 | 功能 |
|------|------|------|
| `/api/dashboard` | GET | 首页仪表盘数据（缓存5分钟） |
| `/api/knowledge-stats` | GET | 知识库统计（缓存5分钟） |
| `/api/interviews` | GET/POST | 访谈记录列表/创建 |
| `/api/interviews/[id]` | GET/PUT/DELETE | 访谈记录详情/更新/删除 |
| `/api/generate` | POST | 生成纪要+打分表（SSE流式） |
| `/api/generate/update-score` | POST | 基于补充信息更新打分表（SSE流式） |
| `/api/audios` | POST | 录音上传 |
| `/api/questions/category` | GET | 问题分类列表 |
| `/api/vendors` | GET | 供应商列表 |
| `/api/experts` | GET | 专家列表 |
| `/api/capability-descriptions` | GET/PUT | 能力说明CRUD |
| `/api/knowledge-docs` | GET/POST | 知识文档CRUD |
| `/api/knowledge-docs/[id]` | GET/PUT/DELETE | 知识文档详情CRUD |
| `/api/knowledge-upload` | POST | 知识库文件上传 |
| `/api/admin/seed-capabilities` | POST | 初始化知识库（管理员） |

## 7. 非功能性要求

### 7.1 性能

- 首页加载：dashboard API 缓存5分钟，缓存命中 < 30ms
- 旭日图渲染：ECharts 按需渲染，无数据时不渲染
- 录音上传：5分钟超时，16kbps Opus 编码（15分钟≈1.8MB）

### 7.2 安全

- 所有 API 需认证（密码存储 localStorage）
- 401 响应自动清除 token 并触发重新登录
- 文件上传限制格式和大小
- Supabase Storage 使用私有 bucket + 签名URL

### 7.3 UI 规范

- 深色主题（#0f172a 背景）
- 字体栈：-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei'
- 抗锯齿：antialiased + grayscale
- 导航栏：核心功能 + 常用工具统一 14px 字号
- 旭日图：首页大图 11/10px + emphasis，能力分析 8/7px + disabled emphasis

## 8. 技术栈

| 层 | 技术 |
|-----|------|
| 框架 | Next.js 16 (App Router) |
| UI | React 19 + 内联 style + Tailwind CSS 4 |
| 图表 | ECharts (echarts-for-react) |
| 语言 | TypeScript 5 |
| 数据库 | Supabase (PostgreSQL + Storage) |
| AI | coze-coding-dev-sdk (LLM + ASR) |
| 文档解析 | mammoth (Word) + pdf-parse (PDF) |
| 缓存 | 服务端内存缓存 (src/lib/cache.ts) |
