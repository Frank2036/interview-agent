-- ============================================================
-- 补充技术专家库名单（来源：附件1-技术专家库名单.xlsx）
-- 执行环境：生产数据库（prod Supabase SQL Editor）
-- 幂等：INSERT 用 WHERE NOT EXISTS，UPDATE 只改详情不改 ratings
-- ============================================================

-- UPDATE 白雪洁（prod 已有，仅补充详情，保留 ratings）
UPDATE experts SET
  organization = '南开大学',
  title = '经济与社会发展研究院副院长，正高级',
  field = '规划设计咨询',
  description = '【对接人：李修仪】

长期从事产业经济的教学与研究工作，主要研究领域为产业发展与产业政策、数字经济与现代产业体系、创新与效率、日本经济与产业发展等。南开大学英才教授，国家社科基金重大项目“大国经济条件下构建自主可控现代产业体系的重大问题研究”首席专家、主持国家社科基金规划项目、科技部2021—2035年国家中长期科技发展规划重大问题研究、教育部规划项目和地方政府委托的产业发展与规划类项目20多项，出版产业经济领域的专著5部，在 “China Economic Review”等SSCI 期刊发表英文论文5篇，在《中国工业经济》、《数量经济技术经济研究》、《南开管理评论》等CSSCI期刊发表论文100余篇，其中近20篇获得《新华文摘》、《中国社会科学文摘》、《人大复印资料》、《高等学校文科学术文摘》等全文转载。多次获得教育部和天津市社科优秀成果奖。主编《产业经济学》获首批天津市高校课程思政研究生优秀教材奖。作为南开大学EDP中心的长期讲座教授和天津市委组织部领导干部选修课特聘教师，多次为地方政府干部培训班讲授课程，受到学员们的一致好评。带领本院的产业经济研究团队，与美国、澳大利亚、台湾等多所知名高校进行学术合作，有效地培育起产业效率研究团队，成为南开大学产业经济学的一个重要研究方向。作为南开区政协委员和海南电视台特约评论员，积极发挥咨政建言和服务社会等作用。兼任学院教工党支部书记，带领支部完成教育部第二批高校样板支部和天津市领航支部建设。',
  tags = ARRAY['战略规划咨询'],
  updated_at = now()
WHERE name = '白雪洁';

-- UPDATE 陆峰（prod 已有，仅补充详情，保留 ratings）
UPDATE experts SET
  organization = '中国电子企业协会',
  title = '副秘书长兼产业研究和行业统计部主任',
  field = '规划设计咨询',
  description = '【对接人：李修仪】

博士，高级工程师，中国电子企业协会副秘书长兼产业研究和行业统计部主任，历任工业和信息部赛迪研究院互联网研究所副所长、电子信息研究所副所长、《互联网经济》杂志研究总监，中央网信办网络空间国际治理管理协调办公室主任，担任北京大学、北京邮电大学、南京邮电大学等多所大学特约研究员、兼职教授、特聘讲师，以及地方和行业协会专家委员会委员，“十二五”、“十三五”、“十四五”国家和多个省市新兴产业、数字经济、网信、信息化、智慧城市、数字政府等规划项目承担总负责人或规划编制起草组核心执笔成员。研究方向主要为前沿未来科技、战略性新兴产业和数字化转型等，在新兴产业、数字经济、人工智能、量子计算、数字化转型、数字治理等领域均有较深厚的研究经验，主持和参与中央网信办、工业和信息化部、国家发改委等部委以及省市地方政府相关课题近百项。在中共中央党校《学习时报》、《光明日报》、《瞭望》、《中国经济时报》、人民网、光明网等知名报刊和网站发表相关文章数近百篇，其中在中共中央党校《学习时报》发表文章30多篇，多次接受新华社、央视、人民日报、光明日报、经济日报等重要媒体采访。给中央党校、北京大学、浙江大学、中央部委、省市县地方政府、行业协会联盟、大型互联网企业，以及移动、联通、电信、电网、银行、烟草、制造等央企、国企和私企近500多个培训班和大量行业大会论坛做过专题报告交流。出版专著《数字化转型与治理方法论》一部。',
  tags = ARRAY['战略规划咨询'],
  updated_at = now()
