'use client';

import { useState, useEffect, useCallback } from 'react';
import { interviewApi, questionApi } from '@/app/interview/api';
import type { InterviewQuestion } from '@/lib/types';

const SCORE_OPTIONS = [0, 1, 2, 3, 4, 5];
const SCORE_LABELS: Record<number, string> = {
  0: '未评估', 1: '了解', 2: '参与', 3: '应用', 4: '专家', 5: '资深',
};

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export default function ManualEntryModal({ open, onClose, onSaved }: Props) {
  const [step, setStep] = useState<'info' | 'scores'>('info');
  const [employeeName, setEmployeeName] = useState('');
  const [department, setDepartment] = useState('');
  const [position, setPosition] = useState('');
  const [interviewType, setInterviewType] = useState('employee');
  const [interviewDate, setInterviewDate] = useState(new Date().toISOString().slice(0, 10));
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState('');
  const [unmatched, setUnmatched] = useState<string[]>([]);

  // 加载能力项
  useEffect(() => {
    if (open && questions.length === 0) {
      questionApi.list().then(res => { if (res.data) setQuestions(res.data); }).catch(() => {});
    }
  }, [open, questions.length]);

  const reset = useCallback(() => {
    setStep('info');
    setEmployeeName('');
    setDepartment('');
    setPosition('');
    setInterviewType('employee');
    setInterviewDate(new Date().toISOString().slice(0, 10));
    setRatings({});
    setParseError('');
    setUnmatched([]);
    setParsing(false);
    setSaving(false);
  }, []);

  const handleClose = () => {
    reset();
    onClose();
  };

  // Word文件解析
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParsing(true);
    setParseError('');
    try {
      const result = await interviewApi.parseWord(file);
      if (result.success && result.data) {
        // 将能力项名称映射为questionId
        // 策略1：精确名称匹配
        const nameToId: Record<string, string> = {};
        questions.forEach(q => {
          if (q.title) nameToId[q.title] = q.id;
        });

        // 策略2：序号匹配（按questions排序后的序号）
        const sortedQuestions = [...questions].sort((a, b) => {
          const catA = a.category || '', catB = b.category || '';
          if (catA !== catB) return catA.localeCompare(catB);
          return (a.question_order || 0) - (b.question_order || 0);
        });
        const indexToId: Record<number, string> = {};
        let idx = 1;
        for (const q of sortedQuestions) {
          if (q.has_rating !== false) {
            indexToId[idx] = q.id;
            idx++;
          }
        }

        const mappedRatings: Record<string, number> = {};
        const unmatchedNames: string[] = [];

        for (const [name, score] of Object.entries(result.data.ratings)) {
          // 精确匹配
          let qId = nameToId[name];

          // 模糊匹配：名称包含关系
          if (!qId) {
            for (const [dbTitle, dbId] of Object.entries(nameToId)) {
              if (dbTitle.includes(name) || name.includes(dbTitle)) {
                qId = dbId;
                break;
              }
            }
          }

          if (qId) {
            mappedRatings[qId] = score as number;
          } else {
            unmatchedNames.push(name);
          }
        }

        // 序号匹配：对仍未匹配的，尝试用序号
        if (result.data.ratingsByIndex) {
          for (const item of result.data.ratingsByIndex) {
            if (indexToId[item.index] && !mappedRatings[indexToId[item.index]]) {
              mappedRatings[indexToId[item.index]] = item.score;
            }
          }
        }

        // 自动填入基本信息
        if (result.data.employeeName && !employeeName) setEmployeeName(result.data.employeeName);
        if (result.data.department && !department) setDepartment(result.data.department);
        if (result.data.position && !position) setPosition(result.data.position);

        setRatings(prev => ({ ...prev, ...mappedRatings }));
        setUnmatched(unmatchedNames.length > 0 ? unmatchedNames : []);
      }
    } catch (err: unknown) {
      setParseError(err instanceof Error ? err.message : '解析失败');
    } finally {
      setParsing(false);
      // 清空input以便重复选择同一文件
      e.target.value = '';
    }
  };

  // 设置评分
  const setRating = (questionId: string, score: number) => {
    setRatings(prev => ({ ...prev, [questionId]: score }));
  };

  // 批量设置（用于"全部设为"）
  const setAllRating = (score: number) => {
    const newRatings: Record<string, number> = {};
    questions.forEach(q => { newRatings[q.id] = score; });
    setRatings(newRatings);
  };

  // 保存
  const handleSave = async () => {
    if (!employeeName.trim()) { alert('请填写姓名'); return; }
    const answeredCount = Object.values(ratings).filter(v => v > 0).length;
    if (answeredCount === 0) { alert('请至少为一项能力评分'); return; }
    setSaving(true);
    try {
      await interviewApi.manualEntry({
        employee_name: employeeName.trim(),
        department: department.trim(),
        position: position.trim(),
        interview_type: interviewType,
        interview_date: interviewDate,
        answers: ratings,
      });
      onSaved();
      handleClose();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  // 按大类分组
  const groupedQuestions = questions.reduce<Record<string, InterviewQuestion[]>>((acc, q) => {
    const cat = q.category || '未分类';
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(q);
    return acc;
  }, {});

  if (!open) return null;

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center',
      justifyContent: 'center', zIndex: 1000,
    }}>
      <div style={{
        background: '#fff', borderRadius: 12, width: '90vw', maxWidth: 900,
        maxHeight: '85vh', display: 'flex', flexDirection: 'column',
        boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
      }}>
        {/* 标题栏 */}
        <div style={{
          padding: '16px 24px', borderBottom: '1px solid #e5e7eb',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>
            手动录入评分 {step === 'scores' ? `- ${employeeName}` : ''}
          </h2>
          <button onClick={handleClose} style={{
            background: 'none', border: 'none', fontSize: 24, cursor: 'pointer', color: '#6b7280',
          }}>×</button>
        </div>

        {/* 步骤指示 */}
        <div style={{ padding: '8px 24px', background: '#f9fafb', borderBottom: '1px solid #e5e7eb' }}>
          <span style={{ color: step === 'info' ? '#2563eb' : '#6b7280', fontWeight: 600 }}>1. 基本信息</span>
          <span style={{ margin: '0 12px', color: '#d1d5db' }}>→</span>
          <span style={{ color: step === 'scores' ? '#2563eb' : '#6b7280', fontWeight: 600 }}>2. 能力评分</span>
        </div>

        {/* 内容区 */}
        <div style={{ flex: 1, overflow: 'auto', padding: 24 }}>
          {step === 'info' ? (
            <div>
              {/* 基本信息 */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 14, fontWeight: 500, marginBottom: 4 }}>姓名 *</label>
                  <input value={employeeName} onChange={e => setEmployeeName(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14 }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 14, fontWeight: 500, marginBottom: 4 }}>部门</label>
                  <input value={department} onChange={e => setDepartment(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14 }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 14, fontWeight: 500, marginBottom: 4 }}>岗位</label>
                  <input value={position} onChange={e => setPosition(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14 }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 14, fontWeight: 500, marginBottom: 4 }}>访谈类型</label>
                  <select value={interviewType} onChange={e => setInterviewType(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14 }}>
                    <option value="employee">员工</option>
                    <option value="vendor">供应商</option>
                    <option value="expert">专家</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 14, fontWeight: 500, marginBottom: 4 }}>评估日期</label>
                  <input type="date" value={interviewDate} onChange={e => setInterviewDate(e.target.value)}
                    style={{ width: '100%', padding: '8px 12px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 14 }} />
                </div>
              </div>

              {/* Word上传 */}
              <div style={{
                border: '2px dashed #d1d5db', borderRadius: 8, padding: 24,
                textAlign: 'center', marginBottom: 16,
              }}>
                <div style={{ fontSize: 14, color: '#6b7280', marginBottom: 8 }}>
                  上传Word自评估表，自动解析评分（可选）
                </div>
                <label style={{
                  display: 'inline-block', padding: '8px 20px', background: '#2563eb',
                  color: '#fff', borderRadius: 6, cursor: 'pointer', fontSize: 14,
                }}>
                  {parsing ? '解析中...' : '选择.docx文件'}
                  <input type="file" accept=".docx" onChange={handleFileUpload}
                    style={{ display: 'none' }} disabled={parsing} />
                </label>
                {parseError && <div style={{ color: '#dc2626', fontSize: 13, marginTop: 8 }}>{parseError}</div>}
                {unmatched.length > 0 && (
                  <div style={{ color: '#d97706', fontSize: 13, marginTop: 8 }}>
                    以下能力项未匹配：{unmatched.join('、')}（请手动评分）
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div>
              {/* 快捷操作 */}
              <div style={{ display: 'flex', gap: 8, marginBottom: 16, alignItems: 'center' }}>
                <span style={{ fontSize: 13, color: '#6b7280' }}>快捷设分：</span>
                {[1, 2, 3].map(s => (
                  <button key={s} onClick={() => setAllRating(s)} style={{
                    padding: '4px 12px', border: '1px solid #d1d5db', borderRadius: 4,
                    background: '#fff', cursor: 'pointer', fontSize: 13,
                  }}>全部{s}分({SCORE_LABELS[s]})</button>
                ))}
                <span style={{ fontSize: 13, color: '#6b7280', marginLeft: 'auto' }}>
                  已评 {Object.values(ratings).filter(v => v > 0).length}/{questions.length} 项
                </span>
              </div>

              {/* 评分表格 */}
              {Object.entries(groupedQuestions).map(([category, qs]) => (
                <div key={category} style={{ marginBottom: 16 }}>
                  <div style={{
                    fontWeight: 600, fontSize: 14, padding: '8px 12px',
                    background: '#f0f5ff', borderRadius: '6px 6px 0 0',
                    border: '1px solid #dbeafe', borderBottom: 'none',
                  }}>{category}</div>
                  {qs.map(q => {
                    const score = ratings[q.id] || 0;
                    return (
                      <div key={q.id} style={{
                        display: 'flex', alignItems: 'center', padding: '6px 12px',
                        border: '1px solid #e5e7eb', borderTop: 'none',
                        background: score > 0 ? '#fafbff' : '#fff',
                      }}>
                        <span style={{ flex: 1, fontSize: 13 }}>{q.title}</span>
                        <div style={{ display: 'flex', gap: 4 }}>
                          {SCORE_OPTIONS.map(s => (
                            <button key={s} onClick={() => setRating(q.id, s)} style={{
                              width: 36, height: 28, border: '1px solid',
                              borderColor: score === s ? '#2563eb' : '#d1d5db',
                              borderRadius: 4, cursor: 'pointer', fontSize: 12,
                              background: score === s ? '#2563eb' : '#fff',
                              color: score === s ? '#fff' : '#374151',
                              fontWeight: score === s ? 600 : 400,
                            }}>{s}</button>
                          ))}
                          <span style={{ fontSize: 12, color: '#6b7280', width: 32, textAlign: 'center', lineHeight: '28px' }}>
                            {score > 0 ? SCORE_LABELS[score] : ''}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 底部按钮 */}
        <div style={{
          padding: '12px 24px', borderTop: '1px solid #e5e7eb',
          display: 'flex', justifyContent: 'flex-end', gap: 12,
        }}>
          {step === 'info' ? (
            <>
              <button onClick={handleClose} style={{
                padding: '8px 20px', border: '1px solid #d1d5db', borderRadius: 6,
                background: '#fff', cursor: 'pointer', fontSize: 14,
              }}>取消</button>
              <button onClick={() => {
                if (!employeeName.trim()) { alert('请填写姓名'); return; }
                setStep('scores');
              }} style={{
                padding: '8px 20px', border: 'none', borderRadius: 6,
                background: '#2563eb', color: '#fff', cursor: 'pointer', fontSize: 14,
              }}>下一步</button>
            </>
          ) : (
            <>
              <button onClick={() => setStep('info')} style={{
                padding: '8px 20px', border: '1px solid #d1d5db', borderRadius: 6,
                background: '#fff', cursor: 'pointer', fontSize: 14,
              }}>上一步</button>
              <button onClick={handleSave} disabled={saving} style={{
                padding: '8px 20px', border: 'none', borderRadius: 6,
                background: '#2563eb', color: '#fff', cursor: saving ? 'not-allowed' : 'pointer',
                fontSize: 14, opacity: saving ? 0.6 : 1,
              }}>{saving ? '保存中...' : '保存'}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
