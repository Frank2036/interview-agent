import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export async function GET(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const searchParams = request.nextUrl.searchParams;
    const employeeName = searchParams.get('employeeName');
    const department = searchParams.get('department');
    const interviewDate = searchParams.get('interviewDate');
    const detail = searchParams.get('detail');

    // 列表查询返回所有字段（含 summary_md/score_table_md 用于判断按钮状态），详情查询返回全部
    const selectFields = '*';

    let query = client.from('interview_records').select(selectFields).order('created_at', { ascending: false });

    if (employeeName) {
      query = query.ilike('employee_name', `%${employeeName}%`);
    }
    if (department) {
      query = query.ilike('department', `%${department}%`);
    }
    if (interviewDate) {
      query = query.eq('interview_date', interviewDate);
    }

    const { data, error } = await query;
    if (error) throw new Error(`查询失败: ${error.message}`);

    // 为有完整录音路径的记录添加 publicUrl
    const recordsWithAudioUrl = (data || []).map((record: Record<string, unknown>) => {
      if (record.audio_zip_path) {
        const { data: urlData } = client.storage
          .from('interview-audios')
          .getPublicUrl(record.audio_zip_path as string);
        return { ...record, audio_public_url: urlData.publicUrl };
      }
      return record;
    });

    return NextResponse.json({ success: true, data: recordsWithAudioUrl });
  } catch (error) {
    console.error('获取访谈记录失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const body = await request.json();

    const { data, error } = await client
      .from('interview_records')
      .insert({
        employee_name: body.employeeName,
        department: body.department,
        position: body.position,
        interview_date: body.interviewDate,
        interviewer: body.interviewer || null,
        status: body.status || 'in_progress',
      })
      .select()
      .single();

    if (error) throw new Error(`创建访谈记录失败: ${error.message}`);

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('创建访谈记录失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
