import type {
  ApiResponse,
  InterviewRecord,
  InterviewQuestion,
  InterviewAudio,
  CreateInterviewRequest,
  UpdateInterviewRequest,
  CreateQuestionRequest,
  UpdateQuestionRequest,
  GenerateResult,
} from './types';

const API_BASE = '/api';

// 通用请求函数
async function request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  try {
    const isFormData = options.body instanceof FormData;

    const response = await fetch(`${API_BASE}${endpoint}`, {
      credentials: 'same-origin',
      headers: isFormData
        ? {}  // FormData 不设 Content-Type，浏览器自动处理
        : { 'Content-Type': 'application/json', ...options.headers },
      ...options,
    });

    // 401 未登录：触发全局事件，弹出登录框
    if (response.status === 401) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('auth:unauthorized'));
      }
      return { success: false, error: '未登录，请重新输入密码' };
    }

    if (!response.ok) {
      let errorMsg = `请求失败 (${response.status})`;
      try {
        const errData = await response.json();
        if (errData.error) errorMsg = errData.error;
      } catch {
        // JSON 解析失败，使用默认错误信息
      }
      return { success: false, error: errorMsg };
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error(`API请求失败 [${endpoint}]:`, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : '网络请求失败',
    };
  }
}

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

    const response = await fetch(`${API_BASE}/audios`, {
      method: 'POST',
      credentials: 'same-origin',
      body: formData,
    });

    if (response.status === 401) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('auth:unauthorized'));
      }
      return { success: false, error: '未登录，请重新输入密码' };
    }

    const data = await response.json();
    return data as ApiResponse<{
      id: string;
      fileName: string;
      storagePath: string;
      publicUrl: string;
    }>;
  },

  listByRecord: (recordId: string) => {
    return request<InterviewAudio[]>(`/audios/${recordId}`);
  },
};

// 下载 Markdown 文件
export function downloadFile(content: string, fileName: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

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

// 格式化日期
export function formatDate(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch {
    return dateStr;
  }
}

// 格式化日期时间
export function formatDateTime(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return dateStr;
  }
}
