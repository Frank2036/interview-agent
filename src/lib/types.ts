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
  join_date?: string;
  status: 'in_progress' | 'completed';
  answers?: Record<string, QuestionAnswer>;
  summary_md?: string;
  score_table_md?: string;
  audio_zip_path?: string;
  audio_public_url?: string;
  additional_info?: string;
  active?: boolean;
  created_at: string;
  updated_at?: string;
}

// 问题类型
export interface InterviewQuestion {
  id: string;
  category: string;
  section?: string;
  category_order: number;
  question_order: number;
  title: string;
  question?: string;
  concept?: string;
  example?: string;
  has_rating?: boolean;
  has_priority?: boolean;
  priority?: string;
  /** 能力类型：platform平台产品 / implementation技术实施 / service咨询服务 / knowledge领域知识 */
  capability_type?: 'platform' | 'implementation' | 'service' | 'knowledge';
  created_at: string;
  updated_at?: string;
}

// 回答类型（统一字段，不再保留兼容字段）
export interface QuestionAnswer {
  knowledgeExperience: string;
  rating: number | null;
  manual_override?: boolean; // 用户在打分表界面主动修改的评分，不应被 LLM 覆盖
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
  additionalInfo?: string;
  active?: boolean;
}

// 创建问题的请求参数
export interface CreateQuestionRequest {
  category: string;
  section?: string;
  categoryOrder: number;
  questionOrder: number;
  title: string;
  question?: string;
  concept?: string;
  example?: string;
  hasRating?: boolean;
}

// 更新问题的请求参数
export interface UpdateQuestionRequest {
  category?: string;
  section?: string;
  categoryOrder?: number;
  questionOrder?: number;
  title?: string;
  question?: string;
  concept?: string;
  example?: string;
  hasRating?: boolean;
}

// 评分标准描述
export const RATING_DESCRIPTIONS: Record<number, string> = {
  1: '对对应技术能力项仅有基础认知，无法独立开展工作，需要全程指导。',
  2: '了解对应技术能力项的基础操作，能在指导下完成简单任务，缺乏独立项目经验。',
  3: '熟练掌握对应技术能力项，能独立完成常规任务，具备1-2个相关项目经验，遇到复杂问题需上级或专家协助。',
  4: '精通对应技术能力项，能独立负责核心模块交付，具备多个成功项目经验，可指导初级员工解决问题。',
  5: '能独立主导复杂项目，具备丰富的行业沉淀，可输出方法论并赋能团队，过往交付成果被客户高度认可。',
};
