# 非功能性规范

> 关键词：性能、安全、UI规范、缓存、录音、文件上传
>
> 涉及性能优化、安全策略、UI规范时加载此文档。

## 性能

### 首页加载

- dashboard API 内存缓存5分钟，缓存命中 < 30ms
- knowledge-stats API 内存缓存5分钟
- 数据变更时主动清除缓存（clearCache）

### 旭日图渲染

- ECharts 按需渲染，无数据时不渲染
- 首页大图支持 emphasis 高亮（focus: ancestor）
- 能力清单页禁用 emphasis（避免点击变形）

### 录音

- 编码：Opus (audio/webm;codecs=opus)
- 码率：16kbps（语音识别专用，15分钟≈1.8MB）
- 采样：16kHz 单声道
- 分片：10秒/次
- 上传超时：5分钟
- 上传方式：直传 Supabase Storage（解决代理413问题）

### 文件上传

- 格式限制：.docx / .pdf / .md（.doc 不支持）
- 大小限制：50MB
- maxDuration：60秒（knowledge-upload 路由）
- 内容提取：mammoth(.docx→HTML→Markdown) / pdf-parse(.pdf→文本) / 直接读取(.md)
- 提取失败不阻塞上传，doc_type 降级为 'file'

## 安全

### 认证

- 所有 API 需认证（密码存储 localStorage）
- 401 响应自动清除 token 并触发重新登录
- 登录接口含防暴力破解机制

### 文件访问

- Supabase Storage 使用私有 bucket + 签名URL（1小时有效）
- bucket：knowledge-files（知识库文件）、interview-audios（录音文件）
- 文件下载：先获取签名URL，再 fetch+blob 方式下载（禁止 `<a download>` 跨域）

### 内容安全

- Markdown 渲染：先转义所有HTML特殊字符，再应用Markdown转换
- 表格内仅允许 `<strong>`/`<em>` 标签，禁止其他HTML注入
- 搜索关键词长度限制 200

### 密级体系

| 等级 | 标签 | 可见范围 |
|------|------|----------|
| public | 公开 | 所有人（含未登录访客） |
| internal | 内部 | 登录用户 |
| confidential | 保密 | 授权管理层 |

- 通过 `canAccess(contentLevel, userLevel)` 和 `filterBySecurityLevel()` 统一管控
- 当前仅基础框架，未在所有API层强制执行

## UI 规范

### 主题

- 深色主题，背景 #0f172a
- 次级背景 #1e293b，边框 #334155

### 字体

- 字体栈：-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei'
- 抗锯齿：antialiased + grayscale
- 导航栏：核心功能 + 常用工具统一 14px 字号

### 旭日图

| 场景 | 字号 | emphasis |
|------|------|----------|
| 首页大图 | 11/10px | 启用（focus: ancestor） |
| 能力清单 | 8/7px | 禁用 |
| 小旭日图 | - | 禁用 |

- 旭日图定位：ECharts 绝对定位铺满灰色框，标题浮层半透明覆盖在图表上方
- 颜色映射：4/5级绿色系，1-3级橙红色系
  - 5级=深绿 #059669，4级=浅绿 #10b981，3级=黄色 #eab308，2级=橙色 #f97316，1级=红色 #ef4444，未评分=灰色

### 首页指标栏

- 数字+图标卡片，无百分比
- 指标：已调研员工、已入库供应商、已入库专家

### 纪要预览

- Markdown 浅色主题渲染（renderMarkdownToHtml）
- 预览弹窗支持全屏观看
