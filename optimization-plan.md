# 员工访谈调研系统 — 优化方案

> 基于代码审查报告，按优先级分四个阶段实施，每阶段独立可交付。

---

## 第一阶段：核心修复（5项）

> 目标：修复影响功能正确性和数据安全的关键问题，不改变现有架构。

### 1.1 问题数据从 API 获取，去掉硬编码

**现状**：`page.tsx` 中 `defaultQuestions` 硬编码 39 题，与管理页面 `/manage` 编辑后的数据库数据完全脱节。

**方案**：

```
修改文件：src/app/page.tsx
```

- 删除 `defaultQuestions` 常量（约40行）
- 组件挂载时调用 `questionApi.list()` 获取问题列表
- 如果 API 获取失败，使用内嵌的 fallback 数据（精简版，仅含 title/section/hasRating）
- 问题类型定义对齐 `InterviewQuestion`，不再用自定义的 `{ id: number, section, ... }`

**关键代码变更**：

```tsx
// page.tsx
const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
const [isLoadingQuestions, setIsLoadingQuestions] = useState(true);

useEffect(() => {
  questionApi.list().then(res => {
    if (res.success && res.data && res.data.length > 0) {
      setQuestions(res.data);
    } else {
      // fallback: 使用内嵌精简数据
      setQuestions(FALLBACK_QUESTIONS);
    }
    setIsLoadingQuestions(false);
  });
}, []);
```

- `groupedQuestions` 改用 `question.category`（数据库字段）而非 `section`
- `currentQuestionIndex` 改为 `currentQuestionId: string`，通过 ID 定位而非数组下标，更稳定

### 1.2 saveCurrentAnswer 加 await

**现状**：`handlePrevious`/`handleNext`/点击目录树时调用 `saveCurrentAnswer()` 但没有 `await`，如果 API 请求慢，答案可能丢失。

**方案**：

```tsx
// 所有调用 saveCurrentAnswer 的地方加 await
const handlePrevious = async () => {
  if (currentQuestionIndex > 0) {
    await saveCurrentAnswer();
    setCurrentQuestionIndex(prev => prev - 1);
  }
};

const handleNext = async () => {
  if (currentQuestionIndex < questions.length - 1) {
    await saveCurrentAnswer();
    setCurrentQuestionIndex(prev => prev + 1);
  }
};
```

- 目录树点击也加 `await`
- 考虑在 save 期间显示 loading 状态，防止用户快速点击

### 1.3 Supabase 客户端单例

**现状**：`getSupabaseClient()` 每次调用都 `createClient`，无缓存。

**方案**：

```ts
// supabase-client.ts
let cachedClient: SupabaseClient | null = null;

function getSupabaseClient(token?: string): SupabaseClient {
  // 带 token 的请求仍创建新实例（用户级别隔离）
  if (token) {
    const { url, anonKey } = getSupabaseCredentials();
    return createClient(url, anonKey, { ... });
  }

  // 无 token 的服务端请求使用单例
  if (!cachedClient) {
    const { url } = getSupabaseCredentials();
    const serviceRoleKey = getSupabaseServiceRoleKey();
    const key = serviceRoleKey ?? getSupabaseCredentials().anonKey;
    cachedClient = createClient(url, key, {
      db: { timeout: 60000 },
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return cachedClient;
}
```

- 同时将 `loadEnv()` 的环境变量获取逻辑优化：Next.js 生产环境下 `process.env` 已可用，无需每次调 Python

### 1.4 批量导入改 UPSERT

**现状**：`PUT /api/questions` 先 `DELETE ALL` 再 `INSERT`，无事务保护，失败则数据全丢。

**方案**：

```ts
// api/questions/route.ts — PUT handler
export async function PUT(request: NextRequest) {
  const client = getSupabaseClient();
  const body = await request.json();

  if (!Array.isArray(body.questions)) {
    return NextResponse.json({ success: false, error: 'questions必须是数组' }, { status: 400 });
  }

  const formattedQuestions = body.questions.map((q, index) => ({
    id: q.id || undefined,  // 有id则upsert，无id则insert
    category: q.section || q.category || '',
    section: q.section || q.category || '',
    category_order: q.categoryOrder || Math.floor(index / 10) + 1,
    question_order: q.questionOrder || index + 1,
    title: q.title || q.question || '',
    concept: q.concept || null,
    example: q.example || null,
    has_rating: q.hasRating ?? false,
    has_priority: q.hasPriority ?? false,
    priority: q.priority || null,
  }));

  // 使用 upsert 替代 delete+insert
  const { data, error } = await client
    .from('interview_questions')
    .upsert(formattedQuestions, { onConflict: 'id' })
    .select();

  if (error) {
    // 如果是新增数据没有id导致冲突，退回先删后插方式，但加事务逻辑
    // 方案B：先查出现有id，分两组处理
    return NextResponse.json({ success: false, error: `导入失败: ${error.message}` }, { status: 500 });
  }

  // 删除不在导入列表中的旧数据
  if (data && data.length > 0) {
    const importedIds = data.map(d => d.id);
    await client
      .from('interview_questions')
      .delete()
      .not('id', 'in', `(${importedIds.join(',')})`);
  }

  return NextResponse.json({ success: true, data: { message: `成功导入 ${data?.length || 0} 个问题` } });
}
```

