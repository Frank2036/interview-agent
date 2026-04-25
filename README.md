# 天智院技术管理门户

**版本**: 1.6.0

基于公司技术能力图谱（43项能力评估体系），提供技术能力全景可视化、员工能力评估与缺口分析、知识库管理、调研访谈等核心功能。

## 快速开始

```bash
pnpm install        # 安装依赖
pnpm dev            # 启动开发服务器（端口 5000）
pnpm build          # 生产构建
pnpm start          # 启动生产服务器
pnpm lint           # ESLint 检查
pnpm ts-check       # TypeScript 类型检查
```

## 技术栈

Next.js 16 (App Router) | React 19 | TypeScript 5 | Tailwind CSS 4 | ECharts | Supabase (PostgreSQL + Storage) | coze-coding-dev-sdk (LLM + ASR) | mammoth + pdf-parse

## 项目文档

| 文档 | 说明 |
|------|------|
| [AGENTS.md](./AGENTS.md) | 项目全貌、模块索引、开发规范（主要参考） |
| [spec.md](./spec.md) | 产品规格说明书 |
| [upgrade-plan.md](./upgrade-plan.md) | 版本升级记录与计划 |
| [docs/](./docs/) | 模块详情、API索引、数据库、评分标准 |
