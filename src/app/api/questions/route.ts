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

    // 转换字段名为数据库格式（驼峰转下划线）
    const formattedQuestions = body.questions.map((q: { category?: string; categoryOrder?: number; questionOrder?: number; title?: string; concept?: string; example?: string }) => ({
      category: q.category,
      category_order: q.categoryOrder,
      question_order: q.questionOrder,
      title: q.title,
      concept: q.concept || null,
      example: q.example || null,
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
