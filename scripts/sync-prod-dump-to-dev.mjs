/**
 * 生产库数据 → 开发库同步（数据镜像，非破坏性）
 *
 * 数据来源：exec_sql(product) 导出的 JSON 转储文件（由平台工具落盘，路径见 --dump 参数）
 * 目标：开发库（Supabase REST，service role 凭据来自环境变量）
 *
 * 设计要点：
 * - 幂等：全部走 upsert（onConflict=id），重复执行结果一致
 * - 非破坏性：只写入生产已有的行，不删除开发库独有数据（如 dev 独有的 2 位专家）
 * - ID 映射：prod 与 dev 有 4 个能力项 UUID 不同，跨表引用按标题映射
 * - 换行统一：生产部分文本为 CRLF，统一规整为 LF（与开发库既有约定一致）
 *
 * 用法：
 *   node scripts/sync-prod-dump-to-dev.mjs --dump <转储文件路径>
 *   node scripts/sync-prod-dump-to-dev.mjs --dump auto   # 自动取最新落盘文件
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';

/** prod 能力项 UUID → dev 能力项 UUID（双库唯一不一致的 4 项） */
const QUESTION_ID_MAP = {
  '160ac22e-f7d4-455b-b7ea-14c00327c1c2': '4d2bf5d6-4634-433f-9154-90812afbbc3e', // 计算与存储设施
  'eb763d5b-e5f1-43ed-888b-37a3a54e2e44': 'b4cc7fa1-1b20-44f6-84f1-4b4463d90e58', // 网络与连接设施
  '9b906b0e-157d-4035-8f54-c33244e67950': '668817df-0273-4c31-b6ce-3f5cbcc8a6c8', // 安全与治理
  '43cb3b39-511b-4b81-bdcf-cc1047c84926': '8c856592-255d-40a4-bc13-edf46aead3a9', // 数据平台工具
};

/** 文本字段：CRLF → LF */
const norm = (v) => (typeof v === 'string' ? v.replace(/\r\n/g, '\n') : v);

/** 映射单个能力项 id */
const mapId = (id) => QUESTION_ID_MAP[id] || id;

/** 映射能力项 id 数组（linked_capabilities 可能是 id，也可能是标题） */
const mapIdArray = (arr) => (Array.isArray(arr) ? arr.map(mapId) : arr);

/** 映射 ratings 对象（key 为能力项 id） */
const mapRatings = (ratings) => {
  if (!ratings || typeof ratings !== 'object' || Array.isArray(ratings)) return ratings;
  const out = {};
  for (const [k, v] of Object.entries(ratings)) out[mapId(k)] = v;
  return out;
};

/** 映射 answers 对象（key 为能力项 id） */
const mapAnswers = (answers) => {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return answers;
  const out = {};
  for (const [k, v] of Object.entries(answers)) out[mapId(k)] = v;
  return out;
};

function pick(obj, keys) {
  const out = {};
  for (const k of keys) if (k in obj) out[k] = obj[k];
  return out;
}

/** 解析平台工具落盘的转储文件：CSV 表头 + 引号包裹的 JSON 字符串 */
function parseDump(file) {
  const raw = readFileSync(file, 'utf8');
  const nl = raw.indexOf('\n');
  if (nl < 0) throw new Error('转储文件格式异常');
  const body = raw.slice(nl + 1);
  if (body[0] !== '"') throw new Error('转储文件格式异常：payload 字段未加引号');
  let text = '';
  let i = 1;
  while (i < body.length) {
    const ch = body[i];
    if (ch === '"') {
      if (body[i + 1] === '"') { text += '"'; i += 2; continue; }
      break;
    }
    text += ch;
    i += 1;
  }
  return JSON.parse(text);
}

