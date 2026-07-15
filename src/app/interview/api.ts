/**
 * 调研管理模块专属API
 * 仅被 /interview 和 /survey 下的页面使用
 */
import type {
  InterviewRecord,
  InterviewQuestion,
  InterviewAudio,
  CreateInterviewRequest,
  UpdateInterviewRequest,
  CreateQuestionRequest,
  UpdateQuestionRequest,
} from '@/lib/types';
import { request, authHeaders } from '@/lib/api';
import { AUTH_TOKEN_KEY } from '@/lib/auth';

const API_BASE = '/api';

// 访谈记录API
export const interviewApi = {
  list: (params?: {
    employeeName?: string;
    department?: string;
    interviewDate?: string;
  }) => {
    const searchParams = new URLSearchParams();
    if (params?.employeeName) searchParams.set('employeeName', params.employeeName);
    if (params?.department) searchParams.set('department', params.department);
    if (params?.interviewDate) searchParams.set('interviewDate', params.interviewDate);

    const query = searchParams.toString();
    return request<InterviewRecord[]>(`/interviews${query ? `?${query}` : ''}`);
  },

  get: (id: string) => {
    return request<InterviewRecord>(`/interviews/${id}`);
  },

  create: (data: CreateInterviewRequest) => {
    return request<InterviewRecord>('/interviews', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  update: (id: string, data: UpdateInterviewRequest) => {
    return request<InterviewRecord>(`/interviews/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  delete: (id: string) => {
    return request<InterviewRecord>(`/interviews/${id}`, {
      method: 'DELETE',
    });
  },

  /** 手动录入评分（创建无录音/纪要的记录） */
  manualEntry: (data: {
    employee_name: string;
    department: string;
    position: string;
    interview_type: string;
    interview_date: string;
    answers: Record<string, number>;
  }) => {
    return request<InterviewRecord>('/interviews/manual', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  /** 解析Word自评估表 */
  parseWord: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const headers = authHeaders();
    // FormData 不能设置 Content-Type，浏览器会自动加 boundary
    delete (headers as Record<string, string>)['Content-Type'];
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    const res = await fetch('/api/interviews/parse-word', {
      method: 'POST',
      headers: { ...headers, Authorization: `Bearer ${token}` } as Record<string, string>,
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: '解析失败' }));
      throw new Error(err.error || '解析失败');
    }
    return res.json() as Promise<{
      success: boolean;
      data: {
        ratings: Record<string, number>;
        ratingsByIndex: { index: number; score: number; name: string }[];
        employeeName: string;
        department: string;
        position: string;
        totalParsed: number;
        rawTextPreview: string;
      };
    }>;
  },

  /** 标记离职/在职 */
  setActive: (id: string, active: boolean) => {
    return request<InterviewRecord>(`/interviews/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ active }),
    });
  },
};

