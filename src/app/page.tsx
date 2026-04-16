'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { interviewApi, questionApi, audioApi } from '@/lib/api';
import type { InterviewRecord, InterviewQuestion } from '@/lib/types';

// 评分标准
const ratingDescriptions: Record<number, string> = {
  1: "对对应技术能力项仅有基础认知，无法独立开展工作，需要全程指导。",
  2: "了解对应技术能力项的基础操作，能在指导下完成简单任务，缺乏独立项目经验。",
  3: "熟练掌握对应技术能力项，能独立完成常规任务，具备1-2个相关项目经验，遇到复杂问题需上级或专家协助。",
  4: "精通对应技术能力项，能独立负责核心模块交付，具备多个成功项目经验，可指导初级员工解决问题。",
  5: "能独立主导复杂项目，具备丰富的行业沉淀，可输出方法论并赋能团队，过往交付成果被客户高度认可。"
};

// 完整49题数据（第一版）
const defaultQuestions = [
  { id: 1, section: "工作背景与职责", title: "当前主要职责", question: "请描述您当前的主要职责。", concept: "主要职责是指您在工作岗位上承担的核心任务和责任范围，包括日常工作内容、负责的项目、管理的资源等。", example: "例如：负责数据治理项目的咨询工作，包括项目规划、方案设计、客户沟通等；参与智慧城市规划项目，负责行业调研和报告撰写。", hasRating: false },
  { id: 2, section: "工作背景与职责", title: "参与过的重点项目（近2年）", question: "请介绍您近2年参与过的重点项目，包括项目名称、您的角色、参与时间和主要贡献。", concept: "重点项目是指对您能力提升或职业发展有重要影响的项目，可以包括项目规模、复杂度、创新性等方面。", example: "例如：铁科院DCMM项目（2024-2025），担任咨询顾问，负责数据治理规划和DCMM评估相关工作；天津津南十四五智慧城市规划项目（2021-2022），担任咨询顾问，负责智慧城市建设规划。", hasRating: false },
  { id: 3, section: "规划设计咨询能力", title: "战略规划咨询", question: "请介绍您在战略规划咨询方面的经验和能力。", concept: "战略规划咨询是指为组织制定中长期发展战略提供的专业咨询服务，包括战略分析、战略制定、战略实施等环节。", example: "例如：参与过多个城市的十四五规划项目，负责产业发展、数字化转型等专题研究；具备战略规划方法论，能够独立完成战略规划报告撰写。", hasRating: true },
  { id: 4, section: "规划设计咨询能力", title: "AI导入咨询", question: "请介绍您在AI导入咨询方面的经验和能力。", concept: "AI导入咨询是指帮助企业或组织引入人工智能技术的咨询服务，包括AI需求分析、AI解决方案设计、AI实施路径规划等。", example: "例如：了解扣子、豆包等AI平台工具，有个人使用经验；参与过AI相关项目的讨论，了解AI在企业中的应用场景。", hasRating: true },
  { id: 5, section: "规划设计咨询能力", title: "数据治理咨询", question: "请介绍您在数据治理咨询方面的经验和能力。", concept: "数据治理咨询是指帮助企业建立数据治理体系的专业服务，包括数据治理组织、数据标准、数据质量、数据安全等方面。", example: "例如：参与过多个DCMM评估项目，熟悉DCMM评估标准和流程；负责过数据治理规划项目，包括管理办法编写、规划更新等工作。", hasRating: true },
  { id: 6, section: "规划设计咨询能力", title: "基础架构咨询", question: "请介绍您在基础架构咨询方面的经验和能力。", concept: "基础架构咨询是指对IT基础设施进行规划、设计和优化的咨询服务，包括计算、存储、网络、安全等基础设施。", example: "例如：了解云计算、数据中心等基础架构概念；参与过相关项目的基础设施需求分析。", hasRating: true },
  { id: 7, section: "规划设计咨询能力", title: "项目全过程咨询", question: "请介绍您在项目全过程咨询方面的经验和能力。", concept: "项目全过程咨询是指为项目提供从立项到验收的全流程咨询服务，包括项目建议书、可行性研究、初步设计、施工图设计、监理、验收等环节。", example: "例如：了解项目全过程咨询的概念和流程；有项目管理相关经验。", hasRating: true },
  { id: 8, section: "规划设计咨询能力", title: "项目监理", question: "请介绍您在项目监理方面的经验和能力。", concept: "项目监理是指对项目实施过程进行监督和管理的活动，确保项目按照计划、质量、成本、安全等要求完成。", example: "例如：了解项目监理的职责和流程；有项目管理相关经验。", hasRating: true },
  { id: 9, section: "规划设计咨询能力", title: "评估认证", question: "请介绍您在评估认证方面的经验和能力。", concept: "评估认证是指对组织或项目的能力、水平、合规性等进行评估和认证的活动，如DCMM评估、CMMI评估、ISO认证等。", example: "例如：参与过多个DCMM评估项目，熟悉DCMM评估标准和流程；能够独立完成评估报告撰写。", hasRating: true },
  { id: 10, section: "技术能力-基础设施类", title: "计算与存储设施", question: "请介绍您在计算与存储设施方面的经验和能力。", concept: "计算与存储设施包括服务器、存储设备、云计算、虚拟化等技术，是IT基础设施的核心组成部分。", example: "例如：了解服务器、存储设备的基本概念；了解云计算的服务模式（IaaS、PaaS、SaaS）。", hasRating: true, hasPriority: true, priority: "高" },
  { id: 11, section: "技术能力-基础设施类", title: "网络与连接设施", question: "请介绍您在网络与连接设施方面的经验和能力。", concept: "网络与连接设施包括路由器、交换机、防火墙、SD-WAN等网络设备和技术，负责数据传输和网络安全。", example: "例如：了解网络拓扑结构、IP地址等基本概念；了解局域网、广域网的区别。", hasRating: true, hasPriority: true, priority: "中" },
  { id: 12, section: "技术能力-基础设施类", title: "安全与治理", question: "请介绍您在安全与治理方面的经验和能力。", concept: "安全与治理包括网络安全、数据安全、身份认证、访问控制、安全审计等技术和管理措施。", example: "例如：了解数据安全、数据脱敏的概念；了解网络安全的基本措施。", hasRating: true, hasPriority: true, priority: "低" },
  { id: 13, section: "技术能力-数据管理类", title: "数据治理", question: "请介绍您在数据治理方面的经验和能力。", concept: "数据治理是指对数据全生命周期进行管理，包括数据采集、存储、处理、共享、使用、销毁等环节的管理和控制。", example: "例如：了解数据治理的基本框架；参与过数据治理相关的项目。", hasRating: true, hasPriority: true, priority: "高" },
  { id: 14, section: "技术能力-数据管理类", title: "数据资产化", question: "请介绍您在数据资产化方面的经验和能力。", concept: "数据资产化是指将数据转化为可量化、可交易、可增值的资产，包括数据资产评估、数据资产运营、数据资产变现等。", example: "例如：了解数据资产的概念和价值评估方法；参与过数据资产目录建设工作。", hasRating: true, hasPriority: true, priority: "中" },
  { id: 15, section: "技术能力-数据管理类", title: "数据架构", question: "请介绍您在数据架构方面的经验和能力。", concept: "数据架构是指对数据模型、数据存储、数据处理、数据流通等进行整体规划和设计。", example: "例如：了解数据仓库、数据湖等数据存储架构；了解ETL、数据集成等数据处理方法。", hasRating: true, hasPriority: false },
  { id: 16, section: "技术能力-数据管理类", title: "数据开发", question: "请介绍您在数据开发方面的经验和能力。", concept: "数据开发是指使用编程语言和工具进行数据处理、分析和可视化的活动，包括SQL、Python、数据可视化工具等。", example: "例如：熟练使用SQL进行数据查询和分析；了解Python数据处理库（Pandas、NumPy等）。", hasRating: true, hasPriority: false },
  { id: 17, section: "技术能力-数据管理类", title: "数据质量管理", question: "请介绍您在数据质量管理方面的经验和能力。", concept: "数据质量管理是指对数据质量进行评估、监控和改进的活动，包括数据质量规则、数据质量指标、数据质量报告等。", example: "例如：了解数据质量评估的方法和指标；参与过数据质量改进项目。", hasRating: true, hasPriority: false },
  { id: 18, section: "技术能力-数据管理类", title: "数据分析", question: "请介绍您在数据分析方面的经验和能力。", concept: "数据分析是指使用统计方法和工具对数据进行分析，发现规律、提取价值、支持决策。", example: "例如：掌握描述性统计方法；了解数据分析报告的撰写方法。", hasRating: true, hasPriority: false },
  { id: 19, section: "技术能力-数据管理类", title: "数据安全", question: "请介绍您在数据安全方面的经验和能力。", concept: "数据安全是指保护数据的机密性、完整性和可用性，防止数据泄露、篡改、丢失等安全事件。", example: "例如：了解数据加密、访问控制等数据安全技术；了解数据脱敏、隐私保护等方法。", hasRating: true, hasPriority: false },
  { id: 20, section: "技术能力-应用系统类", title: "应用系统开发", question: "请介绍您在应用系统开发方面的经验和能力。", concept: "应用系统开发是指设计、开发和维护软件应用系统的活动，包括需求分析、系统设计、编码、测试、上线等环节。", example: "例如：了解软件开发的基本流程；参与过应用系统的开发和维护工作。", hasRating: true, hasPriority: true, priority: "高" },
  { id: 21, section: "技术能力-应用系统类", title: "业务系统建设", question: "请介绍您在业务系统建设方面的经验和能力。", concept: "业务系统建设是指为企业或组织构建支撑其业务运营的信息系统，包括ERP、CRM、OA等业务系统。", example: "例如：了解业务系统的基本功能和架构；参与过业务系统的需求分析和实施工作。", hasRating: true, hasPriority: true, priority: "高" },
  { id: 22, section: "技术能力-应用系统类", title: "数据中台", question: "请介绍您在数据中台方面的经验和能力。", concept: "数据中台是指构建统一的数据服务平台，实现数据的统一采集、存储、加工、服务和共享。", example: "例如：了解数据中台的概念和架构；参与过数据中台项目的规划和实施。", hasRating: true, hasPriority: true, priority: "中" },
  { id: 23, section: "技术能力-应用系统类", title: "微服务架构", question: "请介绍您在微服务架构方面的经验和能力。", concept: "微服务架构是一种软件架构风格，将应用程序拆分为一组小型、自治的服务，每个服务独立开发、部署和扩展。", example: "例如：了解微服务的基本概念和特点；了解容器化、服务治理等相关技术。", hasRating: true, hasPriority: false },
  { id: 24, section: "技术能力-应用系统类", title: "GIS应用", question: "请介绍您在GIS应用方面的经验和能力。", concept: "GIS（地理信息系统）应用是指利用地理信息技术处理、分析和展示空间数据，支持规划、管理和决策。", example: "例如：了解GIS的基本概念和应用场景；参与过智慧城市相关的GIS应用项目。", hasRating: true, hasPriority: false },
  { id: 25, section: "技术能力-应用系统类", title: "CIM应用", question: "请介绍您在CIM应用方面的经验和能力。", concept: "CIM（城市信息模型）是指对城市全要素进行数字化表达，构建城市数字孪生，支持城市规划、建设和管理。", example: "例如：了解CIM的基本概念和价值；参与过CIM平台项目的规划和实施。", hasRating: true, hasPriority: false },
  { id: 26, section: "技术能力-应用系统类", title: "移动应用", question: "请介绍您在移动应用方面的经验和能力。", concept: "移动应用是指面向移动设备（如智能手机、平板电脑）的软件应用程序开发。", example: "例如：了解移动应用开发的基本流程；了解移动应用的技术架构。", hasRating: true, hasPriority: false },
  { id: 27, section: "技术能力-人工智能类", title: "AI技术基础", question: "请介绍您在AI技术基础方面的经验和能力。", concept: "AI技术基础包括机器学习、深度学习、自然语言处理、计算机视觉等人工智能核心技术。", example: "例如：了解机器学习的基本概念和常用算法；了解深度学习的原理和应用场景。", hasRating: true, hasPriority: true, priority: "高" },
  { id: 28, section: "技术能力-人工智能类", title: "AI行业应用", question: "请介绍您在AI行业应用方面的经验和能力。", concept: "AI行业应用是指将人工智能技术应用于特定行业，解决行业痛点，创造商业价值。", example: "例如：了解AI在各行业的应用场景；参与过AI行业解决方案的咨询工作。", hasRating: true, hasPriority: true, priority: "中" },
  { id: 29, section: "技术能力-人工智能类", title: "AI项目管理", question: "请介绍您在AI项目管理方面的经验和能力。", concept: "AI项目管理是指对AI项目进行规划、组织、协调和控制，确保项目按时、按质、按量完成。", example: "例如：了解AI项目的特点和难点；有AI项目管理相关经验。", hasRating: true, hasPriority: false },
  { id: 30, section: "技术能力-应用交付类", title: "需求分析", question: "请介绍您在需求分析方面的经验和能力。", concept: "需求分析是指对用户需求进行调研、分析、归纳和定义，形成明确的需求规格说明书。", example: "例如：掌握需求调研的方法和技巧；能够独立完成需求分析报告的撰写。", hasRating: true, hasPriority: true, priority: "高" },
  { id: 31, section: "技术能力-应用交付类", title: "方案设计", question: "请介绍您在方案设计方面的经验和能力。", concept: "方案设计是指根据需求规格说明书，进行系统或解决方案的总体设计和详细设计。", example: "例如：掌握方案设计的方法和工具；能够独立完成技术方案或解决方案的撰写。", hasRating: true, hasPriority: true, priority: "高" },
  { id: 32, section: "技术能力-应用交付类", title: "系统测试", question: "请介绍您在系统测试方面的经验和能力。", concept: "系统测试是指对软件系统进行功能、性能、安全等方面的测试，验证系统是否满足需求。", example: "例如：了解软件测试的基本方法；参与过系统测试相关工作。", hasRating: true, hasPriority: false },
  { id: 33, section: "技术能力-应用交付类", title: "实施交付", question: "请介绍您在实施交付方面的经验和能力。", concept: "实施交付是指将系统或解决方案部署到用户环境，并进行调试、培训和移交。", example: "例如：了解项目实施的基本流程和方法；有项目实施相关经验。", hasRating: true, hasPriority: true, priority: "中" },
  { id: 34, section: "技术能力-应用交付类", title: "运维支持", question: "请介绍您在运维支持方面的经验和能力。", concept: "运维支持是指对已上线的系统进行监控、维护、故障处理和持续优化。", example: "例如：了解系统运维的基本方法；参与过系统运维相关工作。", hasRating: true, hasPriority: false },
  { id: 35, section: "技术能力-应用交付类", title: "持续交付", question: "请介绍您在持续交付方面的经验和能力。", concept: "持续交付是指通过自动化工具和流程，实现软件代码的频繁构建、测试和部署的实践，包括CI/CD、DevOps等。", example: "例如：了解持续交付、DevOps的概念；对敏捷开发有一定认识。", hasRating: true, hasPriority: false },
  { id: 36, section: "发展意愿与培训需求", title: "希望强化的能力", question: "请介绍您希望强化的能力。", concept: "希望强化的能力是指您目前已经具备一定基础，但希望进一步提升和深化的能力领域。", example: "例如：希望深入了解完整的数据资产目录实施方法论；希望系统学习数据盘点清洗的方法和工具。", hasRating: false },
  { id: 37, section: "发展意愿与培训需求", title: "希望拓展的新能力", question: "请介绍您希望拓展的新能力。", concept: "希望拓展的新能力是指您目前接触较少或没有接触，但希望学习和掌握的新的能力领域。", example: "例如：希望了解AI项目实施方法；希望了解大模型在企业级的应用场景。", hasRating: false },
  { id: 38, section: "发展意愿与培训需求", title: "培训意愿", question: "请说明您的培训意愿（强烈/一般/无）。", concept: "培训意愿是指您参加培训的积极性和主动性，可以分为强烈、一般、无三个等级。", example: "例如：强烈希望参加培训；一般，有合适的培训可以参加；暂时没有培训需求。", hasRating: false },
  { id: 39, section: "其他建议", title: "其他建议", question: "请提出您的其他建议。", concept: "其他建议包括对公司发展、团队建设、知识管理、工具使用等各个方面的建议和想法。", example: "例如：建议公司加强知识分享和材料共享文化；建议整理数据治理标准化交付物。", hasRating: false }
];

