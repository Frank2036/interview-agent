-- ============================================================================
-- 可选：把徐灏访谈记录中的文本换行由 CRLF 规整为 LF
--
-- 背景：scripts/fix-prod-xuhao.sql 在生产库执行时，纪要/打分表/补充信息三段文本
--       的换行被编辑器（或执行工具）转换成了 CRLF，导致 prod 与 dev 的字节级
--       md5 不一致（内容本身逐字节相同，仅 \r\n 与 \n 的区别，不影响任何功能）。
--       本脚本把 CRLF 还原为 LF，使双库 md5 完全一致，便于后续比对与重放。
--
-- 影响：1 行（id = 5393dfee-80ca-4824-bfec-caa594d23c2b）
-- 幂等：可重复执行（第二次执行无匹配，值不变）
-- 执行后需等 dashboard 缓存过期（5~10 分钟）或重启应用
-- ============================================================================

update interview_records
   set summary_md      = replace(summary_md, E'\r\n', E'\n'),
       score_table_md  = replace(score_table_md, E'\r\n', E'\n'),
       additional_info = replace(additional_info, E'\r\n', E'\n'),
       updated_at      = now()
 where id = '5393dfee-80ca-4824-bfec-caa594d23c2b'
   and (summary_md      like E'%' || E'\r\n' || E'%'
     or score_table_md  like E'%' || E'\r\n' || E'%'
     or additional_info like E'%' || E'\r\n' || E'%');

-- ---------------------------------------------------------------------------
-- 核验：执行后三个字段的 md5 应为
--   summary_md      = be976a749da7b538f84b42a9e2e3cc61
--   score_table_md  = 8a3b323c9fc5bcb0708513243da22bd7
--   additional_info = b6338a866f4e100349eda345a1ea62b9
-- ---------------------------------------------------------------------------
-- select md5(summary_md)      as summary_md5,
--        md5(score_table_md)  as score_table_md5,
--        md5(additional_info) as additional_info_md5
--   from interview_records
--  where id = '5393dfee-80ca-4824-bfec-caa594d23c2b';
