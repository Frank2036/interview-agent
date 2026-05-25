'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { questionApi } from '../api';
import type { InterviewQuestion } from '@/lib/types';
import { useAuth } from '@/hooks/use-auth';
import '../interview.css';

export default function ManagePage() {
  const { authenticated, loading: authLoading, role } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!authLoading && role === 'viewer') {
      router.replace('/');
    }
  }, [authLoading, role, router]);
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [groupedQuestions, setGroupedQuestions] = useState<Record<string, InterviewQuestion[]>>({});
  const [categoryOrders, setCategoryOrders] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<InterviewQuestion | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [selectedQuestion, setSelectedQuestion] = useState<InterviewQuestion | null>(null);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [addTargetCategory, setAddTargetCategory] = useState('');
  const [newQuestion, setNewQuestion] = useState({
    title: '',
    question: '',
    concept: '',
    example: '',
    hasRating: true,
  });
  // 重命名分类弹窗
  const [showRenameDialog, setShowRenameDialog] = useState(false);
  const [renameOldName, setRenameOldName] = useState('');
  const [renameNewName, setRenameNewName] = useState('');
  // 操作确认弹窗
  const [confirmAction, setConfirmAction] = useState<{ type: string; payload: unknown } | null>(null);
  // 悬停高亮
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);

  const loadQuestions = useCallback(async () => {
    setIsLoading(true);
    const res = await questionApi.list();
    if (res.success && res.data) {
      setQuestions(res.data);
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    if (authenticated && !authLoading) {
      loadQuestions();
    }
  }, [authenticated, authLoading, loadQuestions]);

  useEffect(() => {
    const grouped: Record<string, InterviewQuestion[]> = {};
    const orders: Record<string, number> = {};
    questions.forEach((q) => {
      const cat = q.category || q.section || '未分类';
      if (!grouped[cat]) {
        grouped[cat] = [];
      }
      grouped[cat].push(q);
      if (orders[cat] === undefined) {
        orders[cat] = q.category_order;
      }
    });
    const sortedGrouped: Record<string, InterviewQuestion[]> = {};
    Object.keys(grouped)
      .sort((a, b) => (orders[a] || 0) - (orders[b] || 0))
      .forEach((key) => {
        sortedGrouped[key] = grouped[key].sort((a, b) => a.question_order - b.question_order);
      });
    setGroupedQuestions(sortedGrouped);
    setCategoryOrders(orders);
  }, [questions]);

  const categories = Object.keys(groupedQuestions);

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
    });
    if (res.success) {
      await loadQuestions();
      if (selectedQuestion?.id === editingQuestion.id) {
        const updated = questions.find(q => q.id === editingQuestion.id);
        if (updated) {
          setSelectedQuestion(updated);
          setEditingQuestion(updated);
        }
      }
    } else {
      alert('更新问题失败: ' + res.error);
    }
  };

  const handleDeleteQuestion = async (id: string) => {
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

  // === 分类操作 ===

  const handleRenameCategory = async () => {
    if (!renameNewName.trim()) {
      alert('请输入新分类名');
      return;
    }
    const res = await questionApi.renameCategory(renameOldName, renameNewName.trim());
    if (res.success) {
      setShowRenameDialog(false);
      setRenameOldName('');
      setRenameNewName('');
      await loadQuestions();
    } else {
      alert('重命名失败: ' + res.error);
    }
  };

  const handleDeleteCategory = async (name: string) => {
    const res = await questionApi.deleteCategory(name);
    if (res.success) {
      await loadQuestions();
      if (selectedQuestion && (selectedQuestion.category === name || selectedQuestion.section === name)) {
        setSelectedQuestion(null);
        setEditingQuestion(null);
      }
    } else {
      alert('删除分类失败: ' + res.error);
    }
  };

  // === 排序操作 ===

  const handleMoveCategory = async (direction: 'up' | 'down', categoryName: string) => {
    const idx = categories.indexOf(categoryName);
    if (idx < 0) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= categories.length) return;

    const catA = categoryName;
    const catB = categories[targetIdx];
    const orderA = categoryOrders[catA];
    const orderB = categoryOrders[catB];

    // 交换排序号
    const updates = [
      ...groupedQuestions[catA].map(q => ({ id: q.id, categoryOrder: orderB })),
      ...groupedQuestions[catB].map(q => ({ id: q.id, categoryOrder: orderA })),
    ];

    const res = await questionApi.batchUpdate(updates);
    if (res.success) {
      await loadQuestions();
    } else {
      alert('移动分类失败: ' + res.error);
    }
  };

  const handleMoveQuestion = async (direction: 'up' | 'down', categoryName: string, questionIdx: number) => {
    const items = groupedQuestions[categoryName];
    if (!items) return;
    const targetIdx = direction === 'up' ? questionIdx - 1 : questionIdx + 1;
    if (targetIdx < 0 || targetIdx >= items.length) return;

    const qA = items[questionIdx];
    const qB = items[targetIdx];

    // 交换题目序号
    const updates = [
      { id: qA.id, questionOrder: qB.question_order },
      { id: qB.id, questionOrder: qA.question_order },
    ];

    const res = await questionApi.batchUpdate(updates);
    if (res.success) {
      await loadQuestions();
    } else {
      alert('移动问题失败: ' + res.error);
    }
  };

  // === 添加问题 ===

  const handleAddQuestion = async () => {
    if (!addTargetCategory || !newQuestion.title.trim()) {
      alert('请填写问题标题');
      return;
    }
    const categoryQuestions = questions.filter(q => (q.category || q.section) === addTargetCategory);
    const maxOrder = categoryQuestions.length > 0
      ? Math.max(...categoryQuestions.map(q => q.question_order))
      : 0;

    const categoryItem = questions.find(q => (q.category || q.section) === addTargetCategory);

    const res = await questionApi.create({
      category: addTargetCategory,
      section: addTargetCategory,
      categoryOrder: categoryItem?.category_order || 1,
      questionOrder: maxOrder + 1,
      title: newQuestion.title.trim(),
      question: newQuestion.question.trim() || undefined,
      concept: newQuestion.concept.trim() || undefined,
      example: newQuestion.example.trim() || undefined,
      hasRating: newQuestion.hasRating,
    });

    if (res.success) {
      setShowAddDialog(false);
      setAddTargetCategory('');
      setNewQuestion({ title: '', question: '', concept: '', example: '', hasRating: true });
      await loadQuestions();
    } else {
      alert('创建问题失败: ' + res.error);
    }
  };

  const handleAddCategory = async () => {
    const name = prompt('请输入新分类名称');
    if (!name?.trim()) return;

    const maxOrder = Math.max(0, ...Object.values(categoryOrders));
    const res = await questionApi.create({
      category: name.trim(),
      section: name.trim(),
      categoryOrder: maxOrder + 1,
      questionOrder: 1,
      title: '新问题',
      question: '请描述...',
      hasRating: false,
    });

    if (res.success) {
      await loadQuestions();
    } else {
      alert('创建分类失败: ' + res.error);
    }
  };

  return (
    <div className="app-container">
      <div className="manage-main-content">
        <div className="left-panel">
          <div className="panel-header">
            <h2>问题列表</h2>
            <button className="btn btn-success btn-small" onClick={handleAddCategory} title="添加分类">
              + 分类
            </button>
          </div>

          <div className="tree-container">
            {isLoading ? (
              <div className="loading-state">加载中...</div>
            ) : categories.length === 0 ? (
              <div className="empty-state">暂无问题数据</div>
            ) : (
              categories.map((section, catIdx) => (
                <div key={section} className={`tree-section ${collapsedSections[section] ? 'collapsed' : ''}`}>
                  <div
                    className="tree-section-header"
                    onMouseEnter={() => setHoveredItem(`cat-${section}`)}
                    onMouseLeave={() => setHoveredItem(null)}
                  >
                    <span className="tree-section-icon" onClick={() => toggleSection(section)}>▼</span>
                    <span className="tree-section-name" onClick={() => toggleSection(section)}>{section}</span>
                    <span className="section-count" onClick={() => toggleSection(section)}>({groupedQuestions[section].length})</span>
                    {hoveredItem === `cat-${section}` && (
                      <span className="cat-actions">
                        <button
                          className="action-btn"
                          title="重命名"
                          onClick={(e) => { e.stopPropagation(); setRenameOldName(section); setRenameNewName(section); setShowRenameDialog(true); }}
                        >✎</button>
                        <button
                          className="action-btn"
                          title="上移分类"
                          disabled={catIdx === 0}
                          onClick={(e) => { e.stopPropagation(); handleMoveCategory('up', section); }}
                        >↑</button>
                        <button
                          className="action-btn"
                          title="下移分类"
                          disabled={catIdx === categories.length - 1}
                          onClick={(e) => { e.stopPropagation(); handleMoveCategory('down', section); }}
                        >↓</button>
                        <button
                          className="action-btn action-btn-danger"
                          title="删除分类"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmAction({ type: 'deleteCategory', payload: section });
                          }}
                        >✕</button>
                      </span>
                    )}
                  </div>
                  <div className="tree-questions">
                    {groupedQuestions[section].map((question, qIdx) => (
                      <div
                        key={question.id}
                        className={`question-item ${selectedQuestion?.id === question.id ? 'active' : ''}`}
                        onMouseEnter={() => setHoveredItem(`q-${question.id}`)}
                        onMouseLeave={() => setHoveredItem(null)}
                      >
                        <span className="question-number" onClick={() => handleSelectQuestion(question)}>
                          {question.question_order}.
                        </span>
                        <span className="question-title" onClick={() => handleSelectQuestion(question)}>
                          {question.title}
                        </span>
                        {hoveredItem === `q-${question.id}` && (
                          <span className="q-actions">
                            <button
                              className="action-btn"
                              title="上移"
                              disabled={qIdx === 0}
                              onClick={() => handleMoveQuestion('up', section, qIdx)}
                            >↑</button>
                            <button
                              className="action-btn"
                              title="下移"
                              disabled={qIdx === groupedQuestions[section].length - 1}
                              onClick={() => handleMoveQuestion('down', section, qIdx)}
                            >↓</button>
                            <button
                              className="action-btn action-btn-danger"
                              title="删除"
                              onClick={() => setConfirmAction({ type: 'deleteQuestion', payload: question.id })}
                            >✕</button>
                          </span>
                        )}
                      </div>
                    ))}
                    <button
                      className="add-question-inline"
                      onClick={() => { setAddTargetCategory(section); setShowAddDialog(true); }}
                    >
                      + 添加问题
                    </button>
                  </div>
                </div>
              ))
            )}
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
                  onClick={() => setConfirmAction({ type: 'deleteQuestion', payload: editingQuestion.id })}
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

      {/* 添加问题弹窗 */}
      {showAddDialog && (
        <div className="modal" onClick={() => setShowAddDialog(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 500 }}>
            <h2>添加问题 <span style={{ fontSize: '0.8em', color: '#888', fontWeight: 'normal' }}>→ {addTargetCategory}</span></h2>

            <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="form-group">
                <label>问题标题</label>
                <input
                  type="text"
                  value={newQuestion.title}
                  onChange={(e) => setNewQuestion(prev => ({ ...prev, title: e.target.value }))}
                  placeholder="输入问题标题"
                  autoFocus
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
              </div>
            </div>

            <div className="modal-buttons" style={{ marginTop: 16 }}>
              <button className="btn btn-secondary" onClick={() => setShowAddDialog(false)}>
                取消
              </button>
              <button className="btn btn-primary" onClick={handleAddQuestion}>
                确认添加
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 重命名分类弹窗 */}
      {showRenameDialog && (
        <div className="modal" onClick={() => setShowRenameDialog(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 400 }}>
            <h2>重命名分类</h2>
            <div className="form-group" style={{ marginTop: 16 }}>
              <label>当前分类名</label>
              <input type="text" value={renameOldName} disabled style={{ background: '#f5f5f5' }} />
            </div>
            <div className="form-group">
              <label>新分类名</label>
              <input
                type="text"
                value={renameNewName}
                onChange={(e) => setRenameNewName(e.target.value)}
                placeholder="输入新的分类名称"
                autoFocus
              />
            </div>
            <div className="modal-buttons" style={{ marginTop: 16 }}>
              <button className="btn btn-secondary" onClick={() => setShowRenameDialog(false)}>
                取消
              </button>
              <button className="btn btn-primary" onClick={handleRenameCategory}>
                确认重命名
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 确认操作弹窗 */}
      {confirmAction && (
        <div className="modal" onClick={() => setConfirmAction(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 380 }}>
            <h2>确认操作</h2>
            <p style={{ marginTop: 12, color: '#555' }}>
              {confirmAction.type === 'deleteCategory'
                ? `确定要删除分类"${confirmAction.payload}"及其下所有问题吗？此操作不可撤销。`
                : `确定要删除这个问题吗？此操作不可撤销。`}
            </p>
            <div className="modal-buttons" style={{ marginTop: 16 }}>
              <button className="btn btn-secondary" onClick={() => setConfirmAction(null)}>
                取消
              </button>
              <button
                className="btn btn-danger"
                onClick={async () => {
                  if (confirmAction.type === 'deleteCategory') {
                    await handleDeleteCategory(confirmAction.payload as string);
                  } else if (confirmAction.type === 'deleteQuestion') {
                    await handleDeleteQuestion(confirmAction.payload as string);
                  }
                  setConfirmAction(null);
                }}
              >
                确认删除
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
          width: 320px;
          border-right: 1px solid #e0e0e0;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          flex-shrink: 0;
        }

        .panel-header {
          padding: 8px 12px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          border-bottom: 1px solid #e0e0e0;
          background: #fafafa;
          flex-shrink: 0;
        }

        .panel-header h2 {
          font-size: 0.88rem;
          margin: 0;
          color: #333;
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
          position: relative;
        }

        .tree-section-header:hover {
          background: #f0f0f0;
        }

        .tree-section-icon {
          font-size: 0.65rem;
          width: 12px;
          text-align: center;
          transition: transform 0.2s;
          flex-shrink: 0;
          cursor: pointer;
        }

        .tree-section.collapsed .tree-section-icon {
          transform: rotate(-90deg);
        }

        .tree-section-name {
          cursor: pointer;
          flex: 1;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .section-count {
          font-size: 0.72rem;
          color: #999;
          font-weight: normal;
          cursor: pointer;
        }

        .cat-actions {
          display: inline-flex;
          align-items: center;
          gap: 2px;
          margin-left: auto;
          flex-shrink: 0;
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
          flex: 1;
        }

        .q-actions {
          display: inline-flex;
          align-items: center;
          gap: 1px;
          margin-left: auto;
          flex-shrink: 0;
        }

        .action-btn {
          width: 20px;
          height: 20px;
          border: none;
          background: rgba(255, 255, 255, 0.8);
          border-radius: 3px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.7rem;
          color: #666;
          transition: all 0.15s;
          padding: 0;
          line-height: 1;
        }

        .action-btn:hover:not(:disabled) {
          background: #667eea;
          color: white;
        }

        .action-btn:disabled {
          opacity: 0.3;
          cursor: not-allowed;
        }

        .action-btn-danger:hover:not(:disabled) {
          background: #e74c3c;
          color: white;
        }

        .question-item.active .action-btn {
          background: rgba(255, 255, 255, 0.2);
          color: white;
        }

        .question-item.active .action-btn:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.35);
          color: white;
        }

        .question-item.active .action-btn-danger:hover:not(:disabled) {
          background: #e74c3c;
          color: white;
        }

        .add-question-inline {
          display: block;
          width: 100%;
          padding: 4px 8px;
          margin-top: 4px;
          margin-bottom: 2px;
          border: 1px dashed #ccc;
          border-radius: 4px;
          background: transparent;
          color: #999;
          font-size: 0.75rem;
          cursor: pointer;
          transition: all 0.2s;
          text-align: center;
        }

        .add-question-inline:hover {
          border-color: #667eea;
          color: #667eea;
          background: rgba(102, 126, 234, 0.05);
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
