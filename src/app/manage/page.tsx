'use client';

import { useState, useEffect, useCallback } from 'react';
import { questionApi } from '@/lib/api';
import type { InterviewQuestion } from '@/lib/types';

export default function ManagePage() {
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [groupedQuestions, setGroupedQuestions] = useState<Record<string, InterviewQuestion[]>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [editingQuestion, setEditingQuestion] = useState<InterviewQuestion | null>(null);
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [showAddQuestion, setShowAddQuestion] = useState(false);
  const [newQuestion, setNewQuestion] = useState({
    category: '',
    categoryOrder: 1,
    questionOrder: 1,
    title: '',
    concept: '',
    example: '',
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
      if (!grouped[q.category]) {
        grouped[q.category] = [];
      }
      grouped[q.category].push(q);
    });
    // 按分类顺序排序
    const sortedGrouped: Record<string, InterviewQuestion[]> = {};
    Object.keys(grouped)
      .sort((a, b) => {
        const catA = questions.find(q => q.category === a);
        const catB = questions.find(q => q.category === b);
        return (catA?.category_order || 0) - (catB?.category_order || 0);
      })
      .forEach((key) => {
        sortedGrouped[key] = grouped[key].sort((a, b) => a.question_order - b.question_order);
      });
    setGroupedQuestions(sortedGrouped);
  }, [questions]);

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) {
      alert('请输入分类名称');
      return;
    }

    const maxOrder = Math.max(
      0,
      ...questions
        .filter((q) => q.category === newCategoryName.trim())
        .map((q) => q.category_order)
    );

    const categoryOrder = maxOrder || Math.max(0, ...questions.map((q) => q.category_order)) + 1;

    // 创建第一个问题来创建分类
    const firstQuestion = {
      category: newCategoryName.trim(),
      categoryOrder,
      questionOrder: 1,
      title: `关于${newCategoryName.trim()}的第一个问题`,
      concept: '',
      example: '',
    };

    const res = await questionApi.create(firstQuestion);
    if (res.success) {
      await loadQuestions();
      setNewCategoryName('');
      setIsAddingCategory(false);
    } else {
      alert('添加分类失败: ' + res.error);
    }
  };

  const handleAddQuestion = async () => {
    if (!newQuestion.category || !newQuestion.title.trim()) {
      alert('请填写完整信息');
      return;
    }

    const res = await questionApi.create(newQuestion);
    if (res.success) {
      await loadQuestions();
      setShowAddQuestion(false);
      setNewQuestion({
        category: '',
        categoryOrder: 1,
        questionOrder: 1,
        title: '',
        concept: '',
        example: '',
      });
    } else {
      alert('添加问题失败: ' + res.error);
    }
  };

  const handleUpdateQuestion = async () => {
    if (!editingQuestion) return;

    const res = await questionApi.update(editingQuestion.id, {
      category: editingQuestion.category,
      categoryOrder: editingQuestion.category_order,
      questionOrder: editingQuestion.question_order,
      title: editingQuestion.title,
      concept: editingQuestion.concept || undefined,
      example: editingQuestion.example || undefined,
    });

    if (res.success) {
      await loadQuestions();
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
    } else {
      alert('删除失败: ' + res.error);
    }
  };

  const handleExport = () => {
    questionApi.exportQuestions(questions);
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

  const categories = Object.keys(groupedQuestions);

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">问题管理</h1>
        <div className="flex gap-2">
          <button
            onClick={() => setIsAddingCategory(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            添加分类
          </button>
          <button
            onClick={() => {
              setNewQuestion((prev) => ({
                ...prev,
                category: categories[0] || '',
                categoryOrder: questions.filter(q => q.category === categories[0]).length + 1,
              }));
              setShowAddQuestion(true);
            }}
            disabled={categories.length === 0}
            className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
          >
            添加问题
          </button>
          <button
            onClick={handleExport}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
          >
            导出JSON
          </button>
          <button
            onClick={handleImport}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
          >
            导入JSON
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-gray-500">加载中...</div>
      ) : categories.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">
          暂无问题数据，点击&quot;添加分类&quot;开始
        </div>
      ) : (
        <div className="space-y-6">
          {categories.map((category) => (
            <div key={category} className="bg-white rounded-lg shadow">
              <div className="p-4 border-b bg-gray-50">
                <h2 className="text-lg font-semibold">{category}</h2>
                <p className="text-sm text-gray-500">
                  共 {groupedQuestions[category].length} 道问题
                </p>
              </div>
              <div className="divide-y">
                {groupedQuestions[category].map((question) => (
                  <div
                    key={question.id}
                    className="p-4 hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded">
                            第{question.question_order}题
                          </span>
                        </div>
                        <h3 className="font-medium text-gray-900 mb-2">
                          {question.title}
                        </h3>
                        {question.concept && (
                          <p className="text-sm text-gray-600 mb-1">
                            <span className="font-medium">相关概念:</span> {question.concept}
                          </p>
                        )}
                        {question.example && (
                          <p className="text-sm text-gray-500">
                            <span className="font-medium">回答示例:</span> {question.example}
                          </p>
                        )}
                      </div>
                      <div className="flex gap-2 ml-4">
                        <button
                          onClick={() => setEditingQuestion(question)}
                          className="px-3 py-1 bg-blue-100 text-blue-700 rounded hover:bg-blue-200 text-sm"
                        >
                          编辑
                        </button>
                        <button
                          onClick={() => handleDeleteQuestion(question.id)}
                          className="px-3 py-1 bg-red-100 text-red-700 rounded hover:bg-red-200 text-sm"
                        >
                          删除
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 添加分类弹窗 */}
      {isAddingCategory && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h2 className="text-xl font-semibold mb-4">添加分类</h2>
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                分类名称
              </label>
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                placeholder="请输入分类名称"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setIsAddingCategory(false);
                  setNewCategoryName('');
                }}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300"
              >
                取消
              </button>
              <button
                onClick={handleAddCategory}
                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                确认添加
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 添加问题弹窗 */}
      {showAddQuestion && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-semibold mb-4">添加问题</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  所属分类
                </label>
                <select
                  value={newQuestion.category}
                  onChange={(e) => setNewQuestion((prev) => ({ ...prev, category: e.target.value }))}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">请选择分类</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    分类顺序
                  </label>
                  <input
                    type="number"
                    value={newQuestion.categoryOrder}
                    onChange={(e) => setNewQuestion((prev) => ({ 
                      ...prev, 
                      categoryOrder: parseInt(e.target.value) || 1 
                    }))}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                    min="1"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    题目序号
                  </label>
                  <input
                    type="number"
                    value={newQuestion.questionOrder}
                    onChange={(e) => setNewQuestion((prev) => ({ 
                      ...prev, 
                      questionOrder: parseInt(e.target.value) || 1 
                    }))}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                    min="1"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  问题标题 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={newQuestion.title}
                  onChange={(e) => setNewQuestion((prev) => ({ ...prev, title: e.target.value }))}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  placeholder="请输入问题标题"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  相关概念
                </label>
                <textarea
                  value={newQuestion.concept}
                  onChange={(e) => setNewQuestion((prev) => ({ ...prev, concept: e.target.value }))}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  rows={2}
                  placeholder="请输入相关概念说明"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  回答示例
                </label>
                <textarea
                  value={newQuestion.example}
                  onChange={(e) => setNewQuestion((prev) => ({ ...prev, example: e.target.value }))}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  rows={2}
                  placeholder="请输入回答示例"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button
                onClick={() => {
                  setShowAddQuestion(false);
                  setNewQuestion({
                    category: '',
                    categoryOrder: 1,
                    questionOrder: 1,
                    title: '',
                    concept: '',
                    example: '',
                  });
                }}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300"
              >
                取消
              </button>
              <button
                onClick={handleAddQuestion}
                className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700"
              >
                添加问题
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 编辑问题弹窗 */}
      {editingQuestion && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-semibold mb-4">编辑问题</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  所属分类
                </label>
                <input
                  type="text"
                  value={editingQuestion.category}
                  onChange={(e) => setEditingQuestion((prev) => prev ? { ...prev, category: e.target.value } : null)}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    分类顺序
                  </label>
                  <input
                    type="number"
                    value={editingQuestion.category_order}
                    onChange={(e) => setEditingQuestion((prev) => prev ? { 
                      ...prev, 
                      category_order: parseInt(e.target.value) || 1 
                    } : null)}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                    min="1"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    题目序号
                  </label>
                  <input
                    type="number"
                    value={editingQuestion.question_order}
                    onChange={(e) => setEditingQuestion((prev) => prev ? { 
                      ...prev, 
                      question_order: parseInt(e.target.value) || 1 
                    } : null)}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                    min="1"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  问题标题 <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={editingQuestion.title}
                  onChange={(e) => setEditingQuestion((prev) => prev ? { ...prev, title: e.target.value } : null)}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  相关概念
                </label>
                <textarea
                  value={editingQuestion.concept || ''}
                  onChange={(e) => setEditingQuestion((prev) => prev ? { ...prev, concept: e.target.value } : null)}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  rows={2}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  回答示例
                </label>
                <textarea
                  value={editingQuestion.example || ''}
                  onChange={(e) => setEditingQuestion((prev) => prev ? { ...prev, example: e.target.value } : null)}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500"
                  rows={2}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button
                onClick={() => setEditingQuestion(null)}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300"
              >
                取消
              </button>
              <button
                onClick={handleUpdateQuestion}
                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                保存修改
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
