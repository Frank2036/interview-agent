/**
 * 生产环境数据同步到开发环境（通过 Supabase REST API）
 * 
 * 步骤：
 * 1. 从生产数据库导出数据（通过 exec_sql base64 编码）
 * 2. 映射 ID 和 category
 * 3. 写入开发数据库（通过 Supabase REST API）
 * 
 * 使用方式: node scripts/sync-prod-to-dev.mjs
 */
import { createClient } from '@supabase/supabase-js';

// ID mapping: production infrastructure question IDs → dev question IDs
const ID_MAP = {
  '160ac22e-f7d4-455b-b7ea-14c00327c1c2': '4d2bf5d6-4634-433f-9154-90812afbbc3e', // 计算与存储设施
  'eb763d5b-e5f1-43ed-888b-37a3a54e2e44': 'b4cc7fa1-1b20-44f6-84f1-4b4463d90e58', // 网络与连接设施
  '9b906b0e-157d-4035-8f54-c33244e67950': '668817df-0273-4c31-b6ce-3f5cbcc8a6c8', // 安全与治理
};

// IDs to remove (已删除的能力项)
const REMOVED_IDS = [
  '603ac178-16b3-4a27-8a5e-44b34d17fdd3', // 流通技术
  'bf056c26-95ab-44d2-9eaf-8ecdb7caa7ab', // 软件评测 (已合并到信创改造)
  '6c6556de-6643-4f23-b419-c2d4b7fbc0b1', // 工作背景 (非评分)
  '6cb4629f-abe4-473e-965d-cfac45427aec', // 培训需求 (非评分)
  // 信创方案旧题（已合并为信创改造）
  'c20ee708-553a-4410-a3e9-aeb3dfb3354a', // 基础硬件 → 已移除
  '90580c06-24d0-4303-aaef-cae0334fe7a8', // 基础软件 → 已移除
  'ca8623ed-126b-40e4-a513-1b5027f774b4', // 应用软件 → 已移除
  '61dd0e53-2691-4238-be0b-d190702aa028', // 信息安全 → 已移除
];

const CATEGORY_MAP = {
  '技术能力-数据管理': '数据管理',
  '技术能力-基础设施': '基础设施',
  '技术能力-人工智能': '人工智能',
  '技术能力-应用系统': '应用系统',
  '技术能力-行业方案': '行业方案',
  '技术能力-定制开发': '定制开发',
  '技术能力-信创方案': '定制开发',
};

function mapCategory(cat) {
  return CATEGORY_MAP[cat] || cat;
}

function mapAnswers(answers) {
  if (!answers) return null;
  const mapped = {};
  for (const [key, value] of Object.entries(answers)) {
    // Skip removed IDs
    if (REMOVED_IDS.includes(key)) continue;
    const newKey = ID_MAP[key] || key;
    mapped[newKey] = value;
  }
  return mapped;
}

