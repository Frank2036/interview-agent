# 全局基础层

> 修改此层文件会影响所有页面，请谨慎操作。

## 文件清单

| 文件 | 职责 | 行数 |
|------|------|------|
| `src/app/globals.css` | 全局基础样式（reset、body、slideInRight动画、markdown-preview、scrollbar） | ~90 |
| `src/lib/api.ts` | 通用API客户端：`request<T>()`（带auth+401处理）、`authHeaders()`、`getAuthToken()`、`downloadFile()`、`formatDate()`、`formatDateTime()` | ~80 |
| `src/lib/auth.ts` | 认证工具：密码验证（bcrypt）、token生成/验证、防暴力破解（5次失败锁15分钟）、`APP_PASSWORD` 环境变量 | ~100 |
| `src/lib/types.ts` | 全局类型定义：`InterviewRecord`、`InterviewQuestion`、`QuestionAnswer`、`RATING_DESCRIPTIONS` | ~60 |
| `src/lib/markdown.ts` | Markdown渲染工具：`renderMarkdownToHtml()` | ~30 |
| `src/lib/utils.ts` | 通用工具函数：`cn()` | ~5 |
| `src/components/portal-nav.tsx` | 全局导航栏：3个一级目录（技术图谱/能力分析/调研管理），紫色渐变背景(#667eea→#764ba2) | ~90 |
| `src/hooks/use-auth.tsx` | 认证Hook：`useAuth()` 返回 `{authenticated, loading, login, logout}`，监听`auth:unauthorized`事件 | ~120 |
| `src/hooks/use-recording.ts` | 录音Hook：`useRecording()` 封装MediaRecorder API | ~100 |
| `src/app/layout.tsx` | 根布局：引入PortalNav + AuthProvider | ~30 |
| `src/middleware.ts` | 中间件：保护API路由（/api/auth/*除外），验证Bearer token | ~40 |
| `src/app/api/auth/` | 认证API：login/session/logout | ~100 |

## 依赖关系

- **被所有模块依赖**：`api.ts`的`request()`、`types.ts`的类型定义、`use-auth.tsx`的认证状态
- **修改 `api.ts` 时**：所有页面的API调用都会受影响，必须全量回归
- **修改 `globals.css` 时**：注意不要添加任何模块专属样式，保持全局纯净
- **修改 `portal-nav.tsx` 时**：影响全局导航，需确认所有路由链接正确

## 登录认证流程

1. AuthProvider挂载 → 检查localStorage有无token → 有则调用`/api/auth/session`验证
2. 验证通过 → `authenticated=true` → 各页面开始加载数据
3. 验证失败/无token → `authenticated=false` → 弹出登录弹窗
4. 登录成功 → token写入localStorage → `authenticated=true` → 页面自动加载数据
5. API返回401 → `request()`触发`auth:unauthorized`事件 → 清除token → 弹出登录弹窗

## 界面风格（全局）

- **导航栏**：紫色渐变（#667eea → #764ba2），高度56px，sticky定位
- **版本号**：导航栏右侧显示，当前v1.2.0
- **评分选项**：圆形按钮，选中高亮效果
- **按钮样式**：渐变背景、悬停阴影效果

## API端点 - 认证（公开，无需登录）

| 端点 | 方法 | 说明 |
|------|------|------|
| `/api/auth/login` | POST | 登录验证（密码 + 防暴力破解），返回token |
| `/api/auth/session` | GET | 检查当前登录状态 |
| `/api/auth/logout` | POST | 登出（清除cookie） |
