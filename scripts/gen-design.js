import { buildDoc } from './build-doc.js';
import { h1, h2, h3, p, blank, dataTable } from './generate-doc-helper.js';
import { CAPABILITY_LIST } from './capability-list.js';

// ============ 设计报告 ============
const SECTIONS = [];

// ============ 一、概述 ============
SECTIONS.push(h1('一、概述'));
SECTIONS.push(p('本文档为天智院技术管理门户的系统设计报告，描述系统的技术架构、模块划分、数据模型、接口设计、安全设计等关键设计决策。本文档面向技术团队，作为后续开发、测试、运维的依据。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（一）设计原则'));
SECTIONS.push(p('系统在架构设计上遵循以下原则：'));
SECTIONS.push(blank());
SECTIONS.push(p('① 前后端一体化：基于 Next.js 16 App Router，前后端在同一仓库内开发，减少协作成本。'));
SECTIONS.push(p('② 类型驱动：全栈 TypeScript，编译期捕获错误，减少运行时故障。'));
SECTIONS.push(p('③ 模块边界清晰：按业务域划分为全局基础层、技术图谱层、调研管理层、知识库层四层，依赖单向。'));
SECTIONS.push(p('④ 数据可控：核心数据存于自有 Supabase 实例，避免被外部 SaaS 锁定。'));
SECTIONS.push(p('⑤ AI 流式优先：所有 LLM 调用统一采用 Server-Sent Events 流式输出，前端打字机式增量渲染。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（二）系统边界'));
SECTIONS.push(p('系统对外仅通过浏览器访问，无独立客户端；对外提供的 API 全部位于 /api/* 前缀下，由 Next.js Route Handlers 实现。录音、文档等二进制资源存储于 Supabase Storage 私有桶，通过签名 URL 受控访问。'));
SECTIONS.push(blank());

// ============ 二、技术架构 ============
SECTIONS.push(h1('二、技术架构'));
SECTIONS.push(blank());
SECTIONS.push(h2('（一）总体架构'));
SECTIONS.push(p('系统采用浏览器/服务器架构，自顶向下分为四层：'));
SECTIONS.push(blank());
SECTIONS.push(p('① 表现层：基于 Next.js 16 App Router 的 React 19 服务端/客户端组件，使用 Tailwind CSS 4 + 内联 style 实现界面。'));
SECTIONS.push(p('② API 层：Next.js Route Handlers 提供 RESTful API，统一通过 lib/api.ts 的 request<T>() 封装，自动携带认证 Token。'));
SECTIONS.push(p('③ 业务层：按模块拆分的页面与服务端逻辑，包括技术图谱、调研管理、知识库、数据导出等业务模块。'));
SECTIONS.push(p('④ 数据层：Supabase（PostgreSQL + Storage）+ coze-coding-dev-sdk（LLM + ASR）。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（二）技术栈'));
SECTIONS.push(blank());
SECTIONS.push(dataTable(
  ['层级', '技术', '用途'],
  [
    ['框架', 'Next.js 16 (App Router)', 'Web 框架，支持 SSR/CSR/RSC'],
    ['UI 渲染', 'React 19 + TypeScript 5', '组件化开发，类型安全'],
    ['样式', 'Tailwind CSS 4 + 内联 style', '样式方案'],
    ['可视化', 'ECharts + echarts-for-react', '旭日图、柱状图等图表'],
    ['数据库', 'Supabase (PostgreSQL 15)', '结构化数据存储'],
    ['文件存储', 'Supabase Storage', '私有桶存储录音、文档'],
    ['LLM', 'coze-coding-dev-sdk', '支持豆包/DeepSeek/Kimi 等模型流式调用'],
    ['ASR', 'coze-coding-dev-sdk', '录音转写'],
    ['文档解析', 'mammoth + pdf-parse', 'Word/PDF 文档内容提取'],
    ['运行时', 'Node.js 24', '服务端运行时'],
    ['部署', 'Docker', '容器化部署'],
    ['包管理', 'pnpm', '依赖管理'],
  ],
  [15, 35, 50],
));
SECTIONS.push(blank());

