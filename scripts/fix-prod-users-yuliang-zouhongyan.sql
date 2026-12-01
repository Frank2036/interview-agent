-- =============================================================================
-- 生产库补齐：yuliang / zouhongyan 账户（manager 权限）
-- =============================================================================
-- 用途：为 yuliang、zouhongyan 建立 manager 角色账户
-- 默认密码：与现有 admin / viewer 账户完全一致 —— password_hash 留空，
--           登录时回退全局密码（APP_PASSWORD / VIEWER_PASSWORD 环境变量）
-- 幂等性：可重复执行；已存在的同名账户只更新 display_name / role / must_change_password，
--         不覆盖已设置的个人密码（password_hash）
-- 执行前请确认：平台提示“破坏性操作”时直接确认即可（仅 upsert，无删除）
-- =============================================================================

insert into public.users (username, display_name, role, password_hash, must_change_password)
values
  ('yuliang',    'Yuliang',    'manager', null, false),
  ('zouhongyan', 'Zouhongyan', 'manager', null, false)
on conflict (username) do update
  set display_name          = excluded.display_name,
      role                  = excluded.role,
      must_change_password  = excluded.must_change_password;

-- -----------------------------------------------------------------------------
-- 校验：应返回 2 行，role 均为 manager，password_hash 为空
-- -----------------------------------------------------------------------------
select username,
       display_name,
       role,
       case when password_hash is null then '全局密码(默认)' else '个人密码' end as password_mode,
       must_change_password
  from public.users
 where username in ('yuliang', 'zouhongyan')
 order by username;
