# 关键设计决策

> 涉及架构调整或设计讨论时加载此文档。

## 首页布局

- **三列 Grid**：`gridTemplateColumns: '1fr auto 1fr'`
- 中列 `aspect-ratio: 1/1` 自动正方形，技术服务突出
- 左列：规划设计咨询小旭日图 + 运营运维服务小旭日图
- 右列：知识速览面板 + 最新动态面板

## 旭日图

- **字号**：首页大图 11/10px + emphasis；能力清单 8/7px + disabled emphasis
- **定位**：ECharts 绝对定位铺满灰色框，标题浮层半透明覆盖在图表上方
- **颜色**：4/5级绿色系，1-3级橙红色系

## 能力清单双维度

- **按能力**：表格内联人员评分 + 可展开详情
- **按人员**：左右分栏选人查分

## 评分聚合

- **公司能力** = 各能力项得分最高员工的得分
- **大类均分** = 该大类下所有能力项公司得分的平均值
- **未收集信息** = 不打分（不计入统计）
- **评分标签**：大类汇总用"能力均分"；单个能力项用"最高分"

## 评分数据来源

- 优先 `answers.rating`，回退 `score_table_md` 解析
- 生成评分表时自动回写 rating
- 手动评分覆盖：`applyManualRatingsToScoreTable()` 将 answers 中的手动评分覆盖到打分表Markdown，标注"(手动评分)"

## 打分表生成

- has_rating=false 的问题不出现在打分表中（如"工作背景与职责"、"其他"）
- 两路由共用 `score-prompt.ts` 模块，统一 prompt 和解析逻辑
- 生成步骤拆分为 `generate-steps.ts` 独立函数
- "生成打分表"按钮有二次确认弹窗

## 首页缓存

- dashboard + knowledge-stats 内存缓存5分钟
- 数据变更时主动清除（create/update/delete 操作后 clearCache）

## 录音

- Opus 16kbps 单声道 16kHz，15分钟≈1.8MB，分片10s
- 上传：5分钟超时，直传 Supabase Storage（解决代理413问题）
- 错误提示含可能原因

## 知识库

- **文档类型**：wiki(自建Markdown)、extracted(文件提取)、link(外部链接)、file(纯文件)
- **知识分类**：knowledge_category: 工作方法/相关案例/政策标准/其他资料
- **文件上传限制**：仅 .docx/.pdf/.md，50MB上限
- **能力说明 upsert**：ON CONFLICT (question_id) DO UPDATE，每个能力项只有一条说明

## 导航栏

- 核心功能 + 常用工具统一 14px 字号
- 即将上线项灰色降级

## 架构约定（v1.6.0）

- **共享打分模块**：`score-prompt.ts` 统一 generate/update-score 两路由
- **生成步骤拆分**：`generate-steps.ts` 独立函数（下载音频→ASR转写→纪要流→打分表流→保存）
- **结构化日志**：`createLogger(recordId)` 所有后端日志自动带 recordId 前8位前缀
- **前端数据加载**：`useApi<T>()` hook 统一 useState+useCallback+useEffect 模式
