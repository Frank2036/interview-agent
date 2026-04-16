'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { interviewApi, questionApi, audioApi } from '@/lib/api';
import type { InterviewRecord, InterviewQuestion, QuestionAnswer } from '@/lib/types';

// 评分等级
const SCORE_LEVELS = [
  { score: 5, label: '专家级', description: '能独立主导复杂项目，具备丰富的行业沉淀，可输出方法论并赋能团队' },
  { score: 4, label: '熟练级', description: '精通对应技术能力项，能独立负责核心模块交付，可指导初级员工' },
  { score: 3, label: '应用级', description: '熟练掌握对应技术能力项，能独立完成常规任务' },
  { score: 2, label: '了解级', description: '了解对应技术能力项的基础操作，能在指导下完成简单任务' },
  { score: 1, label: '未知', description: '对应技术能力项仅有基础认知，需要全程指导' },
];

// 初始表单数据
const INITIAL_FORM = {
  employeeName: '',
  department: '',
  position: '',
  interviewDate: new Date().toISOString().split('T')[0],
  interviewer: '',
};

export default function InterviewPage() {
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [records, setRecords] = useState<InterviewRecord[]>([]);
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [currentRecord, setCurrentRecord] = useState<InterviewRecord | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, QuestionAnswer>>({});
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeTab, setActiveTab] = useState<'new' | 'existing'>('new');
  const [selectedRecordId, setSelectedRecordId] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const loadRecords = useCallback(async () => {
    const res = await interviewApi.list();
    if (res.success && res.data) {
      setRecords(res.data);
    }
  }, []);

  const loadQuestions = useCallback(async () => {
    const res = await questionApi.list();
    if (res.success && res.data) {
      setQuestions(res.data);
      return res.data.length > 0;
    }
    return false;
  }, []);

  const loadDefaultQuestions = useCallback(async () => {
    const defaultQuestions = [
      { category: '工作背景与职责', categoryOrder: 1, questionOrder: 1, title: '请介绍一下您的岗位职责和工作内容' },
      { category: '工作背景与职责', categoryOrder: 1, questionOrder: 2, title: '您目前负责的主要项目有哪些？' },
      { category: '规划设计咨询能力', categoryOrder: 2, questionOrder: 1, title: '您是否参与过智慧城市项目的规划设计？' },
      { category: '规划设计咨询能力', categoryOrder: 2, questionOrder: 2, title: '您如何理解智慧城市建设的核心理念？' },
      { category: '规划设计咨询能力', categoryOrder: 2, questionOrder: 3, title: '请举例说明您如何制定技术方案' },
      { category: '技术能力-基础设施类', categoryOrder: 3, questionOrder: 1, title: '您对云平台架构有哪些了解？' },
      { category: '技术能力-基础设施类', categoryOrder: 3, questionOrder: 2, title: '请谈谈您在网络规划方面的经验' },
      { category: '技术能力-数据管理类', categoryOrder: 4, questionOrder: 1, title: '您对数据治理有哪些实践经验？' },
      { category: '技术能力-数据管理类', categoryOrder: 4, questionOrder: 2, title: '请谈谈大数据平台的建设经验' },
      { category: '技术能力-人工智能类', categoryOrder: 5, questionOrder: 1, title: '您对人工智能技术的理解和应用？' },
      { category: '技术能力-应用系统类', categoryOrder: 6, questionOrder: 1, title: '请介绍您参与过的应用系统开发项目' },
    ];

    const res = await questionApi.importQuestions(defaultQuestions);
    if (res.success) {
      await loadQuestions();
    }
  }, [loadQuestions]);

  // 加载问题和历史记录
  useEffect(() => {
    const initQuestions = async () => {
      const hasQuestions = await loadQuestions();
      if (!hasQuestions) {
        await loadDefaultQuestions();
      }
    };
    initQuestions();
    loadRecords();
  }, [loadQuestions, loadDefaultQuestions, loadRecords]);

  // 按分类组织问题
  useEffect(() => {
    if (questions.length > 0) {
      const cats = [...new Set(questions.map(q => q.category))];
      setCategories(cats);
    }
  }, [questions]);

  // 获取当前显示的问题
  const getFilteredQuestions = () => {
    if (selectedCategory === 'all') return questions;
    return questions.filter(q => q.category === selectedCategory);
  };

  const filteredQuestions = getFilteredQuestions();
  const currentQuestion = filteredQuestions[currentQuestionIndex];

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleStartInterview = async () => {
    if (!formData.employeeName || !formData.department || !formData.position) {
      alert('请填写员工基本信息');
      return;
    }

    setIsLoading(true);
    const res = await interviewApi.create(formData);
    if (res.success && res.data) {
      setCurrentRecord(res.data);
      setAnswers({});
      setCurrentQuestionIndex(0);
    } else {
      alert('创建访谈记录失败: ' + res.error);
    }
    setIsLoading(false);
  };

  const handleContinueInterview = async () => {
    if (!selectedRecordId) return;

    setIsLoading(true);
    
    // 确保问题已加载
    if (questions.length === 0) {
      const hasQuestions = await loadQuestions();
      if (!hasQuestions) {
        await loadDefaultQuestions();
      }
    }
    
    const res = await interviewApi.get(selectedRecordId);
    if (res.success && res.data) {
      setCurrentRecord(res.data);
      setAnswers(res.data.answers || {});
      setCurrentQuestionIndex(0);
    }
    setIsLoading(false);
  };

  const handleAnswerChange = (field: keyof QuestionAnswer, value: string | number) => {
    if (!currentQuestion) return;

    setAnswers(prev => ({
      ...prev,
      [currentQuestion.id]: {
        ...prev[currentQuestion.id],
        [field]: value,
      },
    }));
  };

  const handleSaveAnswer = async () => {
    if (!currentRecord || !currentQuestion) return;

    const updatedAnswers = {
      ...answers,
      [currentQuestion.id]: {
        ...answers[currentQuestion.id],
      },
    };

    const res = await interviewApi.update(currentRecord.id, { answers: updatedAnswers });
    if (res.success) {
      setCurrentRecord(res.data!);
      setAnswers(updatedAnswers);
    }
  };

  const handlePrevious = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex(prev => prev - 1);
    }
  };

  const handleNext = () => {
    if (currentQuestionIndex < filteredQuestions.length - 1) {
      handleSaveAnswer();
      setCurrentQuestionIndex(prev => prev + 1);
    }
  };

  const handleStartRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const fileName = `recording_${currentQuestion?.id}_${Date.now()}.webm`;
        const file = new File([audioBlob], fileName, { type: 'audio/webm' });

        if (currentRecord && currentQuestion) {
          const res = await audioApi.upload(file, currentRecord.id, currentQuestion.id);
          if (res.success && res.data) {
            handleAnswerChange('audioFile', res.data.publicUrl);
            alert('录音上传成功');
          }
        }

        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);

      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } catch (error) {
      console.error('启动录音失败:', error);
      alert('无法访问麦克风，请检查权限设置');
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);

      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleGenerateSummary = async () => {
    if (!currentRecord) return;

    // 先保存所有答案
    await interviewApi.update(currentRecord.id, { answers });

    setIsGenerating(true);
    const res = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recordId: currentRecord.id }),
    });

    const result = await res.json();
    if (result.success) {
      alert('访谈纪要生成成功！');
      await loadRecords();
      setCurrentRecord(null);
    } else {
      alert('生成失败: ' + result.error);
    }
    setIsGenerating(false);
  };

  const handleComplete = () => {
    setCurrentRecord(null);
    setAnswers({});
    setCurrentQuestionIndex(0);
    setFormData(INITIAL_FORM);
  };

  // 渲染访谈页面
  if (currentRecord) {
    return (
      <div className="flex flex-col lg:flex-row gap-6">
        {/* 左侧问题导航 */}
        <div className="w-full lg:w-80 bg-white rounded-lg shadow p-4">
          <div className="mb-4">
            <h2 className="text-lg font-semibold mb-2">访谈进度</h2>
            <p className="text-sm text-gray-600">
              {currentRecord.employee_name} - {currentRecord.position}
            </p>
            <p className="text-xs text-gray-500">
              问题 {currentQuestionIndex + 1} / {filteredQuestions.length}
            </p>
          </div>

          {/* 分类筛选 */}
          <div className="mb-4">
            <select
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setCurrentQuestionIndex(0);
              }}
              className="w-full px-3 py-2 border rounded-md text-sm"
            >
              <option value="all">全部类别</option>
              {categories.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {/* 问题列表 */}
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {filteredQuestions.map((q, index) => {
              const answer = answers[q.id];
              const hasAnswer = answer?.answerText || answer?.score;
              const isCurrent = index === currentQuestionIndex;

              return (
                <button
                  key={q.id}
                  onClick={() => setCurrentQuestionIndex(index)}
                  className={`w-full text-left p-2 rounded text-sm transition-colors ${
                    isCurrent
                      ? 'bg-blue-100 border-blue-500 border'
                      : hasAnswer
                      ? 'bg-green-50 hover:bg-green-100'
                      : 'bg-gray-50 hover:bg-gray-100'
                  }`}
                >
                  <span className="font-medium">{q.question_order}.</span> {q.title}
                  {hasAnswer && <span className="ml-1 text-green-600">✓</span>}
                </button>
              );
            })}
          </div>

          {/* 操作按钮 */}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              onClick={handlePrevious}
              disabled={currentQuestionIndex === 0}
              className="px-3 py-1.5 bg-gray-100 text-gray-700 rounded text-sm disabled:opacity-50"
            >
              上一题
            </button>
            <button
              onClick={handleNext}
              disabled={currentQuestionIndex === filteredQuestions.length - 1}
              className="px-3 py-1.5 bg-blue-100 text-blue-700 rounded text-sm disabled:opacity-50"
            >
              下一题
            </button>
            <button
              onClick={handleSaveAnswer}
              className="px-3 py-1.5 bg-green-100 text-green-700 rounded text-sm"
            >
              保存
            </button>
            <button
              onClick={handleComplete}
              className="px-3 py-1.5 bg-gray-200 text-gray-700 rounded text-sm"
            >
              退出访谈
            </button>
          </div>

          {currentQuestionIndex === filteredQuestions.length - 1 && (
            <button
              onClick={handleGenerateSummary}
              disabled={isGenerating}
              className="w-full mt-4 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
            >
              {isGenerating ? '生成中...' : '生成访谈纪要'}
            </button>
          )}
        </div>

        {/* 右侧问题详情 */}
        <div className="flex-1 bg-white rounded-lg shadow p-6">
          {currentQuestion && (
            <>
              <div className="mb-4">
                <span className="inline-block px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded mb-2">
                  {currentQuestion.category}
                </span>
                <h2 className="text-xl font-semibold">
                  {currentQuestion.question_order}. {currentQuestion.title}
                </h2>
              </div>

              {currentQuestion.concept && (
                <div className="mb-4 p-4 bg-gray-50 rounded-lg">
                  <h3 className="font-medium text-gray-700 mb-2">相关概念</h3>
                  <p className="text-gray-600 text-sm">{currentQuestion.concept}</p>
                </div>
              )}

              {currentQuestion.example && (
                <div className="mb-4 p-4 bg-blue-50 rounded-lg">
                  <h3 className="font-medium text-blue-700 mb-2">回答示例</h3>
                  <p className="text-blue-600 text-sm">{currentQuestion.example}</p>
                </div>
              )}

              <div className="mb-4">
                <label className="block font-medium text-gray-700 mb-2">回答内容</label>
                <textarea
                  value={answers[currentQuestion.id]?.answerText || ''}
                  onChange={(e) => handleAnswerChange('answerText', e.target.value)}
                  rows={4}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="请输入回答内容..."
                />
              </div>

              <div className="mb-4">
                <label className="block font-medium text-gray-700 mb-2">能力评分</label>
                <div className="flex flex-wrap gap-2">
                  {SCORE_LEVELS.map((level) => (
                    <button
                      key={level.score}
                      onClick={() => handleAnswerChange('score', level.score)}
                      className={`px-3 py-2 rounded-lg text-sm transition-colors ${
                        answers[currentQuestion.id]?.score === level.score
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      {level.score}分 - {level.label}
                    </button>
                  ))}
                </div>
                {answers[currentQuestion.id]?.score && (
                  <p className="mt-2 text-sm text-gray-600">
                    {SCORE_LEVELS.find(l => l.score === answers[currentQuestion.id]?.score)?.description}
                  </p>
                )}
              </div>

              <div className="mb-4">
                <label className="block font-medium text-gray-700 mb-2">知识及经验描述</label>
                <textarea
                  value={answers[currentQuestion.id]?.description || ''}
                  onChange={(e) => handleAnswerChange('description', e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="请描述相关的知识掌握程度和实践经验..."
                />
              </div>

              <div className="mb-4">
                <label className="block font-medium text-gray-700 mb-2">录音记录</label>
                <div className="flex items-center gap-4">
                  {!isRecording ? (
                    <button
                      onClick={handleStartRecording}
                      className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 flex items-center gap-2"
                    >
                      <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                        <path d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" />
                      </svg>
                      开始录音
                    </button>
                  ) : (
                    <button
                      onClick={handleStopRecording}
                      className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 flex items-center gap-2"
                    >
                      <span className="w-3 h-3 bg-red-500 rounded-full animate-pulse" />
                      停止录音 ({formatTime(recordingTime)})
                    </button>
                  )}

                  {answers[currentQuestion.id]?.audioFile && (
                    <a
                      href={answers[currentQuestion.id]?.audioFile}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 hover:text-blue-800 text-sm"
                    >
                      播放录音
                    </a>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // 渲染开始页面
  return (
    <div className="max-w-4xl mx-auto">
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <h2 className="text-xl font-semibold mb-4">员工访谈调研</h2>

        {/* 标签切换 */}
        <div className="flex border-b mb-6">
          <button
            onClick={() => setActiveTab('new')}
            className={`px-4 py-2 font-medium ${
              activeTab === 'new'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            新建访谈
          </button>
          <button
            onClick={() => setActiveTab('existing')}
            className={`px-4 py-2 font-medium ${
              activeTab === 'existing'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            继续访谈
          </button>
        </div>

        {activeTab === 'new' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  员工姓名 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="employeeName"
                  value={formData.employeeName}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="请输入员工姓名"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  部门 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="department"
                  value={formData.department}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="请输入部门名称"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  职位 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="position"
                  value={formData.position}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="请输入职位名称"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  访谈日期
                </label>
                <input
                  type="date"
                  name="interviewDate"
                  value={formData.interviewDate}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  访谈人
                </label>
                <input
                  type="text"
                  name="interviewer"
                  value={formData.interviewer}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  placeholder="请输入访谈人姓名"
                />
              </div>
            </div>

            <button
              onClick={handleStartInterview}
              disabled={isLoading}
              className="w-full px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 font-medium"
            >
              {isLoading ? '创建中...' : '开始调研'}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {records.length === 0 ? (
              <p className="text-center text-gray-500 py-8">暂无历史访谈记录</p>
            ) : (
              <div className="space-y-3">
                {records.map((record) => (
                  <div
                    key={record.id}
                    onClick={() => setSelectedRecordId(record.id)}
                    className={`p-4 border rounded-lg cursor-pointer transition-colors ${
                      selectedRecordId === record.id
                        ? 'border-blue-500 bg-blue-50'
                        : 'hover:bg-gray-50'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="font-medium">{record.employee_name}</h3>
                        <p className="text-sm text-gray-600">
                          {record.department} - {record.position}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          访谈日期: {record.interview_date}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-1 text-xs rounded ${
                          record.status === 'completed'
                            ? 'bg-green-100 text-green-800'
                            : 'bg-yellow-100 text-yellow-800'
                        }`}
                      >
                        {record.status === 'completed' ? '已完成' : '进行中'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button
              onClick={handleContinueInterview}
              disabled={!selectedRecordId || isLoading}
              className="w-full px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 font-medium"
            >
              {isLoading ? '加载中...' : '继续访谈'}
            </button>
          </div>
        )}
      </div>

      {/* 评分标准说明 */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold mb-4">评分标准</h3>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">等级</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">分值</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">定义</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {SCORE_LEVELS.map((level) => (
                <tr key={level.score}>
                  <td className="px-4 py-2 text-sm font-medium">{level.label}</td>
                  <td className="px-4 py-2 text-sm">{level.score}</td>
                  <td className="px-4 py-2 text-sm text-gray-600">{level.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
