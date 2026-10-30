-- =====================================================================
-- 2026 供应商能力梳理表 · 数据落库脚本（开发/生产环境通用，幂等可重放）
--
-- 依据来源：项目技术管理办公室供应商能力梳理，2026年
-- 产品名称：按公开产品线表述，正式稿以公司供应商能力清单为准
--
-- 评分口径（按供应商市场地位定档，综合产品能力与实施能力）：
--   5 分 = 技术领先市场、全国市场占有率高
--   4 分 = 技术具备一定特点、市场占有率属于主流方案
--   3 分 = 能够在特定市场具备充分的技术能力
--
-- 技术图谱补位 → 能力项 ID 与开发/生产环境一致
--   （注：「数据平台工具」在两环境 UUID 不同，本脚本未使用该能力项）
-- =====================================================================

-- ---------------------------------------------------------------------
-- 一、新增 4 家供应商：腾讯、钉钉（千问办公）、火山引擎、东方国信
-- ---------------------------------------------------------------------
insert into vendors (
  id, company_name, field, direction, core_products, core_advantages,
  rating_basis, ratings, description, security_level, tags, created_at, updated_at
) values
(
  'edc8d08c-2dcc-456a-9068-f82e27db1ce0',
  '腾讯云计算（北京）有限责任公司',
  '云计算、大模型、AI平台、协同办公',
  'AI',
  '腾讯云、混元大模型、腾讯云智能、企业微信',
  '云计算与大模型，政务行业积累',
  '4分（主流方案）：公有云 IaaS 全国第五、AI 云份额第四、MaaS 未进前三，属主流云与大模型方案，非全国领先；混元大模型 Token 调用量位居前列、企业微信协同办公全国第二，均未形成绝对市占率优势。',
  '{"dca2767a-3fbe-4223-8610-442b41ef7aa7": 4, "affdee5c-bcff-451e-a953-3abf168fe94d": 4, "cbc7a03b-4b59-4350-822a-1785c9dd281f": 4, "ed89b2d6-600c-4c84-90ad-65dd9121e6fb": 4}'::jsonb,
  '2026 供应商能力梳理表（项目技术管理办公室，2026年）',
  'internal',
  array['AI'],
  now(),
  now()
),
(
  'bcb1a3ca-8f2e-40b9-9ad9-0e6e80bad73d',
  '钉钉（中国）信息技术有限公司',
  '大模型、智能办公协同、AI应用场景',
  'AI',
  '通义千问、通义垂直模型、钉钉智能办公、AI助理',
  '大模型与智能办公',
  '5分（技术领先、全国市占率高）：阿里云 IaaS 全国第一、AI 云综合份额第一；钉钉协同办公全国第一（28.6%~32.7%）；通义千问 B 端企业办公份额约 62%，Qwen 系列位居国内第一梯队。',
  '{"dca2767a-3fbe-4223-8610-442b41ef7aa7": 5, "cbc7a03b-4b59-4350-822a-1785c9dd281f": 5, "ed89b2d6-600c-4c84-90ad-65dd9121e6fb": 5}'::jsonb,
  '2026 供应商能力梳理表（项目技术管理办公室，2026年）；产品口径：千问办公',
  'internal',
  array['AI'],
  now(),
  now()
),
(
  '166f031c-5027-42dc-9134-550d52419c48',
  '北京火山引擎科技有限公司',
  '大模型、AI平台、数据智能、AI应用',
  'AI',
  '豆包大模型、火山方舟、数据智能开发平台、智能推荐',
  '大模型与数据智能',
  '5分（技术领先、全国市占率高）：中国大模型公有云调用量份额约 49% 居首；Gartner AI 应用开发平台中国第一、全球挑战者象限首位；豆包 C 端份额约 38% 第一。4分（主流方案）：数据智能开发平台属细分能力覆盖，非全国领先方案。',
  '{"dca2767a-3fbe-4223-8610-442b41ef7aa7": 5, "affdee5c-bcff-451e-a953-3abf168fe94d": 5, "cbc7a03b-4b59-4350-822a-1785c9dd281f": 5, "e9ca87e3-8bf9-424e-b601-9d3232e0aaf2": 4}'::jsonb,
  '2026 供应商能力梳理表（项目技术管理办公室，2026年）',
  'internal',
  array['AI'],
  now(),
  now()
),
(
  '2d119b3c-ce3d-4c0f-93d2-10c55b5d2d61',
  '北京东方国信科技股份有限公司',
  '工业互联网、大数据平台、数据治理、数据中台',
  '数据',
  'Cloudiip工业互联网、大数据基础平台、数据中台、数据治理工具',
  '工业互联网与大数据',
  '5分（技术领先、全国市占率高）：Cloudiip 连续 7 年入选工信部工业互联网“双跨”平台并列 A 级（全国第四）；国内唯一承建三大运营商集团级大数据平台，移动银行市占率领先。4分（主流方案）：行业场景与数据应用属特定市场主流方案。',
  '{"8cc7ab2f-b763-475c-870f-968ccb3bda9e": 5, "9fae4f9e-4253-466e-b563-41828c0eec05": 5, "022304bd-78e5-48c9-9654-2b2c0afc684a": 5, "d5240590-1ff5-4846-99fa-9ce87798dad2": 4, "a47d3476-6e79-4095-b479-864c33004259": 4}'::jsonb,
  '2026 供应商能力梳理表（项目技术管理办公室，2026年）',
  'internal',
  array['数据'],
  now(),
  now()
)
on conflict (id) do update set
  company_name = excluded.company_name,
  field = excluded.field,
  direction = excluded.direction,
  core_products = excluded.core_products,
  core_advantages = excluded.core_advantages,
  rating_basis = excluded.rating_basis,
  ratings = excluded.ratings,
  description = excluded.description,
  tags = excluded.tags,
  updated_at = excluded.updated_at;