SECTIONS.push(h2('（三）模块划分'));
SECTIONS.push(p('按业务域划分为四层，依赖关系单向：'));
SECTIONS.push(blank());
SECTIONS.push(p('① 全局基础层：样式、API 工具、类型定义、认证、导航、缓存。'));
SECTIONS.push(p('② 技术图谱层：首页驾驶舱、能力清单页、仪表盘 API。'));
SECTIONS.push(p('③ 调研管理层：访谈调研、访谈记录、问题管理、生成接口。'));
SECTIONS.push(p('④ 知识库层：知识库页面、能力说明 CRUD、文档 CRUD、文件上传。'));
SECTIONS.push(blank());
SECTIONS.push(p('依赖关系：技术图谱层依赖全局基础层 + 知识库层（首页用知识库统计，详情面板用知识库内容）；调研管理层与知识库层、技术图谱层互不依赖；知识库层依赖全局基础层。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（四）运行环境'));
SECTIONS.push(p('① 端口：服务监听 5000 端口（通过 ${DEPLOY_RUN_PORT} 环境变量注入，避免硬编码）。'));
SECTIONS.push(p('② 公网域名：通过 ${COZE_PROJECT_DOMAIN_DEFAULT} 环境变量运行时获取，构建回调、分享链接等绝对 URL。'));
SECTIONS.push(p('③ 环境标识：${COZE_PROJECT_ENV} 区分开发（DEV）/生产（PROD）环境，影响数据库连接与日志级别。'));
SECTIONS.push(p('④ 多 Worktree：同项目多个会话并行，各跑独立端口，互不干扰。'));
SECTIONS.push(blank());

// ============ 三、路由结构 ============
SECTIONS.push(h1('三、路由结构'));
SECTIONS.push(p('系统路由分为页面路由与 API 路由两类。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（一）页面路由'));
SECTIONS.push(blank());
SECTIONS.push(dataTable(
  ['路径', '页面', '一级目录', '访问权限'],
  [
    ['/', '技术图谱首页（驾驶舱）', '技术图谱', '公开'],
    ['/capability-analysis', '能力清单（员工/供应商/专家三Tab）', '能力清单', '需登录'],
    ['/knowledge', '知识库', '知识库', '需登录'],
    ['/reports', '报告生成', '报告生成', '需登录'],
    ['/survey', '重定向到 /survey/interview', '调研管理', '需管理员'],
    ['/survey/interview', '调研访谈', '调研管理', '需管理员'],
    ['/survey/records', '访谈记录', '调研管理', '需管理员'],
    ['/survey/manage', '问题管理', '调研管理', '需管理员'],
  ],
  [25, 35, 15, 25],
));
SECTIONS.push(blank());

SECTIONS.push(h2('（二）API 路由概览'));
SECTIONS.push(p('所有 API 路由位于 /api/* 路径下，按模块组织。完整 API 清单详见附录B。'));
SECTIONS.push(blank());
SECTIONS.push(dataTable(
  ['路径前缀', '模块', '主要端点'],
  [
    ['/api/auth', '认证', 'login, logout, check'],
    ['/api/users', '用户管理', '列表、增删改查'],
    ['/api/dashboard', '首页驾驶舱', '首页数据聚合（含缓存）'],
    ['/api/capability-analysis', '能力清单', '按能力/按人员聚合'],
    ['/api/questions', '问题管理', '列表 CRUD'],
    ['/api/interviews', '访谈记录', 'CRUD、生成、打分表更新、导出'],
    ['/api/knowledge-*', '知识库', '能力说明、知识文档、统计、上传'],
    ['/api/generate/*', 'AI 生成', '纪要、打分表（流式）'],
    ['/api/reports/*', '报告', '报告生成'],
    ['/api/upload-audio', '录音上传', '分片直传 Supabase Storage'],
  ],
  [25, 25, 50],
));
SECTIONS.push(blank());

// ============ 四、数据模型 ============
SECTIONS.push(h1('四、数据模型'));
SECTIONS.push(p('系统核心数据存储于 Supabase PostgreSQL，共涉及以下表。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（一）核心表清单'));
SECTIONS.push(blank());
SECTIONS.push(dataTable(
  ['表名', '用途', '关键字段'],
  [
    ['users', '用户账号', 'username, password_hash, role, is_active'],
    ['interview_records', '访谈记录', 'employee_name, department, position, answers, score_table_md, summary, status, interviewer, active'],
    ['interview_audios', '访谈录音', 'record_id, storage_path, duration, format, size'],
    ['interview_questions', '评估问题（37项）', 'title, category, category_order, question_order, has_rating'],
    ['interview_answers', '历史回答快照', 'record_id, question_id, rating, content'],
    ['capability_descriptions', '能力说明', 'question_id, content, updated_by'],
    ['knowledge_docs', '知识文档', 'title, type, category, security_level, question_id, content, file_url'],
    ['knowledge_stats', '知识库统计', '按能力项的文档/链接/说明计数'],
  ],
  [22, 28, 50],
));
SECTIONS.push(blank());

