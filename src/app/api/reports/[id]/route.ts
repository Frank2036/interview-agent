import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { verifyAuthToken } from '@/lib/auth';

async function authenticate(request: Request): Promise<string | null> {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace('Bearer ', '');
  if (!token || !(await verifyAuthToken(token))) return null;
  return token;
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const token = await authenticate(request);
  if (!token) {
    return NextResponse.json({ error: '未登录', code: 'UNAUTHORIZED' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const supabase = getSupabaseClient();

    // 先查文件路径
    const { data: report, error: queryError } = await supabase
      .from('generated_reports')
      .select('file_path')
      .eq('id', id)
      .single();

    if (queryError || !report) {
      return NextResponse.json({ success: false, error: '报告不存在' }, { status: 404 });
    }

    // 删除 Storage 文件
    if (report.file_path) {
      await supabase.storage
        .from('report-files')
        .remove([report.file_path]);
    }

    // 删除数据库记录
    const { error } = await supabase
      .from('generated_reports')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('[Reports] 删除失败:', error.message);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[Reports] 删除异常:', err);
    return NextResponse.json({ success: false, error: '删除报告失败' }, { status: 500 });
  }
}
