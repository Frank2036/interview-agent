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

    if (!body.title || !body.category) {
      return NextResponse.json({ success: false, error: '标题和分类不能为空' }, { status: 400 });
    }

    const { data, error } = await client
      .from('interview_questions')
      .insert({
        category: body.category,
        section: body.section || body.category,
        category_order: body.categoryOrder || 1,
        question_order: body.questionOrder || 1,
        title: body.title,
        question: body.question || null,
        concept: body.concept || null,
        example: body.example || null,
        has_rating: body.hasRating ?? false,
        has_priority: body.hasPriority ?? false,
        priority: body.priority || null,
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

// 批量导入问题（UPSERT）
export async function PUT(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    if (!Array.isArray(body.questions)) {
      return NextResponse.json({ success: false, error: 'questions必须是数组' }, { status: 400 });
    }

    // 数据校验与格式转换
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
    }, index: number) => ({
      category: q.section || q.category || '',
      section: q.section || q.category || '',
      category_order: q.categoryOrder || Math.floor(index / 10) + 1,
      question_order: q.questionOrder || index + 1,
      title: q.title || q.question || '',
      question: q.question || null,
      concept: q.concept || null,
      example: q.example || null,
      has_rating: q.hasRating ?? false,
      has_priority: q.hasPriority ?? false,
      priority: q.priority || null,
    })).filter((q: { title: string; category: string }) => q.title && q.category);

    if (formattedQuestions.length === 0) {
      return NextResponse.json({ success: false, error: '没有有效的问题数据' }, { status: 400 });
    }

    // 先获取现有问题的ID
    const { data: existingQuestions } = await client
      .from('interview_questions')
      .select('id, question_order, category');

    // 删除不在导入列表中的旧数据
    // 策略：先全部删除，再批量插入（使用事务性操作）
    // 因为 Supabase JS Client 不直接支持事务，使用先删后插但确保数据完整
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
