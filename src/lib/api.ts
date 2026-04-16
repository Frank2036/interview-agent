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
    const response = await fetch(`${API_BASE}${endpoint}`, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    });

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
  // 获取访谈记录列表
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

  // 获取单个访谈记录
  get: (id: string) => {
    return request<InterviewRecord>(`/interviews/${id}`);
  },

  // 创建访谈记录
  create: (data: CreateInterviewRequest) => {
    return request<InterviewRecord>('/interviews', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // 更新访谈记录
  update: (id: string, data: UpdateInterviewRequest) => {
    return request<InterviewRecord>(`/interviews/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // 删除访谈记录
  delete: (id: string) => {
    return request<InterviewRecord>(`/interviews/${id}`, {
      method: 'DELETE',
    });
  },
};

// 问题API
export const questionApi = {
  // 获取所有问题
  list: () => {
    return request<InterviewQuestion[]>('/questions');
  },

  // 获取单个问题
  get: (id: string) => {
    return request<InterviewQuestion>(`/questions/${id}`);
  },

  // 创建问题
  create: (data: CreateQuestionRequest) => {
    return request<InterviewQuestion>('/questions', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // 更新问题
  update: (id: string, data: UpdateQuestionRequest) => {
    return request<InterviewQuestion>(`/questions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  // 删除问题
  delete: (id: string) => {
    return request<InterviewQuestion>(`/questions/${id}`, {
      method: 'DELETE',
    });
  },

  // 批量导入问题
  importQuestions: (questions: CreateQuestionRequest[]) => {
    return request<{ message: string }>('/questions', {
      method: 'PUT',
      body: JSON.stringify({ questions }),
    });
  },

  // 导出问题为JSON
  exportQuestions: (questions: InterviewQuestion[]) => {
    const dataStr = JSON.stringify(questions, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `interview_questions_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
  },
};

// 录音API
export const audioApi = {
  // 上传录音
  upload: async (file: File, recordId: string, questionId: string) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('recordId', recordId);
    formData.append('questionId', questionId);

    const response = await fetch(`${API_BASE}/audios`, {
      method: 'POST',
      body: formData,
    });

    return response.json() as Promise<ApiResponse<{
      id: string;
      fileName: string;
      storagePath: string;
      publicUrl: string;
    }>>;
  },

  // 获取某个访谈的所有录音
  listByRecord: (recordId: string) => {
    return request<InterviewAudio[]>(`/audios/${recordId}`);
  },
};

// 生成API
export const generateApi = {
  // 生成访谈纪要
  generate: (recordId: string) => {
    return request<GenerateResult>('/generate', {
      method: 'POST',
      body: JSON.stringify({ recordId }),
    });
  },
};

// 下载文件
export function downloadFile(content: string, fileName: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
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