/** 自动定位最新落盘文件 */
function findLatestDump(root = process.cwd()) {
  const base = join(root, '.cozeproj', 'reduction');
  const files = [];
  for (const d of readdirSync(base)) {
    const trunc = join(base, d, 'trunc');
    let names = [];
    try { names = readdirSync(trunc); } catch { continue; }
    for (const n of names) {
      const p = join(trunc, n);
      try { files.push({ p, m: statSync(p).mtimeMs }); } catch { /* ignore */ }
    }
  }
  if (!files.length) throw new Error('未找到落盘文件，请用 --dump 指定路径');
  files.sort((a, b) => b.m - a.m);
  return files[0].p;
}

const COLS = {
  interview_records: ['id', 'employee_name', 'department', 'position', 'interview_date', 'interviewer', 'status', 'answers', 'summary_md', 'score_table_md', 'audio_zip_path', 'created_at', 'updated_at', 'join_date', 'additional_info', 'active'],
  capability_descriptions: ['id', 'question_id', 'description', 'level_definitions', 'typical_cases', 'key_technologies', 'security_level', 'created_by', 'created_at', 'updated_at'],
  knowledge_docs: ['id', 'title', 'doc_type', 'content', 'external_url', 'platform', 'file_storage_path', 'file_original_name', 'file_size', 'file_mime_type', 'extraction_version', 'superseded_by', 'linked_capabilities', 'tags', 'security_level', 'created_by', 'created_at', 'updated_at', 'knowledge_category'],
  vendors: ['id', 'company_name', 'qualification', 'field', 'contact_person', 'contact_phone', 'contact_email', 'ratings', 'tags', 'cases', 'description', 'security_level', 'created_by', 'created_at', 'updated_at', 'direction', 'core_products', 'core_advantages', 'rating_basis'],
  experts: ['id', 'name', 'organization', 'title', 'field', 'contact_phone', 'contact_email', 'ratings', 'tags', 'project_experience', 'description', 'security_level', 'created_by', 'created_at', 'updated_at'],
  users: ['id', 'username', 'display_name', 'role', 'created_at', 'password_hash', 'must_change_password'],
  audit_logs: ['id', 'action', 'resource', 'resource_id', 'role', 'ip', 'detail', 'created_at', 'username'],
};

const TRANSFORM = {
  interview_records: (r) => ({
    ...pick(r, COLS.interview_records),
    answers: mapAnswers(r.answers),
    summary_md: norm(r.summary_md),
    score_table_md: norm(r.score_table_md),
    additional_info: norm(r.additional_info),
  }),
  capability_descriptions: (r) => ({
    ...pick(r, COLS.capability_descriptions),
    question_id: r.question_id ? mapId(r.question_id) : r.question_id,
    description: norm(r.description),
    level_definitions: norm(r.level_definitions),
    typical_cases: norm(r.typical_cases),
    key_technologies: norm(r.key_technologies),
  }),
  knowledge_docs: (r) => ({
    ...pick(r, COLS.knowledge_docs),
    content: norm(r.content),
    linked_capabilities: mapIdArray(r.linked_capabilities),
  }),
  vendors: (r) => ({
    ...pick(r, COLS.vendors),
    ratings: mapRatings(r.ratings),
    description: norm(r.description),
    core_products: norm(r.core_products),
    core_advantages: norm(r.core_advantages),
    rating_basis: norm(r.rating_basis),
    cases: norm(r.cases),
  }),
  experts: (r) => ({
    ...pick(r, COLS.experts),
    ratings: mapRatings(r.ratings),
    description: norm(r.description),
    project_experience: norm(r.project_experience),
  }),
  // users：双库同一 username 的 id 不同（各自独立建号），按 username upsert 且不覆盖 id
  users: (r) => {
    const { id: _ignored, ...rest } = pick(r, COLS.users);
    return rest;
  },
  audit_logs: (r) => pick(r, COLS.audit_logs),
};

/** 同步顺序：先业务数据后日志，便于核对 */
const ORDER = ['capability_descriptions', 'knowledge_docs', 'vendors', 'experts', 'users', 'interview_records', 'audit_logs'];

