# API 端点索引

> 结构化 API 索引，供任务关键词匹配定位。

## 认证（公开，无需登录）

| 端点 | 方法 | 模块 | 描述 | 详情文档 |
|------|------|------|------|----------|
| `/api/auth/login` | POST | 全局 | 登录验证（密码 + 防暴力破解） | docs/module-global.md |
| `/api/auth/session` | GET | 全局 | 检查当前登录状态 | docs/module-global.md |
| `/api/auth/logout` | POST | 全局 | 登出（清除cookie） | docs/module-global.md |

## 仪表盘

| 端点 | 方法 | 模块 | 描述 | 详情文档 |
|------|------|------|------|----------|
| `/api/dashboard` | GET | 技术图谱 | 首页仪表盘数据（overview + sunburstCharts + questionScores，评分取最高员工得分） | docs/module-portal.md |

## 访谈记录

| 端点 | 方法 | 模块 | 描述 | 详情文档 |
|------|------|------|------|----------|
| `/api/interviews` | GET | 调研管理 | 获取访谈记录列表（支持筛选） | docs/module-interview.md |
| `/api/interviews` | POST | 调研管理 | 创建访谈记录 | docs/module-interview.md |
| `/api/interviews/[id]` | GET | 调研管理 | 获取单个访谈记录 | docs/module-interview.md |
| `/api/interviews/[id]` | PUT | 调研管理 | 更新访谈记录 | docs/module-interview.md |
| `/api/interviews/[id]` | DELETE | 调研管理 | 删除访谈记录 | docs/module-interview.md |

## 问题管理

| 端点 | 方法 | 模块 | 描述 | 详情文档 |
|------|------|------|------|----------|
| `/api/questions` | GET | 调研管理 | 获取所有问题 | docs/module-interview.md |
| `/api/questions` | POST | 调研管理 | 创建问题 | docs/module-interview.md |
| `/api/questions` | PUT | 调研管理 | 批量导入问题（先删后插） | docs/module-interview.md |
| `/api/questions/[id]` | GET | 调研管理 | 获取单个问题 | docs/module-interview.md |
| `/api/questions/[id]` | PUT | 调研管理 | 更新问题 | docs/module-interview.md |
| `/api/questions/[id]` | DELETE | 调研管理 | 删除问题 | docs/module-interview.md |
| `/api/questions/batch` | POST | 调研管理 | 批量更新问题排序/分类 | docs/module-interview.md |
| `/api/questions/category` | DELETE | 调研管理 | 删除整个分类及下所有问题（query: name） | docs/module-interview.md |
| `/api/questions/category` | PUT | 调研管理 | 重命名分类（body: {oldName, newName}） | docs/module-interview.md |

## 录音管理

| 端点 | 方法 | 模块 | 描述 | 详情文档 |
|------|------|------|------|----------|
| `/api/audios` | POST | 调研管理 | 上传录音文件 | docs/module-interview.md |
| `/api/audios/[recordId]` | GET | 调研管理 | 获取某访谈的所有录音 | docs/module-interview.md |

## 生成

| 端点 | 方法 | 模块 | 描述 | 详情文档 |
|------|------|------|------|----------|
| `/api/generate` | POST | 调研管理 | 生成访谈纪要+打分表（SSE流式），自动回写rating到answers | docs/module-interview.md |

## 管理员

| 端点 | 方法 | 模块 | 描述 | 详情文档 |
|------|------|------|------|----------|
| `/api/admin/backfill-ratings` | POST | 技术图谱 | 回填历史评分数据：从score_table_md解析评分写入answers.rating | docs/module-portal.md |
| `/api/admin/seed-capabilities` | POST | 知识库 | 初始化知识库：创建Storage bucket + 按title匹配写入能力说明（幂等） | docs/module-knowledge.md |
| `/api/admin/migrate-categories` | POST | 全局 | 结构变更：合并信创方案到定制开发，迁移评分数据（幂等，v1.7.0） | docs/database.md |
| `/api/admin/batch-update-scores` | POST | 调研管理 | 批量重新生成所有已完成访谈的打分表（SSE流式进度，v1.7.0） | docs/module-interview.md |
