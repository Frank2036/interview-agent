-- =====================================================================
-- 《【汇总】供应商能力征集表 V2.0-202611》增量落库脚本（开发/生产环境通用，幂等可重放）
--
-- 依据来源：《【汇总】供应商能力征集表V2.0-202611(1).xlsx》
--   表一 基础信息 —— 服务能力说明、产品清单与报价、案例、联系人、规模、合作情况
--   表二 技术能力 —— 供应商自评勾选（√）或填写具体产品/方案名称
--
-- 本次范围（经确认）：
--   一、新增：北京万物智见科技有限公司（表二 24 项）
--   二、更新：北京东方国信科技股份有限公司（新增 14 项，原有 5 项保留）
--   友虹（北京）、天津小多、智生诚(天津) 本次不纳入
--
-- 评分口径（与 seed-vendors-2026.sql 保持一致）：
--   5 分 = 技术领先市场、全国市场占有率高
--   4 分 = 技术具备一定特点、市场占有率属于主流方案
--   3 分 = 能够在特定市场具备充分的技术能力
--   本次新增能力项统一按 3 分定档：来源为供应商表二自评（仅标注"具备该能力"，
--   无市占率/市场地位佐证），故不超过 3 分；低于 3 分水平的不录入。
--
-- 技术图谱补位 → 能力项 UUID 在两环境存在差异，实测 4 项不同：
--   数据平台工具 / 安全与治理 / 网络与连接设施 / 计算与存储设施
--   故本脚本不写死 UUID，一律按【能力项标题】动态关联 interview_questions 取 ID，
--   双环境通用。数据平台工具不在本次征集表表二列中，故不纳入评分。
--
-- 执行：开发环境与生产环境各执行一次；均使用 jsonb 合并语义，不破坏既有评分。
-- =====================================================================

-- ---------------------------------------------------------------------
-- 一、新增：北京万物智见科技有限公司
-- ---------------------------------------------------------------------
with cap(title, score) as (
  values
    ('AI导入咨询', 3),
    ('数据治理咨询', 3),
    ('采集技术', 3),
    ('存储技术', 3),
    ('数据治理', 3),
    ('数据应用', 3),
    ('计算与存储设施', 3),
    ('安全与治理', 3),
    ('AI模型算法', 3),
    ('AI平台工具', 3),
    ('AI数据和知识管理', 3),
    ('AI应用场景', 3),
    ('政府与公共事业应用', 3),
    ('办公软件和专用系统', 3),
    ('共性平台', 3),
    ('其它', 3),
    ('政府和公共事业', 3),
    ('制造企业', 3),
    ('能源行业', 3),
    ('其他行业', 3),
    ('系统集成', 3),
    ('软件开发', 3),
    ('信创改造', 3),
    ('运维服务', 3)
),
r as (
  select jsonb_object_agg(q.id, c.score::int) as ratings,
         count(*)::int as matched
  from cap c
  join interview_questions q on q.title = c.title
),
src as (
  select
    '31619603-a0d6-4583-981e-1bd9c3ba2c0e'::text as id,
    '北京万物智见科技有限公司'::text as company_name,
    null::text as qualification,
    '工业AI辅助检测、数据集成与治理、大模型本地化'::text as field,
    '薛有光'::text as contact_person,
    '13910831455'::text as contact_phone,
    '47729496@qq.com'::text as contact_email,
    '能源公司：天然气数字化与智能化决策系统开发；能源公司：大数据计算与管理平台技术开发；电力公司：接收站数字化交付管理平台研发；船舶公司：无损检测智能评片系统；能源公司：集团供应链数据治理；锅炉集团：超声无损检测智能评判系统'::text as cases,
    '2026 供应商能力征集表V2.0（2026-11 收集）。服务区域：以北京团队为基础，按项目需求开展跨区域实施与远程支持；服务行业：能源、制造、政务及检测机构。核心能力：数据集成与治理、工业AI辅助检测、大模型本地化、知识库与智能体、系统集成、定制开发及平台运维。企业规模：注册资本300万元，员工20人；本地对接：北京市朝阳区北辰汇宾大厦A座1105，可提供软件部署、接口对接、培训及远程技术支持；是否有过合作：无；推荐人：吴静诚。'::text as description,
    '数智平台与数据治理服务（50万元）；大模型本地化与RAG／智能体（30万元）；RT射线AI辅助评片系统（60万元）；UT/PAUT超声智能分析方案（80万元）；机器人检测协同集成方案；系统集成、定制开发及运维'::text as core_products,
    '工业AI辅助检测（RT射线／UT超声）自研算法模型 + 自研AI算法平台 + RAG知识库，数据中台／AI中台能力完整（流批一体、数据仓库、数据湖、实时计算、元数据／质量／血缘）；国产信创适配（Hadoop／Spark／Hive／国产数据库迁移与算力适配）'::text as core_advantages,
    '3分（能够在特定市场具备充分的技术能力）：依据《供应商能力征集表V2.0-202611》表二自评，24 项均填写了具体产品／方案，覆盖 AI 导入与数据治理咨询、数据管理、基础设施、AI、应用系统、行业方案、定制开发与运维服务，统一按具备级 3 分定档。虽在工业无损检测 AI 与数据治理方向产品化较完整且有 6 个行业案例，但公司规模 20 人、项目金额 60~80 万元量级，无市场地位佐证，故不超过 3 分。'::text as rating_basis,
    'internal'::text as security_level,
    array['AI','数据治理']::text[] as tags,
    'AI'::text as direction
),
upd as (
  update vendors v set
    company_name = src.company_name,
    qualification = src.qualification,
    field = src.field,
    contact_person = src.contact_person,
    contact_phone = src.contact_phone,
    contact_email = src.contact_email,
    ratings = r.ratings,
    tags = src.tags,
    cases = src.cases,
    description = src.description,
    security_level = src.security_level,
    direction = src.direction,
    core_products = src.core_products,
    core_advantages = src.core_advantages,
    rating_basis = src.rating_basis,
    updated_at = now()
  from src cross join r
  where v.company_name = src.company_name
  returning v.id
)
insert into vendors (
  id, company_name, qualification, field, contact_person, contact_phone, contact_email,
  ratings, tags, cases, description, security_level, direction,
  core_products, core_advantages, rating_basis, created_at, updated_at
)
select
  src.id, src.company_name, src.qualification, src.field, src.contact_person,
  src.contact_phone, src.contact_email, r.ratings, src.tags, src.cases, src.description,
  src.security_level, src.direction, src.core_products, src.core_advantages,
  src.rating_basis, now(), now()
