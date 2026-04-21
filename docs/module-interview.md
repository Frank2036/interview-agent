# 调研管理层

> 修改此层文件仅影响调研管理功能，不影响技术图谱和能力分析。

## 文件清单

| 文件 | 职责 | 行数 |
|------|------|------|
| `src/app/interview/page.tsx` | 访谈调研页：新建访谈、逐题访谈、录音、评分 | ~800 |
| `src/app/interview/records/page.tsx` | 访谈记录页：记录列表、播放/下载录音、预览/编辑纪要和打分表 | ~600 |
| `src/app/interview/manage/page.tsx` | 问题管理页：分类管理、问题CRUD、排序 | ~500 |
| `src/app/interview/api.ts` | 访谈模块API：interviewApi、questionApi、audioApi、exportQuestionsJson | ~150 |
| `src/app/interview/interview.css` | 访谈模块样式：布局、面板、按钮、表单、评分、弹窗、录音、记录表格 | ~800 |
| `src/app/survey/layout.tsx` | 调研管理子导航布局（调研访谈/访谈记录/问题管理） | ~60 |
| `src/app/survey/page.tsx` | 重定向到 /survey/interview | ~5 |
| `src/app/survey/interview/page.tsx` | re-export自/interview/page | ~1 |
| `src/app/survey/records/page.tsx` | re-export自/interview/records/page | ~1 |
| `src/app/survey/manage/page.tsx` | re-export自/interview/manage/page | ~1 |
| `src/components/interview/` | 访谈子组件：QuestionNav、BasicInfoForm、QuestionDetail、CompleteModal | ~400 |

## 依赖的外部模块

- `lib/api.ts` → `request()` (通过 `interview/api.ts` 间接使用)
- `lib/api.ts` → `downloadFile()` (records页面直接使用)
- `lib/api.ts` → `formatDate()`、`formatDateTime()` (records页面使用)
- `hooks/use-auth.tsx` → `useAuth()` 等待认证后加载数据
- `hooks/use-recording.ts` → `useRecording()` 录音功能
- `lib/types.ts` → 类型定义
- `lib/markdown.ts` → `renderMarkdownToHtml()` 纪要/打分表预览

## 影响范围

- 修改此层文件 **不影响** 技术图谱层（首页/能力分析/仪表盘API）
- 修改 `interview/api.ts` 时，需检查 interview/records/manage 三个页面都正常
- 修改 `interview.css` 时，需检查三个访谈页面的样式
- **survey/ 目录不含业务逻辑**，仅做 re-export，一般无需修改

## 页面功能细节

### 访谈调研页 (/interview, /survey/interview)
- 新建访谈：填写员工基础信息（访谈日期、员工姓名、部门、职位、入职时间、访谈人）
- 开始调研：点击后自动启动录音，录制整个访谈过程
- 逐题访谈：问题导航、回答记录、能力评分(1-5)、录音功能
- 结束调研：停止录音，弹出生成纪要对话框
- LLM生成：录音ASR转写 → 生成访谈纪要 → 从纪要生成打分表
- 登录状态：等待 `authenticated=true` 后加载问题列表

### 访谈记录页 (/interview/records, /survey/records)
- 简洁表格布局，员工信息一行展示
- 筛选：按员工姓名/部门/日期
- 操作：播放/下载录音、查看/编辑/下载纪要和打分表、删除
- 预览/编辑弹窗支持Markdown渲染和在线编辑
- 登录状态：等待 `authenticated=true` 后加载记录列表

### 问题管理页 (/interview/manage, /survey/manage)
- 查看和编辑问题列表（按分类组织）
- 一级分类：支持重命名、删除、上下移动排序
- 二级问题：支持添加、删除、上下移动排序
- 每个分类下方直接提供"添加问题"入口
- 点击问题进入右侧编辑面板
- 登录状态：等待 `authenticated=true` 后加载问题列表

## API端点

### 访谈记录

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/interviews` | GET | 获取访谈记录列表（支持筛选） |
| `/api/interviews` | POST | 创建访谈记录 |
| `/api/interviews/[id]` | GET | 获取单个访谈记录 |
| `/api/interviews/[id]` | PUT | 更新访谈记录 |
| `/api/interviews/[id]` | DELETE | 删除访谈记录 |

### 问题管理

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/questions` | GET | 获取所有问题 |
| `/api/questions` | POST | 创建问题 |
| `/api/questions` | PUT | 批量导入问题（先删后插） |
| `/api/questions/[id]` | GET | 获取单个问题 |
| `/api/questions/[id]` | PUT | 更新问题 |
| `/api/questions/[id]` | DELETE | 删除问题 |
| `/api/questions/batch` | POST | 批量更新问题排序/分类 |
| `/api/questions/category` | DELETE | 删除整个分类及下所有问题（query: name=xxx） |
| `/api/questions/category` | PUT | 重命名分类（body: {oldName, newName}） |

### 录音管理

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/audios` | POST | 上传录音文件 |
| `/api/audios/[recordId]` | GET | 获取某访谈的所有录音 |

### 生成

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/generate` | POST | 生成访谈纪要和能力打分表（SSE流式输出） |

## 生成API流程

1. 接收录音文件 + 用户输入的回答和评分
2. 优先级：用户手动输入 > ASR录音转写
3. ASR转写：WebM→MP3（ffmpeg）→ 语音转文字
4. LLM生成访谈纪要（SSE: `summary_chunk` 事件）
5. LLM从纪要生成打分表，包含评分依据列（SSE: `score_chunk` 事件）
6. SSE事件类型：`status`(进度) → `summary_chunk`(纪要流式) → `score_chunk`(打分表流式) → `complete`(完成)

## 界面风格

- 访谈页面：紫色渐变背景（#667eea → #764ba2）
- 子导航栏：`rgba(30,41,59,0.8)` 背景，active状态紫色下划线
- 问题卡片：粉橙渐变背景
- 概念卡片：青粉渐变背景
- 示例卡片：紫黄渐变背景
- 评分选项：圆形按钮，选中高亮效果

## 文件命名规范

- 访谈纪要：`{员工姓名}_{访谈日期}_访谈纪要.md`
- 能力打分表：`{员工姓名}_{访谈日期}_能力打分表.md`
- 录音文件：`{员工姓名}_{访谈日期}_{问题ID}.webm`
- 完整录音：`{员工姓名}_{访谈日期}_完整录音.webm`
