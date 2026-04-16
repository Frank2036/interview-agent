import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const client = getSupabaseClient();

    const { data, error } = await client
      .from('interview_records')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(`查询失败: ${error.message}`);
    if (!data) {
      return NextResponse.json({ success: false, error: '记录不存在' }, { status: 404 });
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('获取访谈记录详情失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const client = getSupabaseClient();
    const body = await request.json();

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
    
    if (body.employeeName !== undefined) updateData.employee_name = body.employeeName;
    if (body.department !== undefined) updateData.department = body.department;
    if (body.position !== undefined) updateData.position = body.position;
    if (body.interviewDate !== undefined) updateData.interview_date = body.interviewDate;
    if (body.interviewer !== undefined) updateData.interviewer = body.interviewer;
    if (body.status !== undefined) updateData.status = body.status;
    if (body.answers !== undefined) updateData.answers = body.answers;
    if (body.summaryMd !== undefined) updateData.summary_md = body.summaryMd;
    if (body.scoreTableMd !== undefined) updateData.score_table_md = body.scoreTableMd;
    if (body.audioZipPath !== undefined) updateData.audio_zip_path = body.audioZipPath;

    const { data, error } = await client
      .from('interview_records')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) throw new Error(`更新失败: ${error.message}`);

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('更新访谈记录失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const client = getSupabaseClient();

    // 先删除关联的录音文件记录
    const { error: deleteAudioError } = await client
      .from('interview_audios')
      .delete()
      .eq('record_id', id);
    
    if (deleteAudioError) {
      console.warn('删除录音记录失败:', deleteAudioError);
    }

    // 删除访谈记录
    const { data, error } = await client
      .from('interview_records')
      .delete()
      .eq('id', id)
      .select()
      .single();

    if (error) throw new Error(`删除失败: ${error.message}`);

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('删除访谈记录失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