from src
cross join r
where not exists (select 1 from upd);

-- ---------------------------------------------------------------------
-- 二、更新：北京东方国信科技股份有限公司
--   保留原有 5 项评分（采集/存储/数据治理 5 分、数据应用/制造企业 4 分），
--   新增 14 项按 3 分定档；使用 jsonb 合并语义，
--   不影响生产环境已存在的「数据平台工具」评分（本次征集表无该列，故不纳入）。
--   同时补全联系人（征集表）与案例（滨海建投集团驾驶舱一期项目）。
-- ---------------------------------------------------------------------
with cap(title, score) as (
  values
    ('采集技术', 5),
    ('存储技术', 5),
    ('数据治理', 5),
    ('数据应用', 4),
    ('制造企业', 4),
    ('计算与存储设施', 3),
    ('网络与连接设施', 3),
    ('安全与治理', 3),
    ('AI数据和知识管理', 3),
    ('AI应用场景', 3),
    ('政府与公共事业应用', 3),
    ('政府和公共事业', 3),
    ('能源行业', 3),
    ('金融行业', 3),
    ('其他行业', 3),
    ('系统集成', 3),
    ('软件开发', 3),
    ('信创改造', 3),
    ('运维服务', 3)
),
r as (
  select jsonb_object_agg(q.id, c.score::int) as ratings
  from cap c
  join interview_questions q on q.title = c.title
)
update vendors v set
  ratings = coalesce(v.ratings, '{}'::jsonb) || r.ratings,
  contact_person = '冯荣利',
  contact_phone = '18622946392',
  contact_email = 'fengrongli@bonc.com.cn',
  cases = '滨海建投集团驾驶舱一期项目',
  description = '2026 供应商能力梳理表（项目技术管理办公室，2026年）；2026 供应商能力征集表V2.0（2026-11 收集）补充：企业规模 大型，天津有本地服务团队；是否有过合作：有（滨海建投集团驾驶舱一期项目）；推荐人：华鹏。',
  rating_basis = '5分（技术领先、全国市占率高）：Cloudiip 连续 7 年入选工信部工业互联网“双跨”平台并列 A 级（全国第四）；国内唯一承建三大运营商集团级大数据平台，移动银行市占率领先。4分（主流方案）：行业场景与数据应用属特定市场主流方案。3分（能够在特定市场具备充分的技术能力）：新增 14 项依据《供应商能力征集表V2.0-202611》表二供应商自评勾选，来源仅标注“具备该能力”、无市场地位与市占率佐证，统一按 3 分定档。',
  updated_at = now()
from r
where v.company_name = '北京东方国信科技股份有限公司';

-- ---------------------------------------------------------------------
-- 三、校验
-- ---------------------------------------------------------------------
SELECT company_name,
       jsonb_object_length(ratings) AS 能力项数,
       contact_person, contact_phone, contact_email,
       direction, tags,
       left(coalesce(cases,''), 40) AS cases
FROM vendors
WHERE company_name IN ('北京东方国信科技股份有限公司', '北京万物智见科技有限公司')
ORDER BY company_name;

-- 逐项列出东方国信评分（核对保留项 + 新增项）
SELECT t.title, r.value AS 评分
FROM vendors v
CROSS JOIN LATERAL jsonb_each_text(v.ratings) r
JOIN interview_questions t ON t.id = r.key
WHERE v.company_name = '北京东方国信科技股份有限公司'
ORDER BY r.value::int DESC, t.title;
