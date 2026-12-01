-- =============================================================================
-- 生产库补齐：yuliang / zouhongyan 账户（manager 权限）
-- =============================================================================
-- 用途：为 yuliang、zouhongyan 建立 manager 角色账户
-- 初始密码：`Tianzhi@2026`（哈希格式 salt:sha256(salt+密码)，与 src/lib/auth.ts 一致）
--           盐值与 scripts/fix-prod-users-initial-password.sql 相同，两库通用
-- 首次登录：must_change_password = true → 登录后强制改密为个人密码
-- 幂等性：可重复执行；已存在的同名账户仅在【尚无个人密码】时写入初始密码哈希，
--         不覆盖已自行设置的个人密码（password_hash）
-- 执行前请确认：平台提示“破坏性操作”时直接确认即可（仅 upsert，无删除）
-- 说明：三个账户的完整统一脚本见 scripts/fix-prod-users-initial-password.sql
-- =============================================================================

insert into public.users (username, display_name, role, password_hash, must_change_password)
values
  ('yuliang',    'Yuliang',    'manager',
   '47f010a1c8a808035ae65ab1ea5e7c5c:05e66bb26e13c26fa52f0c3c90dbdc96ed65d848a39fed166bcf22cd7bb14250', true),
  ('zouhongyan', 'Zouhongyan', 'manager',
   '306a1d3b4a01f30dfb976df4b6320d2d:89beb4e85f6d78dc689b04d6e7e2aa694bb033769df1a59d00a6afb2d920ec82', true)
on conflict (username) do update
  set display_name          = excluded.display_name,
      role                  = excluded.role,
      -- 尚未设置个人密码 → 写入初始密码并要求首次改密；
      -- 已完成改密 → 保持原状（重复执行不会打断已改密用户）
      password_hash         = case
                                when users.password_hash is null then excluded.password_hash
                                else users.password_hash
                              end,
      must_change_password  = case
                                when users.password_hash is null then true
                                else users.must_change_password
                              end;

-- -----------------------------------------------------------------------------
-- 校验：应返回 2 行，role 均为 manager，password_mode 为 '个人密码(初始)'，
--       must_change_password 为 true
--       （若两位同事已在 prod 完成首次改密，must_change_password 将为 false）
-- -----------------------------------------------------------------------------
select username,
       display_name,
       role,
       case when password_hash is null then '全局密码(默认)' else '个人密码(初始)' end as password_mode,
       must_change_password
  from public.users
 where username in ('yuliang', 'zouhongyan')
 order by username;
