import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { requireAuth } from '@/lib/auth';

// UUID 格式校验
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 获取某个访谈的所有录音
export async function GET(
  request: Request,
  { params }: { params: Promise<{ recordId: string }> }
) {
  const [role, authErr] = await requireAuth(request);
  if (authErr) return authErr;
  void role;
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

    // 获取每个录音的签名URL（使用签名URL确保私有bucket也能访问）
    const audiosWithUrls = await Promise.all(
      (data || []).map(async (audio: { id: string; file_path: string; file_name: string; duration: number; created_at: string; storage_path?: string }) => {
        const { data: signData, error: signError } = await client.storage
          .from('interview-audios')
          .createSignedUrl(audio.storage_path || audio.file_path, 3600);
        if (signError || !signData?.signedUrl) {
          console.error(`生成录音签名URL失败 [${audio.storage_path || audio.file_path}]:`, signError?.message);
          return { ...audio, publicUrl: null };
        }
        return {
          ...audio,
          publicUrl: signData.signedUrl,
        };
      })
    );

    return NextResponse.json({ success: true, data: audiosWithUrls });
  } catch (error) {
    console.error('获取录音列表失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
