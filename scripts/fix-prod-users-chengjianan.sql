-- =============================================================================
-- 生产库补齐：chengjianan 账户（manager 权限）
-- =============================================================================
-- 用途：为 chengjianan 建立 manager 角色账户
-- 默认密码：与现有 admin / viewer 账户一致 —— password_hash 留空，
--           登录时回退全局密码（APP_PASSWORD / VIEWER_PASSWORD 环境变量）
-- 首次登录：must_change_password = true → 登录后强制改密为个人密码
--           （改密接口支持以全局密码作为旧密码，改密成功后自动切换为个人密码）
-- 幂等性：可重复执行；已存在的同名账户只更新 display_name / role / must_change_password，
--         不覆盖已设置的个人密码（password_hash）
-- 执行前请确认：平台提示"破坏性操作"时直接确认即可（仅 upsert，无删除）
-- 备注：dev 库已于 2026-12-01 通过同一语句落库并核验
--       （chengjianan / Chengjianan / manager / password_hash=null / must_change_password=true）
-- =============================================================================

insert into public.users (username, display_name, role, password_hash, must_change_password)
values
  ('chengjianan', 'Chengjianan', 'manager', null, true)
on conflict (username) do update
  set display_name          = excluded.display_name,
      role                  = excluded.role,
      -- 尚未设置个人密码 → 要求首次改密；已完成改密 → 保持原状（重复执行不会打断已改密用户）
      must_change_password  = case
                                when users.password_hash is null then true
                                else users.must_change_password
                              end;

-- -----------------------------------------------------------------------------
-- 校验：应返回 1 行，role = manager，password_hash 为空，must_change_password = true
--       （若该同事已在 prod 完成首次改密，password_hash 将非空、must_change_password = false）
-- -----------------------------------------------------------------------------
select username,
       display_name,
       role,
       case when password_hash is null then '全局密码(默认)' else '个人密码' end as password_mode,
       must_change_password
  from public.users
 where username = 'chengjianan';
