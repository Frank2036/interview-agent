# 员工访谈调研系统 — 代码审查报告

## 一、架构总览

```
src/
├── app/                    # Next.js App Router
│   ├── page.tsx            # 主页（访谈界面）~700行，职责过重
│   ├── layout.tsx          # 根布局，已精简
│   ├── globals.css         # 全局样式 ~609行
│   ├── records/            # 记录管理页面
│   ├── manage/             # 问题管理页面
│   └── api/                # 6个API路由
├── components/ui/          # shadcn/ui 组件（60+文件，大量未使用）
├── lib/
│   ├── api.ts              # API客户端
│   ├── types.ts            # 类型定义
│   └── utils.ts            # 工具函数
└── storage/database/
    ├── supabase-client.ts  # Supabase连接（每次请求新建client）
    └── shared/
        ├── schema.ts       # Drizzle ORM schema（未实际使用）
        └── relations.ts    # 空文件
```

---

## 二、逐文件分析与优化建议

### 🔴 高优先级（影响功能/性能/可维护性）

#### 1. `src/app/page.tsx` — 主页面（核心问题最多）

**问题**：
- **单文件 ~700行**：包含39道硬编码问题数据、完整访谈逻辑、录音逻辑、UI渲染，职责严重过重
- **问题数据硬编码**：39道题以 `defaultQuestions` 常量写死在前端代码中，与数据库 `interview_questions` 表完全脱节。管理页面编辑问题后，首页不会生效
- **answers 状态类型不匹配**：`Record<number, { knowledgeExperience: string; rating: number | null }>` 与 `types.ts` 中定义的 `QuestionAnswer` 接口不一致，导致 API 交互时数据格式可能出错
- **录音逻辑与 UI 耦合**：`startRecording`/`stopRecording` 直接操作 `MediaRecorder`，缺少清理逻辑（组件卸载时 `timerRef` 可能泄漏）
- **saveCurrentAnswer 是 async 但调用处未 await**：`handlePrevious`/`handleNext`/点击目录树时调用 `saveCurrentAnswer()` 但没有 `await`，保存可能丢失
- **generate API 调用未使用流式**：`/api/generate` 返回的是最终结果，但 LLM 调用实际使用了 stream——前端没用 SSE 接收，用户等待时无反馈
- **完成弹窗点击"关闭"后状态不完整**：`handleCloseModal` 只关闭弹窗，不保存数据也不重置，用户再次操作会处于不一致状态

**建议**：
- 拆分为：`InterviewProvider`（状态+逻辑）、`QuestionNav`（左侧导航）、`QuestionDetail`（右侧问题）、`RecordingControl`（录音控制）
- 问题数据从 API 获取，去掉硬编码
- `answers` 类型对齐 `QuestionAnswer`
- `saveCurrentAnswer` 加 await 或改为同步批量保存
- 录音逻辑抽取为 `useRecording` hook，处理 cleanup
- 生成纪要改为 SSE 流式输出，前端展示生成进度

---

#### 2. `src/storage/database/supabase-client.ts` — Supabase 连接

**问题**：
- **每次调用 `getSupabaseClient()` 都 `createClient`**：没有单例缓存，每次 API 请求都创建新的 Supabase 客户端，浪费连接资源
- **使用 `execSync` 执行 Python 代码获取环境变量**：同步阻塞，超时10秒，在生产环境每次冷启动都执行，严重影响首次请求延迟
- **`loadEnv` 的 `envLoaded` 标记非线程安全**：Node.js 单线程暂无问题，但逻辑脆弱

**建议**：
- 实现 Supabase 客户端单例模式（模块级变量缓存）
- 环境变量改为 Next.js 推荐的方式：`next.config.ts` 中暴露或使用服务端 `process.env` 直接读取

---

#### 3. `src/app/api/generate/route.ts` — 纪要生成

**问题**：
- **`QUESTIONS_CONTEXT` 硬编码 80 行**：问题清单写死在 API 代码中，与前端/数据库不同步
- **score_table_md 不需要 LLM**：打分表是纯数据拼接（已有完整评分数据），不需要调 LLM 生成。当前代码先用 JS 拼好 `scoreSection`，然后又把它塞进 LLM prompt，浪费 token
- **LLM 失败时降级纪要质量差**：fallback 纪要只有"访谈内容"和"能力评估"两个空标题，没有实质内容
- **非流式返回**：LLM 调用用了 stream，但 API 等全部生成完才返回，前端等待时间长且无进度反馈

**建议**：
- 问题清单从数据库查询，去掉硬编码
- 打分表直接用 JS 生成保存，不经过 LLM
- 改为 SSE 流式返回：先返回打分表，再流式返回纪要
- LLM 失败时，用 answersSummary 作为降级纪要（已有数据）

---

#### 4. `src/app/api/questions/route.ts` — 批量导入

**问题**：
- **导入时先 DELETE ALL**：`delete().neq('id', '00000000-0000-0000-0000-000000000000')` 这种方式清空全表非常危险，如果后续 insert 失败，所有问题数据丢失且不可恢复
- **不校验数据完整性**：导入时不检查 category/category_order/question_order/title 是否为空
- **没有事务保护**：delete + insert 不在同一事务中

**建议**：
- 改用 UPSERT（按 question_order + category 唯一约束）替代 DELETE ALL + INSERT
- 或至少在事务中执行，失败时回滚
- 增加数据校验

---

### 🟡 中优先级（影响代码质量/一致性）

#### 5. `src/storage/database/shared/schema.ts` — Drizzle Schema

**问题**：
- **与数据库表结构不同步**：schema 缺少 `join_date`、`section`、`has_rating`、`has_priority`、`priority`、`question` 等字段
- **实际代码未使用此 schema**：所有 API 直接用 Supabase JS 客户端操作，drizzle-orm 形同虚设
- **`relations.ts` 是空文件**

