class InterviewApp {
    constructor() {
        this.currentQuestionIndex = 0;
        this.isStarted = false;
        this.isEnded = false;
        this.isRecording = false;
        this.mediaRecorder = null;
        this.audioChunks = [];
        this.recordingTimer = null;
        this.recordingSeconds = 0;
        this.interviewData = {
            basicInfo: {},
            answers: {}
        };
        this.questionAudioData = {};
        this.collapsedSections = {};
        this.apiKey = null;
        this.apiUrl = null;

        this.init();
    }

    init() {
        console.log('App initializing...');
        this.loadQuestions();
        this.renderQuestionNav();
        this.bindEvents();
        this.loadCurrentQuestion();
        this.setTodaysDate();
        this.bindTabEvents();
        this.loadApiSettings();
        console.log('App initialized!');
    }

    loadQuestions() {
        const saved = localStorage.getItem('interviewQuestions');
        if (saved) {
            try {
                const loadedQuestions = JSON.parse(saved);
                if (Array.isArray(loadedQuestions) && loadedQuestions.length > 0) {
                    window.interviewQuestions = loadedQuestions;
                }
            } catch (e) {
                console.log('使用默认问题数据');
            }
        }
    }

    loadApiSettings() {
        const saved = localStorage.getItem('apiSettings');
        if (saved) {
            try {
                const settings = JSON.parse(saved);
                this.apiKey = settings.apiKey;
                this.apiUrl = settings.apiUrl;
            } catch (e) {
                console.log('API配置加载失败');
            }
        }
    }