- 增加数据校验：title/category 不能为空
- upsert 优先，删除不在列表中的旧数据作为后续清理

### 1.5 管理页面更新 API 补全字段

**现状**：`PUT /api/questions/[id]` 未处理 `has_rating`、`has_priority`、`priority`、`section`、`question` 字段，管理页面编辑这些字段无效。

**方案**：

```ts
// api/questions/[id]/route.ts — PUT handler 补全
if (body.hasRating !== undefined) updateData.has_rating = body.hasRating;
if (body.hasPriority !== undefined) updateData.has_priority = body.hasPriority;
if (body.priority !== undefined) updateData.priority = body.priority;
if (body.section !== undefined) updateData.section = body.section;
if (body.question !== undefined) updateData.question = body.question;
```

---

## 第二阶段：质量提升（5项）

> 目标：统一类型定义、修复样式问题、优化 API 细节。

### 2.1 统一类型定义

**现状**：`QuestionAnswer` 有 `knowledgeExperience`/`answerText`/`description` 和 `rating`/`score` 两套兼容字段，`page.tsx` 又自定义了一套 `Record<number, { knowledgeExperience: string; rating: number | null }>`。

**方案**：

```ts
// types.ts — 精简 QuestionAnswer
export interface QuestionAnswer {
  knowledgeExperience: string;   // 统一用这个字段
  rating: number | null;         // 统一用这个字段
}

// InterviewRecord 补全 join_date
export interface InterviewRecord {
  // ...existing fields
  join_date?: string;  // 补全
}

// 补全缺失的请求类型
export interface CreateQuestionRequest {
  category: string;
  section?: string;
  categoryOrder: number;
  questionOrder: number;
  title: string;
  question?: string;
  concept?: string;
  example?: string;
  hasRating?: boolean;
  hasPriority?: boolean;
  priority?: string;
}

export interface UpdateQuestionRequest extends Partial<CreateQuestionRequest> {}
```

- `page.tsx` 的 answers 状态改为 `Record<string, QuestionAnswer>`（key 是 question.id）
- API 端和前端统一字段名，删除兼容映射

### 2.2 CSS 清理

**现状**：`globals.css` 609行，含无效 ID 选择器 `#ratingDesc`、未使用的 `.priority-tag`、多余的 `.tab-content` 等。

**方案**：

| 清理项 | 原因 |
|--------|------|
| `#ratingDesc` 样式 | page.tsx 用的是 class `rating-desc`，ID 选择器无效 |
| `.priority-tag` 相关 | 目录树已移除优先级标签，不再需要 |
| `.tab-content` / `.tab-content.active` | page.tsx 用条件渲染，不依赖 CSS display 切换 |
| `.audio-error-hint` | 未在 globals.css 中定义，page.tsx 用了但无样式 |

- 修正 `rating-desc` class 样式
- 添加 `audio-error-hint` 样式
- 清理后预计减少 ~40 行

### 2.3 录音查询 API 修复

**现状**：`/api/audios/[recordId]` 不必要地创建了第二个 Supabase client，且 `getPublicUrl` 是同步方法却被包在 `Promise.all` 中。

**方案**：

```ts
// 修改后
export async function GET(request: NextRequest, { params }: { params: Promise<{ recordId: string }> }) {
  const { recordId } = await params;
  const client = getSupabaseClient();

  const { data, error } = await client
    .from('interview_audios')
    .select('*, interview_questions(title, question_order)')
    .eq('record_id', recordId)
    .order('created_at', { ascending: true });

  if (error) throw new Error(`查询失败: ${error.message}`);

  // getPublicUrl 是同步方法，直接 map 即可
  const audiosWithUrls = (data || []).map(audio => {
    const { data: urlData } = client.storage
      .from('interview-audios')
      .getPublicUrl(audio.storage_path);
    return { ...audio, publicUrl: urlData.publicUrl };
  });

  return NextResponse.json({ success: true, data: audiosWithUrls });
}
```

