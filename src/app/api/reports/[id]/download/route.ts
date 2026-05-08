import { NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { verifyAuthToken } from '@/lib/auth';

async function authenticate(request: Request): Promise<string | null> {
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace('Bearer ', '');
  if (!token || !(await verifyAuthToken(token))) return null;
  return token;
}

export async function GET(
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

    // 查询报告记录
    const { data: report, error } = await supabase
      .from('generated_reports')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !report) {
      return NextResponse.json({ success: false, error: '报告不存在' }, { status: 404 });
    }

    if (!report.file_path) {
      return NextResponse.json({ success: false, error: '报告文件不存在' }, { status: 404 });
    }

    // 从 Storage 下载
    const { data: fileData, error: downloadError } = await supabase.storage
      .from('report-files')
      .download(report.file_path);

    if (downloadError || !fileData) {
      console.error('[Reports] 下载失败:', downloadError?.message);
      return NextResponse.json({ success: false, error: '下载报告文件失败' }, { status: 500 });
    }

    const buffer = await fileData.arrayBuffer();
    const reportTitle = encodeURIComponent(report.title.replace(/ - .*/, ''));

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${reportTitle}.xlsx"`,
      },
    });
  } catch (err) {
    console.error('[Reports] 下载异常:', err);
    return NextResponse.json({ success: false, error: '下载报告失败' }, { status: 500 });
  }
}
