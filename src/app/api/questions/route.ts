import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 获取所有问题（按分类和顺序排序）
export async function GET() {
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
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    const { data, error } = await client
      .from('interview_questions')
      .insert({
        category: body.category,
        category_order: body.categoryOrder,
        question_order: body.questionOrder,
        title: body.title,
        concept: body.concept || null,
        example: body.example || null,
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

// 批量导入问题
export async function PUT(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!Array.isArray(body.questions)) {
      return NextResponse.json({ success: false, error: 'questions必须是数组' }, { status: 400 });
    }

    // 先清空现有问题
    await client.from('interview_questions').delete().neq('id', '00000000-0000-0000-0000-000000000000');

    // 转换字段名为数据库格式（支持新旧两种格式）
    const formattedQuestions = body.questions.map((q: { 
      id?: number | string;
      section?: string;
      category?: string;
      categoryOrder?: number; 
      questionOrder?: number; 
      title?: string; 
      question?: string;
      concept?: string; 
      example?: string;
      hasRating?: boolean;
      hasPriority?: boolean;
      priority?: string;
    }) => ({
      // 支持 section 或 category 作为分类名
      category: q.section || q.category || '',
      category_order: q.categoryOrder || 1,
      question_order: q.questionOrder || 1,
      title: q.title || q.question || '',
      concept: q.concept || null,
      example: q.example || null,
      // 新增字段
      section: q.section || q.category || '',
      has_rating: q.hasRating || false,
      has_priority: q.hasPriority || false,
      priority: q.priority || null,
    }));

    // 批量插入新问题
    const { error } = await client
      .from('interview_questions')
      .insert(formattedQuestions);

    if (error) throw new Error(`批量导入失败: ${error.message}`);

    return NextResponse.json({ success: true, message: '导入成功' });
  } catch (error) {
    console.error('批量导入问题失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
