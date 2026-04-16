#!/usr/bin/env node
/**
 * 种子数据脚本：初始化访谈问题数据
 * 仅在目标表中无数据时执行插入，避免重复导入
 * 使用 @supabase/supabase-js 直接操作，不依赖项目内 TS 模块
 */

const { createClient } = require('@supabase/supabase-js');

const SEED_QUESTIONS = [
  { category: '工作背景与职责', section: '工作背景与职责', category_order: 1, question_order: 1, title: '当前主要职责', concept: '主要职责是指您在工作岗位上承担的核心任务和责任范围，包括日常工作内容、负责的项目、管理的资源等。', example: '例如：负责数据治理项目的咨询工作，包括项目规划、方案设计、客户沟通等；参与智慧城市规划项目，负责行业调研和报告撰写。', has_rating: false, has_priority: false },
  { category: '工作背景与职责', section: '工作背景与职责', category_order: 1, question_order: 2, title: '参与过的重点项目（近2年）', concept: '重点项目是指对您能力提升或职业发展有重要影响的项目，可以包括项目规模、复杂度、创新性等方面。', example: '例如：铁科院DCMM项目（2024-2025），担任咨询顾问，负责数据治理规划和DCMM评估相关工作；天津津南十四五智慧城市规划项目（2021-2022），担任咨询顾问，负责智慧城市建设规划。', has_rating: false, has_priority: false },
  { category: '规划设计咨询能力', section: '规划设计咨询能力', category_order: 2, question_order: 1, title: '战略规划咨询', concept: '战略规划咨询是指为组织制定中长期发展战略提供的专业咨询服务，包括战略分析、战略制定、战略实施等环节。', example: '例如：参与过多个城市的十四五规划项目，负责产业发展、数字化转型等专题研究；具备战略规划方法论，能够独立完成战略规划报告撰写。', has_rating: true, has_priority: false },
  { category: '规划设计咨询能力', section: '规划设计咨询能力', category_order: 2, question_order: 2, title: 'AI导入咨询', concept: 'AI导入咨询是指帮助企业或组织引入人工智能技术的咨询服务，包括AI需求分析、AI解决方案设计、AI实施路径规划等。', example: '例如：了解扣子、豆包等AI平台工具，有个人使用经验；参与过AI相关项目的讨论，了解AI在企业中的应用场景。', has_rating: true, has_priority: false },
  { category: '规划设计咨询能力', section: '规划设计咨询能力', category_order: 2, question_order: 3, title: '数据治理咨询', concept: '数据治理咨询是指帮助企业建立数据治理体系的专业服务，包括数据治理组织、数据标准、数据质量、数据安全等方面。', example: '例如：参与过多个DCMM评估项目，熟悉DCMM评估标准和流程；负责过数据治理规划项目，包括管理办法编写、规划更新等工作。', has_rating: true, has_priority: false },
  { category: '规划设计咨询能力', section: '规划设计咨询能力', category_order: 2, question_order: 4, title: '基础架构咨询', concept: '基础架构咨询是指对IT基础设施进行规划、设计和优化的咨询服务，包括计算、存储、网络、安全等基础设施。', example: '例如：了解云计算、数据中心等基础架构概念；参与过相关项目的基础设施需求分析。', has_rating: true, has_priority: false },
  { category: '规划设计咨询能力', section: '规划设计咨询能力', category_order: 2, question_order: 5, title: '项目全过程咨询', concept: '项目全过程咨询是指为项目提供从立项到验收的全流程咨询服务，包括项目建议书、可行性研究、初步设计、施工图设计、监理、验收等环节。', example: '例如：了解项目全过程咨询的概念和流程；有项目管理相关经验。', has_rating: true, has_priority: false },
  { category: '规划设计咨询能力', section: '规划设计咨询能力', category_order: 2, question_order: 6, title: '项目监理', concept: '项目监理是指对项目实施过程进行监督和管理的活动，确保项目按照计划、质量、成本、安全等要求完成。', example: '例如：了解项目监理的职责和流程；有项目管理相关经验。', has_rating: true, has_priority: false },
  { category: '规划设计咨询能力', section: '规划设计咨询能力', category_order: 2, question_order: 7, title: '评估认证', concept: '评估认证是指对组织或项目的能力、水平、合规性等进行评估和认证的活动，如DCMM评估、CMMI评估、ISO认证等。', example: '例如：参与过多个DCMM评估项目，熟悉DCMM评估标准和流程；能够独立完成评估报告撰写。', has_rating: true, has_priority: false },
  { category: '技术能力-基础设施类', section: '技术能力-基础设施类', category_order: 3, question_order: 1, title: '计算与存储设施', concept: '计算与存储设施包括服务器、存储设备、云计算、虚拟化等技术，是IT基础设施的核心组成部分。', example: '例如：了解服务器、存储设备的基本概念；了解云计算的服务模式（IaaS、PaaS、SaaS）。', has_rating: true, has_priority: true, priority: '高' },
  { category: '技术能力-基础设施类', section: '技术能力-基础设施类', category_order: 3, question_order: 2, title: '网络与连接设施', concept: '网络与连接设施包括路由器、交换机、防火墙、SD-WAN等网络设备和技术，负责数据传输和网络安全。', example: '例如：了解网络拓扑结构、IP地址等基本概念；了解局域网、广域网的区别。', has_rating: true, has_priority: true, priority: '中' },
  { category: '技术能力-基础设施类', section: '技术能力-基础设施类', category_order: 3, question_order: 3, title: '安全与治理', concept: '安全与治理包括网络安全、数据安全、身份认证、访问控制、安全审计等技术和管理措施。', example: '例如：了解数据安全、数据脱敏的概念；了解网络安全的基本措施。', has_rating: true, has_priority: true, priority: '低' },
  { category: '技术能力-数据管理类', section: '技术能力-数据管理类', category_order: 4, question_order: 1, title: '数据治理', concept: '数据治理是指对数据全生命周期进行管理，包括数据采集、存储、处理、共享、使用、销毁等环节的管理和控制。', example: '例如：了解数据治理的基本框架；参与过数据治理相关的项目。', has_rating: true, has_priority: true, priority: '高' },
  { category: '技术能力-数据管理类', section: '技术能力-数据管理类', category_order: 4, question_order: 2, title: '数据资产化', concept: '数据资产化是指将数据转化为可量化、可交易、可增值的资产，包括数据资产评估、数据资产运营、数据资产变现等。', example: '例如：了解数据资产的概念和价值评估方法；参与过数据资产目录建设工作。', has_rating: true, has_priority: true, priority: '中' },
  { category: '技术能力-数据管理类', section: '技术能力-数据管理类', category_order: 4, question_order: 3, title: '数据架构', concept: '数据架构是指对数据模型、数据存储、数据处理、数据流通等进行整体规划和设计。', example: '例如：了解数据仓库、数据湖等数据存储架构；了解ETL、数据集成等数据处理方法。', has_rating: true, has_priority: false },
  { category: '技术能力-数据管理类', section: '技术能力-数据管理类', category_order: 4, question_order: 4, title: '数据开发', concept: '数据开发是指使用编程语言和工具进行数据处理、分析和可视化的活动，包括SQL、Python、数据可视化工具等。', example: '例如：熟练使用SQL进行数据查询和分析；了解Python数据处理库（Pandas、NumPy等）。', has_rating: true, has_priority: false },
  { category: '技术能力-数据管理类', section: '技术能力-数据管理类', category_order: 4, question_order: 5, title: '数据质量管理', concept: '数据质量管理是指对数据质量进行评估、监控和改进的活动，包括数据质量规则、数据质量指标、数据质量报告等。', example: '例如：了解数据质量评估的方法和指标；参与过数据质量改进项目。', has_rating: true, has_priority: false },
  { category: '技术能力-数据管理类', section: '技术能力-数据管理类', category_order: 4, question_order: 6, title: '数据分析', concept: '数据分析是指使用统计方法和工具对数据进行分析，发现规律、提取价值、支持决策。', example: '例如：掌握描述性统计方法；了解数据分析报告的撰写方法。', has_rating: true, has_priority: false },
  { category: '技术能力-数据管理类', section: '技术能力-数据管理类', category_order: 4, question_order: 7, title: '数据安全', concept: '数据安全是指保护数据的机密性、完整性和可用性，防止数据泄露、篡改、丢失等安全事件。', example: '例如：了解数据加密、访问控制等数据安全技术；了解数据脱敏、隐私保护等方法。', has_rating: true, has_priority: false },
  { category: '技术能力-应用系统类', section: '技术能力-应用系统类', category_order: 5, question_order: 1, title: '应用系统开发', concept: '应用系统开发是指设计、开发和维护软件应用系统的活动，包括需求分析、系统设计、编码、测试、上线等环节。', example: '例如：了解软件开发的基本流程；参与过应用系统的开发和维护工作。', has_rating: true, has_priority: true, priority: '高' },
  { category: '技术能力-应用系统类', section: '技术能力-应用系统类', category_order: 5, question_order: 2, title: '业务系统建设', concept: '业务系统建设是指为企业或组织构建支撑其业务运营的信息系统，包括ERP、CRM、OA等业务系统。', example: '例如：了解业务系统的基本功能和架构；参与过业务系统的需求分析和实施工作。', has_rating: true, has_priority: true, priority: '高' },
  { category: '技术能力-应用系统类', section: '技术能力-应用系统类', category_order: 5, question_order: 3, title: '数据中台', concept: '数据中台是指构建统一的数据服务平台，实现数据的统一采集、存储、加工、服务和共享。', example: '例如：了解数据中台的概念和架构；参与过数据中台项目的规划和实施。', has_rating: true, has_priority: true, priority: '中' },
  { category: '技术能力-应用系统类', section: '技术能力-应用系统类', category_order: 5, question_order: 4, title: '微服务架构', concept: '微服务架构是一种软件架构风格，将应用程序拆分为一组小型、自治的服务，每个服务独立开发、部署和扩展。', example: '例如：了解微服务的基本概念和特点；了解容器化、服务治理等相关技术。', has_rating: true, has_priority: false },
  { category: '技术能力-应用系统类', section: '技术能力-应用系统类', category_order: 5, question_order: 5, title: 'GIS应用', concept: 'GIS（地理信息系统）应用是指利用地理信息技术处理、分析和展示空间数据，支持规划、管理和决策。', example: '例如：了解GIS的基本概念和应用场景；参与过智慧城市相关的GIS应用项目。', has_rating: true, has_priority: false },
  { category: '技术能力-应用系统类', section: '技术能力-应用系统类', category_order: 5, question_order: 6, title: 'CIM应用', concept: 'CIM（城市信息模型）是指对城市全要素进行数字化表达，构建城市数字孪生，支持城市规划、建设和管理。', example: '例如：了解CIM的基本概念和价值；参与过CIM平台项目的规划和实施。', has_rating: true, has_priority: false },
  { category: '技术能力-应用系统类', section: '技术能力-应用系统类', category_order: 5, question_order: 7, title: '移动应用', concept: '移动应用是指面向移动设备（如智能手机、平板电脑）的软件应用程序开发。', example: '例如：了解移动应用开发的基本流程；了解移动应用的技术架构。', has_rating: true, has_priority: false },
  { category: '技术能力-人工智能类', section: '技术能力-人工智能类', category_order: 6, question_order: 1, title: 'AI技术基础', concept: 'AI技术基础包括机器学习、深度学习、自然语言处理、计算机视觉等人工智能核心技术。', example: '例如：了解机器学习的基本概念和常用算法；了解深度学习的原理和应用场景。', has_rating: true, has_priority: true, priority: '高' },
  { category: '技术能力-人工智能类', section: '技术能力-人工智能类', category_order: 6, question_order: 2, title: 'AI行业应用', concept: 'AI行业应用是指将人工智能技术应用于特定行业，解决行业痛点，创造商业价值。', example: '例如：了解AI在各行业的应用场景；参与过AI行业解决方案的咨询工作。', has_rating: true, has_priority: true, priority: '中' },
  { category: '技术能力-人工智能类', section: '技术能力-人工智能类', category_order: 6, question_order: 3, title: 'AI项目管理', concept: 'AI项目管理是指对AI项目进行规划、组织、协调和控制，确保项目按时、按质、按量完成。', example: '例如：了解AI项目的特点和难点；有AI项目管理相关经验。', has_rating: true, has_priority: false },
  { category: '技术能力-应用交付类', section: '技术能力-应用交付类', category_order: 7, question_order: 1, title: '需求分析', concept: '需求分析是指对用户需求进行调研、分析、归纳和定义，形成明确的需求规格说明书。', example: '例如：掌握需求调研的方法和技巧；能够独立完成需求分析报告的撰写。', has_rating: true, has_priority: true, priority: '高' },
  { category: '技术能力-应用交付类', section: '技术能力-应用交付类', category_order: 7, question_order: 2, title: '方案设计', concept: '方案设计是指根据需求规格说明书，进行系统或解决方案的总体设计和详细设计。', example: '例如：掌握方案设计的方法和工具；能够独立完成技术方案或解决方案的撰写。', has_rating: true, has_priority: true, priority: '高' },
  { category: '技术能力-应用交付类', section: '技术能力-应用交付类', category_order: 7, question_order: 3, title: '系统测试', concept: '系统测试是指对软件系统进行功能、性能、安全等方面的测试，验证系统是否满足需求。', example: '例如：了解软件测试的基本方法；参与过系统测试相关工作。', has_rating: true, has_priority: false },
  { category: '技术能力-应用交付类', section: '技术能力-应用交付类', category_order: 7, question_order: 4, title: '实施交付', concept: '实施交付是指将系统或解决方案部署到用户环境，并进行调试、培训和移交。', example: '例如：了解项目实施的基本流程和方法；有项目实施相关经验。', has_rating: true, has_priority: true, priority: '中' },
  { category: '技术能力-应用交付类', section: '技术能力-应用交付类', category_order: 7, question_order: 5, title: '运维支持', concept: '运维支持是指对已上线的系统进行监控、维护、故障处理和持续优化。', example: '例如：了解系统运维的基本方法；参与过系统运维相关工作。', has_rating: true, has_priority: false },
  { category: '技术能力-应用交付类', section: '技术能力-应用交付类', category_order: 7, question_order: 6, title: '持续交付', concept: '持续交付是指通过自动化工具和流程，实现软件代码的频繁构建、测试和部署的实践，包括CI/CD、DevOps等。', example: '例如：了解持续交付、DevOps的概念；对敏捷开发有一定认识。', has_rating: true, has_priority: false },
  { category: '发展意愿与培训需求', section: '发展意愿与培训需求', category_order: 8, question_order: 1, title: '希望强化的能力', concept: '希望强化的能力是指您目前已经具备一定基础，但希望进一步提升和深化的能力领域。', example: '例如：希望深入了解完整的数据资产目录实施方法论；希望系统学习数据盘点清洗的方法和工具。', has_rating: false, has_priority: false },
  { category: '发展意愿与培训需求', section: '发展意愿与培训需求', category_order: 8, question_order: 2, title: '希望拓展的新能力', concept: '希望拓展的新能力是指您目前接触较少或没有接触，但希望学习和掌握的新的能力领域。', example: '例如：希望了解AI项目实施方法；希望了解大模型在企业级的应用场景。', has_rating: false, has_priority: false },
  { category: '发展意愿与培训需求', section: '发展意愿与培训需求', category_order: 8, question_order: 3, title: '培训意愿', concept: '培训意愿是指您参加培训的积极性和主动性，可以分为强烈、一般、无三个等级。', example: '例如：强烈希望参加培训；一般，有合适的培训可以参加；暂时没有培训需求。', has_rating: false, has_priority: false },
  { category: '其他建议', section: '其他建议', category_order: 9, question_order: 1, title: '其他建议', concept: '其他建议包括对公司发展、团队建设、知识管理、工具使用等各个方面的建议和想法。', example: '例如：建议公司加强知识分享和材料共享文化；建议整理数据治理标准化交付物。', has_rating: false, has_priority: false },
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

  // 检查是否已有数据
  const { count, error: countError } = await client
    .from('interview_questions')
    .select('*', { count: 'exact', head: true });

  if (countError) {
    console.error('检查问题表失败:', countError.message);
    process.exit(1);
  }

  if (count && count > 0) {
    console.log(`问题表已有 ${count} 条数据，跳过种子数据导入。`);
    return;
  }

  // 插入种子数据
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
