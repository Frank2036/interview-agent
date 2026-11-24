-- ============================================================
-- 更新「数据平台工具」评分：5 位员工各 2 分
-- 能力项 UUID（prod）: 43cb3b39-511b-4b81-bdcf-cc1047c84926
-- 执行环境：生产数据库（prod Supabase SQL Editor）
-- 使用 jsonb || 合并，只新增/覆盖该能力项，不影响其他评分
-- ============================================================

-- 吴静诚
UPDATE interview_records
SET answers = answers || '{"43cb3b39-511b-4b81-bdcf-cc1047c84926": {"rating": 2, "knowledgeExperience": ""}}'::jsonb,
    updated_at = now()
WHERE id = '4580264e-85bf-4519-b4ac-cb288f7a219a';

-- 孙强
UPDATE interview_records
SET answers = answers || '{"43cb3b39-511b-4b81-bdcf-cc1047c84926": {"rating": 2, "knowledgeExperience": ""}}'::jsonb,
    updated_at = now()
WHERE id = '3a7ea51a-1718-4f47-90d4-a80feeb37103';

-- 孙海波
UPDATE interview_records
SET answers = answers || '{"43cb3b39-511b-4b81-bdcf-cc1047c84926": {"rating": 2, "knowledgeExperience": ""}}'::jsonb,
    updated_at = now()
WHERE id = '7316b2eb-d224-4928-8875-1045427a51ea';

-- 李国振
UPDATE interview_records
SET answers = answers || '{"43cb3b39-511b-4b81-bdcf-cc1047c84926": {"rating": 2, "knowledgeExperience": ""}}'::jsonb,
    updated_at = now()
WHERE id = 'd42139b7-7067-4f60-a118-f147da42b30f';

-- 郝祎萍
UPDATE interview_records
SET answers = answers || '{"43cb3b39-511b-4b81-bdcf-cc1047c84926": {"rating": 2, "knowledgeExperience": ""}}'::jsonb,
    updated_at = now()
WHERE id = '10233f94-8a57-43ce-9cef-c86244a5b7b2';

-- 验证：执行后检查
SELECT employee_name, answers->'43cb3b39-511b-4b81-bdcf-cc1047c84926' as 数据平台工具评分
FROM interview_records
WHERE id IN (
  '4580264e-85bf-4519-b4ac-cb288f7a219a',  -- 吴静诚
  '3a7ea51a-1718-4f47-90d4-a80feeb37103',  -- 孙强
  '7316b2eb-d224-4928-8875-1045427a51ea',  -- 孙海波
  'd42139b7-7067-4f60-a118-f147da42b30f',  -- 李国振
  '10233f94-8a57-43ce-9cef-c86244a5b7b2'  -- 郝祎萍
);