**建议**：
- 要么补全 schema 并实际使用 drizzle-orm 做查询（替换手写 SQL）
- 要么删掉 drizzle 相关依赖和文件，减少包体积

---

#### 6. `src/lib/types.ts` — 类型定义

**问题**：
- **`QuestionAnswer` 兼容字段过多**：同时有 `knowledgeExperience`/`answerText`/`description`、`rating`/`score`，增加理解成本
- **`InterviewRecord` 缺少 `join_date`**：但数据库有此字段
- **`CreateQuestionRequest`/`UpdateQuestionRequest` 未在当前文件定义**：被 api.ts 引用但找不到定义

**建议**：
- 统一使用 `knowledgeExperience` + `rating`，移除兼容字段
- 补全缺失的类型定义
- 与数据库字段保持一一对应

---

#### 7. `src/app/globals.css` — 全局样式

**问题**：
- **609行全局 CSS + 各页面 `style jsx`**：样式分散在全局和组件内联中，难以维护
- **`#ratingDesc` ID 选择器**：但 page.tsx 中实际用的是 class `rating-desc`，ID 选择器无效
- **`.priority-tag` 等未使用**：目录树已移除优先级标签，但 CSS 仍保留
- **`.tab-content` 用 `display:none/flex` 切换**：但 page.tsx 中用条件渲染，此样式多余

**建议**：
- 清理未使用的 CSS（priority-tag、tab-content、#ratingDesc 等）
- 考虑将页面特有样式从 globals.css 移到各页面的 `style jsx` 中

---

#### 8. `src/app/api/audios/[recordId]/route.ts` — 录音查询

**问题**：
- **不必要的 `getSupabaseClient()` 二次调用**：`const client2 = getSupabaseClient()` 创建了第二个客户端实例
- **`getPublicUrl` 不需要 async**：Supabase 的 `getPublicUrl` 是同步方法，不需要 `Promise.all`

**建议**：
- 使用同一个 client 实例
- 去掉不必要的 async/await

---

#### 9. `src/app/manage/page.tsx` — 问题管理

**问题**：
- **编辑问题时不包含 `question` 字段**：编辑表单没有"问题内容"输入框，但数据库有此字段
- **分类选择只能是已有分类**：无法创建新分类
- **更新问题 API 未传 `has_rating`/`has_priority`/`priority`**：`handleSaveQuestion` 中传了这些字段，但 `/api/questions/[id]` PUT 路由未处理它们

**建议**：
- 编辑表单增加"问题内容"字段
- 分类下拉改为可输入的 combobox
- 更新 API 补全字段映射

---

### 🟢 低优先级（锦上添花）

#### 10. `src/app/records/page.tsx` — 记录管理

**问题**：
- 预览弹窗直接渲染 `<pre>` 标签，Markdown 内容没有渲染为 HTML
- 缺少分页，记录多时性能下降

**建议**：
- 引入 Markdown 渲染组件
- 后端加分页参数

---

#### 11. `src/lib/api.ts` — API 客户端

**问题**：
- `request` 函数不区分 HTTP 状态码，200 以外的错误信息可能丢失
- `exportQuestions` 直接操作 DOM（`createElement('a')`），不应放在 API 模块

**建议**：
- 非 200 状态码时返回具体错误
- 下载/导出逻辑移到组件中

---

#### 12. `components/ui/` — shadcn/ui 组件

**问题**：
- 60+ shadcn/ui 组件文件，实际项目只用了极少数
- 增加了打包体积和安装时间

**建议**：
- 清理未使用的组件（可从 import 追踪判断）
- 当前暂不影响运行，后续可清理

---

#### 13. `src/server.ts` — 自定义服务器

**问题**：
- 使用了 `DEPLOY_RUN_PORT` 之外的 `PORT` 环境变量
- Next.js 16 App Router 一般不需要自定义 server

**建议**：
- 确认端口配置是否正确（应为 5000）
- 如非必要，可移除自定义 server，使用 Next.js 内置

---

## 三、架构优化总览

| 优先级 | 问题 | 影响 | 建议 |
|--------|------|------|------|
| 🔴 | 主页单文件700行，职责过重 | 可维护性差 | 拆分为4+组件 |
| 🔴 | 39题硬编码，与数据库脱节 | 管理页面编辑无效 | 从API获取问题 |
| 🔴 | Supabase每次请求新建client | 性能浪费 | 单例模式 |
| 🔴 | 批量导入先删全表 | 数据安全风险 | 改用UPSERT |
| 🔴 | 生成纪要非流式 | 用户体验差 | SSE流式输出 |
| 🔴 | saveCurrentAnswer未await | 数据可能丢失 | 加await |
| 🟡 | Schema与数据库不同步 | ORM形同虚设 | 补全或移除drizzle |
| 🟡 | 类型定义不统一 | 开发容易出错 | 统一字段命名 |
| 🟡 | CSS冗余+ID选择器失效 | 维护成本 | 清理无效样式 |
| 🟡 | 管理页面编辑字段不完整 | 编辑功能不完整 | 补全字段 |
| 🟢 | 未使用shadcn组件多 | 包体积 | 按需清理 |
| 🟢 | Markdown预览未渲染 | 体验不佳 | 引入MD渲染 |

---

## 四、推荐优化顺序

1. **第一阶段（核心修复）**：问题数据从API获取、saveCurrentAnswer加await、Supabase单例
2. **第二阶段（安全与质量）**：批量导入改UPSERT、类型定义统一、generate API流式化
3. **第三阶段（重构）**：page.tsx拆分组件、CSS清理、drizzle决策（补全或移除）
4. **第四阶段（体验）**：Markdown渲染、录音hook抽取、shadcn组件清理