// 初始表单数据
const INITIAL_FORM = {
  employeeName: '',
  department: '',
  position: '',
  joinDate: '',
  interviewDate: new Date().toISOString().split('T')[0],
  interviewer: '',
};

export default function InterviewPage() {
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [currentRecord, setCurrentRecord] = useState<InterviewRecord | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, { knowledgeExperience: string; rating: number | null }>>({});
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [isInterviewStarted, setIsInterviewStarted] = useState(false);
  const [activeTab, setActiveTab] = useState<'basic' | 'questions'>('basic');
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [isGenerating, setIsGenerating] = useState(false);
  const [showCompleteModal, setShowCompleteModal] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const audioBlobRef = useRef<Blob | null>(null);

  // 问题列表（使用本地数据）
  const questions = defaultQuestions;
  const currentQuestion = questions[currentQuestionIndex];
  
  // 按分类组织问题
  const groupedQuestions = questions.reduce((acc, q) => {
    if (!acc[q.section]) acc[q.section] = [];
    acc[q.section].push(q);
    return acc;
  }, {} as Record<string, typeof questions>);

  const sections = Object.keys(groupedQuestions);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { id, value } = e.target;
    setFormData(prev => ({ ...prev, [id]: value }));
  };

  const toggleSection = (section: string) => {
    setCollapsedSections(prev => ({ ...prev, [section]: !prev[section] }));
  };

  const handleStartInterview = async () => {
    if (!formData.employeeName || !formData.department || !formData.position) {
      alert('请填写员工姓名、部门、职位信息');
      return;
    }

    // 开始录音
    await startRecording();

    setIsInterviewStarted(true);
    setCurrentQuestionIndex(0);
    setAnswers({});

    // 创建访谈记录
    const res = await interviewApi.create({
      employeeName: formData.employeeName,
      department: formData.department,
      position: formData.position,
      interviewDate: formData.interviewDate,
      interviewer: formData.interviewer,
    });

    if (res.success && res.data) {
      setCurrentRecord(res.data);
    }
  };

  const handleEndInterview = async () => {
    // 停止录音
    await stopRecording();
    setIsInterviewStarted(false);
    setShowCompleteModal(true);
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = () => {
        audioBlobRef.current = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingTime(0);

      timerRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);
    } catch (error) {
      console.error('启动录音失败:', error);
      alert('无法访问麦克风，请检查权限设置');
    }
  };

  const stopRecording = () => {
    return new Promise<void>((resolve) => {
      if (mediaRecorderRef.current && isRecording) {
        mediaRecorderRef.current.onstop = () => {
          audioBlobRef.current = new Blob(audioChunksRef.current, { type: 'audio/webm' });
          setIsRecording(false);
          if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          resolve();
        };
        mediaRecorderRef.current.stop();
      } else {
        resolve();
      }
    });
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleRatingChange = (rating: number) => {
    setAnswers(prev => ({
      ...prev,
      [currentQuestion.id]: {
        ...prev[currentQuestion.id],
        rating,
        knowledgeExperience: prev[currentQuestion.id]?.knowledgeExperience || '',
      },
    }));
  };

  const handleKnowledgeChange = (value: string) => {
    setAnswers(prev => ({
      ...prev,
      [currentQuestion.id]: {
        ...prev[currentQuestion.id],
        rating: prev[currentQuestion.id]?.rating || null,
        knowledgeExperience: value,
      },
    }));
  };

  const saveCurrentAnswer = async () => {
    if (!currentRecord || !audioBlobRef.current) return;

    const answer = answers[currentQuestion.id];
    const fileName = `${formData.employeeName}_${formData.interviewDate}_${currentQuestion.id}.webm`;
    const file = new File([audioBlobRef.current], fileName, { type: 'audio/webm' });

    // 上传录音
    await audioApi.upload(file, currentRecord.id, String(currentQuestion.id));

    // 更新访谈记录
    await interviewApi.update(currentRecord.id, {
      answers: {
        ...answers,
        [currentQuestion.id]: answer,
      },
    });
  };

  const handlePrevious = () => {
    if (currentQuestionIndex > 0) {
      saveCurrentAnswer();
      setCurrentQuestionIndex(prev => prev - 1);
    }
  };

  const handleNext = () => {
    if (currentQuestionIndex < questions.length - 1) {
      saveCurrentAnswer();
      setCurrentQuestionIndex(prev => prev + 1);
    }
  };

  const handleGenerateSummary = async () => {
    if (!currentRecord) return;

    setIsGenerating(true);

    // 上传完整录音
    if (audioBlobRef.current) {
      const fileName = `${formData.employeeName}_${formData.interviewDate}_完整录音.webm`;
      const file = new File([audioBlobRef.current], fileName, { type: 'audio/webm' });
      await audioApi.upload(file, currentRecord.id, 'complete');
    }

    // 保存所有答案
    await interviewApi.update(currentRecord.id, { answers });

    // 调用生成API
    const res = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        recordId: currentRecord.id,
        useAudio: true
      }),
    });

    const result = await res.json();
    if (result.success) {
      alert('访谈纪要生成成功！');
      setShowCompleteModal(false);
      // 重置状态
      setCurrentRecord(null);
      setIsInterviewStarted(false);
      setAnswers({});
      setCurrentQuestionIndex(0);
      setFormData(INITIAL_FORM);
    } else {
      alert('生成失败: ' + result.error);
    }
    setIsGenerating(false);
  };

  const handleCloseModal = () => {
    setShowCompleteModal(false);
  };

  // 渲染访谈页面
  if (isInterviewStarted) {
    return (
      <div className="app-container">
        <header className="app-header">
          <h1>员工访谈调研辅助工具</h1>
          <div className="header-controls">
            <span style={{ fontSize: '0.85rem', color: '#666' }}>
              {formData.employeeName} - {formData.position}
            </span>
          </div>
        </header>

        <div className="main-content">
          <aside className="left-panel">
            <div className="panel-header">
              <h2>📋 调研问卷</h2>
            </div>

            <div className="tabs">
              <button 
                className={`tab-btn ${activeTab === 'basic' ? 'active' : ''}`}
                onClick={() => setActiveTab('basic')}
              >
                📝 基础信息
              </button>
              <button 
                className={`tab-btn ${activeTab === 'questions' ? 'active' : ''}`}
                onClick={() => setActiveTab('questions')}
              >
                📋 调研问题
              </button>
            </div>

            {activeTab === 'basic' && (
              <div className="tab-content active" id="tab-basic">
                <div className="basic-info-content">
                  <div className="form-group">
                    <label>访谈日期</label>
                    <input type="date" id="interviewDate" value={formData.interviewDate} disabled />
                  </div>
                  <div className="form-group">
                    <label>员工姓名</label>
                    <input type="text" id="employeeName" value={formData.employeeName} disabled />
                  </div>
                  <div className="form-group">
                    <label>所属部门</label>
                    <input type="text" id="department" value={formData.department} disabled />
                  </div>
                  <div className="form-group">
                    <label>职位/岗位</label>
                    <input type="text" id="position" value={formData.position} disabled />
                  </div>
                  <div className="form-group">
                    <label>入职时间</label>
                    <input type="date" id="joinDate" value={formData.joinDate} disabled />
                  </div>
                  <div className="form-group">
                    <label>访谈人</label>
                    <input type="text" id="interviewer" value={formData.interviewer} disabled />
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'questions' && (
              <div className="tab-content active" id="tab-questions">
                <div className="question-list">
                  {sections.map(section => (
                    <div key={section} className={`tree-section ${collapsedSections[section] ? 'collapsed' : ''}`}>
                      <div className="tree-section-header" onClick={() => toggleSection(section)}>
                        <span className="tree-section-icon">▼</span>
                        <span>{section}</span>
                      </div>
                      <div className="tree-questions">
                        {groupedQuestions[section].map((q, idx) => {
                          const globalIndex = questions.findIndex(item => item.id === q.id);
                          const isCompleted = answers[q.id]?.knowledgeExperience || answers[q.id]?.rating;
                          return (
                            <div
                              key={q.id}
                              className={`question-nav-item ${globalIndex === currentQuestionIndex ? 'active' : ''} ${isCompleted ? 'completed' : ''}`}
                              onClick={() => {
                                saveCurrentAnswer();
                                setCurrentQuestionIndex(globalIndex);
                              }}
                            >
                              <span className="nav-number">{q.id}.</span>
                              {q.title}
                              {q.hasPriority && (
                                <span className={`priority-tag ${q.priority === '高' ? 'high' : q.priority === '中' ? 'medium' : 'low'}`}>
                                  {q.priority}
                                </span>
                              )}
                              {isCompleted && <span style={{ marginLeft: 4 }}>✓</span>}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="start-controls">
              <button 
                id="endBtn" 
                className="btn btn-danger btn-large"
                onClick={handleEndInterview}
              >
                ⏹️ 结束调研
              </button>
            </div>
          </aside>

          <main className="right-panel">
            <div className="top-section">
              <div className="panel-header">
                <div className="current-question-info">
                  <span className="question-badge">问题 {currentQuestionIndex + 1}/{questions.length}</span>
                  <h2>{currentQuestion.title}</h2>
                </div>
                <div className="recording-controls">
                  <span 
                    id="recordBtn" 
                    className={`btn btn-danger ${isRecording ? 'recording-active' : ''}`}
                    style={{ cursor: 'default' }}
                  >
                    {isRecording ? '🎙️ 录音中' : '🎙️ 录音'}
                  </span>
                  <span id="recordingTime" className="recording-time">
                    {formatTime(recordingTime)}
                  </span>
                </div>
              </div>

              <div className="question-content">
                <div className="info-row">
                  <div className="question-box" style={{ flex: 2 }}>
                    <h4>📝 当前问题</h4>
                    <p>{currentQuestion.question}</p>
                  </div>
                </div>
                <div className="info-row">
                  <div className="concept-box">
                    <h4>💡 相关概念</h4>
                    <p>{currentQuestion.concept}</p>
                  </div>
                  <div className="example-box">
                    <h4>🎯 回答示例</h4>
                    <p>{currentQuestion.example}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="bottom-section">
              <div className="panel-header">
                <h3>📝 访谈记录</h3>
                <div className="record-controls">
                  <button 
                    id="prevBtn" 
                    className="btn btn-secondary"
                    onClick={handlePrevious}
                    disabled={currentQuestionIndex === 0}
                  >
                    ⬅️ 上一题
                  </button>
                  <button 
                    id="nextBtn" 
                    className="btn btn-primary"
                    onClick={handleNext}
                    disabled={currentQuestionIndex === questions.length - 1}
                  >
                    下一题 ➡️
                  </button>
                </div>
              </div>

              <div className="record-content">
                {currentQuestion.hasRating && (
                  <div className="rating-section">
                    <h4>能力评分</h4>
                    <div className="rating-options" id="ratingOptions">
                      {[1, 2, 3, 4, 5].map(rating => (
                        <label key={rating} className="rating-option">
                          <input
                            type="radio"
                            name="rating"
                            value={rating}
                            checked={answers[currentQuestion.id]?.rating === rating}
                            onChange={() => handleRatingChange(rating)}
                          />
                          <span>{rating}</span>
                        </label>
                      ))}
                    </div>
                    <p id="ratingDesc">
                      {answers[currentQuestion.id]?.rating
                        ? ratingDescriptions[answers[currentQuestion.id]!.rating!]
                        : '请选择评分'}
                    </p>
                  </div>
                )}

                <div className="form-group full-width">
                  <label>知识及经验描述</label>
                  <textarea
                    id="knowledgeExperience"
                    rows={12}
                    value={answers[currentQuestion.id]?.knowledgeExperience || ''}
                    onChange={(e) => handleKnowledgeChange(e.target.value)}
                    placeholder="请描述相关的知识掌握程度和实践经验..."
                  />
                </div>
              </div>
            </div>
          </main>
        </div>

        {/* 调研完成弹窗 */}
        <div id="completeModal" className={`modal ${showCompleteModal ? '' : 'hidden'}`}>
          <div className="modal-content">
            <h2>调研完成！</h2>
            <p>所有问题已完成，现在可以基于录音生成访谈纪要和打分表。</p>
            <div className="modal-buttons">
              <button 
                id="viewSummaryBtn" 
                className="btn btn-primary"
                onClick={handleGenerateSummary}
                disabled={isGenerating}
              >
                {isGenerating ? '生成中...' : '✨ AI生成纪要'}
              </button>
              <button 
                id="closeModalBtn" 
                className="btn btn-secondary"
                onClick={handleCloseModal}
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 渲染开始页面
  return (
    <div className="app-container">
      <header className="app-header">
        <h1>🎯 员工访谈调研辅助工具</h1>
        <div className="header-controls">
          <button 
            className="btn btn-secondary"
            onClick={() => window.location.href = '/records'}
          >
            📋 管理记录
          </button>
          <button 
            className="btn btn-secondary"
            onClick={() => window.location.href = '/manage'}
          >
            ⚙️ 管理问题
          </button>
        </div>
      </header>

      <div className="main-content">
        <aside className="left-panel">
          <div className="panel-header">
            <h2>📋 调研问卷</h2>
          </div>

          <div className="tabs">
            <button 
              className={`tab-btn ${activeTab === 'basic' ? 'active' : ''}`}
              onClick={() => setActiveTab('basic')}
            >
              📝 基础信息
            </button>
            <button 
              className={`tab-btn ${activeTab === 'questions' ? 'active' : ''}`}
              onClick={() => setActiveTab('questions')}
            >
              📋 调研问题
            </button>
          </div>

          {activeTab === 'basic' && (
            <div className="tab-content active" id="tab-basic">
              <div className="basic-info-content">
                <div className="form-group">
                  <label>访谈日期</label>
                  <input type="date" id="interviewDate" value={formData.interviewDate} onChange={handleInputChange} />
                </div>
                <div className="form-group">
                  <label>员工姓名</label>
                  <input type="text" id="employeeName" value={formData.employeeName} onChange={handleInputChange} placeholder="请输入员工姓名" />
                </div>
                <div className="form-group">
                  <label>所属部门</label>
                  <input type="text" id="department" value={formData.department} onChange={handleInputChange} placeholder="请输入部门" />
                </div>
                <div className="form-group">
                  <label>职位/岗位</label>
                  <input type="text" id="position" value={formData.position} onChange={handleInputChange} placeholder="请输入职位" />
                </div>
                <div className="form-group">
                  <label>入职时间</label>
                  <input type="date" id="joinDate" value={formData.joinDate} onChange={handleInputChange} />
                </div>
                <div className="form-group">
                  <label>访谈人</label>
                  <input type="text" id="interviewer" value={formData.interviewer} onChange={handleInputChange} placeholder="请输入访谈人" />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'questions' && (
            <div className="tab-content active" id="tab-questions">
              <div className="question-list">
                {sections.map(section => (
                  <div key={section} className={`tree-section ${collapsedSections[section] ? 'collapsed' : ''}`}>
                    <div className="tree-section-header" onClick={() => toggleSection(section)}>
                      <span className="tree-section-icon">▼</span>
                      <span>{section}</span>
                    </div>
                    <div className="tree-questions">
                      {groupedQuestions[section].map(q => (
                        <div key={q.id} className="question-nav-item">
                          <span className="nav-number">{q.id}.</span>
                          {q.title}
                          {q.hasPriority && (
                            <span className={`priority-tag ${q.priority === '高' ? 'high' : q.priority === '中' ? 'medium' : 'low'}`}>
                              {q.priority}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="start-controls">
            <button 
              id="startBtn" 
              className="btn btn-primary btn-large"
              onClick={handleStartInterview}
            >
              ▶️ 开始调研
            </button>
          </div>
        </aside>

        <main className="right-panel">
          <div className="top-section">
            <div className="panel-header">
              <div className="current-question-info">
                <span className="question-badge">问题 1/49</span>
                <h2>当前主要职责</h2>
              </div>
              <div className="recording-controls">
                <button id="recordBtn" className="btn btn-danger" disabled>
                  🎙️ 开始录音
                </button>
                <span id="recordingTime" className="recording-time">00:00</span>
              </div>
            </div>

            <div className="question-content">
              <div className="info-row">
                <div className="question-box" style={{ flex: 2 }}>
                  <h4>📝 当前问题</h4>
                  <p>请描述您当前的主要职责。</p>
                </div>
              </div>
              <div className="info-row">
                <div className="concept-box">
                  <h4>💡 相关概念</h4>
                  <p>主要职责是指您在工作岗位上承担的核心任务和责任范围。</p>
                </div>
                <div className="example-box">
                  <h4>🎯 回答示例</h4>
                  <p>例如：负责数据治理项目的咨询工作。</p>
                </div>
              </div>
            </div>
          </div>

          <div className="bottom-section">
            <div className="panel-header">
              <h3>📝 访谈记录</h3>
              <div className="record-controls">
                <button id="prevBtn" className="btn btn-secondary" disabled>
                  ⬅️ 上一题
                </button>
                <button id="nextBtn" className="btn btn-primary" disabled>
                  下一题 ➡️
                </button>
              </div>
            </div>

            <div className="record-content">
              <div className="rating-section">
                <h4>能力评分</h4>
                <div className="rating-options">
                  <label className="rating-option">
                    <input type="radio" name="rating" value="1" />
                    <span>1</span>
                  </label>
                  <label className="rating-option">
                    <input type="radio" name="rating" value="2" />
                    <span>2</span>
                  </label>
                  <label className="rating-option">
                    <input type="radio" name="rating" value="3" />
                    <span>3</span>
                  </label>
                  <label className="rating-option">
                    <input type="radio" name="rating" value="4" />
                    <span>4</span>
                  </label>
                  <label className="rating-option">
                    <input type="radio" name="rating" value="5" />
                    <span>5</span>
                  </label>
                </div>
                <p>请选择评分</p>
              </div>

              <div className="form-group full-width">
                <label>知识及经验描述</label>
                <textarea rows={12} placeholder=""></textarea>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