SECTIONS.push(h2('（二）关键表结构（interview_records）'));
SECTIONS.push(p('interview_records 是系统最重要的数据表，存储访谈元数据、评分与生成的纪要/打分表。'));
SECTIONS.push(blank());
SECTIONS.push(dataTable(
  ['字段', '类型', '说明'],
  [
    ['id', 'UUID', '主键'],
    ['employee_name', 'TEXT', '员工/供应商/专家姓名'],
    ['department', 'TEXT', '部门（可为空）'],
    ['position', 'TEXT', '岗位'],
    ['interview_type', 'TEXT', '类型：employee/vendor/expert'],
    ['interview_date', 'DATE', '访谈日期'],
    ['interviewer', 'TEXT', '调研员姓名（手动录入时为"自评估"）'],
    ['status', 'TEXT', 'draft/recording/completed'],
    ['summary', 'TEXT', 'AI 生成的访谈纪要（流式写入）'],
    ['score_table_md', 'TEXT', 'AI 生成的打分表 Markdown'],
    ['answers', 'JSONB', '评分数据，键为问题 ID，值为 0-5 整数'],
    ['audio_public_url', 'TEXT', '录音签名 URL（运行时虚拟字段）'],
    ['active', 'BOOLEAN', '是否在职，true=在职，false=已离职；首页聚合排除 false'],
    ['created_at', 'TIMESTAMPTZ', '创建时间'],
    ['updated_at', 'TIMESTAMPTZ', '更新时间'],
  ],
  [25, 20, 55],
));
SECTIONS.push(blank());

SECTIONS.push(h2('（三）Storage Bucket'));
SECTIONS.push(blank());
SECTIONS.push(dataTable(
  ['Bucket 名', '用途', '访问策略'],
  [
    ['knowledge-files', '知识库上传的文档（docx/pdf/md）', '私有，签名 URL'],
    ['interview-audios', '访谈录音（Opus）', '私有，签名 URL'],
  ],
  [25, 45, 30],
));
SECTIONS.push(blank());

// ============ 五、核心模块设计 ============
SECTIONS.push(h1('五、核心模块设计'));
SECTIONS.push(blank());

SECTIONS.push(h2('（一）首页驾驶舱'));
SECTIONS.push(p('首页采用三列 Grid 布局（gridTemplateColumns: "1fr auto 1fr"），中列宽高比 1:1 凸显技术服务大旭日图。'));
SECTIONS.push(blank());
SECTIONS.push(p('① 左列：规划设计咨询小旭日图 + 运营运维服务小旭日图。'));
SECTIONS.push(p('② 中列：技术服务大旭日图（含6个子类：基础设施、数据管理、人工智能、应用系统、行业方案、定制开发）。'));
SECTIONS.push(p('③ 右列：知识速览面板 + 最新动态面板。'));
SECTIONS.push(blank());
SECTIONS.push(p('数据来源：/api/dashboard（聚合 interview_records 与 interview_questions，含 5min 内存缓存）；/api/knowledge-stats（知识库统计，含 5min 内存缓存）。数据变更时主动清除缓存。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（二）能力清单页'));
SECTIONS.push(p('能力清单页提供三类对象的 Tab 切换：员工 / 供应商 / 专家。每 Tab 下有双维度视图：'));
SECTIONS.push(blank());
SECTIONS.push(p('① 按能力维度：表格内联显示各人员评分，支持行展开查看详情。'));
SECTIONS.push(p('② 按人员维度：左右分栏选人查分。'));
SECTIONS.push(blank());
SECTIONS.push(p('页面顶部展示当前选中对象类型的单大类旭日图，支持下钻。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（三）调研访谈'));
SECTIONS.push(h3('1. 录音与上传'));
SECTIONS.push(p('录音采用 MediaRecorder 采集 Opus 16kbps 单声道 16kHz，15 分钟约 1.8MB；分片上传（10s/片）。上传策略：'));
SECTIONS.push(blank());
SECTIONS.push(p('① 单次上传 5 分钟超时，超时则走 Supabase Storage 直传（前端签名 PUT，避免反向代理 413）。'));
SECTIONS.push(p('② 上传前由浏览器端 Permissions-Policy 校验麦克风权限，仅同源可访问。'));
SECTIONS.push(p('③ 上传完成后由后端记录 storage_path 与 duration。'));
SECTIONS.push(blank());

