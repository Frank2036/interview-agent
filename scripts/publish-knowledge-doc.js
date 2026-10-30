/**
 * 发布知识文章到知识库（dev 环境，走 API 以保留审计日志并清除统计缓存）
 * 用法：node scripts/publish-knowledge-doc.js <baseUrl> <mdFile>
 */
const fs = require('fs');

const BASE_URL = process.argv[2] || 'http://localhost:5000';
const MD_FILE = process.argv[3] || 'scripts/knowledge-qianwen-scenario-map.md';

// AI应用场景 能力项 ID（dev / prod 一致）
const AI_APPLICATION_SCENARIO_ID = 'cbc7a03b-4b59-4350-822a-1785c9dd281f';

async function login() {
  const password = process.env.APP_PASSWORD || 'Havearest20240801';
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password }),
  });
  const json = await res.json();
  if (!json.token) throw new Error(`登录失败: ${JSON.stringify(json)}`);
  return json.token;
}

async function main() {
  const content = fs.readFileSync(MD_FILE, 'utf-8');
  const title = content.split('\n').find((l) => l.startsWith('# ')).slice(2).trim();

  const token = await login();

  // 幂等：同标题已存在则跳过
  const listRes = await fetch(`${BASE_URL}/api/knowledge-docs?keyword=${encodeURIComponent(title)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const listJson = await listRes.json();
  const existing = (listJson.data || []).find((d) => d.title === title);
  if (existing) {
    console.info(`[skip] 文章已存在，跳过: ${title} (${existing.id})`);
    return;
  }

  const res = await fetch(`${BASE_URL}/api/knowledge-docs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      title,
      doc_type: 'wiki',
      knowledge_category: 'methodology',
      content,
      linked_capabilities: [AI_APPLICATION_SCENARIO_ID],
      tags: ['AI应用场景', '场景地图', '数字员工', '千问办公'],
      security_level: 'internal',
      created_by: 'admin',
    }),
  });

  const json = await res.json();
  if (!json.success) throw new Error(`发布失败: ${JSON.stringify(json)}`);
  console.info(`[ok] 已发布: ${title}`);
  console.info(`     id=${json.data.id}  len=${json.data.content.length}  caps=${JSON.stringify(json.data.linked_capabilities)}`);
}

main().catch((e) => {
  console.error('[error]', e.message);
  process.exit(1);
});
