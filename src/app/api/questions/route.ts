import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { requireAuth, requireAdminRole } from '@/lib/auth';

// 字段最大长度
const MAX_TITLE_LENGTH = 256;
const MAX_CATEGORY_LENGTH = 128;
const MAX_TEXT_LENGTH = 10000;

// 获取所有问题（按分类和顺序排序）
export async function GET(request: Request) {
  const [auth, authErr] = await requireAuth(request);
  if (authErr) return authErr;
  void auth;
  try {
    const client = getSupabaseClient();

    const { data, error } = await client
      .from('interview_questions')
      .select('*')
      .order('category_order', { ascending: true })
      .order('question_order', { ascending: true });

    if (error) throw new Error(`查询失败: ${error.message}`);

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('获取问题列表失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

// 创建问题
export async function POST(request: NextRequest) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!body.title || !body.category) {
      return NextResponse.json({ success: false, error: '标题和分类不能为空' }, { status: 400 });
    }

    // 字段长度校验
    if (String(body.title).length > MAX_TITLE_LENGTH) {
      return NextResponse.json({ success: false, error: '标题长度超出限制' }, { status: 400 });
    }
    if (String(body.category).length > MAX_CATEGORY_LENGTH) {
      return NextResponse.json({ success: false, error: '分类名称长度超出限制' }, { status: 400 });
    }

    const { data, error } = await client
      .from('interview_questions')
      .insert({
        category: String(body.category).trim(),
        section: String(body.section || body.category).trim(),
        category_order: Number(body.categoryOrder) || 1,
        question_order: Number(body.questionOrder) || 1,
        title: String(body.title).trim(),
        question: body.question ? String(body.question).substring(0, MAX_TEXT_LENGTH) : null,
        concept: body.concept ? String(body.concept).substring(0, MAX_TEXT_LENGTH) : null,
        example: body.example ? String(body.example).substring(0, MAX_TEXT_LENGTH) : null,
        has_rating: Boolean(body.hasRating),
        has_priority: false,
        priority: null,
      })
      .select()
      .single();

    if (error) throw new Error(`创建问题失败: ${error.message}`);

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('创建问题失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

// 批量导入问题（先删后插）
export async function PUT(request: NextRequest) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!Array.isArray(body.questions)) {
      return NextResponse.json({ success: false, error: 'questions必须是数组' }, { status: 400 });
    }

    // 导入数量限制
    if (body.questions.length > 500) {
      return NextResponse.json({ success: false, error: '单次导入不能超过500条' }, { status: 400 });
    }

    // 数据校验与格式转换
    const formattedQuestions = body.questions.map((q: {
      section?: string;
      category?: string;
      categoryOrder?: number;
      questionOrder?: number;
      title?: string;
      question?: string;
      concept?: string;
      example?: string;
      hasRating?: boolean;
    }, index: number) => ({
      category: String(q.section || q.category || '').trim().substring(0, MAX_CATEGORY_LENGTH),
      section: String(q.section || q.category || '').trim().substring(0, MAX_CATEGORY_LENGTH),
      category_order: Number(q.categoryOrder) || Math.floor(index / 10) + 1,
      question_order: Number(q.questionOrder) || index + 1,
      title: String(q.title || q.question || '').trim().substring(0, MAX_TITLE_LENGTH),
      question: q.question ? String(q.question).substring(0, MAX_TEXT_LENGTH) : null,
      concept: q.concept ? String(q.concept).substring(0, MAX_TEXT_LENGTH) : null,
      example: q.example ? String(q.example).substring(0, MAX_TEXT_LENGTH) : null,
      has_rating: q.hasRating ?? false,
      has_priority: false,
      priority: null,
    })).filter((q: { title: string; category: string }) => q.title && q.category);

    if (formattedQuestions.length === 0) {
      return NextResponse.json({ success: false, error: '没有有效的问题数据' }, { status: 400 });
    }

    // 先删后插策略（Supabase JS Client 不支持事务）
    const { error: deleteError } = await client
      .from('interview_questions')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000');

    if (deleteError) {
      console.warn('清空旧数据失败:', deleteError);
    }

    // 批量插入新问题
    const { data, error } = await client
      .from('interview_questions')
      .insert(formattedQuestions)
      .select();

    if (error) throw new Error(`批量导入失败: ${error.message}`);

    return NextResponse.json({
      success: true,
      data: { message: `成功导入 ${data?.length || 0} 个问题` },
    });
  } catch (error) {
    console.error('批量导入问题失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