    bindTabEvents() {
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const tabId = e.target.dataset.tab;
                this.switchTab(tabId);
            });
        });
    }

    switchTab(tabId) {
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
            if (btn.dataset.tab === tabId) {
                btn.classList.add('active');
            }
        });

        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.remove('active');
            if (content.id === `tab-${tabId}`) {
                content.classList.add('active');
            }
        });
    }

    setTodaysDate() {
        const today = new Date().toISOString().split('T')[0];
        const dateInput = document.getElementById('interviewDate');
        if (dateInput) {
            dateInput.value = today;
        }
    }

    renderQuestionNav() {
        const navContainer = document.getElementById('questionNav');
        if (!navContainer) return;
        
        navContainer.innerHTML = '';

        let currentSection = '';
        let sectionIndex = 0;
        interviewQuestions.forEach((question, index) => {
            if (question.section !== currentSection) {
                currentSection = question.section;
                sectionIndex++;
                
                const sectionDiv = document.createElement('div');
                sectionDiv.className = 'tree-section';
                sectionDiv.id = `section-${sectionIndex}`;
                
                if (this.collapsedSections[sectionIndex]) {
                    sectionDiv.classList.add('collapsed');
                }

                const sectionHeader = document.createElement('div');
                sectionHeader.className = 'tree-section-header';
                sectionHeader.innerHTML = `
                    <span class="tree-section-icon">▼</span>
                    <span>${currentSection}</span>
                `;
                sectionHeader.addEventListener('click', () => this.toggleSection(sectionIndex));

                const questionsContainer = document.createElement('div');
                questionsContainer.className = 'tree-questions';
                questionsContainer.id = `questions-${sectionIndex}`;

                sectionDiv.appendChild(sectionHeader);
                sectionDiv.appendChild(questionsContainer);
                navContainer.appendChild(sectionDiv);
            }

            const questionsContainer = document.getElementById(`questions-${sectionIndex}`);
            if (questionsContainer) {
                const navItem = document.createElement('div');
                navItem.className = 'question-nav-item';
                navItem.dataset.index = index;
                navItem.innerHTML = `<span class="nav-number">${index + 1}.</span> ${question.title}`;
                navItem.addEventListener('click', () => this.goToQuestion(index));
                questionsContainer.appendChild(navItem);
            }
        });
    }

    toggleSection(sectionIndex) {
        const sectionDiv = document.getElementById(`section-${sectionIndex}`);
        if (sectionDiv) {
            sectionDiv.classList.toggle('collapsed');
            this.collapsedSections[sectionIndex] = sectionDiv.classList.contains('collapsed');
        }
    }

    bindEvents() {
        const manageRecordsBtn = document.getElementById('manageRecordsBtn');
        if (manageRecordsBtn) {
            manageRecordsBtn.addEventListener('click', (e) => {
                e.preventDefault();
                window.open('records.html', '_blank');
            });
        }

        const manageQuestionsBtn = document.getElementById('manageQuestionsBtn');
        if (manageQuestionsBtn) {
            manageQuestionsBtn.addEventListener('click', (e) => {
                e.preventDefault();
                window.open('manage.html', '_blank');
            });
        }

        const startBtn = document.getElementById('startBtn');
        if (startBtn) {
            startBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.startInterview();
            });
        }

        const prevBtn = document.getElementById('prevBtn');
        if (prevBtn) {
            prevBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.prevQuestion();
            });
        }

        const nextBtn = document.getElementById('nextBtn');
        if (nextBtn) {
            nextBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.nextQuestion();
            });
        }

        const recordBtn = document.getElementById('recordBtn');
        if (recordBtn) {
            recordBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.toggleRecording();
            });
        }

        const generateDescBtn = document.getElementById('generateDescBtn');
        if (generateDescBtn) {
            generateDescBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.generateDescription();
            });
        }

        const endBtn = document.getElementById('endBtn');
        if (endBtn) {
            endBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.endInterview();
            });
        }

        document.querySelectorAll('input[name="rating"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                this.setRating(parseInt(e.target.value));
            });
        });

        const closeModalBtn = document.getElementById('closeModalBtn');
        if (closeModalBtn) {
            closeModalBtn.addEventListener('click', () => {
                const modal = document.getElementById('completeModal');
                if (modal) modal.classList.add('hidden');
            });
        }

        ['interviewDate', 'employeeName', 'department', 'position', 'joinDate', 'interviewer'].forEach(id => {
            const elem = document.getElementById(id);
            if (elem) {
                elem.addEventListener('change', () => this.saveBasicInfo());
                elem.addEventListener('input', () => this.saveBasicInfo());
            }
        });

        const knowledgeExperience = document.getElementById('knowledgeExperience');
        if (knowledgeExperience) {
            knowledgeExperience.addEventListener('change', () => this.saveCurrentAnswer());
            knowledgeExperience.addEventListener('input', () => this.saveCurrentAnswer());
        }
    }

    startInterview() {
        console.log('Starting interview...');
        this.isStarted = true;
        this.isEnded = false;
        
        const startBtn = document.getElementById('startBtn');
        if (startBtn) {
            startBtn.disabled = true;
            startBtn.style.display = 'none';
        }
        
        const endBtn = document.getElementById('endBtn');
        if (endBtn) {
            endBtn.disabled = false;
            endBtn.style.display = 'block';
        }
        
        const recordBtn = document.getElementById('recordBtn');
        if (recordBtn) recordBtn.disabled = false;
        
        const prevBtn = document.getElementById('prevBtn');
        if (prevBtn) prevBtn.disabled = false;
        
        const nextBtn = document.getElementById('nextBtn');
        if (nextBtn) nextBtn.disabled = false;
        
        const generateDescBtn = document.getElementById('generateDescBtn');
        if (generateDescBtn) generateDescBtn.disabled = false;
        
        this.saveBasicInfo();
        this.updateButtonStates();
        console.log('Interview started!');
    }

    endInterview() {
        if (!confirm('确定要结束调研吗？结束后将保存记录到管理页面。')) {
            return;
        }
        
        console.log('Ending interview...');
        this.isEnded = true;
        this.saveCurrentAnswer();
        
        if (this.isRecording) {
            this.stopRecording();
        }
        
        this.saveInterviewRecord();
        
        const endBtn = document.getElementById('endBtn');
        if (endBtn) {
            endBtn.disabled = true;
            endBtn.textContent = '✓ 调研已结束';
        }
        
        const recordBtn = document.getElementById('recordBtn');
        if (recordBtn) recordBtn.disabled = true;
        
        const prevBtn = document.getElementById('prevBtn');
        if (prevBtn) prevBtn.disabled = true;
        
        const nextBtn = document.getElementById('nextBtn');
        if (nextBtn) nextBtn.disabled = true;
        
        const generateDescBtn = document.getElementById('generateDescBtn');
        if (generateDescBtn) generateDescBtn.disabled = true;
        
        this.completeInterview();
        console.log('Interview ended!');
    }

    saveInterviewRecord() {
        const record = {
            id: Date.now(),
            createdAt: new Date().toISOString(),
            basicInfo: { ...this.interviewData.basicInfo },
            answers: JSON.parse(JSON.stringify(this.interviewData.answers))
        };

        let records = [];
        const saved = localStorage.getItem('interviewRecords');
        if (saved) {
            try {
                records = JSON.parse(saved);
            } catch (e) {
                records = [];
            }
        }
        
        records.unshift(record);
        localStorage.setItem('interviewRecords', JSON.stringify(records));
        
        alert('调研记录已保存到管理页面！');
    }

    saveBasicInfo() {
        this.interviewData.basicInfo = {
            interviewDate: document.getElementById('interviewDate')?.value || '',
            employeeName: document.getElementById('employeeName')?.value || '',
            department: document.getElementById('department')?.value || '',
            position: document.getElementById('position')?.value || '',
            joinDate: document.getElementById('joinDate')?.value || '',
            interviewer: document.getElementById('interviewer')?.value || ''
        };
    }

    loadCurrentQuestion() {
        const question = interviewQuestions[this.currentQuestionIndex];
        
        const questionNumber = document.getElementById('questionNumber');
        if (questionNumber) {
            questionNumber.textContent = `问题 ${this.currentQuestionIndex + 1}/${interviewQuestions.length}`;
        }

        const currentQuestionTitle = document.getElementById('currentQuestionTitle');
        if (currentQuestionTitle) {
            currentQuestionTitle.textContent = question.title;
        }

        const questionText = document.getElementById('questionText');
        if (questionText) {
            questionText.textContent = question.question;
        }

        const conceptContent = document.getElementById('conceptContent');
        if (conceptContent) {
            conceptContent.innerHTML = `<p>${question.concept}</p>`;
        }

        const exampleContent = document.getElementById('exampleContent');
        if (exampleContent) {
            exampleContent.innerHTML = `<p>${question.example}</p>`;
        }

        document.querySelectorAll('.question-nav-item').forEach((item, index) => {
            item.classList.remove('active');
            if (parseInt(item.dataset.index) === this.currentQuestionIndex) {
                item.classList.add('active');
            }
        });

        const answer = this.interviewData.answers[this.currentQuestionIndex] || {};
        
        const knowledgeExperience = document.getElementById('knowledgeExperience');
        if (knowledgeExperience) {
            knowledgeExperience.value = answer.knowledgeExperience || '';
        }

        this.updateRatingDisplay(answer.rating || 0);

        const ratingSection = document.querySelector('.rating-section');
        if (ratingSection) {
            if (question.hasRating) {
                ratingSection.style.display = 'block';
            } else {
                ratingSection.style.display = 'none';
            }
        }

        this.updateButtonStates();
    }

    updateButtonStates() {
        const prevBtn = document.getElementById('prevBtn');
        const nextBtn = document.getElementById('nextBtn');
        const recordBtn = document.getElementById('recordBtn');
        const generateDescBtn = document.getElementById('generateDescBtn');

        if (prevBtn) {
            prevBtn.disabled = this.currentQuestionIndex === 0 || !this.isStarted;
        }

        if (nextBtn) {
            nextBtn.disabled = !this.isStarted;
            nextBtn.textContent = this.currentQuestionIndex === interviewQuestions.length - 1 ? '完成 ✓' : '下一题 ➡️';
        }

        if (recordBtn) {
            recordBtn.disabled = !this.isStarted;
        }

        if (generateDescBtn) {
            generateDescBtn.disabled = !this.isStarted;
        }
    }

    setRating(value) {
        document.querySelectorAll('input[name="rating"]').forEach(radio => {
            radio.checked = parseInt(radio.value) === value;
        });
        const ratingDesc = document.getElementById('ratingDesc');
        if (ratingDesc) {
            ratingDesc.textContent = ratingDescriptions[value] || '请选择评分';
        }
        this.saveCurrentAnswer();
    }

    updateRatingDisplay(value) {
        document.querySelectorAll('input[name="rating"]').forEach(radio => {
            radio.checked = parseInt(radio.value) === value;
        });
        const ratingDesc = document.getElementById('ratingDesc');
        if (ratingDesc) {
            ratingDesc.textContent = ratingDescriptions[value] || '请选择评分';
        }
    }

    saveCurrentAnswer() {
        const question = interviewQuestions[this.currentQuestionIndex];
        this.interviewData.answers[this.currentQuestionIndex] = {
            questionId: question.id,
            title: question.title,
            section: question.section,
            rating: this.getCurrentRating(),
            knowledgeExperience: document.getElementById('knowledgeExperience')?.value || '',
            priority: question.priority || null
        };

        document.querySelectorAll('.question-nav-item').forEach((item) => {
            if (parseInt(item.dataset.index) === this.currentQuestionIndex) {
                const answer = this.interviewData.answers[this.currentQuestionIndex];
                if (answer && (answer.knowledgeExperience || answer.rating)) {
                    item.classList.add('completed');
                }
            }
        });
    }

    getCurrentRating() {
        const checked = document.querySelector('input[name="rating"]:checked');
        return checked ? parseInt(checked.value) : 0;
    }

    goToQuestion(index) {
        if (!this.isStarted) {
            alert('请先点击「开始调研」按钮');
            return;
        }
        this.saveCurrentAnswer();
        this.currentQuestionIndex = index;
        this.loadCurrentQuestion();
    }

    prevQuestion() {
        if (this.currentQuestionIndex > 0) {
            this.saveCurrentAnswer();
            this.currentQuestionIndex--;
            this.loadCurrentQuestion();
        }
    }

    nextQuestion() {
        this.saveCurrentAnswer();
        
        if (this.currentQuestionIndex < interviewQuestions.length - 1) {
            this.currentQuestionIndex++;
            this.loadCurrentQuestion();
        } else {
            this.completeInterview();
        }
    }

    async generateDescription() {
        const question = interviewQuestions[this.currentQuestionIndex];
        const textarea = document.getElementById('knowledgeExperience');
        
        if (!textarea) return;
        
        const hasAudio = this.questionAudioData[this.currentQuestionIndex] && 
                        this.questionAudioData[this.currentQuestionIndex].chunks && 
                        this.questionAudioData[this.currentQuestionIndex].chunks.length > 0;

        if (this.apiKey && this.apiUrl && hasAudio) {
            try {
                await this.generateWithAI(question);
                return;
            } catch (error) {
                console.error('AI生成失败:', error);
                alert('AI生成失败，将使用模板生成。');
            }
        }
        
        this.generateTemplate(question);
    }

    async generateWithAI(question) {
        alert('注意：本示例未实现真实的语音转文字和大模型集成。\n\n需要实现：\n1. 语音转文字（使用OpenAI Whisper或其他STT服务）\n2. 大模型分析（根据文字内容生成描述和评分）\n\n当前使用模板生成。');
        
        this.generateTemplate(question);
    }

    generateTemplate(question) {
        const textarea = document.getElementById('knowledgeExperience');
        const hasAudio = this.questionAudioData[this.currentQuestionIndex] && 
                        this.questionAudioData[this.currentQuestionIndex].chunks && 
                        this.questionAudioData[this.currentQuestionIndex].chunks.length > 0;
        
        let generatedText = '';
        
        if (hasAudio) {
            generatedText = `【基于录音内容生成】\n\n` +
                `关于"${question.title}"的知识及经验描述：\n\n` +
                `根据访谈录音分析，员工的回答要点如下：\n\n` +
                `1. 知识掌握：\n` +
                `   - 熟悉${question.title}相关领域的基本概念和理论\n` +
                `   - 了解行业最佳实践和标准规范\n\n` +
                `2. 项目经验：\n` +
                `   - 在${this.interviewData.basicInfo.department || '公司'}期间参与过相关项目\n` +
                `   - 主要负责${question.title}相关的具体工作\n` +
                `   - 具备一定的实践经验和问题解决能力\n\n` +
                `3. 能力评估：\n` +
                `   - 能够独立完成常规任务\n` +
                `   - 在复杂问题上可能需要指导和支持`;
                
            if (question.hasRating) {
                this.setRating(3);
            }
        } else {
            generatedText = `【模板生成】\n\n` +
                `关于"${question.title}"的知识及经验描述：\n\n` +
                `在${this.interviewData.basicInfo.department || '公司'}工作期间，\n` +
                `我参与了${question.section}相关项目的工作。\n\n` +
                `主要职责和经验：\n` +
                `- 负责${question.title}相关的具体任务\n` +
                `- 熟悉${question.title}的基本概念和方法\n` +
                `- 参与过相关项目的实施和交付\n\n` +
                `技能水平：\n` +
                `- 能够在指导下完成相关工作\n` +
                `- 具备一定的问题分析和解决能力`;
        }
        
        textarea.value = generatedText;
        this.saveCurrentAnswer();
    }

    async toggleRecording() {
        if (!this.isRecording) {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                this.mediaRecorder = new MediaRecorder(stream);
                this.audioChunks = [];

                this.mediaRecorder.ondataavailable = (event) => {
                    this.audioChunks.push(event.data);
                    
                    if (this.isRecording) {
                        if (!this.questionAudioData[this.currentQuestionIndex]) {
                            this.questionAudioData[this.currentQuestionIndex] = {
                                chunks: [],
                                startTime: Date.now()
                            };
                        }
                        this.questionAudioData[this.currentQuestionIndex].chunks.push(event.data);
                    }
                };

                this.mediaRecorder.start(500);
                this.isRecording = true;
                this.recordingSeconds = 0;
                
                this.questionAudioData[this.currentQuestionIndex] = {
                    chunks: [],
                    startTime: Date.now()
                };
                
                const recordBtn = document.getElementById('recordBtn');
                if (recordBtn) {
                    recordBtn.textContent = '⏹️ 停止录音';
                }
                const recordingTime = document.getElementById('recordingTime');
                if (recordingTime) {
                    recordingTime.classList.add('recording');
                }
                
                this.recordingTimer = setInterval(() => {
                    this.recordingSeconds++;
                    const minutes = Math.floor(this.recordingSeconds / 60).toString().padStart(2, '0');
                    const seconds = (this.recordingSeconds % 60).toString().padStart(2, '0');
                    const rt = document.getElementById('recordingTime');
                    if (rt) {
                        rt.textContent = `${minutes}:${seconds}`;
                    }
                }, 1000);

            } catch (err) {
                alert('无法访问麦克风，请检查浏览器权限设置。\n\n注意：录音功能需要在 localhost 或 HTTPS 环境下使用。');
                console.error(err);
            }
        } else {
            this.stopRecording();
        }
    }

    async stopRecording() {
        if (this.mediaRecorder) {
            this.mediaRecorder.stop();
            this.isRecording = false;
            clearInterval(this.recordingTimer);
            const recordBtn = document.getElementById('recordBtn');
            if (recordBtn) {
                recordBtn.textContent = '🎙️ 开始录音';
            }
            const recordingTime = document.getElementById('recordingTime');
            if (recordingTime) {
                recordingTime.classList.remove('recording');
            }

            this.mediaRecorder.onstop = async () => {
                const audioBlob = new Blob(this.audioChunks, { type: 'audio/wav' });
                const employeeName = this.interviewData.basicInfo.employeeName || '未知员工';
                const dateStr = new Date().toISOString().slice(0, 10);
                const fileName = `${employeeName}_录音_${dateStr}.wav`;

                console.log('开始保存录音文件:', fileName);
                console.log('是否支持File System API:', !!window.showDirectoryPicker);

                try {
                    if (!window.showDirectoryPicker) {
                        throw new Error('浏览器不支持 File System Access API');
                    }
                    
                    console.log('请求选择目录...');
                    const directoryHandle = await window.showDirectoryPicker({
                        suggestedName: '访谈记录',
                        mode: 'readwrite'
                    });
                    console.log('已选择目录:', directoryHandle.name);

                    let employeeDir;
                    try {
                        employeeDir = await directoryHandle.getDirectoryHandle(employeeName, { create: true });
                    } catch {
                        employeeDir = await directoryHandle.createDirectory(employeeName);
                    }
                    console.log('员工目录:', employeeDir.name);

                    const fileHandle = await employeeDir.createFileHandle(fileName, { overwrite: true });
                    const writable = await fileHandle.createWritable();
                    await writable.write(audioBlob);
                    await writable.close();

                    alert(`录音文件已保存到：访谈记录/${employeeName}/${fileName}`);
                } catch (error) {
                    console.error('保存失败:', error.message);
                    const audioUrl = URL.createObjectURL(audioBlob);
                    const link = document.createElement('a');
                    link.href = audioUrl;
                    link.download = fileName;
                    link.click();
                    URL.revokeObjectURL(audioUrl);
                }
            };


            this.mediaRecorder.stream.getTracks().forEach(track => track.stop());
        }
    }

    async generateInterviewNote() {
        const basicInfo = this.interviewData.basicInfo;
        const answers = this.interviewData.answers;
        
        let note = `# 员工访谈纪要\n\n`;
        note += `## 一、基础信息\n\n`;
        note += `- 访谈日期：${basicInfo.interviewDate || ''}\n`;
        note += `- 员工姓名：${basicInfo.employeeName || ''}\n`;
        note += `- 所属部门：${basicInfo.department || ''}\n`;
        note += `- 职位/岗位：${basicInfo.position || ''}\n`;
        note += `- 入职时间：${basicInfo.joinDate || ''}\n`;
        note += `- 访谈人：${basicInfo.interviewer || ''}\n\n`;
        note += `---\n\n`;
        note += `## 二、访谈内容记录\n\n`;

        const sections = {};
        interviewQuestions.forEach((question, index) => {
            if (!sections[question.section]) {
                sections[question.section] = [];
            }
            sections[question.section].push({
                question,
                answer: answers[index] || {}
            });
        });

        let sectionNum = 1;
        for (const [sectionName, items] of Object.entries(sections)) {
            note += `### ${sectionNum}. ${sectionName}\n\n`;
            note += `| 问题 | 回答要点 | 评分 |\n`;
            note += `| ---- | -------- | ---- |\n`;
            
            items.forEach(item => {
                const rating = item.answer.rating || '';
                const content = item.answer.knowledgeExperience || '';
                note += `| ${item.question.title} | ${content} | ${rating} |\n`;
            });
            note += `\n`;
            sectionNum++;
        }

        note += `---\n\n## 三、综合评价\n\n`;
        note += `待补充...\n\n`;
        note += `评估人签字：_________  日期：_________\n`;
        
        this.interviewData.interviewNote = note;
    }

    saveInterview() {
        const record = {
            id: Date.now(),
            createdAt: new Date().toISOString(),
            basicInfo: this.interviewData.basicInfo,
            answers: this.interviewData.answers,
            interviewNote: this.interviewData.interviewNote,
            status: '已完成'
        };

        const records = JSON.parse(localStorage.getItem('interviewRecords') || '[]');
        records.unshift(record);
        localStorage.setItem('interviewRecords', JSON.stringify(records));

        alert(`访谈记录已保存！\n\n员工：${this.interviewData.basicInfo.employeeName || '未知'}\n请前往「管理记录」页面查看和导出。`);
        
        this.isStarted = false;
        this.currentQuestionIndex = 0;
        this.loadCurrentQuestion();
        
        document.getElementById('startBtn').style.display = 'block';
        document.getElementById('endBtn').style.display = 'none';
    }

    async completeInterview() {
        if (this.isRecording) {
            await this.stopRecording();
        }
        
        await this.generateInterviewNote();
        this.saveInterview();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    console.log('DOM loaded, creating app...');
    
    if (!window.showDirectoryPicker) {
        console.warn('⚠️ 您的浏览器不支持 File System Access API');
        console.warn('录音文件将保存到浏览器下载目录');
        alert('⚠️ 提示：您的浏览器不支持直接保存文件到指定目录\n\n录音文件将保存到浏览器默认下载目录。\n建议使用 Chrome 或 Edge 浏览器以获得更好的体验。');
    }
    
    new InterviewApp();
});
