// API响应类型
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

// 访谈记录类型
export interface InterviewRecord {
  id: string;
  employee_name: string;
  department: string;
  position: string;
  interview_date: string;
  interviewer?: string;
  status: 'in_progress' | 'completed';
  answers?: Record<string, QuestionAnswer>;
  summary_md?: string;
  score_table_md?: string;
  audio_zip_path?: string;
  created_at: string;
  updated_at?: string;
}

// 问题类型
export interface InterviewQuestion {
  id: string;
  category: string;
  category_order: number;
  question_order: number;
  title: string;
  concept?: string;
  example?: string;
  created_at: string;
  updated_at?: string;
}

// 回答类型
export interface QuestionAnswer {
  answerText?: string;
  score?: number;
  description?: string;
  audioFile?: string;
}

// 录音文件类型
export interface InterviewAudio {
  id: string;
  record_id: string;
  question_id: string;
  file_name: string;
  storage_path: string;
  duration?: number;
  publicUrl?: string;
  created_at: string;
  interview_questions?: {
    title: string;
    question_order: number;
  };
}

// 生成结果类型
export interface GenerateResult {
  summaryMd: string;
  scoreTableMd: string;
  fileName: string;
  scoreFileName: string;
}

// 创建访谈记录的请求参数
export interface CreateInterviewRequest {
  employeeName: string;
  department: string;
  position: string;
  interviewDate: string;
  interviewer?: string;
}

// 更新访谈记录的请求参数
export interface UpdateInterviewRequest {
  employeeName?: string;
  department?: string;
  position?: string;
  interviewDate?: string;
  interviewer?: string;
  status?: string;
  answers?: Record<string, QuestionAnswer>;
  summaryMd?: string;
  scoreTableMd?: string;
  audioZipPath?: string;
}

// 创建问题的请求参数
export interface CreateQuestionRequest {
  category: string;
  categoryOrder: number;
  questionOrder: number;
  title: string;
  concept?: string;
  example?: string;
}

// 更新问题的请求参数
export interface UpdateQuestionRequest {
  category?: string;
  categoryOrder?: number;
  questionOrder?: number;
  title?: string;
  concept?: string;
  example?: string;
}