WHERE name = '陆峰';

-- UPDATE 张贵（prod 已有，仅补充详情，保留 ratings）
UPDATE experts SET
  organization = '南开大学京津冀协同发展研究院',
  title = '秘书长，正高级',
  field = '规划设计咨询',
  description = '【对接人：李修仪】

现任南开大学京津冀协同发展研究院秘书长、教授、博士研究生导师，河北省政府特殊津贴专家；研究方向：产业创新、京津冀协同发展；兼任河北省政府参事室特约研究员、国际区域科学协会理事会员、全国经济地理学会常务理事兼京津冀协同发展专业委员会主任、天津市城市经济学会副会长、河北宏观经济学会副会长等职。发表重要学术论文130多篇，出版学术著作10多部，主持国家社科基金重大、重点和一般项目共4项，获得天津市社科优秀成果一等奖2项、河北社科优秀成果二等奖1项、中国高校人文社会科学研究优秀成果二等奖三等奖各1项（集体）。近年来，多次参加中央政治局委员、天津市和河北省领导的专题咨询汇报。80多份咨询报告得到中央领导、国务院领导、河北、天津领导的肯定性批示和高度重视。',
  tags = ARRAY['战略规划咨询'],
  updated_at = now()
WHERE name = '张贵';

-- INSERT 何颖
INSERT INTO experts (name, organization, title, field, contact_phone, contact_email, ratings, tags, description, security_level)
SELECT
  '何颖',
  '中国电子信息产业发展研究院',
  '规划研究所所长，正高级',
  '规划设计咨询',
  NULL,
  NULL,
  '{"4067ac44-6555-4fb4-8e0e-5fc5aec24d4a": 5}'::jsonb,
  ARRAY['战略规划咨询'],
  '【对接人：李修仪】

管理学博士，正高级工程师，中国电子信息产业发展研究院规划研究所所长。长期从事产业发展战略规划、产业创新战略、新兴产业及未来产业发展研究。先后主持参与《创新驱动发展战略研究》《信息产业核心技术对外依存度调查及提高产业创新能力的战略研究》《我国重点领域技术安全问题研究》《制造业高质量发展战略》《新型产业科技创新体系》等40余项国家级和部委课题，并参与制造强国战略、产业科技创新战略规划、《促进科技成果转化法》等重要战略政策法规的编制工作。发表论文40余篇，著有《创新管理》《技术对外依存与创新战略》等专著，重要研究成果多次获得工业和信息化年度优秀成果奖。',
  'internal'
WHERE NOT EXISTS (SELECT 1 FROM experts WHERE name = '何颖');

-- INSERT 于凤霞
INSERT INTO experts (name, organization, title, field, contact_phone, contact_email, ratings, tags, description, security_level)
SELECT
  '于凤霞',
  '国家信息中心',
  '信息化和产业发展部处长，正高级',
  '规划设计咨询',
  NULL,
  NULL,
  '{"4067ac44-6555-4fb4-8e0e-5fc5aec24d4a": 4}'::jsonb,
  ARRAY['战略规划咨询'],
  '【对接人：李修仪】

国家信息中心信息化和产业发展部处长，正高级经济师，博士；民建中央专家咨询委员会委员、国家标准化管理委员会全国共享经济标准化技术委员会委员、中国通信学会经济与管理创新委员会委员。
长期从事数字经济、数字政府、数字治理等政策研究。作为主要负责人，完成了来自国家发改委、中央网信办、商务部、农业部以及地方政府等一系列政策支撑研究项目。研究成果曾获国家发展改革委优秀研究成果奖和国家信息中心优秀成果奖。出版《平台经济》等个人专著3本，合著3本，在中文核心期刊等公开发表文章70余篇。',
  'internal'
WHERE NOT EXISTS (SELECT 1 FROM experts WHERE name = '于凤霞');

-- INSERT 乔为国
INSERT INTO experts (name, organization, title, field, contact_phone, contact_email, ratings, tags, description, security_level)
SELECT
  '乔为国',
  '中国科学院',
  '科技战略咨询研究院副研究员，副高级',
  '规划设计咨询',
  NULL,
  NULL,
  '{"4067ac44-6555-4fb4-8e0e-5fc5aec24d4a": 4}'::jsonb,
  ARRAY['战略规划咨询'],
  '【对接人：李修仪】