SECTIONS.push(h3('2. AI 流式生成'));
SECTIONS.push(p('生成打分表与访谈纪要采用统一入口 /api/generate/*：'));
SECTIONS.push(blank());
SECTIONS.push(p('① 后端：使用 coze-coding-dev-sdk 调用豆包/DeepSeek/Kimi 模型，通过 ReadableStream + Server-Sent Events 流式返回。'));
SECTIONS.push(p('② 前端：使用 fetch().then(r => r.body.getReader()) 逐块读取，TextDecoder 解码后增量渲染。'));
SECTIONS.push(p('③ 步骤拆分：下载音频 → ASR 转写 → 纪要流式生成 → 打分表流式生成 → 持久化保存。'));
SECTIONS.push(blank());

SECTIONS.push(h3('3. 提示词管理'));
SECTIONS.push(p('系统核心提示词集中在 src/app/api/generate/score-prompt.ts 单文件中，包括：'));
SECTIONS.push(blank());
SECTIONS.push(p('① SCORE_SYSTEM_PROMPT：系统级评分标准（5级 + 咨询/技术/运维差异化规则）。'));
SECTIONS.push(p('② SUMMARY_SYSTEM_PROMPT：纪要生成规则。'));
SECTIONS.push(p('③ buildScorePrompt / buildSummaryPrompt：根据问题列表动态构造用户级 Prompt。'));
SECTIONS.push(p('④ parseScoreTableToAnswers：从 Markdown 打分表解析出 JSON 评分。'));
SECTIONS.push(p('⑤ applyManualRatingsToScoreTable：将手动评分覆盖到打分表，标注"(手动评分)"。'));
SECTIONS.push(blank());

SECTIONS.push(h3('4. 手动录入与 Word 解析'));
SECTIONS.push(p('对不便录音的评估场景提供手动录入与 Word 自评估表批量导入：'));
SECTIONS.push(blank());
SECTIONS.push(p('① 手动录入 API：/api/interviews/manual，接收姓名/部门/岗位/answers，answers 键为问题 ID。'));
SECTIONS.push(p('② Word 解析 API：/api/interviews/parse-word，使用 mammoth.convertToHtml() 解析自评估表的 HTML 表格结构，按行匹配能力项与勾选位置，自动提取姓名/部门/岗位。'));
SECTIONS.push(p('③ 解析采用三级匹配：精确名称 → 包含关系模糊 → 序号匹配。'));
SECTIONS.push(blank());

SECTIONS.push(h3('5. 离职标记'));
SECTIONS.push(p('访谈记录表新增 active 布尔字段：true=在职，false=已离职。'));
SECTIONS.push(blank());
SECTIONS.push(p('① 首页仪表盘评分聚合排除 active=false 的记录，避免离职员工拉低公司能力均分。'));
SECTIONS.push(p('② 访谈记录列表对已离职记录灰显并标注"已离职"，仍可查看历史数据。'));
SECTIONS.push(p('③ 数据导出时，离职员工姓名后标注"（已离职）"。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（四）知识库'));
SECTIONS.push(blank());
SECTIONS.push(h3('1. 内容形态'));
SECTIONS.push(p('知识库支持四种内容形态：'));
SECTIONS.push(blank());
SECTIONS.push(p('① wiki：自建 Markdown 文档。'));
SECTIONS.push(p('② extracted：文件提取（上传 docx/pdf 后自动用 mammoth/pdf-parse 提取文本）。'));
SECTIONS.push(p('③ link：外部链接（URL）。'));
SECTIONS.push(p('④ file：纯文件（不提取文本，仅保存文件）。'));
SECTIONS.push(blank());

SECTIONS.push(h3('2. 分类与密级'));
SECTIONS.push(p('① 知识分类：工作方法 / 相关案例 / 政策标准 / 其他资料。'));
SECTIONS.push(p('② 密级：公开 / 内部 / 秘密 / 机密。'));
SECTIONS.push(blank());

