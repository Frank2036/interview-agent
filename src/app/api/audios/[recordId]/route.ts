import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 获取某个访谈的所有录音
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ recordId: string }> }
) {
  try {
    const { recordId } = await params;
    const client = getSupabaseClient();

    const { data, error } = await client
      .from('interview_audios')
      .select('*, interview_questions(title, question_order)')
      .eq('record_id', recordId)
      .order('created_at', { ascending: true });

    if (error) throw new Error(`查询失败: ${error.message}`);

    // 获取每个录音的公共URL
    const client2 = getSupabaseClient();
    const audiosWithUrls = await Promise.all(
      (data || []).map(async (audio) => {
        const { data: urlData } = client2.storage
          .from('interview-audios')
          .getPublicUrl(audio.storage_path);
        return {
          ...audio,
          publicUrl: urlData.publicUrl,
        };
      })
    );

    return NextResponse.json({ success: true, data: audiosWithUrls });
  } catch (error) {
    console.error('获取录音列表失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
