-- ============================================================
-- 修复：向生产库补齐「泛微网络科技股份有限公司」供应商记录
-- ============================================================
-- 背景：v1.12.1 会话声称"dev/prod 双库同步"，但实际 prod 库
--       缺少泛微记录（seed 脚本第三段仅 UPDATE 已存在历史供应商，
--       不 INSERT 缺失行，导致 dev/prod 供应商数据不一致）。
-- 影响：生产环境首页旭日图供应商层缺少泛微的"协同办公"评分(3)贡献。
-- 执行环境：生产数据库（prod Supabase SQL Editor 或 psql）
-- 幂等：WHERE NOT EXISTS 保证可重复执行，已存在则跳过
-- 验证：执行后 SELECT count(*) FROM vendors WHERE company_name = '泛微网络科技股份有限公司' 应返回 1
-- ============================================================

INSERT INTO vendors (
  company_name, qualification, field, direction,
  core_products, core_advantages, rating_basis,
  ratings, tags, description,
  contact_person, contact_phone, security_level
)
SELECT
  '泛微网络科技股份有限公司',
  'C级',
  'OA系统',
  '',
  'e-cology数智化运营平台、e-office移动办公平台、eteams SaaS云办公、e-nation政务信创协同平台、Xiaoe.AI数智大脑',
  '协同管理软件龙头，A股唯一主板OA标的，国内市占率23%行业第一，服务8.5万+组织覆盖87个行业，腾讯战略投资',
  '5分（技术领先、全国市占率高）：协同管理软件领域唯一主板上市企业、唯一国家规划布局内重点软件企业，国内协同办公市占率23%位居第一，服务8.5万+中大型组织覆盖87个行业；毛利率93%+居A股计算机板块第一梯队。',
  '{"ed89b2d6-600c-4c84-90ad-65dd9121e6fb": 3}'::jsonb,
  '["协同办公"]'::text[],
  '历史供应商记录，未纳入 2026 供应商能力梳理表（保留原有评分与信息）。',
  '房君',
  '18920798811',
  'internal'
WHERE NOT EXISTS (
  SELECT 1 FROM vendors WHERE company_name = '泛微网络科技股份有限公司'
);