-- ---------------------------------------------------------------------
-- 二、金蝶：更新既有记录（保留原 id 与联系人），开发环境不存在时插入
-- ---------------------------------------------------------------------
with upsert as (
  update vendors v set
    company_name = '金蝶软件（中国）有限公司',
    field = '企业管理软件、ERP、AI',
    direction = 'AI',
    core_products = '苍穹平台、星瀚/星空ERP、苍穹AI平台',
    core_advantages = '企业经营与财务资深，AI+ERP',
    rating_basis = '5分（技术领先、全国市占率高）：企业级 SaaS ERM 市占率全国第一、连续 22 年中国成长型企业应用软件市占率第一、服务 740 万+ 企业客户，IDC AI-SaaS ERP 份额第一。4分（主流方案）：生产管理为强项但非全国 TOP。3分（特定市场具备充分技术能力）：研发管理、协同办公非其主营。',
    ratings = '{"e3478f99-70ea-4d24-bc92-20195d8e7090": 5, "55da5245-bddd-4ab6-b9b5-2c9477e0ea77": 4, "2d394d87-10c2-4e34-98aa-ab7d4c293eea": 3, "ed89b2d6-600c-4c84-90ad-65dd9121e6fb": 3}'::jsonb,
    description = '2026 供应商能力梳理表（项目技术管理办公室，2026年）。原记录名：金蝶软件有限公司天津分公司；技术图谱补位与评分按 2026 梳理表口径重置。',
    tags = array['AI'],
    updated_at = now()
  where v.company_name in ('金蝶软件有限公司天津分公司', '金蝶软件（中国）有限公司')
  returning v.id
)
insert into vendors (
  id, company_name, field, direction, core_products, core_advantages,
  rating_basis, ratings, description, security_level, tags,
  contact_person, contact_phone, created_at, updated_at
)
select
  '73c68f3c-fb40-4f63-80b9-14c5caeda516',
  '金蝶软件（中国）有限公司',
  '企业管理软件、ERP、AI',
  'AI',
  '苍穹平台、星瀚/星空ERP、苍穹AI平台',
  '企业经营与财务资深，AI+ERP',
  '5分（技术领先、全国市占率高）：企业级 SaaS ERM 市占率全国第一、连续 22 年中国成长型企业应用软件市占率第一、服务 740 万+ 企业客户，IDC AI-SaaS ERP 份额第一。4分（主流方案）：生产管理为强项但非全国 TOP。3分（特定市场具备充分技术能力）：研发管理、协同办公非其主营。',
  '{"e3478f99-70ea-4d24-bc92-20195d8e7090": 5, "55da5245-bddd-4ab6-b9b5-2c9477e0ea77": 4, "2d394d87-10c2-4e34-98aa-ab7d4c293eea": 3, "ed89b2d6-600c-4c84-90ad-65dd9121e6fb": 3}'::jsonb,
  '2026 供应商能力梳理表（项目技术管理办公室，2026年）。原记录名：金蝶软件有限公司天津分公司；技术图谱补位与评分按 2026 梳理表口径重置。',
  'internal',
  array['AI'],
  '杭飞',
  '13920048781',
  now(),
  now()
where not exists (select 1 from upsert);

-- ---------------------------------------------------------------------
-- 三、历史供应商保留：未纳入 2026 梳理表的既有记录仅追加说明，
--    不改动原有评分、方向、核心信息（备份见 backups/vendors-20261030-*.json）
-- ---------------------------------------------------------------------
update vendors
set description = coalesce(
      nullif(btrim(description), ''),
      '历史供应商记录，未纳入 2026 供应商能力梳理表（保留原有评分与信息）。'
    ),
    updated_at = now()