现为中国科学院科技战略咨询研究院副研究员。先后在北京大学力学系、浙江大学管理学院、中国社会科学院工业经济研究所学习，获理学学士、管理学硕士、经济学博士学位。瑞典斯德歌尔摩大学、印度社科理事会、美国宾夕法尼亚大学等机构访问学者。曾任中国科学院创新发展研究中心产业部主任、挂职重庆两江新区科技创新局副局长。当前主要研究领域：高技术产业化与区域创新发展。主持国家社科基金、国家发改委高技术司、中科院科技促进发展局及地方委托课题约20项，作为管理执行人或核心骨干参与国家部委研究课题及成都、武汉、粤港澳大湾区等地关于产业发展、创新型城市和科学城规划50余项。出版个人专著3部，发表学术论文30余篇，多篇转载于《新华文摘》、《人大报刊复印资料》、《社会科学文摘》等。国家发改委呈送国务院有关领导多份研究报告主笔人之一，支撑国家发改委、国家统计局战略性新兴产业企业统计及标准修订等工作。参与《“十二五”国家自主创新能力建设规划》，及国家“十二五”、“十三五”和“十四五”战略性新兴产业等规划研究或文件起草。',
  'internal'
WHERE NOT EXISTS (SELECT 1 FROM experts WHERE name = '乔为国');

-- INSERT 王军凯
INSERT INTO experts (name, organization, title, field, contact_phone, contact_email, ratings, tags, description, security_level)
SELECT
  '王军凯',
  '国家工业信息安全发展研究中心',
  '人工智能所技术总监',
  '人工智能',
  NULL,
  NULL,
  '{"cbc7a03b-4b59-4350-822a-1785c9dd281f": 4}'::jsonb,
  ARRAY['AI应用场景'],
  '【对接人：李修仪】

国家工业信息安全发展研究中心人工智能所技术总监，历任赛昇信息技术研究院长，高级工程师，主要开展人工智能赋能新型工业化领域研究，开展行业大模型的场景应用研究和应用推广，数据要素和高质量数据集研究和推广，开展智能化改造数字化转型、工业互联网应用、工业信息安全等领域研究；主持和承担重大领域的工业互联网、数字化转型研究和建设项目50余个，涉及智能制造、数字化工厂、工业互联网标识解析、工业电商、智慧园区等领域；数字化转型、工业互联网标杆工厂、智能车间、智能工厂项目评审专家。',
  'internal'
WHERE NOT EXISTS (SELECT 1 FROM experts WHERE name = '王军凯');

-- INSERT 赵建吉
INSERT INTO experts (name, organization, title, field, contact_phone, contact_email, ratings, tags, description, security_level)
SELECT
  '赵建吉',
  '深圳贰摄氏度碳汇科技有限公司；杭州国信大数据应用研究院',
  'ceo/副院长',
  '规划设计咨询',
  '13923478163',
  NULL,
  '{"90580c06-24d0-4303-aaef-cae0334fe7a8": 4}'::jsonb,
  ARRAY['项目全过程咨询'],
  '【对接人：申晓佳】

数字化领域与双碳领域跨界知识结构。
中国智慧城市领域开创者之一，中国最早研究践行城市数字化转型、智慧城市落地实施领域专家之一。自中国智慧城市启动伊始便展开智慧城市研究与实践。
历任：
中国安防集团中央研究院集成院院长
中兴通讯股份有限公司智慧城市学院副院长
国家信息中心互联网+产业促进中心执行副秘书长
东方园林投控高级副总裁
荣获：
郑州市智慧城市特聘专家
大连西岗区智慧城市首席专家
天津市滨海新区智慧城市顾问组组长
哈尔滨市智慧城市顾问组组长',
  'internal'
WHERE NOT EXISTS (SELECT 1 FROM experts WHERE name = '赵建吉');

-- INSERT 张红卫
INSERT INTO experts (name, organization, title, field, contact_phone, contact_email, ratings, tags, description, security_level)
SELECT
  '张红卫',
  '中国电子技术标准化研究院',
  '信息化研究室副主任',
  '规划设计咨询',
  '13552037197',
  NULL,
  '{"4067ac44-6555-4fb4-8e0e-5fc5aec24d4a": 4}'::jsonb,
  ARRAY['战略规划咨询'],
  '【对接人：申晓佳】

