import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// UUID 格式校验
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 获取某个访谈的所有录音
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ recordId: string }> }
) {
  try {
    const { recordId } = await params;

    if (!UUID_REGEX.test(recordId)) {
      return NextResponse.json({ success: false, error: '非法的记录ID' }, { status: 400 });
    }

    const client = getSupabaseClient();

    const { data, error } = await client
      .from('interview_audios')
      .select('*, interview_questions(title, question_order)')
      .eq('record_id', recordId)
      .order('created_at', { ascending: true });

    if (error) throw new Error(`查询失败: ${error.message}`);

    // 获取每个录音的公共URL（复用同一个client实例）
    const audiosWithUrls = (data || []).map((audio) => {
      const { data: urlData } = client.storage
        .from('interview-audios')
        .getPublicUrl(audio.storage_path);
      return {
        ...audio,
        publicUrl: urlData.publicUrl,
      };
    });

    return NextResponse.json({ success: true, data: audiosWithUrls });
  } catch (error) {
    console.error('获取录音列表失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
