#!/usr/bin/env node
/**
 * 种子数据脚本：初始化访谈问题数据
 * 仅在目标表中无数据时执行插入，避免重复导入
 * 使用 @supabase/supabase-js 直接操作，不依赖项目内 TS 模块
 */

const { createClient } = require('@supabase/supabase-js');

const SEED_QUESTIONS = [
  // ==================== 一、规划设计咨询 ====================
  { category: '规划设计咨询', section: '规划设计咨询', category_order: 1, question_order: 1, title: '战略规划咨询', concept: '战略规划咨询是指为组织制定中长期发展战略提供的专业咨询服务，包括战略分析、战略制定、战略实施等环节。', example: '例如：参与过多个城市的十四五规划项目，负责产业发展、数字化转型等专题研究；具备战略规划方法论，能够独立完成战略规划报告撰写。', has_rating: true, has_priority: false },
  { category: '规划设计咨询', section: '规划设计咨询', category_order: 1, question_order: 2, title: 'AI导入咨询', concept: 'AI导入咨询是指帮助企业或组织引入人工智能技术的咨询服务，包括AI需求分析、AI解决方案设计、AI实施路径规划等。', example: '例如：了解扣子、豆包等AI平台工具，有个人使用经验；参与过AI相关项目的讨论，了解AI在企业中的应用场景。', has_rating: true, has_priority: false },
  { category: '规划设计咨询', section: '规划设计咨询', category_order: 1, question_order: 3, title: '数据治理咨询', concept: '数据治理咨询是指帮助企业建立数据治理体系的专业服务，包括数据治理组织、数据标准、数据质量、数据安全等方面。', example: '例如：参与过多个DCMM评估项目，熟悉DCMM评估标准和流程；负责过数据治理规划项目，包括管理办法编写、规划更新等工作。', has_rating: true, has_priority: false },
  { category: '规划设计咨询', section: '规划设计咨询', category_order: 1, question_order: 4, title: '基础架构咨询', concept: '基础架构咨询是指对IT基础设施进行规划、设计和优化的咨询服务，包括计算、存储、网络、安全等基础设施。', example: '例如：了解云计算、数据中心等基础架构概念；参与过相关项目的基础设施需求分析。', has_rating: true, has_priority: false },
  { category: '规划设计咨询', section: '规划设计咨询', category_order: 1, question_order: 5, title: '项目全过程咨询', concept: '项目全过程咨询是指为项目提供从立项到验收的全流程咨询服务，包括项目建议书、可行性研究、初步设计、施工图设计、监理、验收等环节。', example: '例如：了解项目全过程咨询的概念和流程；有项目管理相关经验。', has_rating: true, has_priority: false },
  { category: '规划设计咨询', section: '规划设计咨询', category_order: 1, question_order: 6, title: '项目监理', concept: '项目监理是指对项目实施过程进行监督和管理的活动，确保项目按照计划、质量、成本、安全等要求完成。', example: '例如：了解项目监理的职责和流程；有项目管理相关经验。', has_rating: true, has_priority: false },
  { category: '规划设计咨询', section: '规划设计咨询', category_order: 1, question_order: 7, title: '评估认证', concept: '评估认证是指对组织或项目的能力、水平、合规性等进行评估和认证的活动，如DCMM评估、CMMI评估、ISO认证等。', example: '例如：参与过多个DCMM评估项目，熟悉DCMM评估标准和流程；能够独立完成评估报告撰写。', has_rating: true, has_priority: false },

  // ==================== 二、技术服务 ====================
  // --- 2.1 基础设施 ---
  { category: '基础设施', section: '技术服务', category_order: 2, question_order: 1, title: '计算与存储设施', concept: '计算与存储设施包括服务器、存储设备、云计算、虚拟化等技术，是IT基础设施的核心组成部分。', example: '例如：了解服务器、存储设备的基本概念；了解云计算的服务模式（IaaS、PaaS、SaaS）。', has_rating: true, has_priority: false },
  { category: '基础设施', section: '技术服务', category_order: 2, question_order: 2, title: '网络与连接设施', concept: '网络与连接设施包括路由器、交换机、防火墙、SD-WAN等网络设备和技术，负责数据传输和网络安全。', example: '例如：了解网络拓扑结构、IP地址等基本概念；了解局域网、广域网的区别。', has_rating: true, has_priority: false },
  { category: '基础设施', section: '技术服务', category_order: 2, question_order: 3, title: '安全与治理', concept: '安全与治理包括网络安全、数据安全、身份认证、访问控制、安全审计等技术和管理措施。', example: '例如：了解数据安全、数据脱敏的概念；了解网络安全的基本措施。', has_rating: true, has_priority: false },

  // --- 2.2 数据管理 ---
  { category: '数据管理', section: '技术服务', category_order: 3, question_order: 1, title: '采集技术', concept: '采集技术是指从各种数据源获取数据的技术和工具，包括数据采集、数据接入、数据同步、实时采集等方式。', example: '例如：了解常见的数据采集工具和方法；参与过数据采集平台的搭建或配置工作。', has_rating: true, has_priority: false },
  { category: '数据管理', section: '技术服务', category_order: 3, question_order: 2, title: '存储技术', concept: '存储技术是指数据存储和管理的技术方案，包括关系型数据库、NoSQL数据库、数据仓库、数据湖、对象存储等。', example: '例如：了解常见数据库类型和适用场景；参与过数据库选型或数据存储方案设计。', has_rating: true, has_priority: false },
  { category: '数据管理', section: '技术服务', category_order: 3, question_order: 3, title: '流通技术', concept: '流通技术是指数据共享、交换和流转的技术，包括数据集成、ETL、数据接口、数据总线、数据交易等。', example: '例如：了解ETL工具和数据集成方法；参与过数据交换平台或数据接口开发工作。', has_rating: true, has_priority: false },
  { category: '数据管理', section: '技术服务', category_order: 3, question_order: 4, title: '数据治理', concept: '数据治理是指对数据全生命周期进行管理，包括数据标准、数据质量、数据资产目录、元数据管理、数据安全等方面。', example: '例如：了解数据治理的基本框架；参与过数据治理相关的项目，熟悉DCMM标准。', has_rating: true, has_priority: false },
  { category: '数据管理', section: '技术服务', category_order: 3, question_order: 5, title: '数据应用', concept: '数据应用是指基于数据进行业务分析、决策支持、智能应用等，包括BI分析、数据可视化、数据挖掘、数据服务化等。', example: '例如：掌握数据分析方法和工具；参与过数据大屏、报表系统或数据应用项目的建设。', has_rating: true, has_priority: false },

  // --- 2.3 人工智能 ---
  { category: '人工智能', section: '技术服务', category_order: 4, question_order: 1, title: 'AI模型算法', concept: 'AI模型算法包括机器学习、深度学习、自然语言处理、计算机视觉等人工智能核心算法和模型。', example: '例如：了解机器学习的基本概念和常用算法；了解深度学习的原理和应用场景。', has_rating: true, has_priority: false },
  { category: '人工智能', section: '技术服务', category_order: 4, question_order: 2, title: 'AI平台工具', concept: 'AI平台工具是指用于AI开发、训练、部署和管理的平台和工具，包括大模型平台、AI开发框架、MLOps等。', example: '例如：了解扣子、豆包等AI平台工具；使用过AI开发框架进行模型训练或部署。', has_rating: true, has_priority: false },
  { category: '人工智能', section: '技术服务', category_order: 4, question_order: 3, title: 'AI数据和知识管理', concept: 'AI数据和知识管理是指为AI应用提供数据准备、知识库构建、知识图谱、数据标注等支撑能力。', example: '例如：参与过知识库建设或数据标注项目；了解知识图谱的构建方法和应用场景。', has_rating: true, has_priority: false },
  { category: '人工智能', section: '技术服务', category_order: 4, question_order: 4, title: 'AI应用场景', concept: 'AI应用场景是指将人工智能技术应用于特定行业或业务场景，解决实际问题，创造商业价值。', example: '例如：了解AI在政务、金融、制造等行业的应用场景；参与过AI行业解决方案的落地工作。', has_rating: true, has_priority: false },

  // --- 2.4 应用系统 ---
  { category: '应用系统', section: '技术服务', category_order: 5, question_order: 1, title: '政府与公共事业应用', concept: '政府与公共事业应用是指面向政府部门和公共事业单位的信息化应用系统，包括智慧城市、数字政府、公共服务平台等。', example: '例如：参与过智慧城市、数字政府类项目的建设和实施；了解政务服务、城市治理等领域的信息化需求。', has_rating: true, has_priority: false },
  { category: '应用系统', section: '技术服务', category_order: 5, question_order: 2, title: '研发管理', concept: '研发管理是指对企业研发活动进行管理的应用系统和方法，包括PLM、研发项目管理、知识产权管理等。', example: '例如：了解PLM系统的功能和架构；参与过研发管理系统的需求分析或实施。', has_rating: true, has_priority: false },
  { category: '应用系统', section: '技术服务', category_order: 5, question_order: 3, title: '客户和销售管理', concept: '客户和销售管理是指用于客户关系管理和销售业务管理的应用系统，包括CRM、营销自动化、客户服务等。', example: '例如：了解CRM系统的基本功能和流程；参与过客户管理系统的建设和实施。', has_rating: true, has_priority: false },
  { category: '应用系统', section: '技术服务', category_order: 5, question_order: 4, title: '生产管理', concept: '生产管理是指用于生产制造过程管理的应用系统，包括MES、ERP生产模块、质量管理、供应链管理等。', example: '例如：了解MES系统的功能和架构；参与过生产管理系统的需求分析或实施。', has_rating: true, has_priority: false },
  { category: '应用系统', section: '技术服务', category_order: 5, question_order: 5, title: '企业经营与财务管理', concept: '企业经营与财务管理是指用于企业运营和财务管理的应用系统，包括ERP、财务系统、预算管理、成本管理等。', example: '例如：了解ERP系统的财务模块；参与过企业财务系统的建设和实施。', has_rating: true, has_priority: false },
  { category: '应用系统', section: '技术服务', category_order: 5, question_order: 6, title: '协同办公', concept: '协同办公是指支持企业内部协作和办公的系统和工具，包括OA系统、即时通讯、文档协作、项目管理等。', example: '例如：了解主流OA系统和协作工具；参与过协同办公平台的建设或推广。', has_rating: true, has_priority: false },
  { category: '应用系统', section: '技术服务', category_order: 5, question_order: 7, title: '办公软件和专用系统', concept: '办公软件和专用系统是指企业日常办公使用的软件和特定领域的专用系统，包括办公套件、设计软件、行业专用工具等。', example: '例如：熟练使用主流办公软件；了解特定行业的专用系统和工具。', has_rating: true, has_priority: false },
  { category: '应用系统', section: '技术服务', category_order: 5, question_order: 8, title: '共性平台', concept: '共性平台是指为企业多个业务系统提供共性支撑的技术平台，包括数据中台、技术中台、业务中台、开发平台等。', example: '例如：了解数据中台、技术中台的概念和架构；参与过共性平台项目的规划和实施。', has_rating: true, has_priority: false },
  { category: '应用系统', section: '技术服务', category_order: 5, question_order: 9, title: '其它', concept: '其它应用系统是指不属于上述分类的企业信息化应用系统。', example: '例如：有其他未归类的应用系统相关经验。', has_rating: true, has_priority: false },

  // --- 2.5 行业方案 ---
  { category: '行业方案', section: '技术服务', category_order: 6, question_order: 1, title: '政府和公共事业', concept: '政府和公共事业行业方案是指面向政府部门和公共事业机构的行业解决方案，包括数字政府、智慧城市、公共安全等。', example: '例如：参与过政府信息化项目，熟悉政务业务流程；了解智慧城市建设规划和实施路径。', has_rating: true, has_priority: false },
  { category: '行业方案', section: '技术服务', category_order: 6, question_order: 2, title: '制造企业', concept: '制造企业行业方案是指面向制造业企业的行业解决方案，包括智能制造、工业互联网、数字化工厂等。', example: '例如：参与过制造业数字化转型项目；了解MES、SCADA等工业系统的功能和架构。', has_rating: true, has_priority: false },
  { category: '行业方案', section: '技术服务', category_order: 6, question_order: 3, title: '能源行业', concept: '能源行业方案是指面向电力、石油、天然气等能源行业的解决方案，包括智慧能源、能源管理、智能电网等。', example: '例如：参与过能源行业信息化项目；了解能源行业的管理特点和数字化转型需求。', has_rating: true, has_priority: false },
  { category: '行业方案', section: '技术服务', category_order: 6, question_order: 4, title: '金融行业', concept: '金融行业方案是指面向银行、保险、证券等金融机构的解决方案，包括金融科技、风控系统、合规管理等。', example: '例如：了解金融行业的监管要求和业务特点；参与过金融信息化项目的建设。', has_rating: true, has_priority: false },
  { category: '行业方案', section: '技术服务', category_order: 6, question_order: 5, title: '其他行业', concept: '其他行业方案是指面向上述行业以外的行业解决方案，如教育、医疗、交通、物流等。', example: '例如：有其他行业的信息化项目经验；了解特定行业的业务特点和数字化需求。', has_rating: true, has_priority: false },

  // --- 2.6 定制开发 ---
  { category: '定制开发', section: '技术服务', category_order: 7, question_order: 1, title: '系统集成', concept: '系统集成是指将不同子系统、软件和硬件整合为一个统一系统的过程，包括接口开发、数据对接、平台整合等。', example: '例如：参与过系统对接和集成项目；了解常见的集成方式和技术（API、消息队列、中间件等）。', has_rating: true, has_priority: false },
  { category: '定制开发', section: '技术服务', category_order: 7, question_order: 2, title: '软件开发', concept: '软件开发是指根据客户需求进行定制化软件设计、编码和测试的过程，包括需求分析、系统设计、编码实现、测试部署等。', example: '例如：掌握至少一种编程语言和开发框架；参与过完整的软件开发项目。', has_rating: true, has_priority: false },
  { category: '定制开发', section: '技术服务', category_order: 7, question_order: 3, title: '软件评测', concept: '软件评测是指对软件产品进行质量评估和测试的活动，包括功能测试、性能测试、安全测试、自动化测试等。', example: '例如：了解软件测试的基本方法和流程；参与过软件评测项目，熟悉测试工具和方法论。', has_rating: true, has_priority: false },

  // --- 2.7 信创方案 ---
  { category: '信创方案', section: '技术服务', category_order: 8, question_order: 1, title: '基础硬件', concept: '信创基础硬件是指国产化替代的基础硬件设备，包括国产CPU、服务器、存储、终端等。', example: '例如：了解主流国产CPU和服务器产品；参与过信创硬件选型和适配工作。', has_rating: true, has_priority: false },
  { category: '信创方案', section: '技术服务', category_order: 8, question_order: 2, title: '基础软件', concept: '信创基础软件是指国产化替代的基础软件产品，包括操作系统、数据库、中间件等。', example: '例如：了解国产操作系统、数据库产品；参与过信创基础软件的适配和迁移工作。', has_rating: true, has_priority: false },
  { category: '信创方案', section: '技术服务', category_order: 8, question_order: 3, title: '应用软件', concept: '信创应用软件是指国产化替代的应用软件产品，包括办公软件、业务系统等上层应用。', example: '例如：了解国产办公软件和业务应用；参与过应用软件的信创适配和改造工作。', has_rating: true, has_priority: false },
  { category: '信创方案', section: '技术服务', category_order: 8, question_order: 4, title: '信息安全', concept: '信创信息安全是指在信创环境下的安全保障措施，包括国产安全产品、等保合规、安全审计等。', example: '例如：了解信创安全产品的功能和特点；参与过信创环境的安全方案设计和实施。', has_rating: true, has_priority: false },

  // ==================== 三、运营运维服务 ====================
  { category: '运营运维服务', section: '运营运维服务', category_order: 9, question_order: 1, title: '运维服务', concept: '运维服务是指对已上线的系统和基础设施进行监控、维护、故障处理和持续优化的服务，包括运维管理、运维工具、运维流程等。', example: '例如：了解系统运维的基本方法和工具；参与过系统运维相关工作，熟悉ITIL等运维管理体系。', has_rating: true, has_priority: false },
  { category: '运营运维服务', section: '运营运维服务', category_order: 9, question_order: 2, title: '数据授权运营', concept: '数据授权运营是指在合规框架下对数据进行授权管理和商业化运营的活动，包括数据开放、数据交易、数据产品运营等。', example: '例如：了解数据开放共享的政策和机制；参与过数据运营平台的建设或数据产品的设计。', has_rating: true, has_priority: false },
  { category: '运营运维服务', section: '运营运维服务', category_order: 9, question_order: 3, title: '持续交付', concept: '持续交付是指通过自动化工具和流程，实现软件代码的频繁构建、测试和部署的实践，包括CI/CD、DevOps等。', example: '例如：了解持续交付、DevOps的概念；对敏捷开发有一定认识；参与过CI/CD流水线的搭建。', has_rating: true, has_priority: false },
];

async function seed() {
  const url = process.env.COZE_SUPABASE_URL;
  const key = process.env.COZE_SUPABASE_SERVICE_ROLE_KEY || process.env.COZE_SUPABASE_ANON_KEY;

  if (!url || !key) {
    console.error('缺少 Supabase 环境变量 (COZE_SUPABASE_URL, COZE_SUPABASE_ANON_KEY)');
    process.exit(1);
  }

  const client = createClient(url, key, {
    db: { timeout: 60000 },
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 清空旧数据并重新导入
  const { error: deleteError } = await client
    .from('interview_questions')
    .delete()
    .neq('id', '');

  if (deleteError) {
    console.error('清空旧数据失败:', deleteError.message);
    process.exit(1);
  }
  console.log('已清空旧问题数据。');

  // 插入新数据
  const { data, error } = await client
    .from('interview_questions')
    .insert(SEED_QUESTIONS)
    .select();

  if (error) {
    console.error('导入种子数据失败:', error.message);
    process.exit(1);
  }

  console.log(`成功导入 ${data.length} 条种子问题数据。`);
}

seed();