SECTIONS.push(h3('3. 能力关联'));
SECTIONS.push(p('每个知识文档可关联一个能力项（question_id），首页"知识速览"与能力详情面板会按能力项反查相关文档。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（五）数据导出'));
SECTIONS.push(p('管理员通过导航栏"数据导出"入口调用 /api/interviews/export，支持五类导出：'));
SECTIONS.push(blank());
SECTIONS.push(p('① summary：访谈纪要（含已离职标注）。'));
SECTIONS.push(p('② scoreTable：打分表。'));
SECTIONS.push(p('③ scoringStandard：评分标准说明。'));
SECTIONS.push(p('④ vendor：供应商能力。'));
SECTIONS.push(p('⑤ expert：专家能力。'));
SECTIONS.push(blank());
SECTIONS.push(p('导出格式统一为 Markdown，输出文件包含版本号、生成时间、数据范围等元信息。'));
SECTIONS.push(blank());

// ============ 六、安全设计 ============
SECTIONS.push(h1('六、安全设计'));
SECTIONS.push(blank());

SECTIONS.push(h2('（一）认证'));
SECTIONS.push(p('采用 JWT/Token 机制：'));
SECTIONS.push(blank());
SECTIONS.push(p('① 用户登录后获取 token，前端保存在 localStorage 的 AUTH_TOKEN_KEY 中。'));
SECTIONS.push(p('② 每次 API 请求通过 lib/api.ts 的 request<T>() 自动注入 Authorization: Bearer <token> 头。'));
SECTIONS.push(p('③ 后端 requireAuth() 校验 token 有效性，无效返回 401。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（二）授权'));
SECTIONS.push(p('双角色体系：admin（管理员）/ viewer（只读）。'));
SECTIONS.push(blank());
SECTIONS.push(p('① 密码自动识别角色：匹配管理员密码 → admin，匹配只读密码 → viewer。'));
SECTIONS.push(p('② 后端 requireAdminRole(request) 用于 admin API 与写操作，viewer 返回 403。'));
SECTIONS.push(p('③ 前端 useAuth() hook 暴露 role 字段，UI 据此隐藏/禁用管理操作。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（三）数据安全'));
SECTIONS.push(blank());
SECTIONS.push(p('① Storage 私有桶：所有上传文件保存于私有桶，仅通过签名 URL 访问，URL 有效期受限。'));
SECTIONS.push(p('② 文件下载：跨域签名 URL 通过 fetch + blob 模式下载，避免浏览器忽略 download 属性。'));
SECTIONS.push(p('③ 输入校验：所有 API 入参均进行类型与字段校验，防止注入。'));
SECTIONS.push(p('④ 录音权限：Permissions-Policy 设置 microphone=(self)，仅同源可访问麦克风。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（四）日志与监控'));
SECTIONS.push(blank());
SECTIONS.push(p('① 后端统一使用 console.info / warn / error 记录日志，不用 console.log。'));
SECTIONS.push(p('② 所有后端日志自动带 recordId 前 8 位前缀（createLogger），便于跨服务追踪。'));
SECTIONS.push(p('③ 错误日志包含完整堆栈与首个错误点，避免排查时反复试错。'));
SECTIONS.push(blank());

// ============ 七、性能设计 ============
SECTIONS.push(h1('七、性能设计'));
SECTIONS.push(blank());
SECTIONS.push(h2('（一）缓存策略'));
SECTIONS.push(p('首页与知识库统计接口使用内存缓存（5 分钟），由 lib/cache.ts 统一管理：'));
SECTIONS.push(blank());
SECTIONS.push(p('① /api/dashboard：缓存聚合后的能力数据。'));
SECTIONS.push(p('② /api/knowledge-stats：缓存知识库统计。'));
SECTIONS.push(p('③ 写操作（CRUD）后主动 clearCache()，避免脏读。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（二）前端优化'));
SECTIONS.push(blank());
SECTIONS.push(p('① 长列表：调研记录等长列表采用分页/虚拟滚动。'));
SECTIONS.push(p('② 高频事件：滚动/输入事件做防抖/节流。'));
SECTIONS.push(p('③ 大型组件：使用 React.memo / useMemo / useCallback 减少不必要重渲染。'));
SECTIONS.push(p('④ 图表：ECharts 复用实例，更新时使用 setOption 增量更新。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（三）资源加载'));
SECTIONS.push(blank());
SECTIONS.push(p('① 首屏关键 CSS 内联，非关键 CSS 延迟加载。'));
SECTIONS.push(p('② 字体：使用 font-display: swap + size-adjust 优化 CLS。'));
SECTIONS.push(p('③ 图片：使用 WebP/AVIF 格式，启用 loading="lazy"。'));
SECTIONS.push(p('④ 第三方库：ECharts 按需引入，避免打包整个 echarts 全量。'));
SECTIONS.push(blank());

