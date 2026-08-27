import { buildDoc } from './build-doc.js';
import { h1, h2, h3, p, blank, dataTable } from './generate-doc-helper.js';
import { CAPABILITY_LIST } from './capability-list.js';

// ============ 需求分析报告 ============
const SECTIONS = [];

// ============ 一、项目背景 ============
SECTIONS.push(h1('一、项目背景'));
SECTIONS.push(p('随着公司技术服务体系日益庞大、能力构成日趋复杂，传统以"人工台账 + 纸质访谈"为主的技术能力管理方式已难以满足精细化运营的需要。主要痛点集中体现在以下方面：'));
SECTIONS.push(blank());

SECTIONS.push(h2('（一）能力资产缺乏统一视图'));
SECTIONS.push(p('公司技术能力覆盖规划设计、技术服务、运营运维三大类共37项细分能力，长期以来缺乏统一的能力图谱和数字化呈现手段。能力分布散落于员工档案、项目台账、专家个人介绍中，难以快速回答"公司有哪些能力"、"某项能力当前由谁具备"、"能力缺口在哪里"等高频问题。'));

SECTIONS.push(h2('（二）员工能力评估依赖线下流程'));
SECTIONS.push(p('原访谈评估流程依赖线下约访、人工记录、人工打分，访谈纪要与打分表以 Word/Excel 形式分散保存，缺乏结构化沉淀。同一员工多次评估结果难以纵向对比，不同评估者之间的尺度也难以统一，导致评估结果在管理决策中的可信度受限。'));

SECTIONS.push(h2('（三）能力调研与人才培养脱节'));
SECTIONS.push(p('访谈获取的能力信息与人才培养、知识库建设、项目调度之间缺少联动机制。访谈数据无法自动汇总为可视化报表，无法直接支撑"短板补齐"、"梯队建设"等管理动作，知识库与评估数据长期割裂。'));

SECTIONS.push(h2('（四）系统化支撑工具缺位'));
SECTIONS.push(p('随着管理粒度不断细化，原有零散的小工具已无法承载"可视化 + 数据沉淀 + 协同共享"的复合需求，亟需建设一套集能力全景展示、访谈调研、知识沉淀、数据导出于一体的统一门户。'));

SECTIONS.push(blank());

// ============ 二、建设目标 ============
SECTIONS.push(h1('二、建设目标'));
SECTIONS.push(p('天智院技术管理门户旨在打造公司技术能力的"数字底座"，围绕"看得清、评得准、补得上、用得活"四个核心目标进行建设：'));
SECTIONS.push(blank());

SECTIONS.push(h2('（一）看得清——能力全景可视化'));
SECTIONS.push(p('以旭日图为核心可视化手段，将公司37项能力按"大类—子类—能力项"三级层次结构清晰呈现。首页驾驶舱可一眼看出技术服务整体能力分布与短板领域；能力清单页支持按能力、按人员双维度钻取。'));

SECTIONS.push(h2('（二）评得准——结构化访谈与AI辅助'));
SECTIONS.push(p('基于录音与AI自动转写、生成访谈纪要与打分表，配合5级评分标准（含咨询类、技术类、运维类差异化判定规则），保证评估过程的结构化与评估尺度的统一性。支持手动录入与 Word 自评估表自动解析，覆盖在线、离线两种评估场景。'));

SECTIONS.push(h2('（三）补得上——缺口分析与建议'));
SECTIONS.push(p('基于"公司能力=各能力项最高员工得分"的聚合规则，自动识别能力短板与缺口，辅助管理者制定人才培养与外部资源引入决策。'));

SECTIONS.push(h2('（四）用得活——知识沉淀与数据导出'));
SECTIONS.push(p('配套能力说明、Wiki 文档、外部链接、文件上传四类知识库，并支持按"能力说明 + 知识文档"反查任意能力项的沉淀成果。提供访谈纪要、打分表、评分标准、供应商/专家能力的批量导出，便于离线分析与汇报。'));
SECTIONS.push(blank());

// ============ 三、需求分析 ============
SECTIONS.push(h1('三、需求分析'));
SECTIONS.push(p('本章节从用户角色、业务场景、功能需求三个维度展开分析，作为后续设计开发的依据。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（一）用户角色'));
SECTIONS.push(p('系统服务于两类用户角色：'));
SECTIONS.push(blank());
SECTIONS.push(dataTable(
  ['角色', '典型用户', '主要职责', '权限范围'],
  [
    ['管理员', '技术管理者、调研组织者', '组织访谈、查看/编辑所有数据、管理知识库、导出分析报告', '全模块读写权限，包括调研管理、问题管理、数据维护'],
    ['只读用户', '部门负责人、外部专家、合作方', '浏览能力图谱、查看访谈记录、阅读知识库', '首页、能力清单、知识库、报告生成的只读访问'],
  ],
  [12, 20, 38, 30],
));
SECTIONS.push(blank());

