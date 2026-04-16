export default function ManageLoading() {
  return (
    <div className="app-container">
      <header className="app-header">
        <h1>问题管理</h1>
        <div className="header-controls">
          <span className="btn btn-secondary">返回主页面</span>
        </div>
      </header>

      <div className="manage-main-content">
        <div className="left-panel">
          <div className="panel-header">
            <h2>📋 问题列表</h2>
          </div>
          <div className="tree-container" style={{ padding: 16, opacity: 0.5 }}>
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} style={{ marginBottom: 12 }}>
                <div style={{ background: '#e0e0e0', borderRadius: 4, height: 16, width: '70%' }}></div>
                <div style={{ paddingLeft: 16, marginTop: 8 }}>
                  {[1, 2, 3].map((j) => (
                    <div key={j} style={{ background: '#f0f0f0', borderRadius: 4, height: 14, width: '80%', marginBottom: 4 }}></div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="right-panel">
          <div className="empty-editor">
            <div className="empty-icon">📝</div>
            <p>请从左侧选择一个问题进行编辑</p>
          </div>
        </div>
      </div>
    </div>
  );
}
