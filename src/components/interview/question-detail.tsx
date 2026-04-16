'use client';

import type { InterviewQuestion, QuestionAnswer } from '@/lib/types';
import { RATING_DESCRIPTIONS } from '@/lib/types';

interface QuestionDetailProps {
  question: InterviewQuestion;
  questionIndex: number;
  totalQuestions: number;
  answer: QuestionAnswer;
  isRecording: boolean;
  recordingTime: number;
  formatTime: (seconds: number) => string;
  onRatingChange: (rating: number) => void;
  onKnowledgeChange: (value: string) => void;
  onPrevious: () => void;
  onNext: () => void;
  hasPrevious: boolean;
  hasNext: boolean;
}

export function QuestionDetail({
  question,
  questionIndex,
  totalQuestions,
  answer,
  isRecording,
  recordingTime,
  formatTime,
  onRatingChange,
  onKnowledgeChange,
  onPrevious,
  onNext,
  hasPrevious,
  hasNext,
}: QuestionDetailProps) {
  return (
    <>
      <div className="top-section">
        <div className="panel-header">
          <div className="current-question-info">
            <span className="question-badge">问题 {questionIndex + 1}/{totalQuestions}</span>
            <h2>{question.title}</h2>
          </div>
          <div className="recording-controls">
            <span className={`btn ${isRecording ? 'btn-danger recording-active' : 'btn-secondary'}`}>
              {isRecording ? '录音中' : '录音'}
            </span>
            <span className="recording-time">
              {formatTime(recordingTime)}
            </span>
          </div>
        </div>

        <div className="question-content">
          <div className="info-row">
            <div className="question-box" style={{ flex: 2 }}>
              <h4>当前问题</h4>
              <p>{question.question || question.title}</p>
            </div>
          </div>
          <div className="info-row">
            <div className="concept-box">
              <h4>相关概念</h4>
              <p>{question.concept || '暂无概念说明'}</p>
            </div>
            <div className="example-box">
              <h4>回答示例</h4>
              <p>{question.example || '暂无回答示例'}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="bottom-section">
        <div className="panel-header">
          <h3>访谈记录</h3>
          <div className="record-controls">
            <button
              className="btn btn-secondary"
              onClick={onPrevious}
              disabled={!hasPrevious}
            >
              上一题
            </button>
            <button
              className="btn btn-primary"
              onClick={onNext}
              disabled={!hasNext}
            >
              下一题
            </button>
          </div>
        </div>

        <div className="record-content">
          {question.has_rating && (
            <div className="rating-section">
              <h4>能力评分</h4>
              <div className="rating-options">
                {[1, 2, 3, 4, 5].map(rating => (
                  <label key={rating} className={`rating-option ${answer.rating === rating ? 'selected' : ''}`}>
                    <input
                      type="radio"
                      name="rating"
                      value={rating}
                      checked={answer.rating === rating}
                      onChange={() => onRatingChange(rating)}
                    />
                    <span>{rating}</span>
                  </label>
                ))}
              </div>
              <p className="rating-desc">
                {answer.rating
                  ? RATING_DESCRIPTIONS[answer.rating]
                  : '请选择评分'}
              </p>
            </div>
          )}

          <div className="form-group full-width">
            <label>知识及经验描述</label>
            <textarea
              rows={12}
              value={answer.knowledgeExperience || ''}
              onChange={(e) => onKnowledgeChange(e.target.value)}
              placeholder="请描述相关的知识掌握程度和实践经验..."
            />
          </div>
        </div>
      </div>
    </>
  );
}