### 2.4 管理页面编辑表单补全

**现状**：缺少"问题内容"编辑框，分类选择只能是已有分类。

**方案**：

- 添加"问题内容"（question）编辑 textarea
- 分类下拉改为可编辑的 combobox（input + datalist），允许输入新分类名
- 保存时同步 `section = category`

### 2.5 API 客户端错误处理增强

**现状**：`request()` 函数不检查 HTTP 状态码，非 200 的响应可能被当作成功处理。

**方案**：

```ts
async function request<T>(endpoint: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  try {
    const response = await fetch(`${API_BASE}${endpoint}`, {
      headers: { 'Content-Type': 'application/json', ...options.headers },
      ...options,
    });

    if (!response.ok) {
      return { success: false, error: `请求失败 (${response.status})` };
    }

    const data = await response.json();
    return data;
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : '网络请求失败' };
  }
}
```

- `exportQuestions` 下载逻辑从 api.ts 移到组件中（它操作 DOM，不属于 API 层）

---

## 第三阶段：架构重构（4项）

> 目标：拆分大组件、抽取复用逻辑、决定 ORM 方案。

### 3.1 page.tsx 拆分

**现状**：单文件 ~700行，含问题数据、访谈逻辑、录音逻辑、完整 UI。

**方案**：拆分为以下文件结构：

```
src/app/
├── page.tsx                    # 主页面壳（~100行）
├── components/
│   ├── interview-provider.tsx  # 访谈状态 Context Provider（~200行）
│   ├── question-nav.tsx        # 左侧问题导航面板（~150行）
│   ├── question-detail.tsx     # 右侧问题详情+记录（~200行）
│   └── recording-control.tsx   # 录音状态与控制（~80行）
├── hooks/
│   ├── use-interview.ts       # 访谈流程 hook
│   └── use-recording.ts       # 录音 hook（抽取 MediaRecorder 逻辑）
```

**职责划分**：

| 组件/Hook | 职责 |
|-----------|------|
| `InterviewProvider` | 管理 questions/answers/currentIndex/currentRecord 状态，提供 Context |
| `QuestionNav` | 渲染左侧导航树，通过 Context 读写当前题目 |
| `QuestionDetail` | 渲染右侧问题卡片+评分+文本框，通过 Context 读写答案 |
| `RecordingControl` | 录音按钮+计时，通过 Context 获取录音状态 |
| `useRecording` | 封装 MediaRecorder 生命周期，返回 { start, stop, isRecording, time, error } |
| `useInterview` | 封装访谈流程（开始/结束/保存/生成），返回状态和方法 |

**好处**：
- 每个文件 <200 行，可独立理解
- 录音逻辑可独立测试
- 状态通过 Context 共享，避免 prop drilling

### 3.2 生成纪要改为 SSE 流式

**现状**：`/api/generate` 用 LLM stream 生成，但 API 等全部完成才返回 JSON，前端无进度反馈。

**方案**：

**后端**（`/api/generate/route.ts`）：

```ts
export async function POST(request: NextRequest) {
  // ... 获取数据、构建评分表（同步）

  // 打分表不需要 LLM，直接生成
  const scoreTableMd = buildScoreTable(record, questions);

  // 先保存打分表
  await client.from('interview_records').update({ score_table_md: scoreTableMd }).eq('id', recordId);

  // LLM 生成纪要，流式返回
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      // 先推送打分表
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'scoreTable', data: scoreTableMd })}\n\n`));

      // 流式推送纪要
      let summary = '';
      const llmStream = llmClient.stream(messages, { model: 'doubao-seed-2-0-lite-260215' });
      for await (const chunk of llmStream) {
        if (chunk.content) {
          summary += chunk.content.toString();
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'summary', content: chunk.content.toString() })}\n\n`));
        }
      }

      // 保存完整纪要
      await client.from('interview_records').update({ summary_md: summary, status: 'completed' }).eq('id', recordId);
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'done' })}\n\n`));
      controller.close();
    }
  });

  return new Response(stream, {
    headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'Connection': 'keep-alive' },
  });
}
```

**前端**（`page.tsx` 或拆分后的组件）：

```tsx
const handleGenerateSummary = async () => {
  setIsGenerating(true);
  const response = await fetch('/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ recordId: currentRecord.id }),
  });

  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  let generatedSummary = '';

  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    const text = decoder.decode(value);
    // 解析 SSE data 行
    const lines = text.split('\n').filter(l => l.startsWith('data: '));
    for (const line of lines) {
      const data = JSON.parse(line.slice(6));
      if (data.type === 'scoreTable') { /* 打分表已生成 */ }
      if (data.type === 'summary') {
        generatedSummary += data.content;
        // 实时更新 UI 展示
        setGeneratedText(generatedSummary);
      }
      if (data.type === 'done') { /* 生成完成 */ }
    }
  }
  setIsGenerating(false);
};
```

- 完成弹窗改为"生成进度弹窗"，展示打字机效果
- LLM 失败时，用 answersSummary 作为降级内容

### 3.3 generate/route.ts 问题清单从数据库获取

**现状**：`QUESTIONS_CONTEXT` 硬编码 80 行。

**方案**：

```ts
// 替代硬编码
const { data: questions } = await client
  .from('interview_questions')
  .select('category, question_order, title, priority, has_priority')
  .order('category_order', { ascending: true })
  .order('question_order', { ascending: true });

