import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';

// 上传录音文件
export async function POST(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const formData = await request.formData();
    
    const file = formData.get('file') as File;
    const recordId = formData.get('recordId') as string;
    const questionId = formData.get('questionId') as string;

    if (!file || !recordId || !questionId) {
      return NextResponse.json({ success: false, error: '缺少必要参数' }, { status: 400 });
    }

    // 生成唯一文件名
    const fileExt = file.name.split('.').pop() || 'webm';
    const timestamp = Date.now();
    const fileName = `${recordId}_${questionId}_${timestamp}.${fileExt}`;
    const storagePath = `audios/${recordId}/${fileName}`;

    // 读取文件为ArrayBuffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // 上传到Supabase Storage
    const { error: uploadError } = await client.storage
      .from('interview-audios')
      .upload(storagePath, buffer, {
        contentType: file.type || 'audio/webm',
        upsert: true,
      });

    if (uploadError) throw new Error(`上传文件失败: ${uploadError.message}`);

    // 获取公共URL
    const { data: urlData } = client.storage
      .from('interview-audios')
      .getPublicUrl(storagePath);

    // 完整录音（questionId='complete'）存到 record 的 audio_zip_path 字段
    if (questionId === 'complete') {
      const { error: updateError } = await client
        .from('interview_records')
        .update({ audio_zip_path: storagePath, updated_at: new Date().toISOString() })
        .eq('id', recordId);

      if (updateError) throw new Error(`保存录音路径失败: ${updateError.message}`);

      return NextResponse.json({
        success: true,
        data: {
          fileName: file.name,
          storagePath,
          publicUrl: urlData.publicUrl,
        },
      });
    }

    // 逐题录音：保存录音记录到 interview_audios 表
    const { data: audioData, error: dbError } = await client
      .from('interview_audios')
      .insert({
        record_id: recordId,
        question_id: questionId,
        file_name: file.name,
        storage_path: storagePath,
      })
      .select()
      .single();

    if (dbError) throw new Error(`保存录音记录失败: ${dbError.message}`);

    return NextResponse.json({
      success: true,
      data: {
        id: audioData.id,
        fileName: audioData.file_name,
        storagePath: audioData.storage_path,
        publicUrl: urlData.publicUrl,
      },
    });
  } catch (error) {
    console.error('上传录音失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