SECTIONS.push(h2('（二）核心业务场景'));
SECTIONS.push(blank());
SECTIONS.push(h3('1. 能力盘点与对外展示'));
SECTIONS.push(p('管理者在年度技术规划、客户高层拜访、技术资质申报等场景下，需要快速输出公司能力图谱与人员能力清单。本系统提供首页大屏与能力清单页两类视图，支持一键导出为 Markdown 文件用于汇报材料编写。'));
SECTIONS.push(blank());
SECTIONS.push(h3('2. 员工能力评估'));
SECTIONS.push(p('面向公司全员开展技术能力评估。管理员通过系统创建访谈，调研人员在现场完成录音，系统自动转写并由AI生成访谈纪要、能力打分表；评估人员可在线校核、保存归档。支持手动录入与 Word 自评估表批量导入，覆盖不便录音或需快速评估的场景。'));
SECTIONS.push(blank());
SECTIONS.push(h3('3. 供应商/专家能力登记'));
SECTIONS.push(p('针对外部合作供应商与外部专家，按相同37项能力维度进行能力登记与等级评定，便于项目调度时快速匹配外部资源。'));

SECTIONS.push(blank());
SECTIONS.push(h3('4. 知识沉淀与复用'));
SECTIONS.push(p('评估过程中产生的访谈纪要、打分表与能力说明，可关联至知识库；同时支持 Wiki、外部链接、文档上传等多形态知识沉淀，构建围绕能力的知识网络。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（三）功能需求'));
SECTIONS.push(p('系统功能按一级目录划分为五大模块，共涵盖37项能力评估、4类报告生成、4类知识库内容形态。功能清单详见附录A。'));
SECTIONS.push(blank());

SECTIONS.push(h3('1. 技术图谱首页'));
SECTIONS.push(p('首页驾驶舱采用三列布局：左列为规划设计咨询与运营运维服务两个小旭日图，中列为突出展示的技术服务大旭日图，右列为知识速览与最新动态面板。支持响应式布局，桌面与平板均可清晰浏览。'));
SECTIONS.push(blank());

SECTIONS.push(h3('2. 能力清单页'));
SECTIONS.push(p('能力清单页提供员工、供应商、专家三类对象的Tab切换。每Tab下支持按能力、按人员双维度查询：'));
SECTIONS.push(blank());
SECTIONS.push(p('① 按能力维度：以能力项为行、人员得分为列，展示当前所有人员的评分；展开行可查看具体人员的细节。'));
SECTIONS.push(p('② 按人员维度：左右分栏，左侧选人，右侧显示该人员的全部37项能力得分。'));
SECTIONS.push(blank());
SECTIONS.push(p('页面顶部提供单大类旭日图，可下钻到子类、能力项层级。'));
SECTIONS.push(blank());

SECTIONS.push(h3('3. 知识库'));
SECTIONS.push(p('知识库包括以下功能：'));
SECTIONS.push(blank());
SECTIONS.push(p('① 能力说明：每个能力项维护一条说明（Upsert），描述能力定义、评估要点、典型场景。'));
SECTIONS.push(p('② Wiki 文档：以 Markdown 形式沉淀结构化知识。'));
SECTIONS.push(p('③ 外部链接：登记可参考的外部资源 URL。'));
SECTIONS.push(p('④ 文件上传：支持 .docx、.pdf、.md 三类文档，文件大小上限50MB，自动提取文本内容便于检索。'));
SECTIONS.push(blank());
SECTIONS.push(p('知识按"工作方法/相关案例/政策标准/其他资料"四类分类管理，支持密级管理。'));
SECTIONS.push(blank());

SECTIONS.push(h3('4. 调研访谈'));
SECTIONS.push(p('调研模块是本系统的核心数据生产环节，主要能力包括：'));
SECTIONS.push(blank());
SECTIONS.push(p('① 访谈调研：在线创建访谈，支持录音（Opus 16kbps 单声道），AI 自动转写与生成纪要、打分表。'));
SECTIONS.push(p('② 访谈记录：对历史访谈进行查看、编辑、补充信息、更新打分表。'));
SECTIONS.push(p('③ 问题管理：维护37项能力评估问题的题面、类别、评分标准。'));
SECTIONS.push(p('④ 手动录入：在不便录音的场景下直接填写评分，支持 Word 自评估表批量导入。'));
SECTIONS.push(p('⑤ 离职标记：对已离职/转岗员工进行标记，已离职数据不参与首页评分聚合，但保留在记录列表中可查看。'));
SECTIONS.push(blank());

SECTIONS.push(h3('5. 报告生成与导出'));
SECTIONS.push(p('系统支持四类报告生成与五类数据导出：'));
SECTIONS.push(blank());
SECTIONS.push(p('① 报告：能力评估总览、访谈汇总、缺口分析、知识库概览。'));
SECTIONS.push(p('② 导出：访谈纪要、打分表、评分标准、供应商能力、专家能力，均以 Markdown 格式批量导出，便于二次加工。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（四）非功能需求'));
SECTIONS.push(blank());
SECTIONS.push(h3('1. 性能需求'));
SECTIONS.push(p('首页与知识库统计 API 设置5分钟内存缓存，减少数据库往返；长列表页面采用按需加载；录音文件采用 Opus 16kbps 压缩以减小体积。'));
SECTIONS.push(blank());

