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
  upload: async (file: File, recordId: string, questionId: string) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('recordId', recordId);
    formData.append('questionId', questionId);

    const headers = authHeaders();

    // 录音上传可能较慢，设置5分钟超时
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5 * 60 * 1000);

    try {
      const response = await fetch(`${API_BASE}/audios`, {
        method: 'POST',
        headers,
        body: formData,
        signal: controller.signal,
      });

      if (response.status === 401) {
        if (typeof window !== 'undefined') {
          const { AUTH_TOKEN_KEY } = await import('@/lib/auth');
          localStorage.removeItem(AUTH_TOKEN_KEY);
          window.dispatchEvent(new CustomEvent('auth:unauthorized'));
        }
        return { success: false as const, error: '未登录，请重新输入密码' };
      }

      // 非成功状态码，尝试解析错误信息
      if (!response.ok) {
        let errorMsg = `上传失败 (HTTP ${response.status})`;
        try {
          const errData = await response.json();
          // 兼容多种错误响应格式:
          // 标准格式: { success: false, error: '...' }
          // 代理格式: { statusCode: 504, message: 'Gateway Timeout' }
          // 其他格式: { detail: '...' } / { msg: '...' }
          errorMsg = errData.error || errData.message || errData.detail || errData.msg || errorMsg;
        } catch {
          // JSON 解析失败，使用默认消息
          if (response.status === 504) errorMsg = '服务器超时，录音文件可能过大';
          if (response.status === 413) errorMsg = '录音文件超过服务器大小限制';
        }
        return { success: false as const, error: errorMsg };
      }

      const data = await response.json();
      // 校验响应格式
      if (data.success === false) {
        return { success: false as const, error: data.error || '服务器返回未知错误' };
      }
      return data as import('@/lib/types').ApiResponse<{
        id: string;
        fileName: string;
        storagePath: string;
        publicUrl: string;
      }>;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return { success: false as const, error: '录音上传超时（5分钟），请检查网络连接' };
      }
      const msg = error instanceof Error ? error.message : '网络错误';
      // 区分网络中断和其他错误
      if (msg.includes('Failed to fetch') || msg.includes('NetworkError') || msg.includes('Network request failed')) {
        return { success: false as const, error: '网络连接中断，录音上传失败（录音数据已保存在本地）' };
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
