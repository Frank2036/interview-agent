import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { requireAdminRole } from '@/lib/auth';

// 录音上传可能耗时较长
export const maxDuration = 60;

// 文件大小限制: 100MB
const MAX_FILE_SIZE = 100 * 1024 * 1024;

// 允许的音频 MIME 类型
const ALLOWED_AUDIO_TYPES = [
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
];

// UUID 格式校验
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 上传录音文件 / 注册直传录音路径
export async function POST(request: NextRequest) {
  const adminCheck = await requireAdminRole(request);
  if (adminCheck instanceof Response) return adminCheck;
  try {
    const client = getSupabaseClient();
    const contentType = request.headers.get('content-type') || '';

    // 注册模式：前端直传 Supabase Storage 后回调，只传路径（小请求体，绕过代理 body size 限制）
    if (contentType.includes('application/json')) {
      const body = await request.json();
      if (body.mode === 'register') {
        return await handleRegister(client, body);
      }
    }

    // 传统模式：通过 API Route 上传文件
    const formData = await request.formData();
    
    const file = formData.get('file') as File;
    const recordId = formData.get('recordId') as string;
    const questionId = formData.get('questionId') as string;

    if (!file || !recordId || !questionId) {
      console.warn('[Audio] 上传参数缺失');
      return NextResponse.json({ success: false, error: '缺少必要参数' }, { status: 400 });
    }

    console.info(`[Audio] 收到上传请求 | recordId: ${recordId} | questionId: ${questionId} | 文件: ${file.name} | 大小: ${(file.size / 1024 / 1024).toFixed(2)}MB | 类型: ${file.type}`);

    // 校验 recordId 格式
    if (!UUID_REGEX.test(recordId)) {
      return NextResponse.json({ success: false, error: '非法的记录ID' }, { status: 400 });
    }

    // 校验 questionId 格式（'complete' 是特殊值）
    if (questionId !== 'complete' && !UUID_REGEX.test(questionId)) {
      return NextResponse.json({ success: false, error: '非法的问题ID' }, { status: 400 });
    }

    // 文件大小校验
    if (file.size > MAX_FILE_SIZE) {
      console.error(`[Audio] 文件超限 | 大小: ${(file.size / 1024 / 1024).toFixed(2)}MB | 限制: 100MB`);
      return NextResponse.json({ success: false, error: '文件大小超过100MB限制' }, { status: 400 });
    }

    // 文件类型校验（宽松：允许空类型或常见音频类型）
    if (file.type && !ALLOWED_AUDIO_TYPES.includes(file.type) && !file.type.startsWith('audio/')) {
      console.error(`[Audio] 不支持的格式: ${file.type}`);
      return NextResponse.json({ success: false, error: '不支持的音频格式' }, { status: 400 });
    }

    // 生成唯一文件名
    const fileExt = file.name.split('.').pop() || 'webm';
    const timestamp = Date.now();
    const safeExt = fileExt.replace(/[^a-zA-Z0-9]/g, '').substring(0, 8);
    const fileName = `${recordId}_${questionId}_${timestamp}.${safeExt}`;
    const storagePath = `audios/${recordId}/${fileName}`;

    // 读取文件为ArrayBuffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    console.info(`[Audio] 开始上传到Supabase | path: ${storagePath}`);

    // 上传到Supabase Storage
    const { error: uploadError } = await client.storage
      .from('interview-audios')
      .upload(storagePath, buffer, {
        contentType: file.type || 'audio/webm',
        upsert: true,
      });

    if (uploadError) {
      console.error('[Audio] Supabase上传失败:', uploadError.message);
      throw new Error(`上传文件失败: ${uploadError.message}`);
    }

    console.info(`[Audio] Supabase上传成功 | path: ${storagePath}`);

    // 获取签名URL
    const { data: signData, error: signError } = await client.storage
      .from('interview-audios')
      .createSignedUrl(storagePath, 3600);
    const signedUrl = signData?.signedUrl || null;
    if (signError) {
      console.error('[Audio] 生成签名URL失败:', signError.message);
    }

    // 完整录音（questionId='complete'）存到 record 的 audio_zip_path 字段
    if (questionId === 'complete') {
      const { error: updateError } = await client
        .from('interview_records')
        .update({ audio_zip_path: storagePath, updated_at: new Date().toISOString() })
        .eq('id', recordId);

      if (updateError) {
        console.error('[Audio] 更新audio_zip_path失败:', updateError.message);
        throw new Error(`保存录音路径失败: ${updateError.message}`);
      }

      console.info(`[Audio] 完整录音上传完成 | recordId: ${recordId} | path: ${storagePath}`);

      return NextResponse.json({
        success: true,
        data: {
          fileName: file.name,
          storagePath,
          publicUrl: signedUrl,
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

    if (dbError) {
      console.error('[Audio] 保存录音记录失败:', dbError.message);
      throw new Error(`保存录音记录失败: ${dbError.message}`);
    }

    console.info(`[Audio] 逐题录音上传完成 | recordId: ${recordId} | questionId: ${questionId} | audioId: ${audioData.id}`);

    return NextResponse.json({
      success: true,
      data: {
        id: audioData.id,
        fileName: audioData.file_name,
        storagePath: audioData.storage_path,
        publicUrl: signedUrl,
      },
    });
  } catch (error) {
    console.error('[Audio] 上传异常:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}

/**
 * 注册模式：前端直传 Supabase Storage 后回调
 * 只接收 storagePath 等元数据，不再接收文件
 */
async function handleRegister(client: ReturnType<typeof getSupabaseClient>, body: {
  recordId: string;
  questionId: string;
  storagePath: string;
  fileName: string;
}) {
  const { recordId, questionId, storagePath, fileName } = body;

  if (!recordId || !questionId || !storagePath) {
    console.warn('[Audio] 注册模式参数缺失');
    return NextResponse.json({ success: false, error: '缺少必要参数' }, { status: 400 });
  }

  // 校验 recordId 格式
  if (!UUID_REGEX.test(recordId)) {
    return NextResponse.json({ success: false, error: '非法的记录ID' }, { status: 400 });
  }

  // 校验 questionId 格式
  if (questionId !== 'complete' && !UUID_REGEX.test(questionId)) {
    return NextResponse.json({ success: false, error: '非法的问题ID' }, { status: 400 });
  }

  // 校验 storagePath 格式（防止路径注入）
  if (!storagePath.startsWith('audios/') || storagePath.includes('..')) {
    return NextResponse.json({ success: false, error: '非法的存储路径' }, { status: 400 });
  }

  console.info(`[Audio] 注册直传录音 | recordId: ${recordId} | questionId: ${questionId} | path: ${storagePath}`);

  // 获取签名URL
  const { data: signData, error: signError } = await client.storage
    .from('interview-audios')
    .createSignedUrl(storagePath, 3600);
  const signedUrl = signData?.signedUrl || null;
  if (signError) {
    console.error('[Audio] 生成签名URL失败:', signError.message);
  }

  // 完整录音（questionId='complete'）存到 record 的 audio_zip_path 字段
  if (questionId === 'complete') {
    const { error: updateError } = await client
      .from('interview_records')
      .update({ audio_zip_path: storagePath, updated_at: new Date().toISOString() })
      .eq('id', recordId);

    if (updateError) {
      console.error('[Audio] 更新audio_zip_path失败:', updateError.message);
      return NextResponse.json({ success: false, error: `保存录音路径失败: ${updateError.message}` }, { status: 500 });
    }

    console.info(`[Audio] 完整录音注册完成 | recordId: ${recordId} | path: ${storagePath}`);

    return NextResponse.json({
      success: true,
      data: {
        fileName: fileName || 'recording',
        storagePath,
        publicUrl: signedUrl,
      },
    });
  }

  // 逐题录音：保存录音记录到 interview_audios 表
  const { data: audioData, error: dbError } = await client
    .from('interview_audios')
    .insert({
      record_id: recordId,
      question_id: questionId,
      file_name: fileName || 'recording',
      storage_path: storagePath,
    })
    .select()
    .single();

  if (dbError) {
    console.error('[Audio] 保存录音记录失败:', dbError.message);
    return NextResponse.json({ success: false, error: `保存录音记录失败: ${dbError.message}` }, { status: 500 });
  }

  console.info(`[Audio] 逐题录音注册完成 | recordId: ${recordId} | questionId: ${questionId} | audioId: ${audioData.id}`);

  return NextResponse.json({
    success: true,
    data: {
      id: audioData.id,
      fileName: audioData.file_name,
      storagePath: audioData.storage_path,
      publicUrl: signedUrl,
    },
  });
}
