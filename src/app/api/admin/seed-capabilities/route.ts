import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import { clearCache, CACHE_KEYS } from '@/lib/cache';

/**
 * POST /api/admin/seed-capabilities
 *
 * 初始化知识库：自动创建 Storage bucket + 写入43项能力说明
 * 按标题匹配 interview_questions，upsert 到 capability_descriptions
 * 幂等操作，已有说明会被更新，已有 bucket 不会重复创建
 */

const BUCKET_ID = 'knowledge-files';
const BUCKET_CONFIG = {
  public: false,
  file_size_limit: 52428800, // 50MB
  allowed_mime_types: [
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/markdown',
    'text/plain',
  ],
};

// 43项能力说明数据（按 title 匹配 question_id，跨环境通用）
const CAPABILITY_SEEDS: Array<{
  title: string;
  description: string;
  key_technologies: string;
  level_definitions: Record<string, string>;
}> = [
  // 一、规划设计咨询 (7项)
  { title: '战略规划咨询', description: '战略规划咨询能力，包括信息化战略制定、技术路线规划、IT架构规划、数字化转型方案设计等。', key_technologies: 'TOGAF, 数字化转型, IT战略, 企业架构', level_definitions: { '1': '了解信息化规划基本概念', '2': '能参与规划调研和资料收集', '3': '能独立完成子域规划方案', '4': '能主导企业级IT战略规划', '5': '能设计行业标杆级数字化转型架构' } },
  { title: 'AI导入咨询', description: 'AI导入咨询能力，包括AI应用场景识别、技术选型、实施路径规划、ROI分析等。', key_technologies: 'AI战略, 机器学习, 深度学习, LLM', level_definitions: { '1': '了解AI基本概念和应用场景', '2': '能评估AI适用性和可行性', '3': '能设计AI导入方案和技术选型', '4': '能主导企业级AI战略规划和落地', '5': '能设计行业领先的创新AI应用架构' } },
  { title: '数据治理咨询', description: '数据治理咨询能力，包括数据治理体系设计、数据标准制定、数据质量管理、数据安全合规等。', key_technologies: 'DAMA, 数据标准, 数据质量, 数据目录', level_definitions: { '1': '了解数据治理基本框架', '2': '能参与数据治理项目执行', '3': '能独立设计数据治理体系方案', '4': '能主导企业级数据治理战略', '5': '能设计行业标杆级数据治理体系' } },
  { title: '基础架构咨询', description: '基础架构咨询能力，包括IT基础架构设计、云架构规划、网络架构设计、安全架构设计等。', key_technologies: '云架构, 微服务, 容器化, 网络安全', level_definitions: { '1': '了解IT基础架构基本概念', '2': '能参与架构调研和方案编写', '3': '能独立完成基础架构设计方案', '4': '能主导企业级基础架构规划', '5': '能设计大规模分布式云原生架构' } },
  { title: '项目全过程咨询', description: '项目全过程咨询能力，包括项目立项、可研、设计、实施、验收等全生命周期管理咨询。', key_technologies: 'PMBOK, 项目管理, 可研报告, 验收评估', level_definitions: { '1': '了解项目管理基本流程', '2': '能参与项目全过程跟踪', '3': '能独立管理中型项目全过程', '4': '能主导大型复杂项目全过程咨询', '5': '能建立组织级项目管理体系' } },
  { title: '项目监理', description: '项目监理能力，包括信息系统工程监理、进度管控、质量监督、投资控制等。', key_technologies: '信息系统监理, 质量管控, 进度管理', level_definitions: { '1': '了解信息系统监理基本规范', '2': '能参与项目监理日常检查', '3': '能独立承担中型项目监理工作', '4': '能主导大型项目监理和风险管控', '5': '能建立组织级监理规范和体系' } },
  { title: '评估认证', description: '评估认证能力，包括信息系统评估、等级保护测评、信息安全评估、合规认证等。', key_technologies: '等保测评, ISO27001, 安全评估, 合规审计', level_definitions: { '1': '了解评估认证基本标准和流程', '2': '能参与评估测评执行工作', '3': '能独立完成信息系统评估项目', '4': '能主导复杂系统评估和认证规划', '5': '能建立企业级合规评估体系' } },

  // 二、技术服务 - 基础设施 (3项)
  { title: '计算与存储设施', description: '计算与存储设施能力，包括服务器、存储系统、虚拟化平台、容灾备份等基础设施的规划、部署与运维。', key_technologies: '服务器, 存储阵列, 虚拟化, 容灾备份', level_definitions: { '1': '了解计算存储基本概念', '2': '能进行服务器和存储的日常运维', '3': '能独立规划和部署计算存储方案', '4': '能设计企业级计算存储架构', '5': '能设计大规模分布式计算和存储平台' } },
  { title: '网络与连接设施', description: '网络与连接设施能力，包括网络架构设计、SDN、负载均衡、CDN、VPN、无线网络等。', key_technologies: 'SDN, 负载均衡, CDN, 防火墙', level_definitions: { '1': '了解网络基础概念和协议', '2': '能进行网络设备配置和日常运维', '3': '能独立规划和部署企业网络', '4': '能设计大规模复杂网络架构', '5': '能设计行业领先的新型网络架构' } },
  { title: '安全与治理', description: '安全与治理设施能力，包括安全运营中心、身份认证、访问控制、安全审计、合规治理等。', key_technologies: 'SOC, IAM, 零信任, 等保合规', level_definitions: { '1': '了解信息安全基本概念', '2': '能执行安全巡检和基线配置', '3': '能独立设计和实施安全方案', '4': '能主导企业级安全体系规划', '5': '能设计行业领先的安全治理架构' } },

  // 二、技术服务 - 数据管理 (5项)
  { title: '采集技术', description: '数据采集技术能力，包括数据采集工具、ETL流程、实时数据接入、多源数据整合等。', key_technologies: 'ETL, CDC, Kafka, Flume', level_definitions: { '1': '了解数据采集基本方法', '2': '能使用工具完成数据采集任务', '3': '能独立设计和优化采集流程', '4': '能设计企业级数据采集架构', '5': '能设计大规模实时数据集成平台' } },
  { title: '存储技术', description: '数据存储技术能力，包括关系数据库、NoSQL、数据仓库、数据湖、时序数据库等。', key_technologies: 'PostgreSQL, MySQL, Hadoop, 数据湖', level_definitions: { '1': '了解数据库基本概念', '2': '能进行数据库日常运维和SQL开发', '3': '能独立设计数据库方案和性能优化', '4': '能设计企业级数据存储架构', '5': '能设计超大规模数据平台架构' } },
  { title: '流通技术', description: '数据流通技术能力，包括数据交换、API网关、消息队列、数据共享平台、隐私计算等。', key_technologies: 'API网关, 消息队列, 隐私计算, 数据沙箱', level_definitions: { '1': '了解数据流通基本概念', '2': '能使用API和消息队列进行数据对接', '3': '能独立设计数据交换和共享方案', '4': '能设计企业级数据流通平台', '5': '能设计行业级数据要素流通体系' } },
  { title: '数据治理', description: '数据治理能力，包括数据标准、元数据管理、数据质量管理、数据资产管理、数据血缘追踪等。', key_technologies: '元数据, 数据质量, 数据资产, 数据血缘', level_definitions: { '1': '了解数据治理基本概念', '2': '能参与数据标准和质量管理工作', '3': '能独立设计数据治理方案', '4': '能主导企业级数据治理体系建设', '5': '能设计行业级数据治理标杆体系' } },
  { title: '数据应用', description: '数据应用能力，包括数据分析、BI报表、数据可视化、决策支持系统、数据产品开发等。', key_technologies: 'BI, 数据可视化, 决策支持, 数据产品', level_definitions: { '1': '了解数据分析基本方法', '2': '能使用BI工具制作报表和分析', '3': '能独立设计数据应用方案和产品', '4': '能主导企业级数据应用平台建设', '5': '能设计行业领先的数据智能应用' } },

  // 二、技术服务 - 人工智能 (4项)
  { title: 'AI模型算法', description: 'AI模型算法能力，包括机器学习算法、深度学习模型、大语言模型、模型训练与优化等。', key_technologies: 'TensorFlow, PyTorch, LLM, Transformer', level_definitions: { '1': '了解AI算法基本概念', '2': '能使用现有模型进行推理应用', '3': '能独立训练和调优AI模型', '4': '能设计企业级AI算法方案', '5': '能研发创新算法和前沿模型' } },
  { title: 'AI平台工具', description: 'AI平台工具能力，包括AI开发平台、模型管理平台、推理服务、AI编排与调度等。', key_technologies: 'MLOps, 模型管理, 推理服务, AI编排', level_definitions: { '1': '了解AI平台基本功能', '2': '能使用AI平台完成模型开发和部署', '3': '能独立搭建和运维AI平台', '4': '能设计企业级AI基础设施', '5': '能设计行业领先的一体化AI平台' } },
  { title: 'AI数据和知识管理', description: 'AI数据和知识管理能力，包括训练数据集构建、知识图谱、向量数据库、RAG数据管道。', key_technologies: '知识图谱, 向量数据库, RAG, 数据标注', level_definitions: { '1': '了解AI数据管理基本概念', '2': '能完成数据标注和知识库维护', '3': '能独立设计AI数据管道和知识体系', '4': '能主导企业级AI数据平台建设', '5': '能设计大规模AI知识管理和推理体系' } },
  { title: 'AI应用场景', description: 'AI应用场景落地能力，包括智能客服、文档智能、代码辅助、智能搜索等场景的方案设计与实施。', key_technologies: '智能客服, 文档智能, 代码助手, AI搜索', level_definitions: { '1': '了解AI应用场景和案例', '2': '能参与AI应用场景的需求分析', '3': '能独立设计AI应用方案并实施', '4': '能主导企业级AI应用规划和落地', '5': '能设计行业标杆级AI创新应用' } },

  // 二、技术服务 - 应用系统 (9项)
  { title: '政府与公共事业应用', description: '政府与公共事业应用系统的建设能力，包括电子政务、智慧城市、公共服务平台等。', key_technologies: '电子政务, 一网通办, 智慧城市', level_definitions: { '1': '了解政务系统基本概念', '2': '能参与政务系统开发和维护', '3': '能独立设计政务应用方案', '4': '能主导大型政务平台建设', '5': '能设计省级以上智慧城市总体架构' } },
  { title: '研发管理', description: '研发管理应用系统的建设能力，包括项目管理、需求管理、代码管理、测试管理、CI/CD等。', key_technologies: 'Jira, GitLab, Jenkins, DevOps', level_definitions: { '1': '了解研发管理基本流程', '2': '能使用研发管理工具完成日常任务', '3': '能独立设计研发管理平台方案', '4': '能主导企业级DevOps体系建设', '5': '能设计行业领先的研发效能平台' } },
  { title: '客户和销售管理', description: '客户与销售管理应用系统的建设能力，包括CRM、营销自动化、客户数据分析等。', key_technologies: 'CRM, 营销自动化, 客户画像', level_definitions: { '1': '了解客户管理基本概念', '2': '能参与CRM系统实施和维护', '3': '能独立设计客户管理应用方案', '4': '能主导企业级CRM和营销平台建设', '5': '能设计智能化的客户经营体系' } },
  { title: '生产管理', description: '生产管理应用系统的建设能力，包括MES、生产调度、质量管理、设备管理等。', key_technologies: 'MES, SCADA, PLC, 工业4.0', level_definitions: { '1': '了解生产管理基本概念', '2': '能参与MES等系统运维', '3': '能独立设计生产管理应用方案', '4': '能主导企业级智能制造平台建设', '5': '能设计行业领先的数字工厂架构' } },
  { title: '企业经营与财务管理', description: '企业经营与财务管理应用系统的建设能力，包括ERP、财务系统、人力资源、供应链等。', key_technologies: 'SAP, Oracle, 用友, 金蝶', level_definitions: { '1': '了解ERP和财务系统基本概念', '2': '能参与ERP系统实施和运维', '3': '能独立设计企业经营管理应用方案', '4': '能主导企业级ERP和财务平台建设', '5': '能设计集团化智能经营管控体系' } },
  { title: '协同办公', description: '协同办公应用系统的建设能力，包括OA、即时通讯、文档协作、流程审批等。', key_technologies: 'OA, 企业微信, 钉钉, 飞书', level_definitions: { '1': '了解协同办公基本功能', '2': '能参与OA等系统实施和运维', '3': '能独立设计协同办公平台方案', '4': '能主导企业级协同办公平台建设', '5': '能设计智能化数字办公体系' } },
  { title: '办公软件和专用系统', description: '办公软件和专用系统的建设能力，包括专业软件选型、定制开发、系统集成等。', key_technologies: 'Office, WPS, 专业软件, 信创办公', level_definitions: { '1': '了解办公软件和专用系统基本功能', '2': '能进行办公软件部署和日常维护', '3': '能独立设计办公软件选型和集成方案', '4': '能主导企业级办公平台规划和建设', '5': '能设计行业领先的智能办公生态' } },
  { title: '共性平台', description: '共性平台能力，包括技术中台、数据中台、AI中台等企业级共享服务平台的建设。', key_technologies: '技术中台, 数据中台, 微服务, API平台', level_definitions: { '1': '了解中台基本概念', '2': '能参与中台组件开发和维护', '3': '能独立设计共性平台方案', '4': '能主导企业级中台规划和建设', '5': '能设计行业领先的企业级能力共享平台' } },
  { title: '其它', description: '其他应用系统能力，包括未分类的行业应用、新兴技术应用等。', key_technologies: '新兴技术, 行业应用', level_definitions: { '1': '了解新兴技术应用场景', '2': '能参与新技术的调研和评估', '3': '能独立设计新技术应用方案', '4': '能主导企业级新技术平台建设', '5': '能设计行业领先的创新应用架构' } },

  // 二、技术服务 - 行业方案 (5项)
  { title: '政府和公共事业', description: '政府与公共事业行业解决方案能力，包括数字政府、智慧城市、公共服务数字化等。', key_technologies: '数字政府, 一网统管, 政务云', level_definitions: { '1': '了解政务行业基本需求', '2': '能参与政务行业项目交付', '3': '能独立设计政务行业解决方案', '4': '能主导大型政务数字化项目', '5': '能设计省级以上数字政府总体方案' } },
  { title: '制造企业', description: '制造行业解决方案能力，包括智能制造、工业互联网、数字工厂等。', key_technologies: '工业互联网, 数字孪生, MES, PLC', level_definitions: { '1': '了解制造行业基本需求', '2': '能参与制造行业项目交付', '3': '能独立设计制造行业解决方案', '4': '能主导大型智能制造项目', '5': '能设计行业标杆级数字工厂方案' } },
  { title: '能源行业', description: '能源行业解决方案能力，包括智慧能源、电力数字化、新能源信息化等。', key_technologies: '智慧电网, 新能源, 能源管理', level_definitions: { '1': '了解能源行业基本需求', '2': '能参与能源行业项目交付', '3': '能独立设计能源行业解决方案', '4': '能主导大型能源数字化项目', '5': '能设计行业领先的智慧能源体系' } },
  { title: '金融行业', description: '金融行业解决方案能力，包括金融科技、风控系统、支付系统、监管科技等。', key_technologies: '金融科技, 风控, 支付, 监管科技', level_definitions: { '1': '了解金融行业基本需求', '2': '能参与金融行业项目交付', '3': '能独立设计金融行业解决方案', '4': '能主导大型金融科技项目', '5': '能设计行业领先的金融科技架构' } },
  { title: '其他行业', description: '其他行业解决方案能力，包括教育、医疗、交通、零售等行业数字化。', key_technologies: '行业数字化, 垂直领域', level_definitions: { '1': '了解行业数字化基本概念', '2': '能参与行业项目交付', '3': '能独立设计行业解决方案', '4': '能主导跨行业数字化项目', '5': '能设计多行业融合数字化平台' } },

  // 二、技术服务 - 定制开发 (3项)
  { title: '系统集成', description: '系统集成能力，包括多系统对接、中间件集成、数据集成、API集成等。', key_technologies: 'ESB, API网关, 中间件, 数据集成', level_definitions: { '1': '了解系统集成基本概念', '2': '能完成系统间接口对接工作', '3': '能独立设计系统集成方案', '4': '能主导大型系统集成项目', '5': '能设计企业级集成平台架构' } },
  { title: '软件开发', description: '软件定制开发能力，包括需求分析、架构设计、编码实现、测试部署的全流程。', key_technologies: 'Java, Python, React, Spring Boot', level_definitions: { '1': '了解软件开发基本流程', '2': '能完成模块级编码和测试', '3': '能独立设计和开发完整系统', '4': '能主导大型软件项目技术方案', '5': '能设计高可用分布式系统架构' } },
  { title: '软件评测', description: '软件评测能力，包括功能测试、性能测试、安全测试、自动化测试等。', key_technologies: 'Selenium, JMeter, 自动化测试, 性能测试', level_definitions: { '1': '了解软件测试基本方法', '2': '能编写测试用例和执行测试', '3': '能独立设计测试方案和自动化框架', '4': '能主导企业级测试体系建设', '5': '能设计行业领先的持续质量保障体系' } },

  // 二、技术服务 - 信创方案 (4项)
  { title: '基础硬件', description: '基础硬件信创能力，包括国产CPU、服务器、存储、终端等硬件的选型适配与运维。', key_technologies: '鲲鹏, 飞腾, 海光, 国产服务器', level_definitions: { '1': '了解信创硬件基本概念', '2': '能进行国产硬件安装和配置', '3': '能独立设计信创硬件选型和适配方案', '4': '能主导企业级信创硬件迁移项目', '5': '能设计全栈信创基础设施架构' } },
  { title: '基础软件', description: '基础软件信创能力，包括国产操作系统、数据库、中间件的选型适配与运维。', key_technologies: '麒麟, 统信, 达梦, 东方通', level_definitions: { '1': '了解信创基础软件基本概念', '2': '能进行国产基础软件安装和配置', '3': '能独立设计信创软件选型和适配方案', '4': '能主导企业级信创软件迁移项目', '5': '能设计全栈信创软件架构体系' } },
  { title: '应用软件', description: '应用软件信创能力，包括应用软件的国产化适配、迁移、改造与验证。', key_technologies: '信创适配, 应用迁移, 兼容性测试', level_definitions: { '1': '了解应用信创适配基本概念', '2': '能进行应用兼容性测试和问题排查', '3': '能独立设计应用信创迁移方案', '4': '能主导大型应用信创迁移项目', '5': '能设计企业级信创应用架构体系' } },
  { title: '信息安全', description: '信息安全信创能力，包括国产安全产品、密码技术、安全方案的适配与应用。', key_technologies: '国密, 国产防火墙, 国产WAF, 等保', level_definitions: { '1': '了解信创安全基本概念', '2': '能进行国产安全产品部署和配置', '3': '能独立设计信创安全方案', '4': '能主导企业级信创安全体系建设', '5': '能设计行业领先的信创安全架构' } },

  // 三、运营运维服务 (3项)
  { title: '运维服务', description: 'IT运维服务能力，包括基础设施运维、应用运维、数据库运维、监控告警等。', key_technologies: 'Zabbix, Prometheus, Ansible, ITSM', level_definitions: { '1': '了解IT运维基本概念', '2': '能进行日常运维巡检和故障处理', '3': '能独立设计运维方案和自动化脚本', '4': '能主导企业级运维体系建设', '5': '能设计AIOps智能运维平台' } },
  { title: '数据授权运营', description: '数据授权运营能力，包括数据要素市场、数据交易、数据产品开发、数据合规等。', key_technologies: '数据要素, 数据交易, 隐私计算, 数据合规', level_definitions: { '1': '了解数据运营基本概念', '2': '能参与数据产品开发和运营', '3': '能独立设计数据运营方案', '4': '能主导数据要素平台建设', '5': '能设计行业级数据要素流通体系' } },
  { title: '持续交付', description: '持续交付能力，包括CI/CD流水线、自动化部署、灰度发布、版本管理等。', key_technologies: 'Jenkins, GitLab CI, ArgoCD, DevOps', level_definitions: { '1': '了解CI/CD基本概念', '2': '能使用现有流水线完成构建部署', '3': '能独立设计和优化CI/CD流水线', '4': '能主导企业级DevOps体系建设', '5': '能设计行业领先的持续交付平台' } },
];

