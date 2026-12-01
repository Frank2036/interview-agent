# API 端点索引

> 结构化 API 索引，供任务关键词匹配定位。

## 认证（公开，无需登录）

| 端点 | 方法 | 模块 | 描述 | 详情文档 |
|------|------|------|------|----------|
| `/api/auth/login` | POST | 全局 | 登录验证（密码 + 防暴力破解） | docs/module-global.md |
| `/api/auth/session` | GET | 全局 | 检查当前登录状态 | docs/module-global.md |
| `/api/auth/logout` | POST | 全局 | 登出（清除cookie） | docs/module-global.md |
| `/api/auth/change-password` | POST | 全局 | 修改个人密码（old_password/new_password，校验 must_change_password 强制改密） | docs/module-global.md |

## 仪表盘

| 端点 | 方法 | 模块 | 描述 | 详情文档 |
|------|------|------|------|----------|
| `/api/dashboard` | GET | 技术图谱 | 首页仪表盘数据（overview + sunburstCharts + questionScores，评分取最高员工得分） | docs/module-portal.md |
| `/api/dashboard/questions/[id]` | GET | 技术图谱 | 单个能力项的明细（员工/供应商/专家得分 + 能力说明 + 关联知识文档） | docs/module-portal.md |

## 供应商

| 端点 | 方法 | 模块 | 描述 | 详情文档 |
|------|------|------|------|----------|
| `/api/vendors` | GET | 技术图谱 | 供应商列表（支持 `?direction=` 方向筛选、`keyword` 搜索公司名/核心产品/核心优势/擅长领域） | docs/module-portal.md |
| `/api/vendors` | POST | 技术图谱 | 新增供应商（admin，含 direction/core_products/core_advantages/rating_basis） | docs/module-portal.md |
| `/api/vendors/[id]` | GET | 技术图谱 | 获取单个供应商详情 | docs/module-portal.md |
| `/api/vendors/[id]` | PUT | 技术图谱 | 更新供应商（admin） | docs/module-portal.md |
| `/api/vendors/[id]` | DELETE | 技术图谱 | 删除供应商（admin） | docs/module-portal.md |

## 专家

| 端点 | 方法 | 模块 | 描述 | 详情文档 |
|------|------|------|------|----------|
| `/api/experts` | GET | 技术图谱 | 专家列表（按密级过滤） | docs/module-portal.md |
| `/api/experts` | POST | 技术图谱 | 新增专家（admin，含 ratings/tags/description） | docs/module-portal.md |
| `/api/experts/[id]` | GET | 技术图谱 | 获取单个专家详情 | docs/module-portal.md |
| `/api/experts/[id]` | PUT | 技术图谱 | 更新专家（admin） | docs/module-portal.md |
| `/api/experts/[id]` | DELETE | 技术图谱 | 删除专家（admin） | docs/module-portal.md |

## 访谈记录

| 端点 | 方法 | 模块 | 描述 | 详情文档 |
|------|------|------|------|----------|
| `/api/interviews` | GET | 调研管理 | 获取访谈记录列表（支持筛选） | docs/module-interview.md |
| `/api/interviews` | POST | 调研管理 | 创建访谈记录 | docs/module-interview.md |
| `/api/interviews/[id]` | GET | 调研管理 | 获取单个访谈记录 | docs/module-interview.md |
| `/api/interviews/[id]` | PUT | 调研管理 | 更新访谈记录 | docs/module-interview.md |
| `/api/interviews/[id]` | DELETE | 调研管理 | 删除访谈记录 | docs/module-interview.md |
| `/api/interviews/manual` | POST | 调研管理 | 手动录入访谈记录（snake_case 字段：employee_name/department/position/answers） | docs/module-interview.md |
| `/api/interviews/parse-word` | POST | 调研管理 | 解析 Word 自评估表，预填员工能力评分（HTML表格模式，v1.11.0） | docs/module-interview.md |
| `/api/interviews/export` | GET | 调研管理 | 导出访谈记录 Markdown（query 控制 summary/scoreTable/scoringStandard/vendor/expert 开关） | docs/module-interview.md |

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
| `/api/generate/update-score` | POST | 调研管理 | 更新指定访谈的打分表（重新生成并回写 rating） | docs/module-interview.md |

## 管理员

