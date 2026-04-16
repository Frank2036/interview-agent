'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { questionApi, exportQuestionsJson } from '@/lib/api';
import type { InterviewQuestion } from '@/lib/types';

export default function ManagePage() {
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [groupedQuestions, setGroupedQuestions] = useState<Record<string, InterviewQuestion[]>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [editingQuestion, setEditingQuestion] = useState<InterviewQuestion | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [selectedQuestion, setSelectedQuestion] = useState<InterviewQuestion | null>(null);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [addType, setAddType] = useState<'category' | 'question'>('question');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newQuestion, setNewQuestion] = useState({
    category: '',
    questionOrder: 1,
    title: '',
    question: '',
    concept: '',
    example: '',
    hasRating: true,
    hasPriority: false,
    priority: '',
  });

  const loadQuestions = useCallback(async () => {
    setIsLoading(true);
    const res = await questionApi.list();
    if (res.success && res.data) {
      setQuestions(res.data);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  useEffect(() => {
    // 按分类组织问题
    const grouped: Record<string, InterviewQuestion[]> = {};
    questions.forEach((q) => {
      const cat = q.category || q.section || '未分类';
      if (!grouped[cat]) {
        grouped[cat] = [];
      }
      grouped[cat].push(q);
    });
    // 按分类顺序排序
    const sortedGrouped: Record<string, InterviewQuestion[]> = {};
    Object.keys(grouped)
      .sort((a, b) => {
        const catA = questions.find(q => (q.category || q.section) === a);
        const catB = questions.find(q => (q.category || q.section) === b);
        return (catA?.category_order || 0) - (catB?.category_order || 0);
      })
      .forEach((key) => {
        sortedGrouped[key] = grouped[key].sort((a, b) => a.question_order - b.question_order);
      });
    setGroupedQuestions(sortedGrouped);
  }, [questions]);

  const toggleSection = (section: string) => {
    setCollapsedSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  const handleSelectQuestion = (question: InterviewQuestion) => {
    setSelectedQuestion(question);
    setEditingQuestion({ ...question });
  };

  const handleSaveQuestion = async () => {
    if (!editingQuestion) return;

    const res = await questionApi.update(editingQuestion.id, {
      category: editingQuestion.category,
      section: editingQuestion.section || editingQuestion.category,
      categoryOrder: editingQuestion.category_order,
      questionOrder: editingQuestion.question_order,
      title: editingQuestion.title,
      question: editingQuestion.question || undefined,
      concept: editingQuestion.concept || undefined,
      example: editingQuestion.example || undefined,
      hasRating: editingQuestion.has_rating,
      hasPriority: editingQuestion.has_priority,
      priority: editingQuestion.priority || undefined,
    });

    if (res.success) {
      await loadQuestions();
      setSelectedQuestion(null);
      setEditingQuestion(null);
    } else {
      alert('更新问题失败: ' + res.error);
    }
  };

  const handleDeleteQuestion = async (id: string) => {
    if (!confirm('确定要删除这个问题吗？')) return;

    const res = await questionApi.delete(id);
    if (res.success) {
      await loadQuestions();
      if (selectedQuestion?.id === id) {
        setSelectedQuestion(null);
        setEditingQuestion(null);
      }
    } else {
      alert('删除失败: ' + res.error);
    }
  };

  const handleExport = () => {
    exportQuestionsJson(questions);
  };

  const handleImport = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      try {
        const text = await file.text();
        const imported = JSON.parse(text);

        if (!Array.isArray(imported)) {
          alert('文件格式错误');
          return;
        }

        const res = await questionApi.importQuestions(imported);
        if (res.success) {
          alert('导入成功');
          await loadQuestions();
        } else {
          alert('导入失败: ' + res.error);
        }
      } catch {
        alert('文件解析失败');
      }
    };
    input.click();
  };

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) {
      alert('请输入分类名称');
      return;
    }

    const maxOrder = Math.max(0, ...questions.map(q => q.category_order));
    const res = await questionApi.create({
      category: newCategoryName.trim(),
      section: newCategoryName.trim(),
      categoryOrder: maxOrder + 1,
      questionOrder: 1,
      title: '示例问题',
      question: '请描述...',
      hasRating: false,
    });

    if (res.success) {
      setShowAddDialog(false);
      setNewCategoryName('');
      await loadQuestions();
    } else {
      alert('创建分类失败: ' + res.error);
    }
  };

  const handleAddQuestion = async () => {
    if (!newQuestion.category || !newQuestion.title.trim()) {
      alert('请选择分类并填写问题标题');
      return;
    }

    const categoryQuestions = questions.filter(q => (q.category || q.section) === newQuestion.category);
    const maxOrder = categoryQuestions.length > 0
      ? Math.max(...categoryQuestions.map(q => q.question_order))
      : 0;

    const categoryItem = questions.find(q => (q.category || q.section) === newQuestion.category);

    const res = await questionApi.create({
      category: newQuestion.category,
      section: newQuestion.category,
      categoryOrder: categoryItem?.category_order || 1,
      questionOrder: maxOrder + 1,
      title: newQuestion.title.trim(),
      question: newQuestion.question.trim() || undefined,
      concept: newQuestion.concept.trim() || undefined,
      example: newQuestion.example.trim() || undefined,
      hasRating: newQuestion.hasRating,
      hasPriority: newQuestion.hasPriority,
      priority: newQuestion.hasPriority ? newQuestion.priority || undefined : undefined,
    });

    if (res.success) {
      setShowAddDialog(false);
      setNewQuestion({
        category: '',
        questionOrder: 1,
        title: '',
        question: '',
        concept: '',
        example: '',
        hasRating: true,
        hasPriority: false,
        priority: '',
      });
      await loadQuestions();
    } else {
      alert('创建问题失败: ' + res.error);
    }
  };

  const categories = Object.keys(groupedQuestions);

  return (
    <div className="app-container">
      <header className="app-header">
        <h1>问题管理</h1>
        <div className="header-controls">
          <Link href="/" className="btn btn-secondary">
            返回主页面
          </Link>
        </div>
      </header>

      <div className="manage-main-content">
        <div className="left-panel">
          <div className="panel-header">
            <h2>问题列表</h2>
          </div>

          <div className="tree-container">
            {isLoading ? (
              <div className="loading-state">加载中...</div>
            ) : categories.length === 0 ? (
              <div className="empty-state">暂无问题数据</div>
            ) : (
              categories.map((section) => (
                <div key={section} className={`tree-section ${collapsedSections[section] ? 'collapsed' : ''}`}>
                  <div className="tree-section-header" onClick={() => toggleSection(section)}>
                    <span className="tree-section-icon">▼</span>
                    <span>{section}</span>
                    <span className="section-count">({groupedQuestions[section].length})</span>
                  </div>
                  <div className="tree-questions">
                    {groupedQuestions[section].map((question) => (
                      <div
                        key={question.id}
                        className={`question-item ${selectedQuestion?.id === question.id ? 'active' : ''}`}
                        onClick={() => handleSelectQuestion(question)}
                      >
                        <span className="question-number">{question.question_order}.</span>
                        <span className="question-title">{question.title}</span>
                        {question.has_priority && question.priority && (
                          <span className={`priority-tag ${question.priority === '高' ? 'high' : question.priority === '中' ? 'medium' : 'low'}`}>
                            {question.priority}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="tree-footer">
            <button className="btn btn-primary btn-small" onClick={handleExport}>
              导出JSON
            </button>
            <button className="btn btn-secondary btn-small" onClick={handleImport}>
              导入JSON
            </button>
            <button className="btn btn-success btn-small" onClick={() => { setAddType('question'); setShowAddDialog(true); }}>
              添加问题
            </button>
          </div>
        </div>

        <div className="right-panel">
          {editingQuestion ? (
            <div className="editor-container">
              <div className="form-group">
                <label>所属分类</label>
                <input
                  type="text"
                  value={editingQuestion.category}
                  onChange={(e) => setEditingQuestion({ ...editingQuestion, category: e.target.value, section: e.target.value })}
                  placeholder="输入分类名称"
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>分类顺序</label>
                  <input
                    type="number"
                    value={editingQuestion.category_order}
                    onChange={(e) => setEditingQuestion({ ...editingQuestion, category_order: parseInt(e.target.value) || 1 })}
                    min="1"
                  />
                </div>
                <div className="form-group">
                  <label>题目序号</label>
                  <input
                    type="number"
                    value={editingQuestion.question_order}
                    onChange={(e) => setEditingQuestion({ ...editingQuestion, question_order: parseInt(e.target.value) || 1 })}
                    min="1"
                  />
                </div>
              </div>

              <div className="form-group">
                <label>问题标题</label>
                <input
                  type="text"
                  value={editingQuestion.title}
                  onChange={(e) => setEditingQuestion({ ...editingQuestion, title: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label>问题内容</label>
                <textarea
                  value={editingQuestion.question || ''}
                  onChange={(e) => setEditingQuestion({ ...editingQuestion, question: e.target.value })}
                  rows={2}
                  placeholder="详细的问题描述"
                />
              </div>

              <div className="form-group">
                <label>相关概念</label>
                <textarea
                  value={editingQuestion.concept || ''}
                  onChange={(e) => setEditingQuestion({ ...editingQuestion, concept: e.target.value })}
                  rows={3}
                />
              </div>

              <div className="form-group">
                <label>回答示例</label>
                <textarea
                  value={editingQuestion.example || ''}
                  onChange={(e) => setEditingQuestion({ ...editingQuestion, example: e.target.value })}
                  rows={3}
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>需要评分</label>
                  <select
                    value={editingQuestion.has_rating ? 'true' : 'false'}
                    onChange={(e) => setEditingQuestion({ ...editingQuestion, has_rating: e.target.value === 'true' })}
                  >
                    <option value="true">是</option>
                    <option value="false">否</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>有优先级</label>
                  <select
                    value={editingQuestion.has_priority ? 'true' : 'false'}
                    onChange={(e) => setEditingQuestion({ ...editingQuestion, has_priority: e.target.value === 'true' })}
                  >
                    <option value="true">是</option>
                    <option value="false">否</option>
                  </select>
                </div>
                {editingQuestion.has_priority && (
                  <div className="form-group">
                    <label>优先级</label>
                    <select
                      value={editingQuestion.priority || ''}
                      onChange={(e) => setEditingQuestion({ ...editingQuestion, priority: e.target.value || undefined })}
                    >
                      <option value="">无</option>
                      <option value="高">高</option>
                      <option value="中">中</option>
                      <option value="低">低</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="editor-buttons">
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    setSelectedQuestion(null);
                    setEditingQuestion(null);
                  }}
                >
                  取消
                </button>
                <button
                  className="btn btn-success"
                  onClick={handleSaveQuestion}
                >
                  保存修改
                </button>
                <button
                  className="btn btn-danger"
                  onClick={() => handleDeleteQuestion(editingQuestion.id)}
                >
                  删除问题
                </button>
              </div>
            </div>
          ) : (
            <div className="empty-editor">
              <div className="empty-icon">📝</div>
              <p>请从左侧选择一个问题进行编辑</p>
            </div>
          )}
        </div>
      </div>

      {/* 添加问题/分类弹窗 */}
      {showAddDialog && (
        <div className="modal" onClick={() => setShowAddDialog(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 500 }}>
            <h2>{addType === 'category' ? '添加分类' : '添加问题'}</h2>

            {addType === 'category' ? (
              <div className="form-group" style={{ marginTop: 16 }}>
                <label>分类名称</label>
                <input
                  type="text"
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="输入新分类名称"
                />
              </div>
            ) : (
              <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="form-group">
                  <label>所属分类</label>
                  <select
                    value={newQuestion.category}
                    onChange={(e) => setNewQuestion(prev => ({ ...prev, category: e.target.value }))}
                  >
                    <option value="">请选择分类</option>
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>问题标题</label>
                  <input
                    type="text"
                    value={newQuestion.title}
                    onChange={(e) => setNewQuestion(prev => ({ ...prev, title: e.target.value }))}
                    placeholder="输入问题标题"
                  />
                </div>
                <div className="form-group">
                  <label>问题内容</label>
                  <textarea
                    value={newQuestion.question}
                    onChange={(e) => setNewQuestion(prev => ({ ...prev, question: e.target.value }))}
                    rows={2}
                    placeholder="详细的问题描述"
                  />
                </div>
                <div className="form-group">
                  <label>相关概念</label>
                  <textarea
                    value={newQuestion.concept}
                    onChange={(e) => setNewQuestion(prev => ({ ...prev, concept: e.target.value }))}
                    rows={2}
                    placeholder="概念说明"
                  />
                </div>
                <div className="form-group">
                  <label>回答示例</label>
                  <textarea
                    value={newQuestion.example}
                    onChange={(e) => setNewQuestion(prev => ({ ...prev, example: e.target.value }))}
                    rows={2}
                    placeholder="回答示例"
                  />
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>需要评分</label>
                    <select
                      value={newQuestion.hasRating ? 'true' : 'false'}
                      onChange={(e) => setNewQuestion(prev => ({ ...prev, hasRating: e.target.value === 'true' }))}
                    >
                      <option value="true">是</option>
                      <option value="false">否</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>有优先级</label>
                    <select
                      value={newQuestion.hasPriority ? 'true' : 'false'}
                      onChange={(e) => setNewQuestion(prev => ({ ...prev, hasPriority: e.target.value === 'true' }))}
                    >
                      <option value="true">是</option>
                      <option value="false">否</option>
                    </select>
                  </div>
                  {newQuestion.hasPriority && (
                    <div className="form-group">
                      <label>优先级</label>
                      <select
                        value={newQuestion.priority}
                        onChange={(e) => setNewQuestion(prev => ({ ...prev, priority: e.target.value }))}
                      >
                        <option value="">无</option>
                        <option value="高">高</option>
                        <option value="中">中</option>
                        <option value="低">低</option>
                      </select>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="modal-buttons" style={{ marginTop: 16 }}>
              <button className="btn btn-secondary" onClick={() => setShowAddDialog(false)}>
                取消
              </button>
              <button className="btn btn-primary" onClick={addType === 'category' ? handleAddCategory : handleAddQuestion}>
                确认添加
              </button>
            </div>
          </div>
        </div>
      )}

      <style jsx>{`
        .manage-main-content {
          display: flex;
          flex: 1;
          overflow: hidden;
          background: white;
          margin: 0 12px 12px;
          border-radius: 0 0 8px 8px;
          min-height: 0;
        }

        .left-panel {
          width: 280px;
          border-right: 1px solid #e0e0e0;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          flex-shrink: 0;
        }

        .tree-container {
          flex: 1;
          overflow-y: auto;
          padding: 8px;
          min-height: 0;
        }

        .tree-section {
          margin-bottom: 4px;
        }

        .tree-section-header {
          padding: 6px 8px;
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 0.82rem;
          font-weight: 600;
          color: #667eea;
          border-radius: 4px;
          transition: background 0.2s;
        }

        .tree-section-header:hover {
          background: #f0f0f0;
        }

        .tree-section-icon {
          font-size: 0.65rem;
          width: 12px;
          text-align: center;
          transition: transform 0.2s;
        }

        .tree-section.collapsed .tree-section-icon {
          transform: rotate(-90deg);
        }

        .section-count {
          font-size: 0.72rem;
          color: #999;
          font-weight: normal;
        }

        .tree-questions {
          padding-left: 16px;
          overflow: hidden;
          transition: max-height 0.3s ease-out;
        }

        .tree-section.collapsed .tree-questions {
          max-height: 0;
        }

        .question-item {
          padding: 5px 8px;
          margin-bottom: 2px;
          border-radius: 4px;
          cursor: pointer;
          transition: all 0.2s;
          border-left: 2px solid transparent;
          background: #f8f9fa;
          font-size: 0.78rem;
          display: flex;
          align-items: center;
          gap: 4px;
        }

        .question-item:hover {
          background: #e9ecef;
        }

        .question-item.active {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          border-left-color: #764ba2;
        }

        .question-number {
          font-weight: 600;
          flex-shrink: 0;
        }

        .question-title {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .tree-footer {
          padding: 8px;
          border-top: 1px solid #e0e0e0;
          display: flex;
          gap: 6px;
          flex-shrink: 0;
          flex-wrap: wrap;
        }

        .right-panel {
          flex: 1;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          min-width: 0;
        }

        .editor-container {
          flex: 1;
          padding: 12px;
          overflow-y: auto;
          min-height: 0;
        }

        .form-group {
          margin-bottom: 10px;
        }

        .form-group label {
          display: block;
          margin-bottom: 3px;
          font-size: 0.78rem;
          font-weight: 500;
          color: #555;
        }

        .form-group input,
        .form-group textarea,
        .form-group select {
          width: 100%;
          padding: 6px 10px;
          border: 1px solid #ddd;
          border-radius: 4px;
          font-size: 0.82rem;
          font-family: inherit;
        }

        .form-group textarea {
          resize: vertical;
          min-height: 60px;
        }

        .form-group input:focus,
        .form-group textarea:focus,
        .form-group select:focus {
          outline: none;
          border-color: #667eea;
          box-shadow: 0 0 0 3px rgba(102, 126, 234, 0.1);
        }

        .form-row {
          display: flex;
          gap: 10px;
        }

        .form-row .form-group {
          flex: 1;
        }

        .editor-buttons {
          display: flex;
          gap: 8px;
          margin-top: 20px;
          padding-top: 15px;
          border-top: 1px solid #e0e0e0;
        }

        .empty-editor {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          color: #888;
        }

        .empty-editor .empty-icon {
          font-size: 48px;
          margin-bottom: 15px;
        }

        .empty-state,
        .loading-state {
          text-align: center;
          padding: 40px 20px;
          color: #888;
          font-size: 0.85rem;
        }
      `}</style>
    </div>
  );
}