export async function POST(request: NextRequest) {
  // 验证认证
  const authHeader = request.headers.get('authorization');
  const token = authHeader?.replace('Bearer ', '');
  if (!token) {
    return NextResponse.json({ success: false, error: '需要认证' }, { status: 401 });
  }

  try {
    const client = getSupabaseClient();

    // === Step 1: 确保 Storage bucket 存在 ===
    let bucketCreated = false;
    const { data: buckets } = await client.storage.listBuckets();
    const bucketExists = (buckets || []).some(b => b.id === BUCKET_ID || b.name === BUCKET_ID);
    if (!bucketExists) {
      const { error: createBucketError } = await client.storage.createBucket(BUCKET_ID, BUCKET_CONFIG);
      if (createBucketError) {
        // bucket 可能已存在但 listBuckets 因 RLS 看不到，尝试直接使用
        console.warn('[Seed] 创建 bucket 失败（可能已存在）:', createBucketError.message);
      } else {
        bucketCreated = true;
      }
    }

    // === Step 2: 查询问题，构建 title → question_id 映射 ===
    const { data: questions, error: questionsError } = await client
      .from('interview_questions')
      .select('id, title')
      .eq('has_rating', true);

    if (questionsError) throw new Error(`查询问题失败: ${questionsError.message}`);
    if (!questions || questions.length === 0) {
      return NextResponse.json({ success: false, error: '未找到能力评估问题，请确认 interview_questions 表有数据' }, { status: 400 });
    }

    const titleToId = new Map<string, string>();
    for (const q of questions) {
      titleToId.set(q.title, q.id);
    }

    // 按 title 匹配并 upsert
    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    const errors: string[] = [];

    // 先查现有说明，区分插入 vs 更新
    const { data: existingDescs } = await client
      .from('capability_descriptions')
      .select('question_id');
    const existingSet = new Set((existingDescs || []).map((d: { question_id: string }) => d.question_id));

    for (const seed of CAPABILITY_SEEDS) {
      const questionId = titleToId.get(seed.title);
      if (!questionId) {
        skipped++;
        errors.push(`未匹配: "${seed.title}"`);
        continue;
      }

      const isUpdate = existingSet.has(questionId);
      const { error: upsertError } = await client
        .from('capability_descriptions')
        .upsert({
          question_id: questionId,
          description: seed.description,
          key_technologies: seed.key_technologies,
          level_definitions: seed.level_definitions,
          typical_cases: '',
          security_level: 'internal',
          updated_at: new Date().toISOString(),
        }, { onConflict: 'question_id' });

      if (upsertError) {
        errors.push(`${seed.title}: ${upsertError.message}`);
      } else {
        if (isUpdate) updated++;
        else inserted++;
      }
    }

    return NextResponse.json({
      success: true,
      message: `初始化完成: bucket${bucketCreated ? '已创建' : '已存在'}, 能力说明新增 ${inserted} 项/更新 ${updated} 项/跳过 ${skipped} 项`,
      bucketCreated,
      inserted,
      updated,
      skipped,
      total: CAPABILITY_SEEDS.length,
      errors: errors.length > 0 ? errors : undefined,
    });

    // 清除所有缓存，确保首页刷新能看到新数据
    clearCache(CACHE_KEYS.DASHBOARD);
    clearCache(CACHE_KEYS.KNOWLEDGE_STATS);
  } catch (error) {
    console.error('初始化能力说明失败:', error);
    return NextResponse.json({ success: false, error: (error as Error).message }, { status: 500 });
  }
}
