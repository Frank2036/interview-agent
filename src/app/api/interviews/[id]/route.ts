import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { clearCache, CACHE_KEYS } from '@/lib/cache';
import { parseScoreTableToAnswers } from '@/app/api/generate/score-prompt';
import { requireAdminRole } from '@/lib/auth';
import { auditLog, getClientIp } from '@/lib/audit';

// UUID 格式校验
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
    const adminCheck = await requireAdminRole(request);
    if (adminCheck instanceof Response) return adminCheck;
    const { id } = await params;
    const client = getSupabaseClient();
    const body = await request.json();

    const updateData: Record<string, unknown> = { updated_at: new Date().toISOString() };
    
    if (body.employeeName !== undefined) updateData.employee_name = String(body.employeeName).trim();
    if (body.department !== undefined) updateData.department = String(body.department).trim();
    if (body.position !== undefined) updateData.position = String(body.position).trim();
    if (body.interviewDate !== undefined) updateData.interview_date = String(body.interviewDate);
    if (body.interviewer !== undefined) updateData.interviewer = body.interviewer ? String(body.interviewer).trim() : null;
    if (body.status !== undefined) {
      // 只允许合法的状态值
      const validStatuses = ['in_progress', 'completed'];
      const status = String(body.status);
      if (!validStatuses.includes(status)) {
        return NextResponse.json({ success: false, error: '非法状态值' }, { status: 400 });
      }
      updateData.status = status;
    }
    if (body.answers !== undefined) updateData.answers = body.answers;
    if (body.summaryMd !== undefined) updateData.summary_md = body.summaryMd;
    if (body.scoreTableMd !== undefined) {
      updateData.score_table_md = body.scoreTableMd;
      
      // 当打分表被编辑保存时，检测手动修改的评分并标记 manual_override
      // 需要获取当前记录的 answers 和问题列表
      if (body.detectManualOverrides) {
        const { data: currentRecord } = await client
          .from('interview_records')
          .select('answers')
          .eq('id', id)
          .maybeSingle();

        const { data: questions } = await client
          .from('interview_questions')
          .select('id, title, has_rating')
          .order('question_order');

        if (currentRecord?.answers && questions?.length) {
          const existingAnswers = currentRecord.answers as Record<string, unknown>;
          const newAnswers = parseScoreTableToAnswers(
            body.scoreTableMd,
            questions,
            existingAnswers
          );

          // 比较新旧 answers，标记 manual_override
          for (const q of questions) {
            if (q.has_rating === false) continue;
            const qId = q.id;
            const oldRating = (existingAnswers[qId] as Record<string, unknown>)?.rating;
            const newRating = (newAnswers[qId] as Record<string, unknown>)?.rating;

            if (typeof oldRating === 'number' && typeof newRating === 'number' && oldRating !== newRating) {
              // 评分被修改了，标记为手动覆盖
              const answer = newAnswers[qId] as Record<string, unknown>;
              if (answer) {
                answer.manual_override = true;
              }
            }
          }

          updateData.answers = newAnswers;
        }
      }
    }
    if (body.audioZipPath !== undefined) updateData.audio_zip_path = body.audioZipPath;
    if (body.additionalInfo !== undefined) updateData.additional_info = String(body.additionalInfo);
    if (body.active !== undefined) updateData.active = Boolean(body.active);

    const { data, error } = await client
      .from('interview_records')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();

    if (error) throw new Error(`更新失败: ${error.message}`);

    auditLog({ action: 'update', resource: 'interview_records', resource_id: id, username: adminCheck.username, role: adminCheck.role, ip: getClientIp(request) });
    clearCache(CACHE_KEYS.DASHBOARD);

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
    const adminCheck = await requireAdminRole(request);
    if (adminCheck instanceof Response) return adminCheck;
    const { id } = await params;

    // 校验 ID 格式
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ success: false, error: '非法的记录ID' }, { status: 400 });
    }

    const client = getSupabaseClient();

    // 先获取关联的录音文件路径（用于删除Storage中的文件）
    const { data: audios } = await client
      .from('interview_audios')
      .select('storage_path')
      .eq('record_id', id);

    // 获取记录本身的完整录音路径
    const { data: record } = await client
      .from('interview_records')
      .select('audio_zip_path')
      .eq('id', id)
      .maybeSingle();

    // 删除Storage中的录音文件（静默失败，不影响主流程）
    const storagePaths: string[] = [];
    if (audios?.length) {
      storagePaths.push(...audios.map((a: { storage_path?: string }) => a.storage_path).filter((p: string | undefined): p is string => Boolean(p)));
    }
    if (record?.audio_zip_path) {
      storagePaths.push(record.audio_zip_path);
    }

    if (storagePaths.length > 0) {
      const { error: storageError } = await client.storage
        .from('interview-audios')
        .remove(storagePaths);

      if (storageError) {
        console.warn('删除Storage录音文件失败:', storageError.message);
      }
    }

    // 删除关联的录音记录（级联删除应该已处理，但显式执行更安全）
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

    auditLog({ action: 'delete', resource: 'interview_records', resource_id: id, username: adminCheck.username, role: adminCheck.role, ip: getClientIp(request) });
    clearCache(CACHE_KEYS.DASHBOARD);

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('删除访谈记录失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
