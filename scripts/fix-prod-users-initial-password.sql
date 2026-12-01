-- =============================================================================
-- 生产库：为 yuliang / zouhongyan / chengjianan 三个 manager 账户设置初始密码
-- =============================================================================
-- 用途：把三个新同事账户的初始登录口令统一改为 `Tianzhi@2026`
--       （此前 password_hash 为空 → 登录回退全局密码 APP_PASSWORD / VIEWER_PASSWORD）
-- 哈希算法：与 src/lib/auth.ts 的 hashPersonalPassword 完全一致
--       salt = 16 字节随机盐的十六进制（32 字符）
--       hash = sha256(salt + 明文密码)，存储格式 `salt:hash`
--       因此下表的固定盐值在 dev / prod 两库通用，同一口令在两环境均可登录
-- 首次登录：must_change_password = true → 登录后强制改密为个人密码
--       （改密接口以「已有个人密码」路径校验旧密码，改密成功后自动写入新个人密码）
-- 幂等性：可重复执行；已存在的同名账户只在【尚无个人密码】时写入初始密码哈希，
--         已自行改密（password_hash 非空且 must_change_password = false）的账户保持原状，
--         重复执行不会打断已改密用户
-- 安全提示：本脚本内含初始口令哈希，泄露等同于泄露初始口令；执行后请提醒三位同事尽快完成首次改密
-- 执行前请确认：平台提示"破坏性操作"时直接确认即可（仅 upsert，无删除）
-- 备注：dev 库已于 2026-12-01 通过同一语句落库并核验
--       （三户均登录成功、role = manager、must_change_password = true，旧全局管理员口令已失效）
-- =============================================================================

insert into public.users (username, display_name, role, password_hash, must_change_password)
values
  ('yuliang',     'Yuliang',     'manager',
   '47f010a1c8a808035ae65ab1ea5e7c5c:05e66bb26e13c26fa52f0c3c90dbdc96ed65d848a39fed166bcf22cd7bb14250', true),
  ('zouhongyan',  'Zouhongyan',  'manager',
   '306a1d3b4a01f30dfb976df4b6320d2d:89beb4e85f6d78dc689b04d6e7e2aa694bb033769df1a59d00a6afb2d920ec82', true),
  ('chengjianan', 'Chengjianan', 'manager',
   'dc4b42506218b2d62c9019fa7f264a20:afbb0045ba62ccf447119bb7f74df97680b8a434b0454bbfbd17117ba613bf6e', true)
on conflict (username) do update
  set display_name         = excluded.display_name,
      role                 = excluded.role,
      -- 尚未设置个人密码 → 写入初始密码哈希并要求首次改密；
      -- 已设置个人密码（自行改密完成）→ 保持原状（重复执行不会打断已改密用户）
      password_hash        = case
                               when users.password_hash is null then excluded.password_hash
                               else users.password_hash
                             end,
      must_change_password = case
                               when users.password_hash is null then true
                               else users.must_change_password
                             end;

-- -----------------------------------------------------------------------------
-- 校验：应返回 3 行，role 均为 manager，password_mode 为 '个人密码(初始)',
--       must_change_password 为 true
--       （若某位同事已在 prod 完成首次改密，must_change_password 将为 false，属正常）
-- -----------------------------------------------------------------------------
select username,
       display_name,
       role,
       case when password_hash is null then '全局密码(默认)' else '个人密码(初始)' end as password_mode,
       must_change_password
  from public.users
 where username in ('yuliang', 'zouhongyan', 'chengjianan')
 order by username;