// 问题API
export const questionApi = {
  list: () => {
    return request<InterviewQuestion[]>('/questions');
  },

  get: (id: string) => {
    return request<InterviewQuestion>(`/questions/${id}`);
  },

  create: (data: CreateQuestionRequest) => {
    return request<InterviewQuestion>('/questions', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  update: (id: string, data: UpdateQuestionRequest) => {
    return request<InterviewQuestion>(`/questions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  delete: (id: string) => {
    return request<InterviewQuestion>(`/questions/${id}`, {
      method: 'DELETE',
    });
  },

  importQuestions: (questions: CreateQuestionRequest[]) => {
    return request<{ message: string }>('/questions', {
      method: 'PUT',
      body: JSON.stringify({ questions }),
    });
  },

  batchUpdate: (updates: Array<{ id: string; categoryOrder?: number; questionOrder?: number; category?: string; section?: string }>) => {
    return request<Array<{ id: string; success: boolean }>>('/questions/batch', {
      method: 'POST',
      body: JSON.stringify({ updates }),
    });
  },

  deleteCategory: (name: string) => {
    return request<{ message: string }>(`/questions/category?name=${encodeURIComponent(name)}`, {
      method: 'DELETE',
    });
  },

  renameCategory: (oldName: string, newName: string) => {
    return request<{ message: string }>('/questions/category', {
      method: 'PUT',
      body: JSON.stringify({ oldName, newName }),
    });
  },
};

// 录音API
export const audioApi = {
  /**
   * 上传录音文件（直传 Supabase Storage + 回调注册路径）
   * 绕过 Next.js 代理层的 body size 限制，避免 413 错误
   */
  upload: async (file: File, recordId: string, questionId: string) => {
    const headers = authHeaders();

    // 5分钟超时
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5 * 60 * 1000);

    try {
      // Step 1: 获取 Supabase 上传凭证
      const tokenRes = await fetch(`${API_BASE}/storage/upload-token`, {
        headers,
        signal: controller.signal,
      });

      if (!tokenRes.ok) {
        if (tokenRes.status === 401) {
          if (typeof window !== 'undefined') {
            const { AUTH_TOKEN_KEY } = await import('@/lib/auth');
            localStorage.removeItem(AUTH_TOKEN_KEY);
            window.dispatchEvent(new CustomEvent('auth:unauthorized'));
          }
          return { success: false as const, error: '未登录，请重新输入密码' };
        }
        return { success: false as const, error: '获取上传凭证失败' };
      }

      const tokenData = await tokenRes.json();
      if (!tokenData.success || !tokenData.data) {
        return { success: false as const, error: '获取上传凭证失败' };
      }

      const { url: supabaseUrl, anonKey, bucket } = tokenData.data;

      // Step 2: 生成唯一存储路径
      const fileExt = file.name.split('.').pop() || 'webm';
      const safeExt = fileExt.replace(/[^a-zA-Z0-9]/g, '').substring(0, 8);
      const timestamp = Date.now();
      const randomSuffix = Math.random().toString(36).substring(2, 6);
      const fileName = `${recordId}_${questionId}_${timestamp}_${randomSuffix}.${safeExt}`;
      const storagePath = `audios/${recordId}/${fileName}`;

      // Step 3: 直传 Supabase Storage
      const arrayBuffer = await file.arrayBuffer();
      const uploadRes = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${storagePath}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${anonKey}`,
          'Content-Type': file.type || 'audio/webm',
          'x-upsert': 'true',
        },
        body: arrayBuffer,
        signal: controller.signal,
      });

      if (!uploadRes.ok) {
        let errMsg = `直传Storage失败 (HTTP ${uploadRes.status})`;
        try {
          const errJson = await uploadRes.json();
          errMsg = errJson.message || errJson.error || errMsg;
        } catch { /* ignore */ }
        console.error('[Audio] 直传Supabase失败:', errMsg);
        return { success: false as const, error: errMsg };
      }

      console.info(`[Audio] 直传Supabase成功 | path: ${storagePath}`);

      // Step 4: 回调注册路径到数据库
      const registerRes = await fetch(`${API_BASE}/audios`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'register',
          recordId,
          questionId,
          storagePath,
          fileName: file.name,
        }),
        signal: controller.signal,
      });

      if (!registerRes.ok) {
        let errorMsg = `注册录音路径失败 (HTTP ${registerRes.status})`;
        try {
          const errData = await registerRes.json();
          errorMsg = errData.error || errorMsg;
        } catch { /* ignore */ }
        return { success: false as const, error: errorMsg };
      }

      const data = await registerRes.json();
      if (data.success === false) {
        return { success: false as const, error: data.error || '注册录音路径失败' };
      }
      return data as import('@/lib/types').ApiResponse<{
        id?: string;
        fileName: string;
        storagePath: string;
        publicUrl: string | null;
      }>;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return { success: false as const, error: '录音上传超时（5分钟），请检查网络连接' };
      }
      const msg = error instanceof Error ? error.message : '网络错误';
      if (msg.includes('Failed to fetch') || msg.includes('NetworkError') || msg.includes('Network request failed')) {
        return { success: false as const, error: '网络连接中断，录音上传失败' };
      }
      return { success: false as const, error: `录音上传失败: ${msg}` };
    } finally {
      clearTimeout(timeoutId);
    }
  },

  listByRecord: (recordId: string) => {
    return request<InterviewAudio[]>(`/audios/${recordId}`);
  },
};

// 导出问题为JSON
export function exportQuestionsJson(questions: InterviewQuestion[]) {
  const dataStr = JSON.stringify(questions, null, 2);
  const dataBlob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(dataBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `interview_questions_${new Date().toISOString().split('T')[0]}.json`;
  link.click();
  URL.revokeObjectURL(url);
}
