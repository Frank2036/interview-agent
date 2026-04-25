# 知识库层

> 关键词：知识库、Wiki、能力说明、文档、外部链接、文件上传、mammoth、pdf-parse、知识速览
>
> 修改此层不影响调研管理；修改API会影响首页知识速览和能力详情面板。

## 文件清单

| 文件 | 职责 | 行数 |
|------|------|------|
| `src/app/knowledge/page.tsx` | 知识库页面：能力导航、分类浏览、搜索、Wiki编辑、链接管理、文件上传 | ~600 |
| `src/app/api/capability-descriptions/route.ts` | 能力说明 CRUD（upsert by question_id） | ~70 |
| `src/app/api/knowledge-docs/route.ts` | 知识文档列表（支持keyword/doc_type/capability_id/knowledge_category筛选）+ 创建 | ~90 |
| `src/app/api/knowledge-docs/[id]/route.ts` | 知识文档详情（含签名URL）+ 更新 + 删除（同步删Storage文件） | ~90 |
| `src/app/api/knowledge-upload/route.ts` | 文件上传 + 内容提取 + 创建文档记录 | ~200 |
| `src/app/api/knowledge-stats/route.ts` | 知识库统计（缓存5分钟） | ~90 |
| `src/lib/storage.ts` | Supabase Storage 封装：uploadFile/getSignedUrl/deleteFile/listFiles | ~150 |
| `src/lib/markdown.ts` | 安全 Markdown→HTML 渲染器（先转义再转换，表格仅允许strong/em） | ~110 |
| `src/lib/security.ts` | 密级体系：public/internal/confidential 三级 + canAccess/filterBySecurityLevel | ~50 |

## 页面结构 (knowledge/page.tsx)

### 视图模式

```
ViewMode = 'browse' | 'capability' | 'doc-view' | 'doc-edit' | 'doc-create'
         | 'link-create' | 'file-upload' | 'description-edit'
```

| 模式 | 说明 |
|------|------|
| browse | 默认：2x2知识分类网格 + 左侧能力导航 |
| capability | 选中能力项：说明卡片 + 关联文档列表 + 操作按钮 |
| doc-view | 查看文档内容（Markdown渲染/外部链接跳转/文件下载） |
| doc-edit | 编辑Wiki文档 |
| doc-create | 新建Wiki文档 |
| link-create | 新建外部链接 |
| file-upload | 文件上传 |
| description-edit | 编辑能力说明 |

### 左侧导航

- 从 `/api/dashboard` 获取 categories 数据
- 按大类（majorCategory）→ 子类（category.name）→ 能力项（items）三级树形展示
- 能力项前缀标记：📖 有说明 / ○ 无说明
- 能力项后缀标记：(N) 关联文档数

### 右侧内容区

**浏览模式**：
- 2x2网格展示4个知识分类（工作方法/相关案例/政策标准/其他资料）
- 每格显示分类图标+名称+文档数+最近文档列表（最多20条）
- 支持点击"更多"进入分类筛选视图

**能力详情模式**：
- 面包屑导航：知识库 › 大类 › 能力项
- 能力说明卡片：描述 + 关键技术 + 等级定义(1-5) + 典型案例
- 关联文档列表：DocCard 组件展示

## API 详情

### 能力说明 (capability-descriptions)

**GET** `/api/capability-descriptions`
- 可选参数：`question_id`（按能力项筛选）
- 返回：关联 `interview_questions(id, title, category, question_order)`

**POST** `/api/capability-descriptions`
- upsert 语义：`ON CONFLICT (question_id) DO UPDATE`
- 字段：question_id, description, level_definitions, typical_cases, key_technologies, security_level
- 保存后清除 `CACHE_KEYS.KNOWLEDGE_STATS`

### 知识文档 (knowledge-docs)

**GET** `/api/knowledge-docs`
- 筛选参数：keyword(标题/内容模糊搜索), doc_type, capability_id(contains数组), knowledge_category
- keyword 长度限制 200

