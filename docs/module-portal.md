# 技术图谱层

> 修改此层文件仅影响技术图谱相关页面，不影响调研管理功能。

## 文件清单

| 文件 | 职责 | 行数 |
|------|------|------|
| `src/app/page.tsx` | 首页驾驶舱：三旭日图+指标栏+缺口TOP5+覆盖情况+最新动态 | ~300 |
| `src/app/api/dashboard/route.ts` | 仪表盘API：聚合问题分类、评分计算、旭日图数据、概览指标 | ~200 |
| `src/app/capability-analysis/page.tsx` | 能力分析页：员工/供应商/专家三Tab、旭日图、缺口列表、评分表 | ~350 |
| `src/components/portal/capability-detail-panel.tsx` | 能力详情侧边栏：概念说明、评分概览、分布、员工列表 | ~200 |

## 依赖的外部模块

- `lib/api.ts` → `request()` 加载仪表盘数据
- `hooks/use-auth.tsx` → `useAuth()` 等待认证后加载数据
- `lib/types.ts` → `RATING_DESCRIPTIONS` 评分标准描述

## 影响范围

- 修改此层文件 **不影响** 调研管理层（访谈/记录/问题管理）
- 修改 `dashboard/route.ts` 的数据结构时，需同步检查 `page.tsx` 和 `capability-analysis/page.tsx` 的类型定义

## 首页功能细节

### 驾驶舱指标栏
- 能力项总数 43
- 已调研员工数（实际值）+ 完成率（÷30，环形进度条）
- 已调研供应商 0（完成率留空）
- 已调研外部专家 0（完成率留空）

### 三个旭日图
- **规划设计咨询**（7项）：2层结构（大类→能力项）
- **技术服务**（33项）：3层结构（大类→子类→能力项）
- **运营运维服务**（3项）：2层结构（大类→能力项）
- 评分颜色映射：绿=高分(4-5)，黄=中分(3)，橙=低分(2)，红=极低(1)，灰=无数据(0)
- 点击能力项弹出 CapabilityDetailPanel 侧边栏

### 底部信息栏
- 缺口TOP5：均分<3的能力项，按分值升序排列
- 覆盖情况：已覆盖/缺口(<3分)/未覆盖(无评分) + 团队均分
- 最新动态：最近5条已完成的访谈记录

## 能力分析页功能细节

### 员工能力分析Tab
- 大类概览卡片（可点击筛选）
- 整体旭日图（三个大类合并）
- 缺口分析：缺口项+建议行动（内部培养/引入专家/采购供应商）
- 全部能力项评分表（大类/子类/能力项/均分/等级/已评人数）
- 评分标准说明

### 供应商/专家Tab
- 预留占位，暂未开放

## 界面风格

- 深色驾驶舱背景：`linear-gradient(180deg, #0f172a, #1e293b)`
- 卡片背景：`rgba(30,41,59,0.6~0.8)`，边框 `rgba(148,163,184,0.12)`
- 三大类主题色：规划设计咨询=#a78bfa(紫)，技术服务=#22d3ee(青)，运营运维=#fb923c(橙)

## API端点

| 端点 | 方法 | 说明 | 返回数据 |
|------|------|------|----------|
| `/api/dashboard` | GET | 仪表盘数据（需认证） | overview, sunburstCharts, categories, gapTop5, recentActivity, questionScores |

### Dashboard API 返回结构

```typescript
{
  overview: {
    totalCapabilities: number;      // 能力项总数(43)
    totalInterviewed: number;       // 已调研员工数
    employeeCompletionRate: number; // 员工完成率(%)
    supplierCount: number;          // 已调研供应商(0)
    expertCount: number;            // 已调研外部专家(0)
    avgScore: number;               // 团队均分
    gapCount: number;               // 缺口数(<3分)
    uncoveredCount: number;         // 未覆盖数(无评分)
  };
  sunburstCharts: SunburstChart[];  // 3个旭日图数据
  categories: Category[];           // 分类列表(供详情面板使用)
  gapTop5: GapItem[];               // 缺口TOP5
  recentActivity: ActivityItem[];   // 最新动态
  questionScores: Record<string, QuestionScoreDetail>;  // 各问题评分详情
}
```

## 数据库命名差异兼容

Dashboard API 兼容开发/生产环境不同的 category 字段命名：

| 环境 | 示例 | 处理方式 |
|------|------|----------|
| 开发 | "基础设施"、"数据管理" | 直接使用 |
| 生产 | "技术能力-基础设施"、"技术能力-数据管理" | `getSubCategoryName()` 去除"技术能力-"前缀 |

- `getMajorCategory()` 使用 `TECH_SERVICE_SUBS` 数组同时匹配两种命名
- 生产环境额外有"工作背景与职责"和"其他"分类，通过 `EXCLUDED_CATEGORIES` 排除
