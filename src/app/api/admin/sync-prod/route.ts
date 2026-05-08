import { NextResponse } from 'next/server';
import { verifyAuthToken } from '@/lib/auth';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { clearCache, CACHE_KEYS } from '@/lib/cache';

/**
 * 从请求体接收生产数据，映射后写入开发数据库
 * 因为 API 只能访问开发库，生产数据需通过 exec_sql 读出后传入
 */

// ID mapping: production infrastructure question IDs → dev question IDs
const ID_MAP: Record<string, string> = {
  '160ac22e-f7d4-455b-b7ea-14c00327c1c2': '4d2bf5d6-4634-433f-9154-90812afbbc3e',
  'eb763d5b-e5f1-43ed-888b-37a3a54e2e44': 'b4cc7fa1-1b20-44f6-84f1-4b4463d90e58',
  '9b906b0e-157d-4035-8f54-c33244e67950': '668817df-0273-4c31-b6ce-3f5cbcc8a6c8',
};

const CATEGORY_MAP: Record<string, string> = {
  '技术能力-数据管理': '数据管理',
  '技术能力-基础设施': '基础设施',
  '技术能力-人工智能': '人工智能',
  '技术能力-应用系统': '应用系统',
  '技术能力-行业方案': '行业方案',
  '技术能力-定制开发': '定制开发',
};

function mapCategory(cat: string): string {
  return CATEGORY_MAP[cat] || cat;
}

function mapAnswers(answers: Record<string, unknown>): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(answers)) {
    const newKey = ID_MAP[key] || key;
    mapped[newKey] = value;
  }
  return mapped;
}

function replaceCategories(text: string): string {
  let result = text;
  for (const [prodCat, devCat] of Object.entries(CATEGORY_MAP)) {
    result = result.replaceAll(prodCat, devCat);
  }
  return result;
}

interface SyncRequest {
  table: string;
  data: Record<string, unknown>[];
}

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('Authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token || !verifyAuthToken(token)) {
      return NextResponse.json({ error: '未授权' }, { status: 401 });
    }

    const body = await request.json() as SyncRequest;
    const { table, data } = body;

    if (!table || !Array.isArray(data)) {
      return NextResponse.json({ error: '参数错误: 需要 table 和 data' }, { status: 400 });
    }

    const supabase = getSupabaseClient();

    // Delete existing data
    const { error: delError } = await supabase
      .from(table)
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000');

    if (delError) {
      return NextResponse.json({ error: `删除失败: ${delError.message}` }, { status: 500 });
    }

    // Map data based on table type
    let mappedData: Record<string, unknown>[];

    if (table === 'interview_questions') {
      // Only rating questions, map IDs and categories
      mappedData = data
        .filter((q: Record<string, unknown>) => q.has_rating === true)
        .map((q: Record<string, unknown>) => ({
          id: ID_MAP[q.id as string] || q.id,
          category: mapCategory(q.category as string),
          category_order: q.category_order,
          title: q.title,
          has_rating: q.has_rating,
          question_order: q.question_order,
          description: q.description,
        }));
    } else if (table === 'interview_records') {
      mappedData = data.map((r: Record<string, unknown>) => ({
        id: r.id,
        employee_name: r.employee_name,
        department: r.department,
        position: r.position,
        interview_date: r.interview_date,
        interviewer: r.interviewer,
        status: r.status,
        answers: r.answers ? mapAnswers(r.answers as Record<string, unknown>) : null,
        summary_md: r.summary_md ? replaceCategories(r.summary_md as string) : null,
        score_table_md: r.score_table_md ? replaceCategories(r.score_table_md as string) : null,
        audio_zip_path: r.audio_zip_path,
        created_at: r.created_at,
        updated_at: r.updated_at,
        join_date: r.join_date,
        additional_info: r.additional_info,
      }));
    } else if (table === 'capability_descriptions') {
      mappedData = data.map((d: Record<string, unknown>) => ({
        id: d.id,
        title: d.title,
        category: mapCategory(d.category as string),
        description: d.description,
        security_level: d.security_level,
        created_at: d.created_at,
        updated_at: d.updated_at,
      }));
    } else {
      // knowledge_docs or other - pass through
      mappedData = data;
    }

    // Insert in batches
    const BATCH_SIZE = 5;
    let inserted = 0;
    const errors: string[] = [];

    for (let i = 0; i < mappedData.length; i += BATCH_SIZE) {
      const batch = mappedData.slice(i, i + BATCH_SIZE);
      const { error: insertError } = await supabase
        .from(table)
        .insert(batch);
      if (insertError) {
        errors.push(`批次 ${Math.floor(i / BATCH_SIZE) + 1}: ${insertError.message}`);
      } else {
        inserted += batch.length;
      }
    }

    // Clear cache
    clearCache(CACHE_KEYS.DASHBOARD);
    clearCache(CACHE_KEYS.KNOWLEDGE_STATS);

    return NextResponse.json({
      success: true,
      table,
      total: data.length,
      inserted,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