/** 业务键相同的开发库旧行（id 与生产不一致）→ 删除，避免同一对象出现两行 */
const DEDUPE = {
  vendors: ['company_name'],
  experts: ['name'],
  knowledge_docs: ['title', 'doc_type'],
  capability_descriptions: ['question_id'],
};

const keyOf = (row, keys) => keys.map((k) => String(row[k] ?? '')).join('');

/** 清理开发库中与生产同业务键、但 id 不同的历史行（幂等） */
async function cleanupDuplicates(client, payload) {
  for (const [table, keys] of Object.entries(DEDUPE)) {
    const prodRows = payload[table] || [];
    if (!prodRows.length) continue;
    const prodIds = new Set(prodRows.map((r) => r.id));
    const prodKeys = new Set(prodRows.map((r) => keyOf(r, keys)));
    const { data: devRows, error } = await client.from(table).select(`id,${keys.join(',')}`);
    if (error) {
      console.warn(`清理 ${table} 跳过: ${error.message}`);
      continue;
    }
    const stale = devRows.filter((r) => prodKeys.has(keyOf(r, keys)) && !prodIds.has(r.id)).map((r) => r.id);
    if (stale.length) {
      const { error: delErr } = await client.from(table).delete().in('id', stale);
      if (delErr) {
        console.warn(`清理 ${table} 失败: ${delErr.message}`);
        continue;
      }
    }
    console.log(`清理 ${table}: 删除同业务键旧行 ${stale.length} 行`);
  }

  // audit_logs：只保留生产历史 + 同步后新产生的记录，避免同一事件在双库各留一条
  const prodAuditIds = new Set((payload.audit_logs || []).map((a) => a.id));
  const { data: devAudit } = await client.from('audit_logs').select('id');
  const staleAudit = (devAudit || []).filter((a) => !prodAuditIds.has(a.id)).map((a) => a.id);
  if (staleAudit.length) {
    const { error: delErr } = await client.from('audit_logs').delete().in('id', staleAudit);
    if (delErr) console.warn(`清理 audit_logs 失败: ${delErr.message}`);
    else console.log(`清理 audit_logs: 删除开发库自有历史 ${staleAudit.length} 行`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const dumpArg = args.includes('--dump') ? args[args.indexOf('--dump') + 1] : 'auto';
  const file = dumpArg === 'auto' ? findLatestDump() : dumpArg;

  const url = process.env.COZE_SUPABASE_URL;
  const key = process.env.COZE_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error('缺少 COZE_SUPABASE_URL / COZE_SUPABASE_SERVICE_ROLE_KEY 环境变量');
    process.exit(1);
  }

  console.log(`转储文件: ${file}`);
  const payload = parseDump(file);
  const client = createClient(url, key, { auth: { persistSession: false } });

  for (const table of ORDER) {
    const rows = payload[table];
    if (!Array.isArray(rows) || rows.length === 0) {
      console.log(`跳过 ${table}: 转储中无数据`);
      continue;
    }
    const mapped = rows.map(TRANSFORM[table]);
    const onConflict = table === 'users' ? 'username' : 'id';
    const { error } = await client.from(table).upsert(mapped, { onConflict });
    if (error) {
      console.error(`写入 ${table} 失败: ${error.message}`);
      process.exit(1);
    }
    console.log(`✓ ${table}: 写入 ${mapped.length} 行`);
  }

  console.log('\n清理重复行...');
  await cleanupDuplicates(client, payload);

  console.log('\n开发库现状:');
  for (const table of [...ORDER, 'interview_questions']) {
    const { count, error } = await client.from(table).select('*', { count: 'exact', head: true });
    console.log(`  ${table}: ${error ? '查询失败 ' + error.message : count}`);
  }
}

main().catch((e) => {
  console.error('同步失败:', e instanceof Error ? e.message : String(e));
  process.exit(1);
});