SECTIONS.push(h3('2. 安全需求'));
SECTIONS.push(p('① 认证：所有 API（除登录、首页驾驶舱）均需经过 JWT/Token 校验，未授权返回401。'));
SECTIONS.push(p('② 角色控制：写操作需校验管理员角色，只读用户返回403。'));
SECTIONS.push(p('③ 文件访问：所有上传文件以私有桶存储，访问时返回签名 URL，有效期受限。'));
SECTIONS.push(p('④ 录音权限：浏览器端通过 Permissions-Policy 限制录音功能仅同源可用。'));
SECTIONS.push(blank());

SECTIONS.push(h3('3. 可用性需求'));
SECTIONS.push(p('① 录音上传：采用分片上传（10秒一片），单次上传5分钟超时；超过阈值的录音采用 Supabase Storage 直传方案，避免反向代理413问题。'));
SECTIONS.push(p('② 错误提示：所有接口错误信息明确给出可能原因，避免用户在排查时反复尝试。'));
SECTIONS.push(blank());

SECTIONS.push(h3('4. 兼容性需求'));
SECTIONS.push(p('支持桌面端 Chrome/Edge/Firefox/Safari 最新两个大版本；平板端主流浏览器；不支持 IE。'));
SECTIONS.push(blank());

SECTIONS.push(h2('（五）数据需求'));
SECTIONS.push(p('系统核心数据包括37项能力评估问题（含题面、类别、评分标准）、访谈记录（含录音、纪要、打分表、评分）、知识文档、用户账号、登录凭证。其中：'));
SECTIONS.push(blank());
SECTIONS.push(p('① 问题分类采用"大类—子类—能力项"三级结构（3大类8子类共37项）。'));
SECTIONS.push(p('② 访谈记录的评分以 JSON 形式存储（key 为问题ID），便于多维度查询与聚合。'));
SECTIONS.push(p('③ 用户表同时支持"管理员"与"只读用户"两种角色，由密码自动识别角色。'));
SECTIONS.push(blank());

// ============ 四、可行性分析 ============
SECTIONS.push(h1('四、可行性分析'));
SECTIONS.push(blank());
SECTIONS.push(h2('（一）技术可行性'));
SECTIONS.push(p('系统采用业界成熟的 Next.js + React + TypeScript 技术栈，可视化层使用 ECharts（旭日图能力成熟），AI 能力由豆包/DeepSeek/Kimi 等大模型提供，数据存储与文件托管由 Supabase（PostgreSQL + Storage）统一承载，技术路线清晰、风险可控。'));
SECTIONS.push(blank());
SECTIONS.push(h2('（二）业务可行性'));
SECTIONS.push(p('业务需求已在公司内部多轮调研中明确，37项能力维度来源于实际技术服务体系；访谈流程已在小范围试用并持续打磨3个月以上，规则与标准稳定。'));
SECTIONS.push(blank());
SECTIONS.push(h2('（三）数据可行性'));
SECTIONS.push(p('现有能力台账、访谈记录、专家档案可作为初始数据源；知识库初期由管理员组织统一录入，后期由业务沉淀自然增长。'));
SECTIONS.push(blank());
SECTIONS.push(h2('（四）运行可行性'));
SECTIONS.push(p('系统采用浏览器/服务器架构，对客户端无特殊要求；管理员侧只需一台能访问互联网的电脑即可使用全部功能，符合现有办公条件。'));

// ============ 五、建设计划 ============
SECTIONS.push(blank());
SECTIONS.push(h1('五、建设计划'));
SECTIONS.push(p('系统自v1.0发布以来已完成多次迭代，核心功能稳定可用。后续计划重点完善数据可视化深度、知识库运营机制、外部资源接入三个方向，持续支撑公司技术管理工作。'));
SECTIONS.push(blank());

// ============ 附录 ============
SECTIONS.push(blank());
SECTIONS.push(h1('附录A：能力清单（37项）'));
SECTIONS.push(p('本附录列出系统当前覆盖的全部37项能力评估项，按"大类—子类—能力项"三级层次组织。'));
SECTIONS.push(blank());

const capHeaders = ['大类', '子类序号', '能力项', '能力描述'];
const capRows = CAPABILITY_LIST.map(([cat, idx, name, desc]) => [cat, idx, name, desc]);
SECTIONS.push(dataTable(capHeaders, capRows, [10, 12, 25, 53]));

// ============ 生成 ============
buildDoc({
  coverTitle: '天智院技术管理门户',
  coverSubtitle: '需求分析报告',
  docNo: 'TZ-PORTAL-REQ-2026-001',
  dateStr: '2026年7月',
  docTitle: '天智院技术管理门户 · 需求分析报告',
  sections: SECTIONS,
  tocItems: [
    { title: '一、项目背景' },
    { title: '二、建设目标' },
    { title: '三、需求分析' },
    { title: '四、可行性分析' },
    { title: '五、建设计划' },
    { title: '附录A：能力清单（37项）' },
  ],
  outPath: '/workspace/projects/public/docs/技术管理门户-需求分析报告.docx',
});