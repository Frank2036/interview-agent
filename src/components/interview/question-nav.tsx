'use client';

import type { InterviewQuestion, QuestionAnswer } from '@/lib/types';

interface QuestionNavProps {
  questions: InterviewQuestion[];
  groupedQuestions: Record<string, InterviewQuestion[]>;
  sections: string[];
  currentQuestionIndex: number;
  answers: Record<string, QuestionAnswer>;
  collapsedSections: Record<string, boolean>;
  onToggleSection: (section: string) => void;
  onSectionClick: (section: string) => void;
  onQuestionSelect: (globalIndex: number) => void;
  readOnly?: boolean;
}

export function QuestionNav({
  groupedQuestions,
  sections,
  currentQuestionIndex,
  answers,
  collapsedSections,
  onToggleSection,
  onSectionClick,
  onQuestionSelect,
  readOnly = false,
}: QuestionNavProps) {
  return (
    <div className="tab-content active">
      <div className="question-list">
        {sections.map(section => (
          <div key={section} className={`tree-section ${collapsedSections[section] ? 'collapsed' : ''}`}>
            <div className="tree-section-header" onClick={() => { onToggleSection(section); onSectionClick(section); }}>
              <span className="tree-section-icon">▼</span>
              <span>{section}</span>
              <span className="section-count">({groupedQuestions[section].length})</span>
            </div>
            <div className="tree-questions">
              {groupedQuestions[section].map((q) => {
                const globalIndex = readOnly ? -1 : groupedQuestions[section] ? 
                  Object.values(groupedQuestions)
                    .flat()
                    .findIndex(item => item.id === q.id) : -1;
                const isCompleted = !readOnly && (answers[q.id]?.knowledgeExperience || answers[q.id]?.rating);
                const isActive = !readOnly && globalIndex === currentQuestionIndex;
                
                return (
                  <div
                    key={q.id}
                    className={`question-nav-item ${isActive ? 'active' : ''} ${isCompleted ? 'completed' : ''}`}
                    onClick={() => { if (!readOnly) onQuestionSelect(globalIndex); }}
                  >
                    <span className="nav-number">{q.question_order}.</span>
                    {q.title}
                    {q.has_priority && q.priority && (
                      <span className={`priority-tag ${q.priority === '高' ? 'high' : q.priority === '中' ? 'medium' : 'low'}`}>
                        {q.priority}
                      </span>
                    )}
                    {isCompleted && <span style={{ marginLeft: 4, color: '#4caf50' }}>✓</span>}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
