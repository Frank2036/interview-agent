export default function RecordsLoading() {
  return (
    <div className="app-container">
      <header className="app-header">
        <h1>访谈记录管理</h1>
        <div className="header-controls">
          <span className="btn btn-secondary">返回主页面</span>
        </div>
      </header>

      <div className="records-main-content">
        <div className="records-container">
          <div className="records-header">
            <h1>📚 访谈记录管理</h1>
          </div>

          <div className="records-filters">
            <div className="filter-group">
              <label>员工姓名</label>
              <input type="text" disabled placeholder="搜索员工姓名" style={{ opacity: 0.5 }} />
            </div>
            <div className="filter-group">
              <label>部门</label>
              <input type="text" disabled placeholder="搜索部门" style={{ opacity: 0.5 }} />
            </div>
            <div className="filter-group">
              <label>访谈日期</label>
              <input type="date" disabled style={{ opacity: 0.5 }} />
            </div>
          </div>

          <div className="records-list">
            {[1, 2, 3].map((i) => (
              <div key={i} className="record-item" style={{ opacity: 0.5 }}>
                <div className="record-info">
                  <div className="record-name" style={{ background: '#e0e0e0', borderRadius: 4, width: '40%', height: 18 }}></div>
                  <div className="record-details" style={{ background: '#e0e0e0', borderRadius: 4, width: '60%', height: 14, marginTop: 8 }}></div>
                  <div className="record-date" style={{ background: '#e0e0e0', borderRadius: 4, width: '30%', height: 12, marginTop: 6 }}></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
