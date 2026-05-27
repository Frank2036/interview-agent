'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { interviewApi, questionApi, audioApi } from './api';
import './interview.css';
import type { InterviewRecord, InterviewQuestion, QuestionAnswer } from '@/lib/types';
import { useRecording } from '@/hooks/use-recording';
import { useAuth } from '@/hooks/use-auth';
import { AUTH_TOKEN_KEY } from '@/lib/auth';
import { QuestionNav } from '@/components/interview/question-nav';
import { BasicInfoForm } from '@/components/interview/basic-info-form';
import { QuestionDetail } from '@/components/interview/question-detail';
import { CompleteModal } from '@/components/interview/complete-modal';

// 初始表单数据
const INITIAL_FORM = {
  employeeName: '',
  department: '',
  position: '',
  joinDate: '',
  interviewDate: new Date().toISOString().split('T')[0],
  interviewer: '',
};

export default function InterviewPage() {
  const { authenticated, role, loading: authLoading } = useAuth();
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [currentRecord, setCurrentRecord] = useState<InterviewRecord | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, QuestionAnswer>>({});
  const [isInterviewStarted, setIsInterviewStarted] = useState(false);

  // 只读(viewer)无权访问调研页面，重定向到首页
  useEffect(() => {
    if (!authLoading && authenticated && role === 'viewer') {
      window.location.href = '/';
    }
  }, [authLoading, authenticated, role]);
  const [activeTab, setActiveTab] = useState<'basic' | 'questions'>('basic');
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [isGenerating, setIsGenerating] = useState(false);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [isLoadingQuestions, setIsLoadingQuestions] = useState(false);

  const recording = useRecording();

  // 用 ref 缓存录音 blob，绕过 React setState 异步问题
  const audioBlobRef = useRef<Blob | null>(null);
  // 加载问题列表
  const loadQuestions = useCallback(async () => {
    setIsLoadingQuestions(true);
    try {
      const res = await questionApi.list();
      if (res.success && res.data) {
        setQuestions(res.data);
      }
    } finally {
      setIsLoadingQuestions(false);
    }
  }, []);

  useEffect(() => {
    if (authenticated && !authLoading) {
      loadQuestions();
    }
  }, [authenticated, authLoading, loadQuestions]);

  const currentQuestion = questions[currentQuestionIndex];

  // 按分类组织问题
  const groupedQuestions = questions.reduce<Record<string, InterviewQuestion[]>>((acc, q) => {
    const category = q.category || q.section || '未分类';
    if (!acc[category]) acc[category] = [];
    acc[category].push(q);
    return acc;
  }, {});

  const sections = Object.keys(groupedQuestions);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    setFormData(prev => ({ ...prev, [id]: value }));
  };

  const toggleSection = (section: string) => {
    setCollapsedSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  // 点击分类标题切换到该分类第一题
  const handleSectionClick = (section: string) => {
    const sectionQuestions = groupedQuestions[section];
    if (sectionQuestions && sectionQuestions.length > 0) {
      const firstQuestion = sectionQuestions[0];
      const globalIndex = questions.findIndex(q => q.id === firstQuestion.id);
      if (globalIndex >= 0) {
        setCurrentQuestionIndex(globalIndex);
        setActiveTab('questions');
      }
    }
  };

  const handleStartInterview = async () => {
    if (!formData.employeeName || !formData.department || !formData.position) {
      alert('请填写员工姓名、部门、职位信息');
      return;
    }

    // 尝试开始录音
    console.info(`[Interview] 开始调研 | 员工: ${formData.employeeName} | 部门: ${formData.department}`);
    const recordingStarted = await recording.start();

    if (!recordingStarted) {
      console.error('[Interview] 录音启动失败，本次访谈将无录音');
      alert('录音启动失败（可能未授权麦克风），本次访谈将无录音，但仍可继续');
    } else {
      console.info('[Interview] 录音已启动');
    }

    setIsInterviewStarted(true);
    setCurrentQuestionIndex(0);
    setAnswers({});

    // 创建访谈记录
    const res = await interviewApi.create({
      employeeName: formData.employeeName,
      department: formData.department,
      position: formData.position,
      interviewDate: formData.interviewDate,
      interviewer: formData.interviewer || undefined,
    });

    if (res.success && res.data) {
      setCurrentRecord(res.data);
    }
  };

  const handleEndInterview = async () => {
    console.info('[Interview] 结束调研，准备保存录音数据');
    // 无论 isRecording 状态如何，都尝试获取录音数据
    // 长时间录音时 MediaRecorder 可能中途停止，但 audioChunks 中仍有数据
    if (recording.isRecording) {
      const blob = await recording.stop();
      audioBlobRef.current = blob;
      if (blob) {
        console.info(`[Interview] 录音停止成功 | size: ${(blob.size / 1024 / 1024).toFixed(2)}MB`);
      } else {
        console.error('[Interview] 录音停止后blob为null');
      }
    } else if (recording.audioBlob) {
      // MediaRecorder 中途停止了，但已有录音数据
      audioBlobRef.current = recording.audioBlob;
      console.info(`[Interview] 录音曾中途停止，使用已有数据 | size: ${(recording.audioBlob.size / 1024 / 1024).toFixed(2)}MB`);
    } else {
      // 检查是否录音从未启动
      console.warn('[Interview] 结束访谈时无录音数据，isRecording=false, audioBlob=null');
    }
    // 最终检查：如果仍无数据，也记录状态供排查
    if (!audioBlobRef.current) {
      console.warn(`[Interview] 无录音数据 | isRecording: ${recording.isRecording} | audioError: ${recording.audioError} | audioBlob: ${recording.audioBlob ? 'exists' : 'null'}`);
    }
    setShowCompleteModal(true);
  };

  const handleRatingChange = (rating: number) => {
    if (!currentQuestion) return;
    setAnswers(prev => ({
      ...prev,
      [currentQuestion.id]: {
        ...prev[currentQuestion.id],
        rating,
        knowledgeExperience: prev[currentQuestion.id]?.knowledgeExperience || '',
      },
    }));
  };

  const handleKnowledgeChange = (value: string) => {
    if (!currentQuestion) return;
    setAnswers(prev => ({
      ...prev,
      [currentQuestion.id]: {
        ...prev[currentQuestion.id],
        rating: prev[currentQuestion.id]?.rating ?? null,
        knowledgeExperience: value,
      },
    }));
  };

  const saveCurrentAnswer = async () => {
    if (!currentRecord || !currentQuestion) return;

    const answer = answers[currentQuestion.id];

    await interviewApi.update(currentRecord.id, {
      answers: {
        ...answers,
        [currentQuestion.id]: answer,
      },
    });
  };

  const handlePrevious = () => {
    if (currentQuestionIndex > 0) {
      saveCurrentAnswer();
      setCurrentQuestionIndex(prev => prev - 1);
    }
  };

  const handleNext = () => {
    if (currentQuestionIndex < questions.length - 1) {
      saveCurrentAnswer();
      setCurrentQuestionIndex(prev => prev + 1);
    }
  };

  const handleQuestionSelect = (globalIndex: number) => {
    saveCurrentAnswer();
    setCurrentQuestionIndex(globalIndex);
  };

  const handleGenerateSummary = async () => {
    if (!currentRecord) return;

    setIsGenerating(true);

    try {
      // 上传完整录音（如果有）—— 从 ref 读取，避免 React setState 异步问题
      const audioBlob = audioBlobRef.current;
      if (audioBlob && audioBlob.size > 0) {
        const fileName = `${formData.employeeName}_${formData.interviewDate}_完整录音.webm`;
        const file = new File([audioBlob], fileName, { type: 'audio/webm' });
        console.info(`[Interview] 上传录音 | 文件: ${fileName} | 大小: ${(audioBlob.size / 1024 / 1024).toFixed(2)}MB`);
        try {
          const uploadResult = await audioApi.upload(file, currentRecord.id, 'complete');
          if (!uploadResult.success) {
            console.error('[Interview] 录音上传失败:', uploadResult.error);
            const errMsg = uploadResult.error || '未知错误';
            alert(`录音上传失败: ${errMsg}\n\n可能原因: 录音文件较大，网络上传超时。\n将继续生成纪要（不含录音转写）。`);
          } else {
            console.info('[Interview] 录音上传成功');
          }
        } catch (uploadErr) {
          console.error('[Interview] 录音上传异常:', uploadErr);
          alert(`录音上传异常: ${uploadErr instanceof Error ? uploadErr.message : '网络错误'}\n\n将继续生成纪要（不含录音转写）。`);
        }
      } else if (recording.isRecording || recording.audioError) {
        console.warn('[Interview] 无录音数据可供上传，录音可能未成功启动');
      } else {
        console.warn('[Interview] 无录音数据（audioBlob为空或size=0），跳过录音上传');
      }

      // 保存所有答案
      await interviewApi.update(currentRecord.id, { answers });

      // 调用生成API (SSE流式)
      const token = localStorage.getItem(AUTH_TOKEN_KEY);
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          recordId: currentRecord.id,
          useAudio: !!audioBlobRef.current,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `请求失败 (${res.status})`);
      }

      // 检查是否为SSE流
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/event-stream')) {
        // 流式读取
        const reader = res.body?.getReader();
        if (!reader) throw new Error('无法读取流');

        const decoder = new TextDecoder();
        let summaryMd = '';
        let scoreTableMd = '';
        let buffer = ''; // 缓冲不完整的行

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          // 最后一个元素可能是不完整的行，保留到下次
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const jsonStr = line.slice(6);
              if (jsonStr === '[DONE]') continue;

              try {
                const data = JSON.parse(jsonStr);
                if (data.type === 'summary_chunk' && data.content) {
                  summaryMd += data.content;
                } else if (data.type === 'score_chunk' && data.content) {
                  scoreTableMd += data.content;
                } else if (data.type === 'score_table' && data.content) {
                  scoreTableMd = data.content;
                } else if (data.type === 'complete') {
                  // complete事件包含最终完整内容，以此为准
                  summaryMd = data.summaryMd || summaryMd;
                  scoreTableMd = data.scoreTableMd || scoreTableMd;
                } else if (data.type === 'error') {
                  throw new Error(data.error || '生成失败');
                }
                // status类型仅做进度提示，不处理数据
              } catch (e) {
                if (e instanceof Error && e.message === '生成失败') throw e;
                if (e instanceof Error && !e.message.includes('JSON')) throw e;
              }
            }
          }
        }

        alert('访谈纪要生成成功！');
      } else {
        // 非流式响应（兼容）
        const result = await res.json();
        if (result.success) {
          alert('访谈纪要生成成功！');
        } else {
          throw new Error(result.error || '生成失败');
        }
      }

      setShowCompleteModal(false);
      // 重置状态
      setCurrentRecord(null);
      setIsInterviewStarted(false);
      setAnswers({});
      setCurrentQuestionIndex(0);
      setFormData(INITIAL_FORM);
    } catch (error) {
      alert('生成失败: ' + (error instanceof Error ? error.message : '未知错误'));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCloseModal = () => {
    setShowCompleteModal(false);
    // 关闭弹窗时重置回开始页面
    setIsInterviewStarted(false);
    setCurrentRecord(null);
    setAnswers({});
    setCurrentQuestionIndex(0);
    setFormData(INITIAL_FORM);
  };

  // 渲染访谈页面
  const interviewView = isInterviewStarted ? (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 16px', background: 'rgba(255,255,255,0.95)', flexShrink: 0 }}>
        <span style={{ fontSize: '0.85rem', color: '#666' }}>
          {formData.employeeName} - {formData.position}
        </span>
        {recording.isRecording ? (
          <span style={{ fontSize: '0.85rem', color: '#e53e3e', display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#e53e3e', display: 'inline-block', animation: 'pulse 1.5s infinite' }} />
            录音中 {recording.formatTime(recording.recordingTime)}
          </span>
        ) : recording.audioError ? (
          <span style={{ fontSize: '0.85rem', color: '#e53e3e' }}>录音未启动</span>
        ) : null}
      </div>

      <div className="main-content">
        <aside className="left-panel">
          <div className="panel-header">
            <h2>调研问卷</h2>
          </div>

          <div className="tabs">
            <button
              className={`tab-btn ${activeTab === 'basic' ? 'active' : ''}`}
              onClick={() => setActiveTab('basic')}
            >
              基础信息
            </button>
            <button
              className={`tab-btn ${activeTab === 'questions' ? 'active' : ''}`}
              onClick={() => setActiveTab('questions')}
            >
              调研问题
            </button>
          </div>

          {activeTab === 'basic' && (
            <BasicInfoForm formData={formData} disabled />
          )}

          {activeTab === 'questions' && (
            <QuestionNav
              questions={questions}
              groupedQuestions={groupedQuestions}
              sections={sections}
              currentQuestionIndex={currentQuestionIndex}
              answers={answers}
              collapsedSections={collapsedSections}
              onToggleSection={toggleSection}
              onSectionClick={handleSectionClick}
              onQuestionSelect={handleQuestionSelect}
            />
          )}

          <div className="start-controls">
            {recording.audioError && (
              <div className="audio-error-hint">{recording.audioError}</div>
            )}
            <button
              className="btn btn-danger btn-large"
              onClick={handleEndInterview}
            >
              结束调研
            </button>
          </div>
        </aside>

        <main className="right-panel">
          {currentQuestion ? (
            <QuestionDetail
              question={currentQuestion}
              questionIndex={currentQuestionIndex}
              totalQuestions={questions.length}
              answer={answers[currentQuestion.id] || { knowledgeExperience: '', rating: null }}
              isRecording={recording.isRecording}
              recordingTime={recording.recordingTime}
              formatTime={recording.formatTime}
              onRatingChange={handleRatingChange}
              onKnowledgeChange={handleKnowledgeChange}
              onPrevious={handlePrevious}
              onNext={handleNext}
              hasPrevious={currentQuestionIndex > 0}
              hasNext={currentQuestionIndex < questions.length - 1}
            />
          ) : (
            <div className="right-panel">
              <div className="top-section" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <p style={{ color: '#888' }}>
                  {isLoadingQuestions ? '加载问题中...' : '暂无问题数据，请先在管理页面添加问题'}
                </p>
              </div>
            </div>
          )}
        </main>
      </div>
    </>
  ) : (
    <>
      <div className="main-content" style={{ paddingTop: 0 }}>
        <aside className="left-panel">
          <div className="panel-header">
            <h2>调研问卷</h2>
          </div>

          <div className="tabs">
            <button
              className={`tab-btn ${activeTab === 'basic' ? 'active' : ''}`}
              onClick={() => setActiveTab('basic')}
            >
              基础信息
            </button>
            <button
              className={`tab-btn ${activeTab === 'questions' ? 'active' : ''}`}
              onClick={() => setActiveTab('questions')}
            >
              调研问题
            </button>
          </div>

          {activeTab === 'basic' && (
            <BasicInfoForm formData={formData} onChange={handleInputChange} />
          )}

          {activeTab === 'questions' && (
            <QuestionNav
              questions={questions}
              groupedQuestions={groupedQuestions}
              sections={sections}
              currentQuestionIndex={-1}
              answers={answers}
              collapsedSections={collapsedSections}
              onToggleSection={toggleSection}
              onSectionClick={handleSectionClick}
              onQuestionSelect={() => {}}
              readOnly
            />
          )}

          <div className="start-controls">
            <button
              className="btn btn-primary btn-large"
              onClick={handleStartInterview}
            >
              开始调研
            </button>
          </div>
        </aside>

        <main className="right-panel">
          <div className="top-section">
            <div className="panel-header">
              <div className="current-question-info">
                <span className="question-badge">问题预览</span>
                <h2>访谈调研辅助工具</h2>
              </div>
              <div className="recording-controls">
                <span className="btn btn-secondary" style={{ opacity: 0.5 }}>
                  录音
                </span>
                <span className="recording-time">00:00</span>
              </div>
            </div>

            <div className="question-content">
              <div className="info-row">
                <div className="question-box" style={{ flex: 2 }}>
                  <h4>当前问题</h4>
                  <p>请在左侧填写员工基础信息，然后点击&ldquo;开始调研&rdquo;按钮启动访谈。</p>
                </div>
              </div>
              <div className="info-row">
                <div className="concept-box">
                  <h4>相关概念</h4>
                  <p>系统将引导您逐题完成能力评估问题的访谈记录。</p>
                </div>
                <div className="example-box">
                  <h4>回答示例</h4>
                  <p>访谈过程中可随时录音，结束调研后可AI生成访谈纪要。</p>
                </div>
              </div>
            </div>
          </div>

          <div className="bottom-section">
            <div className="panel-header">
              <h3>访谈记录</h3>
              <div className="record-controls">
                <button className="btn btn-secondary" disabled>
                  上一题
                </button>
                <button className="btn btn-primary" disabled>
                  下一题
                </button>
              </div>
            </div>

            <div className="record-content">
              <div className="form-group full-width">
                <label>知识及经验描述</label>
                <textarea
                  rows={12}
                  placeholder="访谈开始后，此处将显示当前问题的回答区域..."
                  disabled
                />
              </div>
            </div>
          </div>
        </main>
      </div>
    </>
  );

  return (
    <div className="app-container" style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}>
      {interviewView}
      <CompleteModal
        show={showCompleteModal}
        isGenerating={isGenerating}
        onGenerate={handleGenerateSummary}
        onClose={handleCloseModal}
      />
    </div>
  );
}