| 端点 | 方法 | 模块 | 描述 | 详情文档 |
|------|------|------|------|----------|
| `/api/admin/backfill-ratings` | POST | 技术图谱 | 回填历史评分数据：从score_table_md解析评分写入answers.rating | docs/module-portal.md |
| `/api/admin/seed-capabilities` | POST | 知识库 | 初始化知识库：创建Storage bucket + 按title匹配写入能力说明（幂等） | docs/module-knowledge.md |
| `/api/admin/migrate-categories` | POST | 全局 | 结构变更：合并信创方案到定制开发，迁移评分数据（幂等，v1.7.0） | docs/database.md |
| `/api/admin/batch-update-scores` | POST | 调研管理 | 批量重新生成所有已完成访谈的打分表（SSE流式进度，v1.7.0） | docs/module-interview.md |
| `/api/admin/migrate-remove-circulation` | POST | 全局 | 结构变更：删除流通技术能力项及评分数据（幂等，v1.8.0） | docs/database.md |
| `/api/admin/backup` | GET | 全局 | 一键数据备份：导出6张表JSON+Storage文件为ZIP（v1.7.0） | - |
| `/api/admin/audit-logs` | GET | 全局 | 查询审计日志（action/resource_type/resource_id/user/时间范围分页，v1.13.0） | - |
| `/api/admin/auto-backup` | POST | 全局 | 触发自动备份：距上次备份>24h 则导出并上传 Storage system-backups bucket（v1.13.0） | - |
| `/api/admin/sync-prod` | POST | 全局 | 将生产数据映射写入开发库（ID mapping：prod question UUID → dev UUID） | docs/database.md |

## 用户管理（v1.13.0）

| 端点 | 方法 | 模块 | 描述 | 详情文档 |
|------|------|------|------|----------|
| `/api/users` | GET | 全局 | 获取用户列表（id/username/display_name/role/created_at） | docs/module-global.md |
| `/api/users` | POST | 全局 | 新增用户（username/display_name/role：admin\|manager\|viewer，默认 viewer） | docs/module-global.md |
| `/api/users/[id]` | PUT | 全局 | 更新用户（display_name/role） | docs/module-global.md |
| `/api/users/[id]` | DELETE | 全局 | 删除用户 | docs/module-global.md |

## 知识库（v1.12.4/v1.13.0）

| 端点 | 方法 | 模块 | 描述 | 详情文档 |
|------|------|------|------|----------|
| `/api/capability-descriptions` | GET | 知识库 | 获取能力说明列表（question_id 关联能力项） | docs/module-knowledge.md |
| `/api/capability-descriptions` | POST | 知识库 | upsert 能力说明（question_id/description/level_definitions/typical_cases/key_technologies/security_level） | docs/module-knowledge.md |
| `/api/knowledge-docs` | GET | 知识库 | 获取知识文档列表（分类/密级筛选） | docs/module-knowledge.md |
| `/api/knowledge-docs` | POST | 知识库 | 新增知识文档（wiki/外部链接） | docs/module-knowledge.md |
| `/api/knowledge-docs/[id]` | GET | 知识库 | 获取知识文档详情（含关联能力项） | docs/module-knowledge.md |
| `/api/knowledge-docs/[id]` | PUT | 知识库 | 更新知识文档 | docs/module-knowledge.md |
| `/api/knowledge-docs/[id]` | DELETE | 知识库 | 删除知识文档 | docs/module-knowledge.md |
| `/api/knowledge-stats` | GET | 知识库 | 知识库统计（首页知识速览用，缓存5min） | docs/module-knowledge.md |
| `/api/knowledge-upload` | POST | 知识库 | 上传知识文件并提取内容（mammoth/pdf-parse，入 knowledge-files bucket） | docs/module-knowledge.md |
| `/api/storage/upload-token` | GET | 全局 | 获取 Supabase Storage 直传凭证（bucket=interview-audios，绕过代理层 body 限制） | docs/module-interview.md |

## 报告生成

| 端点 | 方法 | 模块 | 描述 | 详情文档 |
|------|------|------|------|----------|
| `/api/reports` | GET | 报告 | 获取报告列表 | - |
| `/api/reports` | POST | 报告 | 创建报告（返回报告记录） | - |
| `/api/reports/[id]` | DELETE | 报告 | 删除报告 | - |
| `/api/reports/[id]/download` | GET | 报告 | 下载报告文件 | - |
| `/api/reports/generate-excel` | POST | 报告 | 生成员工/供应商/专家能力清单Excel（R1-R3） | - |
| `/api/reports/generate-analysis` | POST | 报告 | 生成公司技术能力分析报告Excel（R4非流式） | - |
| `/api/reports/generate-analysis-stream` | POST | 报告 | 生成公司技术能力分析报告（R4 SSE流式） | - |
