'use client';

import { useState, useEffect, useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import { useApi } from '@/hooks/use-api';

// === 类型 ===
interface SunburstChild {
  name: string;
  value?: number;
  companyScore?: number;
  children?: SunburstChild[];
}
interface SunburstChart {
  name: string;
  order: number;
  companyScore: number;
  ratingCount: number;
  itemCount: number;
  children: SunburstChild[];
}
interface CategoryItem { id: string; title: string; concept: string; hasRating: boolean; questionOrder: number; }
interface Category { name: string; order: number; majorCategory: string; items: CategoryItem[]; }

interface DashboardData {
  overview: {
    totalCapabilities: number;
    totalInterviewed: number;
    supplierCount: number;
    expertCount: number;
    companyScore: number;
    gapCount: number;
    uncoveredCount: number;
  };
  sunburstCharts: SunburstChart[];
  categories: Category[];
  gapTop5: { questionId: string; title: string; category: string; companyScore: number; count: number }[];
}

// === 颜色 ===
const MAJOR_THEMES: Record<string, { primary: string; secondary: string }> = {
  '规划设计咨询': { primary: '#a78bfa', secondary: '#c4b5fd' },
  '技术服务':     { primary: '#22d3ee', secondary: '#67e8f9' },
  '运营运维服务': { primary: '#fb923c', secondary: '#fdba74' },
};

function getScoreColor(score: number, alpha = 1): string {
  if (score === 0) return `rgba(100,116,139,${alpha})`;
  if (score <= 1.5) return `rgba(239,68,68,${alpha})`;
  if (score <= 2.5) return `rgba(249,115,22,${alpha})`;
  if (score <= 3.5) return `rgba(234,179,8,${alpha})`;
  if (score <= 4.5) return `rgba(34,197,94,${alpha})`;
  return `rgba(6,182,212,${alpha})`;
}

// === 旭日图配置（汇报专用，大尺寸） ===
function getReportSunburstOption(chart: SunburstChart): Record<string, unknown> {
  const theme = MAJOR_THEMES[chart.name] || MAJOR_THEMES['技术服务'];
  const hasTwoLevels = chart.children.every(c => !c.children || c.children.length === 0);

  const seriesData = hasTwoLevels
    ? chart.children.map(item => ({
        ...item,
        itemStyle: { color: getScoreColor(item.companyScore || 0, 0.85), borderColor: 'rgba(255,255,255,0.35)', borderWidth: 1.5 },
      }))
    : chart.children.map(sub => ({
        ...sub,
        itemStyle: { color: theme.secondary + '55', borderColor: 'rgba(255,255,255,0.2)', borderWidth: 1 },
        children: sub.children?.map(item => ({
          ...item,
          itemStyle: { color: getScoreColor(item.companyScore || 0, 0.85), borderColor: 'rgba(255,255,255,0.35)', borderWidth: 1.5 },
        })),
      }));

  return {
    backgroundColor: 'transparent',
    series: [{
      type: 'sunburst',
      data: seriesData,
      radius: ['10%', '90%'],
      sort: undefined,
      emphasis: { focus: 'ancestor' },
      levels: [
        {},
        { r0: '10%', r: '40%', itemStyle: { borderWidth: 2 }, label: { rotate: 'tangential', fontSize: 13, color: '#fff', fontWeight: 500 } },
        { r0: '40%', r: '70%', label: { align: 'right', fontSize: 11, color: '#fff' } },
        { r0: '70%', r: '90%', label: { position: 'outside', fontSize: 10, color: '#94a3b8', padding: 3 }, itemStyle: { borderWidth: 1 } },
      ],
      label: { show: true },
    }],
  };
}

// === 评分标准 ===
const SCORE_LEVELS = [
  { score: 5, label: '资深', color: '#059669', desc: '行业领先，可指导他人' },
  { score: 4, label: '专家', color: '#10b981', desc: '体系完善，可独立决策' },
  { score: 3, label: '应用', color: '#eab308', desc: '基本具备，可执行任务' },
  { score: 2, label: '参与', color: '#f97316', desc: '初步建设，需他人指导' },
  { score: 1, label: '了解', color: '#ef4444', desc: '概念认知，无实操经验' },
];

// === 样式常量 ===
const BG = '#0a0f1a';
const SECTION_BG = '#0f172a';
const CARD_BG = '#1e293b';
const BORDER = '#334155';
const ACCENT = '#22d3ee';

export default function ReportPage() {
  const { data: dashboard, loading } = useApi<DashboardData>('/api/dashboard');
  const [activeSection, setActiveSection] = useState(0);

  // 大类旭日图（技术服务为主图）
  const techServiceChart = useMemo(() => {
    if (!dashboard?.sunburstCharts) return null;
    return dashboard.sunburstCharts.find(c => c.name === '技术服务') || dashboard.sunburstCharts[0];
  }, [dashboard]);

  // 分类统计
  const categoryStats = useMemo(() => {
    if (!dashboard?.categories) return [];
    const majorMap = new Map<string, { name: string; subs: string[]; items: number }>();
    for (const cat of dashboard.categories) {
      const major = cat.majorCategory;
      if (!majorMap.has(major)) {
        majorMap.set(major, { name: major, subs: [], items: 0 });
      }
      const entry = majorMap.get(major)!;
      if (!entry.subs.includes(cat.name)) entry.subs.push(cat.name);
      entry.items += cat.items.length;
    }
    return Array.from(majorMap.values());
  }, [dashboard]);

  const overview = dashboard?.overview;

  // 滚动监听
  useEffect(() => {
    const handleScroll = () => {
      const sections = document.querySelectorAll('[data-section]');
      let current = 0;
      sections.forEach((s, i) => {
        const rect = s.getBoundingClientRect();
        if (rect.top < window.innerHeight * 0.5) current = i;
      });
      setActiveSection(current);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div style={{ background: BG, minHeight: '100vh', color: '#e2e8f0', fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif" }}>

      {/* === 侧边导航 === */}
      <nav style={{
        position: 'fixed', left: 0, top: 0, bottom: 0, width: 56,
        background: 'rgba(15,23,42,0.9)', backdropFilter: 'blur(12px)',
        borderRight: `1px solid ${BORDER}`, zIndex: 100,
        display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 24, gap: 8,
      }}>
        {[1,2,3,4,5,6].map(i => (
          <button key={i} onClick={() => {
            document.querySelector(`[data-section="${i-1}"]`)?.scrollIntoView({ behavior: 'smooth' });
          }} style={{
            width: 36, height: 36, borderRadius: '50%',
            background: activeSection === i-1 ? ACCENT : 'transparent',
            color: activeSection === i-1 ? '#0f172a' : '#64748b',
            border: activeSection === i-1 ? 'none' : `1px solid ${BORDER}`,
            fontSize: 14, fontWeight: 600, cursor: 'pointer',
            transition: 'all 0.3s ease',
          }}>{i}</button>
        ))}
      </nav>

      {/* === 内容区 === */}
      <div style={{ marginLeft: 56 }}>

        {/* ===== 第1章：技术管理工作背景 ===== */}
        <section data-section="0" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '60px 80px' }}>
          <div style={{ maxWidth: 1200, margin: '0 auto', width: '100%' }}>
            <div style={{ fontSize: 12, color: ACCENT, letterSpacing: 4, marginBottom: 12 }}>CHAPTER 01</div>
            <h1 style={{ fontSize: 42, fontWeight: 700, margin: 0, lineHeight: 1.3 }}>
              技术管理工作<span style={{ color: ACCENT }}>背景</span>
            </h1>
            <div style={{ width: 80, height: 3, background: ACCENT, margin: '24px 0 48px' }} />

            {/* 时间轴 */}
            <div style={{ display: 'flex', gap: 24, marginBottom: 48 }}>
              {[
                { year: '2022', title: '研发管理体系', desc: '建立基础研发流程和规范，统一项目管理方法' },
                { year: '2023', title: '知识分享机制', desc: '推动内部技术分享，建设基础知识沉淀渠道' },
                { year: '2024', title: '产品手册体系', desc: '系统化产品文档，标准化技术输出' },
                { year: '2025', title: '技术管理门户', desc: '数字化能力管理，AI驱动评估与知识体系' },
              ].map((item, i) => (
                <div key={i} style={{ flex: 1, position: 'relative' }}>
                  {i < 3 && <div style={{ position: 'absolute', top: 15, left: 32, right: -8, height: 2, background: `linear-gradient(90deg, ${ACCENT}44, ${ACCENT}11)` }} />}
                  <div style={{ width: 32, height: 32, borderRadius: '50%', background: ACCENT, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: '#0f172a', marginBottom: 16 }}>
                    {item.year.slice(2)}
                  </div>
                  <div style={{ fontSize: 20, fontWeight: 600, marginBottom: 4 }}>{item.title}</div>
                  <div style={{ fontSize: 13, color: '#94a3b8', lineHeight: 1.6 }}>{item.desc}</div>
                </div>
              ))}
            </div>

            {/* 挑战卡片 */}
            <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 20 }}>当前挑战</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 20 }}>
              {[
                { icon: '🔍', title: '有研究无研发', desc: '技术能力侧重前期研究，缺乏工程化实施和产品化转化能力' },
                { icon: '⚠️', title: '技术实施能力缺口', desc: '关键技术领域缺乏专业人才，难以独立完成复杂项目交付' },
                { icon: '📊', title: '能力差距不明', desc: '缺乏系统化评估手段，无法量化员工和组织的技术能力水平' },
              ].map((item, i) => (
                <div key={i} style={{ background: CARD_BG, borderRadius: 12, padding: 24, border: `1px solid ${BORDER}` }}>
                  <div style={{ fontSize: 28, marginBottom: 12 }}>{item.icon}</div>
                  <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>{item.title}</div>
                  <div style={{ fontSize: 13, color: '#94a3b8', lineHeight: 1.6 }}>{item.desc}</div>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 40, padding: '20px 24px', background: `${ACCENT}11`, borderRadius: 10, borderLeft: `3px solid ${ACCENT}` }}>
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>技术总监重新定位</div>
              <div style={{ fontSize: 13, color: '#94a3b8', lineHeight: 1.8 }}>
                从"项目交付管理者"转向"技术能力建设者"——建立清晰的技术能力图谱，量化评估组织和个人能力水平，
                系统化构建知识体系，让技术能力从"看个人"变成"看体系"。
              </div>
            </div>
          </div>
        </section>

        {/* ===== 第2章：技术管理工作目标 ===== */}
        <section data-section="1" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '60px 80px', background: SECTION_BG }}>
          <div style={{ maxWidth: 1200, margin: '0 auto', width: '100%' }}>
            <div style={{ fontSize: 12, color: ACCENT, letterSpacing: 4, marginBottom: 12 }}>CHAPTER 02</div>
            <h1 style={{ fontSize: 42, fontWeight: 700, margin: 0, lineHeight: 1.3 }}>
              技术管理工作<span style={{ color: ACCENT }}>目标</span>
            </h1>
            <div style={{ width: 80, height: 3, background: ACCENT, margin: '24px 0 48px' }} />

            {/* 四条工作线 - 比例条 */}
            <div style={{ marginBottom: 32, borderRadius: 8, overflow: 'hidden', display: 'flex', height: 48 }}>
              <div style={{ flex: 50, background: '#a78bfa', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0f172a', fontWeight: 700, fontSize: 14 }}>项目交付 50%</div>
              <div style={{ flex: 30, background: '#22d3ee', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0f172a', fontWeight: 700, fontSize: 14 }}>能力清单 30%</div>
              <div style={{ flex: 10, background: '#a78bfa88', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#e2e8f0', fontWeight: 600, fontSize: 12 }}>技术图谱 10%</div>
              <div style={{ flex: 10, background: '#fb923c88', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#e2e8f0', fontWeight: 600, fontSize: 12 }}>知识体系 10%</div>
            </div>

            {/* 三条管理线卡片 */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 3fr 1fr', gap: 24, marginBottom: 36 }}>
              {[
                {
                  icon: '🎯', title: '做什么', subtitle: '技术图谱',
                  pct: '10%', color: '#a78bfa',
                  items: ['定义技术能力分类体系', '明确能力优先级和发展方向', '建立能力评估标准（5级评分）'],
                  note: '第一年非重点，能力分类已初步建立',
                },
                {
                  icon: '👥', title: '谁来做', subtitle: '能力清单',
                  pct: '30%', color: '#22d3ee',
                  items: ['量化员工能力水平和缺口', '识别供应商和专家资源', '建立人才与能力的匹配关系', '年度重点：完成全员能力盘点'],
                  note: '',
                },
                {
                  icon: '📚', title: '怎么做', subtitle: '知识体系',
                  pct: '10%', color: '#fb923c',
                  items: ['沉淀方法论和最佳实践', '建设知识库（方法/工具/案例）', 'AI辅助知识检索和问答'],
                  note: '第一年非重点，逐步积累',
                },
              ].map((item, i) => (
                <div key={i} style={{ background: BG, borderRadius: 16, padding: 28, border: `1px solid ${BORDER}`, position: 'relative', overflow: 'hidden' }}>
                  <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: item.color }} />
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                    <span style={{ fontSize: 28 }}>{item.icon}</span>
                    <div>
                      <div style={{ fontSize: 20, fontWeight: 700 }}>{item.title}</div>
                      <div style={{ fontSize: 13, color: item.color, fontWeight: 600 }}>{item.subtitle}</div>
                    </div>
                    <div style={{ marginLeft: 'auto', fontSize: 32, fontWeight: 800, color: item.color, opacity: 0.25 }}>{item.pct}</div>
                  </div>
                  {item.items.map((text, j) => (
                    <div key={j} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
                      <div style={{ width: 6, height: 6, borderRadius: '50%', background: item.color, marginTop: 6, flexShrink: 0 }} />
                      <div style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>{text}</div>
                    </div>
                  ))}
                  {item.note && <div style={{ marginTop: 12, fontSize: 12, color: '#64748b', fontStyle: 'italic' }}>{item.note}</div>}
                </div>
              ))}
            </div>

            {/* 项目交付 */}
            <div style={{ background: CARD_BG, borderRadius: 12, padding: 24, border: `1px solid ${BORDER}`, display: 'flex', alignItems: 'center', gap: 32 }}>
              <div style={{ fontSize: 48, fontWeight: 800, color: '#a78bfa' }}>50%</div>
              <div>
                <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 6 }}>项目技术交付</div>
                <div style={{ fontSize: 13, color: '#94a3b8', lineHeight: 1.6 }}>
                  主力时间投入项目技术咨询、方案评审、技术选型等实际项目交付工作，
                  在项目实战中检验和提升技术能力，同时反哺能力图谱和知识库建设
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ===== 第3章：做什么——技术图谱 ===== */}
        <section data-section="2" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '60px 80px' }}>
          <div style={{ maxWidth: 1200, margin: '0 auto', width: '100%' }}>
            <div style={{ fontSize: 12, color: ACCENT, letterSpacing: 4, marginBottom: 12 }}>CHAPTER 03</div>
            <h1 style={{ fontSize: 42, fontWeight: 700, margin: 0, lineHeight: 1.3 }}>
              做什么：<span style={{ color: ACCENT }}>技术图谱</span>
            </h1>
            <div style={{ width: 80, height: 3, background: ACCENT, margin: '24px 0 16px' }} />
            <p style={{ fontSize: 15, color: '#94a3b8', marginBottom: 40, maxWidth: 700 }}>
              基于公司业务定位，构建 3 大类、9 子类、43 项能力评估体系，形成完整的技术能力全景图
            </p>

            {/* 旭日图 + 分类统计 */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 40, alignItems: 'center' }}>
              {/* 旭日图 */}
              <div style={{ position: 'relative', width: '100%', aspectRatio: '1/1', background: CARD_BG, borderRadius: 16, border: `1px solid ${BORDER}`, overflow: 'hidden' }}>
                {techServiceChart ? (
                  <ReactECharts
                    option={getReportSunburstOption(techServiceChart)}
                    style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
                    opts={{ renderer: 'canvas' }}
                  />
                ) : (
                  <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>
                    {loading ? '加载中...' : '暂无数据'}
                  </div>
                )}
                {/* 中心覆盖 */}
                <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', textAlign: 'center', pointerEvents: 'none' }}>
                  <div style={{ fontSize: 28, fontWeight: 700 }}>{overview?.totalCapabilities || 43}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>能力项</div>
                </div>
              </div>

              {/* 分类详情 */}
              <div>
                {categoryStats.map((cat, i) => {
                  const theme = MAJOR_THEMES[cat.name] || { primary: '#64748b', secondary: '#94a3b8' };
                  return (
                    <div key={i} style={{ marginBottom: 28, padding: 20, background: CARD_BG, borderRadius: 12, border: `1px solid ${BORDER}` }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                        <div style={{ width: 12, height: 12, borderRadius: 3, background: theme.primary }} />
                        <div style={{ fontSize: 17, fontWeight: 600 }}>{cat.name}</div>
                        <div style={{ marginLeft: 'auto', fontSize: 24, fontWeight: 700, color: theme.primary }}>{cat.items}</div>
                        <div style={{ fontSize: 12, color: '#94a3b8' }}>项</div>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                        {cat.subs.map((sub, j) => (
                          <span key={j} style={{ padding: '4px 12px', background: `${theme.primary}15`, color: theme.primary, borderRadius: 6, fontSize: 12, fontWeight: 500 }}>{sub}</span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* ===== 第4章：谁来做——能力清单 ===== */}
        <section data-section="3" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '60px 80px', background: SECTION_BG }}>
          <div style={{ maxWidth: 1200, margin: '0 auto', width: '100%' }}>
            <div style={{ fontSize: 12, color: ACCENT, letterSpacing: 4, marginBottom: 12 }}>CHAPTER 04</div>
            <h1 style={{ fontSize: 42, fontWeight: 700, margin: 0, lineHeight: 1.3 }}>
              谁来做：<span style={{ color: ACCENT }}>能力清单</span>
            </h1>
            <div style={{ width: 80, height: 3, background: ACCENT, margin: '24px 0 16px' }} />
            <p style={{ fontSize: 15, color: '#94a3b8', marginBottom: 40, maxWidth: 700 }}>
              三维度评估体系：员工能力、供应商能力、专家资源，量化每个能力项的覆盖程度和水平
            </p>

            {/* 三维度数字 */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 24, marginBottom: 48 }}>
              {[
                { label: '已调研员工', value: overview?.totalInterviewed || 0, icon: '👤', color: '#22d3ee' },
                { label: '入库供应商', value: overview?.supplierCount || 0, icon: '🏢', color: '#a78bfa' },
                { label: '入库专家', value: overview?.expertCount || 0, icon: '🎓', color: '#fb923c' },
              ].map((item, i) => (
                <div key={i} style={{ background: BG, borderRadius: 16, padding: 28, border: `1px solid ${BORDER}`, textAlign: 'center' }}>
                  <div style={{ fontSize: 32, marginBottom: 8 }}>{item.icon}</div>
                  <div style={{ fontSize: 40, fontWeight: 800, color: item.color }}>{item.value}</div>
                  <div style={{ fontSize: 14, color: '#94a3b8', marginTop: 4 }}>{item.label}</div>
                </div>
              ))}
            </div>

            {/* 5级评分标准 */}
            <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 24 }}>5 级评分标准</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12 }}>
              {SCORE_LEVELS.map((level) => (
                <div key={level.score} style={{ background: BG, borderRadius: 12, padding: 20, border: `1px solid ${BORDER}`, textAlign: 'center' }}>
                  <div style={{ fontSize: 36, fontWeight: 800, color: level.color, marginBottom: 4 }}>{level.score}</div>
                  <div style={{ fontSize: 16, fontWeight: 600, color: level.color, marginBottom: 8 }}>{level.label}</div>
                  <div style={{ fontSize: 12, color: '#94a3b8', lineHeight: 1.5 }}>{level.desc}</div>
                </div>
              ))}
            </div>

            {/* 缺口分析 */}
            {overview && (
              <div style={{ marginTop: 36, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
                <div style={{ background: CARD_BG, borderRadius: 12, padding: 24, border: `1px solid ${BORDER}` }}>
                  <div style={{ fontSize: 14, color: '#94a3b8', marginBottom: 8 }}>组织能力均分</div>
                  <div style={{ fontSize: 36, fontWeight: 800, color: getScoreColor(overview.companyScore) }}>
                    {overview.companyScore ? overview.companyScore.toFixed(1) : '-'}
                  </div>
                </div>
                <div style={{ background: CARD_BG, borderRadius: 12, padding: 24, border: `1px solid ${BORDER}` }}>
                  <div style={{ fontSize: 14, color: '#94a3b8', marginBottom: 8 }}>能力缺口项（≤2分）</div>
                  <div style={{ fontSize: 36, fontWeight: 800, color: '#ef4444' }}>{overview.gapCount}</div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ===== 第5章：怎么做——知识库 ===== */}
        <section data-section="4" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '60px 80px' }}>
          <div style={{ maxWidth: 1200, margin: '0 auto', width: '100%' }}>
            <div style={{ fontSize: 12, color: ACCENT, letterSpacing: 4, marginBottom: 12 }}>CHAPTER 05</div>
            <h1 style={{ fontSize: 42, fontWeight: 700, margin: 0, lineHeight: 1.3 }}>
              怎么做：<span style={{ color: ACCENT }}>知识体系</span>
            </h1>
            <div style={{ width: 80, height: 3, background: ACCENT, margin: '24px 0 16px' }} />
            <p style={{ fontSize: 15, color: '#94a3b8', marginBottom: 40, maxWidth: 700 }}>
              构建五类知识资产，覆盖每个能力项的方法论、工具、模板和案例，让能力从"个人经验"转化为"组织资产"
            </p>

            {/* 五类知识 */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 16, marginBottom: 48 }}>
              {[
                { icon: '🛠', title: '工作方法', color: '#22d3ee', desc: '标准化方法论和流程规范' },
                { icon: '🔧', title: '产品工具', color: '#a78bfa', desc: '技术工具链和平台能力' },
                { icon: '📋', title: '模板规范', color: '#f59e0b', desc: '文档模板和交付物标准' },
                { icon: '💡', title: '实践案例', color: '#10b981', desc: '项目实战经验和教训总结' },
                { icon: '📁', title: '其他资料', color: '#94a3b8', desc: '外部参考和学习资源' },
              ].map((item, i) => (
                <div key={i} style={{ background: CARD_BG, borderRadius: 12, padding: 24, border: `1px solid ${BORDER}`, textAlign: 'center' }}>
                  <div style={{ fontSize: 32, marginBottom: 12 }}>{item.icon}</div>
                  <div style={{ fontSize: 16, fontWeight: 600, color: item.color, marginBottom: 8 }}>{item.title}</div>
                  <div style={{ fontSize: 12, color: '#94a3b8', lineHeight: 1.5 }}>{item.desc}</div>
                </div>
              ))}
            </div>

            {/* 知识建设成果 */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginBottom: 48 }}>
              {/* 能力说明 */}
              <div style={{ background: CARD_BG, borderRadius: 16, padding: 28, border: `1px solid ${BORDER}` }}>
                <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 20 }}>能力说明覆盖</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 12 }}>
                  <span style={{ fontSize: 48, fontWeight: 800, color: ACCENT }}>43</span>
                  <span style={{ fontSize: 16, color: '#94a3b8'}}>/ 43 项能力</span>
                </div>
                <div style={{ fontSize: 13, color: '#94a3b8', lineHeight: 1.6 }}>
                  每项能力包含：能力描述、等级定义（1-5级）、关键技术、典型案例
                </div>
              </div>

              {/* 调研流程 */}
              <div style={{ background: CARD_BG, borderRadius: 16, padding: 28, border: `1px solid ${BORDER}` }}>
                <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 20 }}>AI 辅助调研流程</div>
                {['访谈录音', 'ASR 语音转写', 'AI 生成纪要', '能力评分表', '缺口分析'].map((step, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: i < 4 ? 10 : 0 }}>
                    <div style={{ width: 24, height: 24, borderRadius: '50%', background: `${ACCENT}22`, color: ACCENT, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{i+1}</div>
                    <div style={{ fontSize: 14 }}>{step}</div>
                    {i < 4 && <div style={{ width: 20, height: 1, background: `${ACCENT}44`, flexShrink: 0 }} />}
                  </div>
                ))}
              </div>
            </div>

            {/* 门户能力 */}
            <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 20 }}>技术管理门户能力</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 }}>
              {[
                { title: '图谱驾驶舱', desc: '技术服务旭日图全景展示，能力覆盖和缺口一目了然' },
                { title: '能力清单', desc: '按能力/按人员双维度查询，员工-供应商-专家三维评估' },
                { title: '知识库', desc: 'Wiki编辑/文件上传/外部链接，能力说明全覆盖' },
                { title: '调研管理', desc: '访谈录音+AI纪要+打分表，完整调研闭环' },
              ].map((item, i) => (
                <div key={i} style={{ background: CARD_BG, borderRadius: 12, padding: 20, border: `1px solid ${BORDER}` }}>
                  <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>{item.title}</div>
                  <div style={{ fontSize: 12, color: '#94a3b8', lineHeight: 1.5 }}>{item.desc}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ===== 第6章：未来方向 ===== */}
        <section data-section="5" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '60px 80px', background: SECTION_BG }}>
          <div style={{ maxWidth: 1200, margin: '0 auto', width: '100%' }}>
            <div style={{ fontSize: 12, color: ACCENT, letterSpacing: 4, marginBottom: 12 }}>CHAPTER 06</div>
            <h1 style={{ fontSize: 42, fontWeight: 700, margin: 0, lineHeight: 1.3 }}>
              未来方向：<span style={{ color: ACCENT }}>数据和 AI</span>
            </h1>
            <div style={{ width: 80, height: 3, background: ACCENT, margin: '24px 0 48px' }} />

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32, marginBottom: 48 }}>
              {/* 数据能力 */}
              <div style={{ background: BG, borderRadius: 16, padding: 32, border: `1px solid ${BORDER}`, position: 'relative', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: 'linear-gradient(90deg, #22d3ee, #a78bfa)' }} />
                <div style={{ fontSize: 36, marginBottom: 16 }}>📊</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 16 }}>数据技术能力</div>
                {['数据采集与治理：建立统一数据标准', '数据分析与可视化：能力趋势洞察', '数据驱动决策：基于评估数据的人才规划', '数据资产运营：知识图谱与能力画像'].map((text, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 12 }}>
                    <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#22d3ee', marginTop: 6, flexShrink: 0 }} />
                    <div style={{ fontSize: 14, color: '#cbd5e1', lineHeight: 1.6 }}>{text}</div>
                  </div>
                ))}
              </div>

              {/* AI能力 */}
              <div style={{ background: BG, borderRadius: 16, padding: 32, border: `1px solid ${BORDER}`, position: 'relative', overflow: 'hidden' }}>
                <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: 'linear-gradient(90deg, #a78bfa, #fb923c)' }} />
                <div style={{ fontSize: 36, marginBottom: 16 }}>🤖</div>
                <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 16 }}>AI 技术能力</div>
                {['智能问答知识库：RAG 检索增强生成', 'AI 辅助评估：自动化能力评分与建议', '智能报告生成：组织能力分析报告', '知识图谱构建：能力关联与推荐'].map((text, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 12 }}>
                    <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#a78bfa', marginTop: 6, flexShrink: 0 }} />
                    <div style={{ fontSize: 14, color: '#cbd5e1', lineHeight: 1.6 }}>{text}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* 路线图 */}
            <div style={{ background: CARD_BG, borderRadius: 16, padding: 32, border: `1px solid ${BORDER}` }}>
              <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 24 }}>建设路线</div>
              <div style={{ display: 'flex', gap: 0, alignItems: 'stretch' }}>
                {[
                  { phase: 'Phase 1', title: '数据积累', items: ['完善能力评估数据', '充实知识库内容', '建立数据质量标准'], color: '#22d3ee' },
                  { phase: 'Phase 2', title: '数据洞察', items: ['能力趋势分析', '缺口预测与预警', '人才匹配推荐'], color: '#a78bfa' },
                  { phase: 'Phase 3', title: 'AI 增强', items: ['智能问答上线', 'AI 辅助评估', '自动化报告'], color: '#fb923c' },
                ].map((phase, i) => (
                  <div key={i} style={{ flex: 1, position: 'relative', padding: '0 20px' }}>
                    {i < 2 && <div style={{ position: 'absolute', top: 16, right: -4, width: 8, height: 8, borderTop: '2px solid #475569', borderRight: '2px solid #475569', transform: 'rotate(45deg)' }} />}
                    <div style={{ fontSize: 12, color: phase.color, fontWeight: 600, letterSpacing: 2, marginBottom: 8 }}>{phase.phase}</div>
                    <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 14 }}>{phase.title}</div>
                    {phase.items.map((item, j) => (
                      <div key={j} style={{ fontSize: 13, color: '#94a3b8', lineHeight: 2 }}>{item}</div>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {/* 底部 */}
            <div style={{ textAlign: 'center', marginTop: 60, padding: '40px 0' }}>
              <div style={{ fontSize: 28, fontWeight: 700, marginBottom: 12 }}>天智院技术管理门户</div>
              <div style={{ fontSize: 14, color: '#64748b' }}>v1.6.0 | 技术能力驱动业务价值</div>
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}