**POST** `/api/knowledge-docs`
- 校验：title 必填
- doc_type 校验：wiki/extracted/link/file，默认 wiki
- knowledge_category 校验：methodology/case/standard/reference，默认 reference
- 保存后清除 `CACHE_KEYS.KNOWLEDGE_STATS`

**GET** `/api/knowledge-docs/[id]`
- 含文件时自动生成签名下载URL

**PUT** `/api/knowledge-docs/[id]`
- 部分更新，仅传入字段会被更新
- knowledge_category 同样做校验
- 保存后清除 `CACHE_KEYS.KNOWLEDGE_STATS`

**DELETE** `/api/knowledge-docs/[id]`
- 先查文档获取 file_storage_path
- 删数据库记录 → 删Storage文件（静默失败）
- 保存后清除 `CACHE_KEYS.KNOWLEDGE_STATS`

### 文件上传 (knowledge-upload)

**POST** `/api/knowledge-upload`
- maxDuration = 60 秒
- 文件类型校验：优先MIME → 回退扩展名
- 支持格式：.docx / .pdf / .md / .txt（.doc 不支持，提示转存 .docx）
- 大小限制：50MB
- 上传到 Storage bucket `knowledge-files`，路径 `knowledge/{fileType}/`
- 内容提取：
  - .md/.txt → 直接读取文本
  - .docx → mammoth 转 HTML → htmlToMarkdown 简化转换
  - .pdf → pdf-parse 提取纯文本
- 提取成功 doc_type='extracted'，失败 doc_type='file'（内容留空，不阻塞上传）
- MIME修正：浏览器可能传 application/octet-stream，用扩展名推断并覆盖

### 知识统计 (knowledge-stats)

**GET** `/api/knowledge-stats`
- 缓存5分钟（CACHE_KEYS.KNOWLEDGE_STATS）
- 返回：totalDocs, totalCapabilities(43), coveredCapabilities, describedCapabilities, categoryCounts, capabilityDocCounts, categoryRecentDocs(每类最多20条)

## 辅助模块

### storage.ts — Supabase Storage 封装

| 函数 | 说明 |
|------|------|
| `uploadFile(file, options)` | 上传文件，生成唯一文件名 `{timestamp}_{random}.{ext}`，返回签名URL(1h) |
| `getSignedUrl(bucket, path, expiresIn)` | 获取签名下载URL |
| `deleteFile(bucket, path)` | 删除文件 |
| `listFiles(bucket, folder)` | 列出文件夹内容 |

### markdown.ts — 安全Markdown渲染

- 先 `escapeHtml()` 转义所有HTML，再应用Markdown转换
- 支持标题、水平线、粗体/斜体、引用、列表、表格
- 表格单元格内仅允许 `<strong>`/`<em>`，禁止其他HTML注入
- 浅色主题样式（供纪要预览使用）

### security.ts — 密级体系

| 等级 | 标签 | 颜色 | 可见范围 |
|------|------|------|----------|
| public | 公开 | 绿 #22c55e | 所有人 |
| internal | 内部 | 黄 #eab308 | 登录用户 |
| confidential | 保密 | 红 #ef4444 | 管理层 |

## 文档类型

| doc_type | 说明 | 来源 |
|----------|------|------|
| wiki | 自建Markdown | 在线编辑器 |
| extracted | 文件提取 | 上传文件后自动提取内容 |
| link | 外部链接 | 手动录入URL + 平台标识 |
| file | 纯文件 | 上传但提取失败，仅保留原文件 |

## 知识分类

| knowledge_category | 标签 | 图标 | 颜色 |
|---------------------|------|------|------|
| methodology | 工作方法 | 🛠 | #22d3ee |
| case | 相关案例 | 📋 | #f59e0b |
| standard | 政策标准 | 📜 | #a78bfa |
| reference | 其他资料 | 📁 | #94a3b8 |

## 缓存策略

- `CACHE_KEYS.KNOWLEDGE_STATS`：5分钟内存缓存
- 以下操作会清除缓存：创建/更新/删除能力说明、创建/更新/删除知识文档、上传文件