let questionsContext = '## 访谈问题清单\n\n';
let currentCategory = '';
questions?.forEach(q => {
  if (q.category !== currentCategory) {
    currentCategory = q.category;
    questionsContext += `\n### ${currentCategory}\n`;
  }
  const priorityTag = q.has_priority && q.priority ? `（优先级：${q.priority}）` : '';
  questionsContext += `${q.question_order}. ${q.title}${priorityTag}\n`;
});
```

- 数据库有数据就用数据库的，没有则跳过
- 保持与管理页面同步

### 3.4 Drizzle ORM 决策

**现状**：`schema.ts` 缺字段、`relations.ts` 空文件、实际代码全用 Supabase JS Client。

**方案**：**移除 drizzle**，理由：
- 项目已全面使用 Supabase JS Client，drizzle 无实际作用
- 维护两套 schema 增加心智负担
- 移除可减少依赖（drizzle-orm、drizzle-kit、drizzle-zod、pg）

```bash
pnpm remove drizzle-orm drizzle-kit drizzle-zod pg @types/pg
rm -rf src/storage/database/shared/
```

---

## 第四阶段：体验优化（4项）

> 目标：提升用户体验和代码整洁度。

### 4.1 Markdown 预览渲染

**现状**：记录管理页面预览用 `<pre>` 标签，Markdown 内容没有渲染。

**方案**：
- 安装 `react-markdown`：`pnpm add react-markdown`
- 预览弹窗中替换 `<pre>` 为 `<ReactMarkdown>`
- 添加基础 Markdown 样式（表格、标题、列表）

### 4.2 录音 hook 抽取

**方案**：

```ts
// hooks/use-recording.ts
export function useRecording() {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioBlobRef = useRef<Blob | null>(null);

  const start = async (): Promise<boolean> => { /* ... */ };
  const stop = (): Promise<Blob | null> => { /* 返回 audioBlob */ };

  // 组件卸载时清理
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  return { isRecording, recordingTime, audioError, audioBlob: audioBlobRef.current, start, stop };
}
```

### 4.3 访谈完成流程优化

**现状**：点击"关闭"弹窗后状态不一致，用户不知道后续怎么操作。

**方案**：
- 关闭弹窗 = 保存数据 + 跳转到记录管理页面
- 生成中弹窗展示进度（打字机效果）
- 生成完成后自动展示纪要预览，提供下载按钮

### 4.4 未使用 shadcn 组件清理

**方案**：
- 运行脚本检查哪些 `components/ui/` 下的组件有被 import
- 删除未被 import 的组件文件
- 从 `package.json` 中移除对应的 `@radix-ui/*` 依赖

```bash
# 检查哪些组件被使用
for f in src/components/ui/*.tsx; do
  name=$(basename "$f" .tsx)
  count=$(grep -r "from.*components/ui/$name" src/app --include="*.tsx" -l | wc -l)
  echo "$name: $count imports"
done
```

---

## 实施路线图

| 阶段 | 预计改动文件数 | 核心变更 |
|------|---------------|----------|
| 第一阶段 | 4个文件 | API获取问题、saveCurrentAnswer加await、Supabase单例、导入改UPSERT、API补全字段 |
| 第二阶段 | 6个文件 | 类型统一、CSS清理、录音API修复、管理表单补全、API客户端增强 |
| 第三阶段 | 10+个文件 | 组件拆分、SSE流式生成、问题清单动态化、移除drizzle |
| 第四阶段 | 5+个文件 | Markdown渲染、录音hook、完成流程优化、组件清理 |

**各阶段独立可交付**，每阶段完成后可验证、上线，不影响已有功能。
