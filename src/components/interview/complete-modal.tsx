'use client';

interface CompleteModalProps {
  show: boolean;
  isGenerating: boolean;
  onGenerate: () => void;
  onClose: () => void;
}

export function CompleteModal({ show, isGenerating, onGenerate, onClose }: CompleteModalProps) {
  if (!show) return null;

  return (
    <div className="modal">
      <div className="modal-content">
        <h2>调研完成！</h2>
        <p>所有问题已完成，现在可以基于录音生成访谈纪要和打分表。</p>
        <div className="modal-buttons">
          <button
            className="btn btn-primary"
            onClick={onGenerate}
            disabled={isGenerating}
          >
            {isGenerating ? '生成中...' : 'AI生成纪要'}
          </button>
          <button
            className="btn btn-secondary"
            onClick={onClose}
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}