function replaceCategories(text) {
  if (!text) return null;
  let result = text;
  // Replace longer patterns first to avoid partial matches
  const entries = Object.entries(CATEGORY_MAP).sort((a, b) => b[0].length - a[0].length);
  for (const [prodCat, devCat] of entries) {
    result = result.replaceAll(prodCat, devCat);
  }
  // Also remove mentions of deleted capabilities
  result = result.replaceAll('流通技术', '');
  result = result.replaceAll('软件评测', '');
  result = result.replaceAll(/####\s*\d+\.\s*流通技术[\s\S]*?(?=\n####|\n---|\n###|$)/g, '');
  result = result.replaceAll(/####\s*\d+\.\s*软件评测[\s\S]*?(?=\n####|\n---|\n###|$)/g, '');
  return result;
}

async function main() {
  const devUrl = process.env.COZE_SUPABASE_URL;
  const devKey = process.env.COZE_SUPABASE_SERVICE_ROLE_KEY;
  
  if (!devUrl || !devKey) {
    console.error('Missing dev Supabase credentials');
    process.exit(1);
  }

  const devClient = createClient(devUrl, devKey, {
    db: { timeout: 60000 },
    auth: { autoRefreshToken: false, persistSession: false },
  });

  console.log('=== 同步 interview_questions ===');
  
  // Questions are already synced manually, just verify count
  const { count: qCount } = await devClient
    .from('interview_questions')
    .select('*', { count: 'exact', head: true });
  console.log(`开发环境问题数: ${qCount}`);

  console.log('\n=== 同步 interview_records (大字段) ===');
  
  // Read existing dev records (basic info already inserted)
  const { data: devRecords, error: rError } = await devClient
    .from('interview_records')
    .select('id, employee_name')
    .order('created_at', { ascending: true });

  if (rError) {
    console.error('读取开发记录失败:', rError.message);
    process.exit(1);
  }
  console.log(`开发环境记录数: ${devRecords.length}`);

  // Read production data from base64-encoded JSON file
  // This file needs to be created by running SQL on production:
  // SELECT json_agg(json_build_object('id', id, 'answers', answers, 'summary_md', summary_md, 'score_table_md', score_table_md))
  // FROM interview_records ORDER BY created_at;
  
  const fs = await import('fs');
  const prodDataPath = '/tmp/prod-records.json';
  
  if (!fs.existsSync(prodDataPath)) {
    console.error(`生产数据文件不存在: ${prodDataPath}`);
    console.error('请先运行以下SQL获取生产数据，然后保存到文件:');
    console.error("SELECT encode(convert_to(json_agg(json_build_object('id', id, 'answers', answers, 'summary_md', summary_md, 'score_table_md', score_table_md))::text, 'UTF8'), 'base64') FROM interview_records;");
    process.exit(1);
  }

  const prodDataRaw = fs.readFileSync(prodDataPath, 'utf8').trim();
  let prodRecords;
  try {
    // Try parsing as plain JSON first
    prodRecords = JSON.parse(prodDataRaw);
  } catch {
    // If that fails, try base64 decode first
    const prodDataJson = Buffer.from(prodDataRaw, 'base64').toString('utf8');
    prodRecords = JSON.parse(prodDataJson);
  }
  console.log(`生产记录数: ${prodRecords.length}`);

  // Map and update each record
  let updated = 0;
  let failed = 0;
  
  for (const prodRecord of prodRecords) {
    const mappedAnswers = mapAnswers(prodRecord.answers);
    const mappedSummary = replaceCategories(prodRecord.summary_md);
    const mappedScoreTable = replaceCategories(prodRecord.score_table_md);
    
    const { error: updateError } = await devClient
      .from('interview_records')
      .update({
        answers: mappedAnswers,
        summary_md: mappedSummary,
        score_table_md: mappedScoreTable,
      })
      .eq('id', prodRecord.id);

    if (updateError) {
      console.error(`  更新 ${prodRecord.id} 失败:`, updateError.message);
      failed++;
    } else {
      updated++;
      console.log(`  ✓ 更新 ${prodRecord.id}`);
    }
  }

  console.log(`\n记录更新完成: ${updated} 成功, ${failed} 失败`);

  // Sync capability_descriptions
  console.log('\n=== 同步 capability_descriptions ===');
  const { error: delCapError } = await devClient
    .from('capability_descriptions')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000');
  
  if (delCapError) {
    console.error('删除能力说明失败:', delCapError.message);
  }

  const capDataPath = '/tmp/prod-caps.json';
  if (fs.existsSync(capDataPath)) {
    const capDataB64 = fs.readFileSync(capDataPath, 'utf8').trim();
    const capDataJson = Buffer.from(capDataB64, 'base64').toString('utf8');
    const prodCaps = JSON.parse(capDataJson);
    
    const mappedCaps = prodCaps.map(cap => ({
      ...cap,
      category: mapCategory(cap.category),
    }));
    
    const { error: capInsertError } = await devClient
      .from('capability_descriptions')
      .insert(mappedCaps);
    
    if (capInsertError) {
      console.error('插入能力说明失败:', capInsertError.message);
    } else {
      console.log(`能力说明同步: ${mappedCaps.length} 条`);
    }
  } else {
    console.log('能力说明数据文件不存在，跳过');
  }

  // Sync knowledge_docs
  console.log('\n=== 同步 knowledge_docs ===');
  const { error: delKnowError } = await devClient
    .from('knowledge_docs')
    .delete()
    .neq('id', '00000000-0000-0000-0000-000000000000');
  
  if (delKnowError) {
    console.error('删除知识文档失败:', delKnowError.message);
  }

  const knowDataPath = '/tmp/prod-knowledge.json';
  if (fs.existsSync(knowDataPath)) {
    const knowDataB64 = fs.readFileSync(knowDataPath, 'utf8').trim();
    const knowDataJson = Buffer.from(knowDataB64, 'base64').toString('utf8');
    const prodKnowledge = JSON.parse(knowDataJson);
    
    const mappedKnowledge = prodKnowledge.map(doc => ({
      ...doc,
      category: mapCategory(doc.category),
    }));
    
    const { error: knowInsertError } = await devClient
      .from('knowledge_docs')
      .insert(mappedKnowledge);
    
    if (knowInsertError) {
      console.error('插入知识文档失败:', knowInsertError.message);
    } else {
      console.log(`知识文档同步: ${mappedKnowledge.length} 条`);
    }
  } else {
    console.log('知识文档数据文件不存在，跳过');
  }

  console.log('\n=== 同步完成 ===');
}

main().catch(console.error);