// ============ 八、附录 ============
SECTIONS.push(blank());
SECTIONS.push(h1('附录A：能力清单（37项）'));
SECTIONS.push(p('本附录列出系统当前覆盖的全部37项能力评估项，按"大类—子类—能力项"三级层次组织。'));
SECTIONS.push(blank());

const capHeaders = ['大类', '子类序号', '能力项', '能力描述'];
const capRows = CAPABILITY_LIST.map(([cat, idx, name, desc]) => [cat, idx, name, desc]);
SECTIONS.push(dataTable(capHeaders, capRows, [10, 12, 25, 53]));

SECTIONS.push(blank());
SECTIONS.push(h1('附录B：API 接口清单'));
SECTIONS.push(p('本附录列出系统全部 API 端点，按模块组织。所有 API 统一使用 application/json 请求/响应格式，认证信息通过 Authorization Header 传递。'));
SECTIONS.push(blank());

SECTIONS.push(dataTable(
  ['端点', '方法', '模块', '描述'],
  [
    ['/api/auth/login', 'POST', '认证', '用户登录，返回 token'],
    ['/api/auth/logout', 'POST', '认证', '用户登出'],
    ['/api/auth/check', 'GET', '认证', '校验 token 有效性'],
    ['/api/users', 'GET/POST', '用户管理', '用户列表/创建（admin）'],
    ['/api/users/[id]', 'PUT/DELETE', '用户管理', '更新/删除用户（admin）'],
    ['/api/dashboard', 'GET', '首页驾驶舱', '首页数据聚合（含缓存）'],
    ['/api/capability-analysis', 'GET', '能力清单', '按能力/按人员聚合'],
    ['/api/questions', 'GET/POST', '问题管理', '问题列表/创建（admin）'],
    ['/api/questions/[id]', 'PUT/DELETE', '问题管理', '更新/删除问题（admin）'],
    ['/api/interviews', 'GET/POST', '访谈记录', '记录列表/手动创建（admin）'],
    ['/api/interviews/[id]', 'GET/PUT/DELETE', '访谈记录', '记录详情/更新/删除（admin）'],
    ['/api/interviews/manual', 'POST', '访谈记录', '手动录入评分（admin）'],
    ['/api/interviews/parse-word', 'POST', '访谈记录', 'Word 自评估表解析（admin）'],
    ['/api/interviews/export', 'POST', '数据导出', '批量导出访谈/能力数据'],
    ['/api/interviews/toggle-active', 'POST', '访谈记录', '切换员工在职/离职（admin）'],
    ['/api/generate/summary', 'POST', 'AI 生成', '生成访谈纪要（SSE 流式）'],
    ['/api/generate/score-table', 'POST', 'AI 生成', '生成打分表（SSE 流式）'],
    ['/api/generate/update-score-table', 'POST', 'AI 生成', '更新打分表（SSE 流式）'],
    ['/api/knowledge-descriptions', 'GET/POST/PUT', '知识库', '能力说明 CRUD'],
    ['/api/knowledge-docs', 'GET/POST', '知识库', '知识文档列表/创建'],
    ['/api/knowledge-docs/[id]', 'GET/PUT/DELETE', '知识库', '知识文档详情/更新/删除'],
    ['/api/knowledge-upload', 'POST', '知识库', '文件上传与内容提取'],
    ['/api/knowledge-stats', 'GET', '知识库', '知识库统计（含缓存）'],
    ['/api/upload-audio', 'POST', '录音上传', '分片上传到 Supabase Storage'],
    ['/api/reports/[type]', 'POST', '报告', '生成指定类型报告'],
    ['/api/reports/history', 'GET', '报告', '历史报告列表'],
  ],
  [40, 20, 15, 25],
));

// ============ 生成 ============
buildDoc({
  coverTitle: '天智院技术管理门户',
  coverSubtitle: '系统设计报告',
  docNo: 'TZ-PORTAL-DES-2026-001',
  dateStr: '2026年7月',
  docTitle: '天智院技术管理门户 · 系统设计报告',
  sections: SECTIONS,
  tocItems: [
    { title: '一、概述' },
    { title: '二、技术架构' },
    { title: '三、路由结构' },
    { title: '四、数据模型' },
    { title: '五、核心模块设计' },
    { title: '六、安全设计' },
    { title: '七、性能设计' },
    { title: '附录A：能力清单（37项）' },
    { title: '附录B：API 接口清单' },
  ],
  outPath: '/workspace/projects/public/docs/技术管理门户-系统设计报告.docx',
});