where company_name in (
  '数据易（北京）信息技术有限公司',
  '东华软件股份公司天津分公司',
  '天津航天信息有限公司',
  '新智惠想科技（天津）有限公司',
  '北京和利时集团有限公司',
  '泛微网络科技股份有限公司'
)
and coalesce(direction, '') = '';

-- ---------------------------------------------------------------------
-- 四、新增 4 家供应商（数据/研发/MES实施/其他 方向）
-- ---------------------------------------------------------------------
insert into vendors (
  id, company_name, field, direction, core_products, core_advantages,
  rating_basis, ratings, description, security_level, tags, created_at, updated_at
) values
(
  '1583e7a8-8130-4c78-b47f-6ddc4aba17da',
  '天大智图（天津）科技有限公司',
  '时空大数据、GIS、图数据库、智慧城市数据',
  '数据',
  '时空大数据平台、GIS、智慧城市数据平台',
  '时空数据与GIS',
  '3分（特定市场具备充分技术能力）：OggDB 国产图数据库填补细分空白、为国家级科技型中小企业，时空/GIS 细分领域技术能力充分；但公司体量与市场份额不属于全国主流方案。',
  '{"8cc7ab2f-b763-475c-870f-968ccb3bda9e": 3, "9fae4f9e-4253-466e-b563-41828c0eec05": 3, "022304bd-78e5-48c9-9654-2b2c0afc684a": 3, "d5240590-1ff5-4846-99fa-9ce87798dad2": 3, "93557bfc-1564-43df-b248-5c02e2b1b989": 3}'::jsonb,
  '2026 供应商能力梳理表（项目技术管理办公室，2026年）',
  'internal',
  array['数据'],
  now(),
  now()
),
(
  'd1bc7e72-72d6-4214-bf82-36cbb648edd5',
  '天津耘和智能科技有限公司',
  'MES制造执行、智能制造实施',
  'MES实施',
  'MES制造执行、智能制造方案',
  '制造执行落地',
  '3分（特定市场具备充分技术能力）：核心团队来自用友、鼎捷等，MES/智能制造实施交付能力充分；但自有产品非市场领先，多为集成第三方产品落地。',
  '{"55da5245-bddd-4ab6-b9b5-2c9477e0ea77": 3, "a47d3476-6e79-4095-b479-864c33004259": 3}'::jsonb,
  '2026 供应商能力梳理表（项目技术管理办公室，2026年）',
  'internal',
  array['MES实施'],
  now(),
  now()
),
(
  '1bcd7a89-6e28-4886-8023-4cba74d3fad0',
  '山东山大华天软件股份有限公司',
  '国产CAD、PLM/PDM、研发设计工具',
  '研发',
  '国产CAD、PLM/PDM',
  '国产研发设计工具',
  '5分（技术领先、全国市占率高）：CrownCAD 位列中国 CAD 市场 TOP7（中国厂商 TOP3）、三维 CAD TOP6（中国厂商 TOP2）；整车及零部件 PLM TOP1、新能源 PLM TOP2、装备制造 PLM TOP5；2025 年 PLM 增速 30.9% 领跑，服务 3000+ 制造企业。4分（主流方案）：通用软件开发与信创集成属主流替代方案，非其主营绝对领先领域。',
  '{"2d394d87-10c2-4e34-98aa-ab7d4c293eea": 5, "a8563346-83c6-47b7-8faf-4a3788b88141": 4, "e7a9c1d3-5f2e-4b8a-a6d4-3c1f9e7b2d80": 4}'::jsonb,
  '2026 供应商能力梳理表（项目技术管理办公室，2026年）',
  'internal',
  array['研发'],
  now(),
  now()
),
(
  '6fc0ffa7-a2a2-42ca-a024-a4aa874f5ec6',
  '天津泰达数智科技发展有限公司',
  '低空经济、无人机管理',
  '其他',
  '无人机管理平台、低空经济管理平台',
  '低空经济管理',
  '3分（特定市场具备充分技术能力）：2025-12 取得民航局民用无人驾驶航空器运营合格证，与天津大学共建低空应用云平台，低空细分领域能力充分；市场份额小，属非重点方向。',
  '{"56c531e7-0eae-41be-bffe-b72e984283f1": 3}'::jsonb,
  '2026 供应商能力梳理表（项目技术管理办公室，2026年）',
  'internal',
  array['其他'],
  now(),
  now()
)
on conflict (id) do update set
  company_name = excluded.company_name,
  field = excluded.field,
  direction = excluded.direction,
  core_products = excluded.core_products,
  core_advantages = excluded.core_advantages,
  rating_basis = excluded.rating_basis,
  ratings = excluded.ratings,
  description = excluded.description,
  tags = excluded.tags,
  updated_at = excluded.updated_at;