长期从事智慧城市、数字孪生、数字乡村等领域的标准化工作',
  'internal'
WHERE NOT EXISTS (SELECT 1 FROM experts WHERE name = '张红卫');

-- INSERT 刘小林
INSERT INTO experts (name, organization, title, field, contact_phone, contact_email, ratings, tags, description, security_level)
SELECT
  '刘小林',
  '中国信息通信研究院',
  '产业与规划研究所副总工程师、高级工程师',
  '规划设计咨询',
  '18610560789',
  NULL,
  '{"4067ac44-6555-4fb4-8e0e-5fc5aec24d4a": 4}'::jsonb,
  ARRAY['战略规划咨询'],
  '【对接人：孔宪君】

从事城市数字化转型、数字政府、数字社会等多个领域的政策研究、行业研究和咨询服务工作。',
  'internal'
WHERE NOT EXISTS (SELECT 1 FROM experts WHERE name = '刘小林');

-- INSERT 魏巍
INSERT INTO experts (name, organization, title, field, contact_phone, contact_email, ratings, tags, description, security_level)
SELECT
  '魏巍',
  '天津师范大学',
  '政治与行政学院教授',
  '规划设计咨询',
  NULL,
  NULL,
  '{"4067ac44-6555-4fb4-8e0e-5fc5aec24d4a": 3}'::jsonb,
  ARRAY['战略规划咨询'],
  '【对接人：孔宪君】

主持国家社科基金项目等课题，在《政治学研究》等核心期刊发表论文若干。主要研究方向数字政府等。',
  'internal'
WHERE NOT EXISTS (SELECT 1 FROM experts WHERE name = '魏巍');

-- INSERT 徐欢
INSERT INTO experts (name, organization, title, field, contact_phone, contact_email, ratings, tags, description, security_level)
SELECT
  '徐欢',
  '长城战略咨询天津公司',
  '副经理',
  '规划设计咨询',
  NULL,
  NULL,
  '{"4067ac44-6555-4fb4-8e0e-5fc5aec24d4a": 4}'::jsonb,
  ARRAY['战略规划咨询'],
  '【对接人：孔宪君】

主要从事区域规划、产业规划、科技创新等方面的研究工作，在区域战略、产业研究等方面具有丰富经验,主持和参与了50余项重点规划和课题。主持和参与主要项目包括：京津冀创新资源跨区域配置评估、天津京津冀协同发展评估、京津冀协同综合科技服务平台研究、天津市服务业十四五规划、天津市服务业十五五前期课题研究、滨海新区科技创新评估、滨海新区工业十四五规划、东丽区双创升级示范项目、天津港保税区十五五规划、天津经开区十五五规划、天津经开区两业融合发展研究、京津合作示范区管理体制研究、上合数字经济合作示范区研究等。',
  'internal'
WHERE NOT EXISTS (SELECT 1 FROM experts WHERE name = '徐欢');

-- INSERT 胡穆
INSERT INTO experts (name, organization, title, field, contact_phone, contact_email, ratings, tags, description, security_level)
SELECT
  '胡穆',
  '中国信通院规划所',
  '城市全域数字化转型研究中心副主任、高工、博士',
  '规划设计咨询',
  NULL,
  NULL,
  '{"a913b46d-75a3-4ca4-9de3-a68a215c3e4d": 4}'::jsonb,
  ARRAY['数据治理咨询'],
  '【对接人：孔宪君】

长期从事数字中国、数字经济、城市全域数字化转型、数字社会等领域研究工作。牵头负责四川省、内蒙古自治区、贵州省等多个省级数字化转型研究项目，核心参与与国家数据局《“十五五”时期数字社会专项规划总体思路研究》《推进城市全域数字化转型关键问题和重点任务研究》、中央网信办《数字乡村战略实施研究》、工业和信息化部《信息无障碍与适老化研究》《重大技术装备数字化转型实施路径研究》等多项省部级课题。',
  'internal'
WHERE NOT EXISTS (SELECT 1 FROM experts WHERE name = '胡穆');
