(function () {
  const SINGLE_COUNT = 40;
  const MULTIPLE_COUNT = 20;
  const STORAGE_KEY = 'historyQuizWrongRecordsV1';
  const MARKED_STORAGE_KEY = 'historyQuizMarkedRecordsV1';
  const THEME_STORAGE_KEY = 'historyQuizThemePreferenceV1';
  const PRACTICE_SESSION_STORAGE_KEY = 'historyQuizPracticeSessionV1';
  const EXCLUDED_PRACTICE_STORAGE_KEY = 'historyQuizExcludedPracticeQuestionIdsV1';

  const state = {
    mode: '',
    paper: [],
    answers: {},
    currentIndex: 0,
    submitted: false,
    paperId: '',
    view: 'mode-select',
    practiceQuestion: null,
    practiceSource: 'all',
    practiceQueue: [],
    practiceRoundTotal: 0,
    practiceRoundIndex: 0,
    practiceAnswer: [],
    practiceSubmitted: false,
    practiceResultSaved: false,
    practiceStats: {
      done: 0,
      correct: 0,
      wrong: 0,
    },
  };

  const els = {
    pageTitle: document.getElementById('pageTitle'),
    modeSelectPanel: document.getElementById('modeSelectPanel'),
    modeSelectStats: document.getElementById('modeSelectStats'),
    modeExamEntry: document.getElementById('modeExamEntry'),
    modePracticeEntry: document.getElementById('modePracticeEntry'),
    modeWrongEntry: document.getElementById('modeWrongEntry'),
    modeMarkedEntry: document.getElementById('modeMarkedEntry'),
    modeExamMeta: document.getElementById('modeExamMeta'),
    modePracticeMeta: document.getElementById('modePracticeMeta'),
    modeWrongMeta: document.getElementById('modeWrongMeta'),
    modeMarkedMeta: document.getElementById('modeMarkedMeta'),
    examLayout: document.getElementById('examLayout'),
    errorBox: document.getElementById('errorBox'),
    summaryBar: document.getElementById('summaryBar'),
    questionPanel: document.getElementById('questionPanel'),
    resultPanel: document.getElementById('resultPanel'),
    historyPanel: document.getElementById('historyPanel'),
    bankPanel: document.getElementById('bankPanel'),
    markedPanel: document.getElementById('markedPanel'),
    excludedPanel: document.getElementById('excludedPanel'),
    changelogPanel: document.getElementById('changelogPanel'),
    answerCard: document.getElementById('answerCard'),
    sheetTitle: document.getElementById('sheetTitle'),
    sheetStats: document.getElementById('sheetStats'),
    homeBtn: document.getElementById('homeBtn'),
    examModeBtn: document.getElementById('examModeBtn'),
    practiceModeBtn: document.getElementById('practiceModeBtn'),
    excludedBtn: document.getElementById('excludedBtn'),
    newPaperBtn: document.getElementById('newPaperBtn'),
    bankBtn: document.getElementById('bankBtn'),
    markedBtn: document.getElementById('markedBtn'),
    changelogBtn: document.getElementById('changelogBtn'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    historyBtn: document.getElementById('historyBtn'),
    submitBtn: document.getElementById('submitBtn'),
  };

  function systemPrefersDark() {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  function loadThemePreference() {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) || '';
    } catch (error) {
      return '';
    }
  }

  function saveThemePreference(theme) {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch (error) {
      // Browsers can disable localStorage; the visual toggle should still work for this page load.
    }
  }

  function currentTheme() {
    return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  function updateThemeToggle() {
    const theme = currentTheme();
    els.themeToggleBtn.textContent = theme === 'dark' ? '日间模式' : '夜间模式';
    els.themeToggleBtn.setAttribute('aria-pressed', String(theme === 'dark'));
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    updateThemeToggle();
  }

  function initTheme() {
    applyTheme(window.QuizCore.resolveThemePreference(loadThemePreference(), systemPrefersDark()));
  }

  function toggleTheme() {
    const nextTheme = currentTheme() === 'dark' ? 'light' : 'dark';
    saveThemePreference(nextTheme);
    applyTheme(nextTheme);
  }

  function isEditableKeyboardTarget(target) {
    if (!target || !target.closest) return false;
    return Boolean(target.closest('input, textarea, select, button, a, [contenteditable="true"], [role="textbox"]'));
  }

  function showError(message) {
    els.errorBox.textContent = message;
    els.errorBox.classList.remove('hidden');
  }

  function clearError() {
    els.errorBox.textContent = '';
    els.errorBox.classList.add('hidden');
  }

  function getBankCounts() {
    const bank = window.QUESTION_BANK || { single: [], multiple: [] };
    return {
      single: Array.isArray(bank.single) ? bank.single.length : 0,
      multiple: Array.isArray(bank.multiple) ? bank.multiple.length : 0,
    };
  }

  function getWrongPracticeBank() {
    return window.QuizCore.buildWrongPracticeBank(loadWrongRecords());
  }

  function getWrongPracticeCount() {
    const bank = getWrongPracticeBank();
    return bank.single.length + bank.multiple.length;
  }

  function getMarkedCount() {
    return loadMarkedRecords().length;
  }

  function loadExcludedPracticeQuestionIds() {
    try {
      const parsed = JSON.parse(localStorage.getItem(EXCLUDED_PRACTICE_STORAGE_KEY) || '[]');
      const validQuestionIds = new Set(allBankQuestions().map((question) => question.id));
      return Array.from(new Set((Array.isArray(parsed) ? parsed : [])
        .filter((questionId) => typeof questionId === 'string' && validQuestionIds.has(questionId))));
    } catch (error) {
      return [];
    }
  }

  function saveExcludedPracticeQuestionIds(questionIds) {
    try {
      const uniqueQuestionIds = Array.from(new Set(questionIds));
      if (uniqueQuestionIds.length) localStorage.setItem(EXCLUDED_PRACTICE_STORAGE_KEY, JSON.stringify(uniqueQuestionIds));
      else localStorage.removeItem(EXCLUDED_PRACTICE_STORAGE_KEY);
    } catch (error) {
      // Ignore storage failures; the current practice session can still continue.
    }
  }

  function getAvailablePracticeBank() {
    return window.QuizCore.filterPracticeBank(window.QUESTION_BANK, loadExcludedPracticeQuestionIds());
  }

  function getAvailablePracticeCount() {
    const bank = getAvailablePracticeBank();
    return bank.single.length + bank.multiple.length;
  }

  function isPanelView() {
    return ['history', 'bank', 'marked', 'excluded', 'changelog'].includes(state.view);
  }

  function isWrongPractice() {
    return state.mode === 'practice' && state.practiceSource === 'wrong';
  }

  function practiceTitle() {
    return isWrongPractice() ? '错题重练' : '即时刷题';
  }

  function returnTargetName() {
    if (!state.mode) return '选择';
    return state.mode === 'practice' ? practiceTitle() : '试卷';
  }

  function currentPracticeBank() {
    return state.practiceSource === 'wrong' ? getWrongPracticeBank() : getAvailablePracticeBank();
  }

  function startPaper() {
    clearError();
    clearPracticeSession();
    try {
      state.mode = 'exam';
      state.paper = window.QuizCore.buildPaper(window.QUESTION_BANK, SINGLE_COUNT, MULTIPLE_COUNT);
      state.answers = {};
      state.currentIndex = 0;
      state.submitted = false;
      state.paperId = `paper-${Date.now()}`;
      state.view = 'quiz';
      render();
    } catch (error) {
      showError(error.message);
      renderEmpty();
    }
  }

  function startPracticeSession(source) {
    state.practiceSource = source || 'all';
    state.practiceStats = { done: 0, correct: 0, wrong: 0 };
    state.practiceQueue = [];
    state.practiceRoundTotal = 0;
    state.practiceRoundIndex = 0;
    drawNextPracticeQuestion();
  }

  function drawNextPracticeQuestion() {
    clearError();
    try {
      const draw = window.QuizCore.takePracticeQuestion(state.practiceQueue, currentPracticeBank());
      state.mode = 'practice';
      state.practiceQuestion = draw.question;
      state.practiceQueue = draw.queue;
      state.practiceRoundTotal = draw.roundTotal;
      state.practiceRoundIndex = draw.roundIndex;
      state.practiceAnswer = [];
      state.practiceSubmitted = false;
      state.practiceResultSaved = false;
      state.view = 'quiz';
      render();
    } catch (error) {
      showError(error.message);
      renderEmpty();
    }
  }

  function reshufflePracticeQuestions() {
    if (!confirm(`确定重新洗题吗？这会清空当前题目的选择，并重新打乱${practiceTitle()}。`)) return;
    clearError();
    try {
      state.mode = 'practice';
      state.practiceQueue = window.QuizCore.buildPracticeQueue(currentPracticeBank());
      state.practiceRoundTotal = state.practiceQueue.roundTotal || state.practiceQueue.length;
      state.practiceRoundIndex = 0;
      drawNextPracticeQuestion();
    } catch (error) {
      showError(error.message);
      renderEmpty();
    }
  }

  function renderEmpty() {
    const counts = getBankCounts();
    els.modeSelectPanel.classList.add('hidden');
    els.examLayout.classList.remove('hidden');
    els.summaryBar.innerHTML = `题库：单选 <strong>${counts.single}</strong> 道，多选 <strong>${counts.multiple}</strong> 道。`;
    els.questionPanel.innerHTML = '<h2>题库数量不足</h2><p>请先补充题库后再开始答题。</p>';
    els.answerCard.innerHTML = '';
    els.sheetTitle.textContent = '题库';
    els.sheetStats.textContent = '';
    els.resultPanel.classList.add('hidden');
    els.historyPanel.classList.add('hidden');
    els.bankPanel.classList.add('hidden');
    els.markedPanel.classList.add('hidden');
    els.excludedPanel.classList.add('hidden');
    els.changelogPanel.classList.add('hidden');
  }

  function currentQuestion() {
    return state.mode === 'practice' ? state.practiceQuestion : state.paper[state.currentIndex];
  }

  function clearPracticeSession() {
    try {
      localStorage.removeItem(PRACTICE_SESSION_STORAGE_KEY);
    } catch (error) {
      // Ignore storage failures; practice still works without persistence.
    }
  }

  function applyEmptyPracticeSession(source) {
    const empty = window.QuizCore.createEmptyPracticeSession(source);
    state.practiceSource = empty.source;
    state.practiceQuestion = empty.question;
    state.practiceQueue = empty.queue;
    state.practiceRoundTotal = empty.roundTotal;
    state.practiceRoundIndex = empty.roundIndex;
    state.practiceAnswer = empty.answer;
    state.practiceSubmitted = empty.submitted;
    state.practiceResultSaved = empty.resultSaved;
    state.practiceStats = empty.stats;
  }

  function savePracticeSession() {
    if (state.mode !== 'practice' || !state.practiceQuestion) return;
    const snapshot = window.QuizCore.createPracticeSessionSnapshot({
      source: state.practiceSource,
      question: state.practiceQuestion,
      queue: state.practiceQueue,
      roundTotal: state.practiceRoundTotal,
      roundIndex: state.practiceRoundIndex,
      answer: state.practiceAnswer,
      submitted: state.practiceSubmitted,
      resultSaved: state.practiceResultSaved,
      stats: state.practiceStats,
    });
    if (!snapshot) return;
    try {
      localStorage.setItem(PRACTICE_SESSION_STORAGE_KEY, JSON.stringify(snapshot));
    } catch (error) {
      // Ignore storage quota or privacy-mode failures.
    }
  }

  function loadPracticeSession() {
    try {
      const parsed = JSON.parse(localStorage.getItem(PRACTICE_SESSION_STORAGE_KEY) || 'null');
      if (!parsed) return null;
      const source = parsed.source === 'wrong' ? 'wrong' : 'all';
      const bank = source === 'wrong' ? getWrongPracticeBank() : getAvailablePracticeBank();
      return window.QuizCore.resolvePracticeSessionSnapshot(parsed, bank);
    } catch (error) {
      return null;
    }
  }

  function restorePracticeSession() {
    const restored = loadPracticeSession();
    if (!restored) {
      clearPracticeSession();
      return false;
    }
    state.mode = 'practice';
    state.practiceSource = restored.source;
    state.practiceQuestion = restored.question;
    state.practiceQueue = restored.queue;
    state.practiceRoundTotal = restored.roundTotal;
    state.practiceRoundIndex = restored.roundIndex;
    state.practiceAnswer = restored.answer;
    state.practiceSubmitted = restored.submitted;
    state.practiceResultSaved = restored.resultSaved;
    state.practiceStats = restored.stats;
    state.view = 'quiz';
    return true;
  }

  function selectedAnswer(question) {
    if (!question) return [];
    if (state.mode === 'practice') return window.QuizCore.normalizeAnswer(state.practiceAnswer);
    return window.QuizCore.normalizeAnswer(state.answers[question.id] || []);
  }

  function optionEntries(question) {
    return Object.keys(question.options)
      .sort()
      .map((key) => [key, question.options[key]]);
  }

  function setView(view) {
    state.view = view === 'quiz' && !state.mode ? 'mode-select' : view;
    render();
  }

  function setMode(mode) {
    if (mode === 'exam') {
      clearPracticeSession();
      if (!state.paper.length) startPaper();
      else {
        state.mode = 'exam';
        state.view = 'quiz';
        render();
      }
      return;
    }
    if (mode === 'wrong-practice') {
      startPracticeSession('wrong');
      return;
    }
    if (!state.practiceQuestion || state.practiceSource !== 'all') startPracticeSession('all');
    else {
      state.mode = 'practice';
      state.practiceSource = 'all';
      state.view = 'quiz';
      render();
    }
  }

  function render() {
    renderShellState();
    savePracticeSession();
    if (state.view === 'mode-select') {
      renderModeSelect();
      els.modeSelectPanel.classList.remove('hidden');
      els.examLayout.classList.add('hidden');
      els.resultPanel.classList.add('hidden');
      els.historyPanel.classList.add('hidden');
      els.bankPanel.classList.add('hidden');
      els.markedPanel.classList.add('hidden');
      els.excludedPanel.classList.add('hidden');
      els.changelogPanel.classList.add('hidden');
      return;
    }
    els.modeSelectPanel.classList.add('hidden');
    els.examLayout.classList.remove('hidden');
    renderSummary();
    renderAnswerCard();
    if (state.view === 'history') {
      renderHistory();
      els.questionPanel.classList.add('hidden');
      els.resultPanel.classList.add('hidden');
      els.historyPanel.classList.remove('hidden');
      els.bankPanel.classList.add('hidden');
      els.markedPanel.classList.add('hidden');
      els.excludedPanel.classList.add('hidden');
      els.changelogPanel.classList.add('hidden');
      return;
    }
    if (state.view === 'bank') {
      renderQuestionBank();
      els.questionPanel.classList.add('hidden');
      els.resultPanel.classList.add('hidden');
      els.historyPanel.classList.add('hidden');
      els.bankPanel.classList.remove('hidden');
      els.markedPanel.classList.add('hidden');
      els.excludedPanel.classList.add('hidden');
      els.changelogPanel.classList.add('hidden');
      return;
    }
    if (state.view === 'marked') {
      renderMarkedQuestions();
      els.questionPanel.classList.add('hidden');
      els.resultPanel.classList.add('hidden');
      els.historyPanel.classList.add('hidden');
      els.bankPanel.classList.add('hidden');
      els.markedPanel.classList.remove('hidden');
      els.excludedPanel.classList.add('hidden');
      els.changelogPanel.classList.add('hidden');
      return;
    }
    if (state.view === 'excluded') {
      renderExcludedQuestions();
      els.questionPanel.classList.add('hidden');
      els.resultPanel.classList.add('hidden');
      els.historyPanel.classList.add('hidden');
      els.bankPanel.classList.add('hidden');
      els.markedPanel.classList.add('hidden');
      els.excludedPanel.classList.remove('hidden');
      els.changelogPanel.classList.add('hidden');
      return;
    }
    if (state.view === 'changelog') {
      renderChangelog();
      els.questionPanel.classList.add('hidden');
      els.resultPanel.classList.add('hidden');
      els.historyPanel.classList.add('hidden');
      els.bankPanel.classList.add('hidden');
      els.markedPanel.classList.add('hidden');
      els.excludedPanel.classList.add('hidden');
      els.changelogPanel.classList.remove('hidden');
      return;
    }
    els.questionPanel.classList.remove('hidden');
    els.historyPanel.classList.add('hidden');
    els.bankPanel.classList.add('hidden');
    els.markedPanel.classList.add('hidden');
    els.excludedPanel.classList.add('hidden');
    els.changelogPanel.classList.add('hidden');
    if (state.mode === 'practice') renderPracticeQuestion();
    else renderExamQuestion();
    renderResultIfNeeded();
  }

  function renderShellState() {
    const isModeSelect = state.view === 'mode-select';
    const hasMode = Boolean(state.mode);
    els.pageTitle.textContent = isModeSelect
        ? '近代史选择题刷题'
      : state.view === 'history'
        ? '历史错题'
        : state.view === 'bank'
        ? '查看题库'
        : state.view === 'marked'
        ? '收藏栏'
        : state.view === 'excluded'
        ? '屏蔽题目'
        : state.view === 'changelog'
        ? '更新日志'
        : state.mode === 'practice'
        ? practiceTitle()
        : '模拟试卷刷题';
    els.homeBtn.classList.toggle('hidden', isModeSelect);
    els.examModeBtn.classList.toggle('hidden', isModeSelect);
    els.practiceModeBtn.classList.toggle('hidden', isModeSelect);
    els.newPaperBtn.classList.toggle('hidden', isModeSelect || !hasMode || isPanelView());
    els.bankBtn.classList.toggle('hidden', false);
    els.markedBtn.classList.toggle('hidden', false);
    els.changelogBtn.classList.toggle('hidden', false);
    els.historyBtn.classList.toggle('hidden', isModeSelect);
    els.examModeBtn.classList.toggle('active', state.mode === 'exam');
    els.practiceModeBtn.classList.toggle('active', state.mode === 'practice' && !isWrongPractice());
    els.bankBtn.classList.toggle('active', state.view === 'bank');
    els.markedBtn.classList.toggle('active', state.view === 'marked');
    els.excludedBtn.classList.toggle('active', state.view === 'excluded');
    els.changelogBtn.classList.toggle('active', state.view === 'changelog');
    els.newPaperBtn.textContent = state.mode === 'practice' ? '重新洗题' : '重新组卷';
    updateThemeToggle();
    els.submitBtn.classList.toggle('hidden', isModeSelect || !hasMode || state.mode === 'practice' || isPanelView());
  }

  function renderModeSelect() {
    const counts = getBankCounts();
    const wrongCount = getWrongPracticeCount();
    const markedCount = getMarkedCount();
    const excludedCount = loadExcludedPracticeQuestionIds().length;
    const availablePracticeCount = getAvailablePracticeCount();
    const examReady = counts.single >= SINGLE_COUNT && counts.multiple >= MULTIPLE_COUNT;
    const practiceReady = availablePracticeCount > 0;
    els.modeSelectStats.textContent = `题库现有：单选 ${counts.single} 道，多选 ${counts.multiple} 道；即时刷题已屏蔽 ${excludedCount} 道；历史错题 ${wrongCount} 道；收藏 ${markedCount} 道`;
    els.modeExamMeta.textContent = examReady ? '可开始模拟' : `需要至少 ${SINGLE_COUNT} 道单选和 ${MULTIPLE_COUNT} 道多选`;
    els.modePracticeMeta.textContent = practiceReady ? `可抽取 ${availablePracticeCount} 道` : '全部题目均已屏蔽，请先恢复';
    els.modeWrongMeta.textContent = wrongCount ? `可重练 ${wrongCount} 道` : '暂无错题';
    els.modeMarkedMeta.textContent = markedCount ? `已标记 ${markedCount} 道` : '暂无收藏';
    els.modeExamEntry.disabled = !examReady;
    els.modePracticeEntry.disabled = !practiceReady;
    els.modeWrongEntry.disabled = wrongCount === 0;
    els.modeExamEntry.classList.toggle('disabled', !examReady);
    els.modePracticeEntry.classList.toggle('disabled', !practiceReady);
    els.modeWrongEntry.classList.toggle('disabled', wrongCount === 0);
  }

  function renderSummary() {
    const counts = getBankCounts();
    if (state.view === 'bank') {
      const answered = allBankQuestions().filter((question) => answerStatusForQuestion(question).status !== 'not-picked').length;
      els.summaryBar.innerHTML = [
        `题库：单选 <strong>${counts.single}</strong>，多选 <strong>${counts.multiple}</strong>`,
        `本次有作答记录：<strong>${answered}</strong> 道`,
      ].join('<span class="sep">|</span>');
      els.sheetStats.textContent = `${counts.single + counts.multiple}`;
      els.historyBtn.textContent = '历史错题';
      return;
    }
    if (state.view === 'marked') {
      const markedCount = getMarkedCount();
      els.summaryBar.innerHTML = [
        `收藏栏：<strong>${markedCount}</strong> 道`,
        `题库：单选 <strong>${counts.single}</strong>，多选 <strong>${counts.multiple}</strong>`,
      ].join('<span class="sep">|</span>');
      els.sheetStats.textContent = `${markedCount}`;
      els.historyBtn.textContent = '历史错题';
      return;
    }
    if (state.view === 'excluded') {
      const excludedCount = loadExcludedPracticeQuestionIds().length;
      els.summaryBar.innerHTML = [
        `屏蔽题目：<strong>${excludedCount}</strong> 道`,
        `即时刷题可抽：<strong>${getAvailablePracticeCount()}</strong> 道`,
      ].join('<span class="sep">|</span>');
      els.sheetStats.textContent = `${excludedCount}`;
      els.historyBtn.textContent = '历史错题';
      return;
    }
    if (state.view === 'changelog') {
      els.summaryBar.innerHTML = '更新日志：<strong>同步读取 CHANGELOG.md</strong>';
      els.sheetStats.textContent = '';
      els.historyBtn.textContent = '历史错题';
      return;
    }
    if (!state.mode) {
      els.summaryBar.innerHTML = `题库：单选 <strong>${counts.single}</strong> 道，多选 <strong>${counts.multiple}</strong> 道。`;
      els.sheetStats.textContent = '';
      els.historyBtn.textContent = state.view === 'history' ? '返回选择' : '历史错题';
      return;
    }
    if (state.mode === 'practice') {
      const q = state.practiceQuestion;
      const wrongCount = getWrongPracticeCount();
      const sourceText = isWrongPractice()
        ? `错题：${wrongCount}`
        : `可抽：${getAvailablePracticeCount()}，已屏蔽：${loadExcludedPracticeQuestionIds().length}`;
      els.summaryBar.innerHTML = [
        `模式：<strong>${practiceTitle()}</strong>`,
        `已练：<strong>${state.practiceStats.done}</strong>`,
        `答对：<strong>${state.practiceStats.correct}</strong>`,
        `答错：<strong>${state.practiceStats.wrong}</strong>`,
        `本轮：<strong>${state.practiceRoundIndex}</strong>/${state.practiceRoundTotal || counts.single + counts.multiple}`,
        `剩余：<strong>${state.practiceQueue.length}</strong>`,
        sourceText,
        q ? `当前：${q.type === 'multiple' ? '多选题' : '单选题'}` : '当前：暂无题目',
      ].join('<span class="sep">|</span>');
      els.sheetStats.textContent = `${state.practiceRoundIndex}/${state.practiceRoundTotal || counts.single + counts.multiple}`;
      els.historyBtn.textContent = state.view === 'history' ? `返回${practiceTitle()}` : '历史错题';
      return;
    }

    const answered = state.paper.filter((question) => selectedAnswer(question).length > 0).length;
    const current = state.paper.length ? state.currentIndex + 1 : 0;
    els.summaryBar.innerHTML = [
      `当前：<strong>${current}</strong> / ${state.paper.length}`,
      `已答：<strong>${answered}</strong> / ${state.paper.length}`,
      `题库：单选 ${counts.single}，多选 ${counts.multiple}`,
      `组卷：前 40 单选，后 20 多选`,
    ].join('<span class="sep">|</span>');
    els.sheetStats.textContent = `${answered}/${state.paper.length}`;
    els.submitBtn.disabled = state.submitted || !state.paper.length;
    els.submitBtn.textContent = state.submitted ? '已交卷' : '交卷';
    els.historyBtn.textContent = state.view === 'history' ? '返回试卷' : '历史错题';
  }

  function renderExamQuestion() {
    const question = currentQuestion();
    if (!question) {
      els.questionPanel.innerHTML = '<h2>暂无试卷</h2>';
      return;
    }
    els.questionPanel.innerHTML = renderQuestionContent(question, {
      numberText: `第 ${state.currentIndex + 1} 题`,
      submitted: state.submitted,
      hint: question.type === 'multiple' ? '可选择多个选项' : '只选择一个选项',
      actions: `
        <button class="button light" type="button" data-action="prev">上一题</button>
        <button class="button light" type="button" data-action="next">下一题</button>
        ${renderMarkAction(question)}
        <button class="button ghost" type="button" data-action="clear">清空本题</button>
      `,
    });
  }

  function renderPracticeQuestion() {
    const question = state.practiceQuestion;
    if (!question) {
      els.questionPanel.innerHTML = '<h2>暂无题目</h2>';
      return;
    }
    const isMultiple = question.type === 'multiple';
    const status = state.practiceSubmitted ? window.QuizCore.classifyAnswer(question, state.practiceAnswer) : '';
    const feedback = state.practiceSubmitted ? `
      <div class="instant-feedback ${status}">
        <strong>${status === 'correct' ? '回答正确' : status === 'wrong' ? '回答错误' : '本题未作答'}</strong>
        <span>正确答案：${formatAnswer(question.answer, question.options)}</span>
      </div>
    ` : '';
    const removeWrongAction = state.practiceSubmitted && isWrongPractice() && status === 'correct' && isQuestionInWrongRecords(question.id)
      ? '<button class="button light" type="button" data-action="remove-current-wrong">移出错题库</button>'
      : '';
    const excludePracticeAction = !isWrongPractice()
      ? '<button class="button ghost" type="button" data-action="exclude-practice-question">屏蔽此题</button>'
      : '';
    const actions = state.practiceSubmitted ? `
      <button class="button primary" type="button" data-action="practice-next">下一题</button>
      ${removeWrongAction}
      ${renderMarkAction(question)}
      ${excludePracticeAction}
      <button class="button ghost" type="button" data-action="practice-reshuffle">重新洗题</button>
      <button class="button ghost" type="button" data-action="clear-practice-session">清除保存进度</button>
      <button class="button light" type="button" data-action="history">查看历史错题</button>
    ` : `
      ${isMultiple ? '<button class="button primary" type="button" data-action="practice-submit">提交本题</button>' : ''}
      ${renderMarkAction(question)}
      <button class="button ghost" type="button" data-action="practice-skip">换一题</button>
      ${excludePracticeAction}
      <button class="button ghost" type="button" data-action="practice-reshuffle">重新洗题</button>
      <button class="button ghost" type="button" data-action="clear-practice-session">清除保存进度</button>
      <button class="button ghost" type="button" data-action="clear">清空本题</button>
    `;
    els.questionPanel.innerHTML = renderQuestionContent(question, {
      numberText: state.practiceRoundTotal ? `${practiceTitle()} ${state.practiceRoundIndex}/${state.practiceRoundTotal}` : practiceTitle(),
      submitted: state.practiceSubmitted,
      hint: isMultiple ? '多选题：选完后点击“提交本题”' : '单选题：选择后立即判定',
      actions,
      feedback,
    });
  }

  function renderQuestionContent(question, config) {
    const answer = selectedAnswer(question);
    const typeName = question.type === 'multiple' ? '多选题' : '单选题';
    const optionHtml = optionEntries(question).map(([label, text]) => {
      const isSelected = answer.includes(label);
      const isCorrect = question.answer.includes(label);
      const isWrongPick = config.submitted && isSelected && !isCorrect;
      const classes = ['option'];
      if (isSelected) classes.push('selected');
      if (config.submitted && isCorrect) classes.push('correct-answer');
      if (isWrongPick) classes.push('wrong-answer');
      return `<button class="${classes.join(' ')}" type="button" data-option="${label}">
        <span class="option-letter">${label}</span>
        <span class="option-text">${escapeHtml(text)}</span>
      </button>`;
    }).join('');

    return `
      <div class="question-meta">
        <span class="badge ${question.type === 'multiple' ? 'multi' : ''}">${config.numberText} · ${typeName}</span>
        <span class="muted">${config.hint}</span>
      </div>
      <h2 class="question-title">${escapeHtml(question.question)}</h2>
      <div class="options">${optionHtml}</div>
      ${config.feedback || ''}
      <div class="question-actions">${config.actions}</div>
    `;
  }

  function renderAnswerCard() {
    els.answerCard.classList.toggle('stat-card-grid', state.mode === 'practice');
    if (state.view === 'bank') {
      const counts = getBankCounts();
      els.sheetTitle.textContent = '题库统计';
      els.answerCard.innerHTML = `
        <div class="practice-stat"><span>单选</span><strong>${counts.single}</strong></div>
        <div class="practice-stat"><span>多选</span><strong>${counts.multiple}</strong></div>
        <div class="practice-stat"><span>总题</span><strong>${counts.single + counts.multiple}</strong></div>
      `;
      return;
    }
    if (state.view === 'marked') {
      els.sheetTitle.textContent = '收藏统计';
      els.answerCard.innerHTML = `
        <div class="practice-stat"><span>收藏</span><strong>${getMarkedCount()}</strong></div>
        <button class="button light compact-action" type="button" data-action="bank">查看题库</button>
        <button class="button light compact-action" type="button" data-action="history">历史错题</button>
      `;
      return;
    }
    if (state.view === 'excluded') {
      const excludedCount = loadExcludedPracticeQuestionIds().length;
      els.sheetTitle.textContent = '屏蔽统计';
      els.answerCard.innerHTML = `
        <div class="practice-stat"><span>已屏蔽</span><strong>${excludedCount}</strong></div>
        <div class="practice-stat"><span>可抽取</span><strong>${getAvailablePracticeCount()}</strong></div>
        ${excludedCount ? '<button class="button ghost compact-action" type="button" data-action="restore-all-excluded">全部恢复</button>' : ''}
        <button class="button light compact-action" type="button" data-action="mode-select">选择模式</button>
      `;
      return;
    }
    if (state.view === 'changelog') {
      els.sheetTitle.textContent = '项目记录';
      els.answerCard.innerHTML = `
        <button class="button light compact-action" type="button" data-action="bank">查看题库</button>
        <button class="button light compact-action" type="button" data-action="marked">收藏栏</button>
        <button class="button light compact-action" type="button" data-action="mode-select">选择模式</button>
      `;
      return;
    }
    if (!state.mode) {
      els.sheetTitle.textContent = '刷题模式';
      els.answerCard.innerHTML = `
        <button class="button light compact-action" type="button" data-action="mode-select">选择模式</button>
        <button class="button light compact-action" type="button" data-action="bank">查看题库</button>
        <button class="button light compact-action" type="button" data-action="marked">收藏栏</button>
      `;
      return;
    }
    if (state.mode === 'practice') {
      els.sheetTitle.textContent = `${practiceTitle()}统计`;
      els.answerCard.innerHTML = `
        <div class="practice-stat"><span>已练</span><strong>${state.practiceStats.done}</strong></div>
        <div class="practice-stat"><span>答对</span><strong>${state.practiceStats.correct}</strong></div>
        <div class="practice-stat"><span>答错</span><strong>${state.practiceStats.wrong}</strong></div>
        <div class="practice-stat"><span>本轮</span><strong>${state.practiceRoundIndex}</strong></div>
        <div class="practice-stat"><span>剩余</span><strong>${state.practiceQueue.length}</strong></div>
        <button class="button ghost compact-action" type="button" data-action="clear-practice-session">清除保存进度</button>
      `;
      return;
    }

    els.sheetTitle.textContent = '答题卡';
    els.answerCard.innerHTML = state.paper.map((question, index) => {
      const classes = ['card-button'];
      const answer = selectedAnswer(question);
      if (index === state.currentIndex && state.view !== 'history') classes.push('current');
      if (answer.length) classes.push('answered');
      if (state.submitted) {
        if (!answer.length) classes.push('unanswered');
        else if (window.QuizCore.answersEqual(answer, question.answer)) classes.push('correct');
        else classes.push('wrong');
      }
      return `<button class="${classes.join(' ')}" type="button" data-index="${index}">${index + 1}</button>`;
    }).join('');
  }

  function renderResultIfNeeded() {
    if (state.mode === 'practice' || !state.submitted) {
      els.resultPanel.classList.add('hidden');
      return;
    }
    const groups = window.QuizCore.classifyPaper(state.paper, state.answers);
    els.resultPanel.classList.remove('hidden');
    els.resultPanel.innerHTML = `
      <h2>交卷结果</h2>
      <div class="result-grid">
        <div class="result-stat">总题数<strong>${state.paper.length}</strong></div>
        <div class="result-stat">答对<strong>${groups.correct.length}</strong></div>
        <div class="result-stat">答错<strong>${groups.wrong.length}</strong></div>
        <div class="result-stat">未作答<strong>${groups.unanswered.length}</strong></div>
      </div>
      <div class="question-actions">
        <button class="button light" type="button" data-action="history">查看历史错题</button>
        <button class="button primary" type="button" data-action="new">重新组卷</button>
      </div>
      <div class="wrong-list">
        <h3 class="section-title">答错题目</h3>
        ${groups.wrong.map(renderReviewCard).join('') || '<p>本次没有答错题目。</p>'}
        <h3 class="section-title">未作答题目</h3>
        ${groups.unanswered.map(renderUnansweredCard).join('') || '<p>本次没有未作答题目。</p>'}
      </div>
    `;
  }

  function renderHistory() {
    const records = loadWrongRecords();
    els.historyPanel.innerHTML = `
      <div class="question-meta">
        <h2>历史错题</h2>
        <span class="muted">共 ${records.length} 条记录</span>
      </div>
      <div class="question-actions">
        <button class="button light" type="button" data-action="back">返回${returnTargetName()}</button>
        <button class="button light" type="button" data-action="marked">收藏栏</button>
        <button class="button ghost" type="button" data-action="clear-history">一键清空错题</button>
      </div>
      <div class="history-list">${records.map(renderHistoryCard).join('') || '<p>还没有历史错题。</p>'}</div>
    `;
  }

  function renderMarkedQuestions() {
    const records = loadMarkedRecords();
    els.markedPanel.innerHTML = `
      <div class="question-meta">
        <h2>收藏栏</h2>
        <span class="muted">共 ${records.length} 道已标记题目</span>
      </div>
      <div class="question-actions">
        <button class="button light" type="button" data-action="back">返回${returnTargetName()}</button>
        <button class="button light" type="button" data-action="bank">查看题库</button>
        <button class="button light" type="button" data-action="history">历史错题</button>
        <button class="button ghost" type="button" data-action="clear-marked">一键清空收藏</button>
      </div>
      <div class="marked-list">${records.map(renderMarkedCard).join('') || '<p>还没有收藏题目。刷题或查看题库时可以点击“标记题目”。</p>'}</div>
    `;
  }

  function renderExcludedQuestions() {
    const questions = loadExcludedPracticeQuestionIds()
      .map(findBankQuestionById)
      .filter(Boolean);
    els.excludedPanel.innerHTML = `
      <div class="question-meta">
        <h2>屏蔽题目</h2>
        <span class="muted">共 ${questions.length} 道；仅影响当前浏览器的即时刷题</span>
      </div>
      <div class="question-actions">
        <button class="button light" type="button" data-action="back">返回${returnTargetName()}</button>
        ${questions.length ? '<button class="button ghost" type="button" data-action="restore-all-excluded">全部恢复</button>' : ''}
      </div>
      <div class="marked-list">${questions.map(renderExcludedCard).join('') || '<p>还没有屏蔽题目。即时刷题时可点击“屏蔽此题”。</p>'}</div>
    `;
  }

  function allBankQuestions() {
    const bank = window.QUESTION_BANK || { single: [], multiple: [] };
    const single = Array.isArray(bank.single) ? bank.single : [];
    const multiple = Array.isArray(bank.multiple) ? bank.multiple : [];
    return single.concat(multiple);
  }

  function findBankQuestionById(questionId) {
    return allBankQuestions().find((question) => question.id === questionId) || null;
  }

  function questionForStoredRecord(record) {
    if (!record) return null;
    return findBankQuestionById(record.questionId) || window.QuizCore.questionFromStoredRecord(record);
  }

  function questionForAction(questionId) {
    if (!questionId) return currentQuestion();
    const liveQuestion = findBankQuestionById(questionId);
    if (liveQuestion) return liveQuestion;
    const markedRecord = loadMarkedRecords().find((record) => record.questionId === questionId);
    if (markedRecord) return questionForStoredRecord(markedRecord);
    const wrongRecord = loadWrongRecords().find((record) => record.questionId === questionId);
    if (wrongRecord) return questionForStoredRecord(wrongRecord);
    return null;
  }

  function isQuestionMarked(questionId) {
    return loadMarkedRecords().some((record) => record.questionId === questionId);
  }

  function isQuestionInWrongRecords(questionId) {
    return loadWrongRecords().some((record) => record.questionId === questionId);
  }

  function answerStatusForQuestion(question) {
    if (!question) return { status: 'not-picked', label: '本次未抽到', userAnswer: [] };
    if (state.mode === 'exam') {
      const paperQuestion = state.paper.find((item) => item.id === question.id);
      if (!paperQuestion) return { status: 'not-picked', label: '本次未抽到', userAnswer: [] };
      const userAnswer = selectedAnswer(paperQuestion);
      if (!userAnswer.length) return { status: 'unanswered', label: '本次未作答', userAnswer };
      const isCorrect = window.QuizCore.answersEqual(userAnswer, paperQuestion.answer);
      return { status: isCorrect ? 'correct' : 'wrong', label: isCorrect ? '本次答对' : '本次答错', userAnswer };
    }
    if (state.mode === 'practice' && state.practiceQuestion && state.practiceQuestion.id === question.id) {
      const userAnswer = selectedAnswer(state.practiceQuestion);
      if (!state.practiceSubmitted) {
        return { status: userAnswer.length ? 'answered' : 'unanswered', label: userAnswer.length ? '已选择，未提交' : '当前题未作答', userAnswer };
      }
      const status = window.QuizCore.classifyAnswer(state.practiceQuestion, userAnswer);
      const label = status === 'correct' ? '本题答对' : status === 'wrong' ? '本题答错' : '当前题未作答';
      return { status, label, userAnswer };
    }
    return { status: 'not-picked', label: '本次未抽到', userAnswer: [] };
  }

  function renderQuestionBank() {
    const questions = allBankQuestions();
    const counts = getBankCounts();
    const answered = questions.filter((question) => answerStatusForQuestion(question).status !== 'not-picked').length;
    els.bankPanel.innerHTML = `
      <div class="question-meta">
        <h2>查看题库</h2>
        <span class="muted">共 ${questions.length} 道，单选 ${counts.single} 道，多选 ${counts.multiple} 道</span>
      </div>
      <div class="question-actions bank-tabs">
        <button class="button light active-filter" type="button" data-bank-filter="all">全部</button>
        <button class="button light" type="button" data-bank-filter="single">单选</button>
        <button class="button light" type="button" data-bank-filter="multiple">多选</button>
        <button class="button light" type="button" data-action="marked">收藏栏</button>
        <button class="button ghost" type="button" data-action="back">返回${returnTargetName()}</button>
      </div>
      <div class="bank-search-row">
        <input class="bank-search-input" type="search" data-bank-search placeholder="搜索题干、选项或答案" autocomplete="off">
        <span class="muted" data-bank-search-meta>当前显示 ${questions.length} 道</span>
      </div>
      <p class="muted">本次有作答记录 ${answered} 道；未抽到的题会显示为“本次未抽到”。</p>
      <div class="bank-list">${questions.map(renderBankCard).join('')}</div>
    `;
  }

  function normalizeSearchText(value) {
    return String(value || '').normalize('NFKC').toLowerCase().replace(/\s+/g, '');
  }

  function applyBankFilters() {
    const activeFilter = document.querySelector('[data-bank-filter].active-filter');
    const filter = activeFilter ? activeFilter.dataset.bankFilter : 'all';
    const searchInput = document.querySelector('[data-bank-search]');
    const query = normalizeSearchText(searchInput ? searchInput.value : '');
    const cards = Array.from(document.querySelectorAll('[data-bank-type]'));
    let visibleCount = 0;
    cards.forEach((card) => {
      const typeMatches = filter === 'all' || card.dataset.bankType === filter;
      const textMatches = !query || normalizeSearchText(card.textContent).includes(query);
      const isVisible = typeMatches && textMatches;
      card.classList.toggle('hidden', !isVisible);
      if (isVisible) visibleCount += 1;
    });
    const meta = document.querySelector('[data-bank-search-meta]');
    if (meta) meta.textContent = `当前显示 ${visibleCount} 道`;
  }

  async function renderChangelog() {
    if (els.changelogPanel.dataset.loaded === 'true') return;
    els.changelogPanel.dataset.loaded = 'loading';
    els.changelogPanel.innerHTML = `
      <div class="question-meta">
        <h2>更新日志</h2>
        <span class="muted">正在读取 CHANGELOG.md</span>
      </div>
    `;
    try {
      const response = await fetch(`CHANGELOG.md?v=${Date.now()}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const markdown = await response.text();
      els.changelogPanel.dataset.loaded = 'true';
      els.changelogPanel.innerHTML = `
        <div class="question-meta">
          <h2>更新日志</h2>
          <span class="muted">内容来自 CHANGELOG.md</span>
        </div>
        <div class="question-actions">
          <button class="button ghost" type="button" data-action="back">返回${returnTargetName()}</button>
        </div>
        ${renderChangelogMarkdown(markdown)}
      `;
    } catch (error) {
      els.changelogPanel.dataset.loaded = 'false';
      els.changelogPanel.innerHTML = `
        <div class="question-meta">
          <h2>更新日志</h2>
          <span class="muted">读取失败</span>
        </div>
        <p class="muted">当前浏览器没有读取本地 CHANGELOG.md 的权限。部署到网站或通过本地服务器打开后会自动同步显示。</p>
        <div class="question-actions">
          <button class="button ghost" type="button" data-action="back">返回${returnTargetName()}</button>
        </div>
      `;
    }
  }

  function renderChangelogMarkdown(markdown) {
    const sections = [];
    let current = null;
    markdown.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('# 更新日志')) return;
      if (trimmed.startsWith('## ')) {
        current = { title: trimmed.replace(/^##\s+/, ''), items: [] };
        sections.push(current);
        return;
      }
      if (trimmed.startsWith('- ') && current) {
        current.items.push(trimmed.replace(/^-\s+/, ''));
      }
    });
    if (!sections.length) return '<p class="muted">暂无更新记录。</p>';
    return `
      <div class="changelog-list">
        ${sections.map((section) => `
          <article class="changelog-card">
            <h3>${escapeHtml(section.title)}</h3>
            <ul>
              ${section.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('') || '<li>暂无记录</li>'}
            </ul>
          </article>
        `).join('')}
      </div>
    `;
  }

  function renderBankCard(question, index) {
    const status = answerStatusForQuestion(question);
    const typeName = question.type === 'multiple' ? '多选题' : '单选题';
    const optionHtml = optionEntries(question).map(([label, text]) => {
      const isCorrect = question.answer.includes(label);
      const isUserPick = status.userAnswer.includes(label);
      const classes = ['bank-option'];
      if (isCorrect) classes.push('correct-answer');
      if (isUserPick && !isCorrect) classes.push('wrong-answer');
      if (isUserPick) classes.push('selected');
      return `<li class="${classes.join(' ')}"><strong>${label}.</strong> ${escapeHtml(text)}</li>`;
    }).join('');
    return `
      <article class="bank-card" data-bank-type="${question.type}">
        <div class="bank-card-head">
          <span class="badge ${question.type === 'multiple' ? 'multi' : ''}">${index + 1} · ${typeName}</span>
          <span class="status-pill ${status.status}">${status.label}</span>
        </div>
        <h3>${escapeHtml(question.question)}</h3>
        <ul class="bank-options">${optionHtml}</ul>
        <p>正确答案：${formatAnswer(question.answer, question.options)}</p>
        <p>你的答案：${formatAnswer(status.userAnswer, question.options) || '暂无'}</p>
        <div class="question-actions">${renderMarkAction(question)}</div>
      </article>
    `;
  }

  function renderMarkedCard(record) {
    const question = questionForStoredRecord(record);
    const typeName = question.type === 'multiple' ? '多选题' : '单选题';
    const optionHtml = optionEntries(question).map(([label, text]) => {
      const isCorrect = question.answer.includes(label);
      const classes = ['bank-option'];
      if (isCorrect) classes.push('correct-answer');
      return `<li class="${classes.join(' ')}"><strong>${label}.</strong> ${escapeHtml(text)}</li>`;
    }).join('');
    return `
      <article class="marked-card">
        <div class="bank-card-head">
          <span class="badge ${question.type === 'multiple' ? 'multi' : ''}">${typeName}</span>
          <span class="status-pill answered">标记于 ${formatDate(record.markedAt)}</span>
        </div>
        <h3>${escapeHtml(question.question)}</h3>
        <ul class="bank-options">${optionHtml}</ul>
        <p>正确答案：${formatAnswer(question.answer, question.options)}</p>
        <div class="question-actions">${renderMarkAction(question)}</div>
      </article>
    `;
  }

  function renderExcludedCard(question) {
    const typeName = question.type === 'multiple' ? '多选题' : '单选题';
    const optionHtml = optionEntries(question)
      .map(([label, text]) => `<li class="bank-option"><strong>${label}.</strong> ${escapeHtml(text)}</li>`)
      .join('');
    return `
      <article class="marked-card">
        <div class="bank-card-head">
          <span class="badge ${question.type === 'multiple' ? 'multi' : ''}">${typeName}</span>
          <span class="status-pill unanswered">即时刷题已屏蔽</span>
        </div>
        <h3>${escapeHtml(question.question)}</h3>
        <ul class="bank-options">${optionHtml}</ul>
        <p>正确答案：${formatAnswer(question.answer, question.options)}</p>
        <div class="question-actions">
          <button class="button light" type="button" data-action="restore-excluded" data-question-id="${escapeHtml(question.id)}">恢复此题</button>
        </div>
      </article>
    `;
  }

  function renderMarkAction(question) {
    if (!question || !question.id) return '';
    const marked = isQuestionMarked(question.id);
    return `<button class="button ${marked ? 'light' : 'ghost'}" type="button" data-action="toggle-mark" data-question-id="${escapeHtml(question.id)}">${marked ? '取消标记' : '标记题目'}</button>`;
  }

  function renderReviewCard(question) {
    return `
      <article class="review-card">
        <h3>${escapeHtml(question.question)}</h3>
        <p>你的答案：${formatAnswer(selectedAnswer(question), question.options) || '未作答'}</p>
        <p>正确答案：${formatAnswer(question.answer, question.options)}</p>
        <div class="question-actions">${renderMarkAction(question)}</div>
      </article>
    `;
  }

  function renderUnansweredCard(question) {
    return `
      <article class="review-card unanswered-card">
        <h3>${escapeHtml(question.question)}</h3>
        <p>状态：未作答</p>
        <p>正确答案：${formatAnswer(question.answer, question.options)}</p>
        <div class="question-actions">${renderMarkAction(question)}</div>
      </article>
    `;
  }

  function renderHistoryCard(record) {
    const question = questionForStoredRecord(record);
    return `
      <article class="review-card">
        <h3>${escapeHtml(record.question)}</h3>
        <p>题型：${record.type === 'multiple' ? '多选题' : '单选题'} · 时间：${formatDate(record.answeredAt)}</p>
        <p>你的答案：${formatAnswer(record.userAnswer, record.options) || '未作答'}</p>
        <p>正确答案：${formatAnswer(record.correctAnswer, record.options)}</p>
        <div class="question-actions">
          ${renderMarkAction(question)}
          <button class="button ghost" type="button" data-action="remove-wrong" data-question-id="${escapeHtml(record.questionId)}">移出错题库</button>
        </div>
      </article>
    `;
  }

  function chooseOption(label) {
    const question = currentQuestion();
    if (!question) return;
    if (state.mode === 'practice') {
      choosePracticeOption(question, label);
      return;
    }
    if (state.submitted) return;
    const answer = selectedAnswer(question);
    if (question.type === 'single') {
      state.answers[question.id] = [label];
    } else if (answer.includes(label)) {
      state.answers[question.id] = answer.filter((item) => item !== label);
    } else {
      state.answers[question.id] = answer.concat(label).sort();
    }
    render();
  }

  function choosePracticeOption(question, label) {
    if (state.practiceSubmitted) return;
    const answer = selectedAnswer(question);
    if (question.type === 'single') {
      state.practiceAnswer = [label];
      submitPracticeAnswer();
    } else if (answer.includes(label)) {
      state.practiceAnswer = answer.filter((item) => item !== label);
      render();
    } else {
      state.practiceAnswer = answer.concat(label).sort();
      render();
    }
  }

  function submitPracticeAnswer() {
    if (state.practiceSubmitted || !state.practiceQuestion) return;
    state.practiceSubmitted = true;
    recordPracticeResult();
    render();
  }

  function recordPracticeResult() {
    if (state.practiceResultSaved || !state.practiceQuestion) return;
    const status = window.QuizCore.classifyAnswer(state.practiceQuestion, state.practiceAnswer);
    if (status === 'unanswered') return;
    state.practiceStats.done += 1;
    if (status === 'correct') state.practiceStats.correct += 1;
    if (status === 'wrong') {
      state.practiceStats.wrong += 1;
      if (!isWrongPractice()) {
        saveWrongRecords([window.QuizCore.createWrongRecord({
          paperId: `practice-${Date.now()}`,
          question: state.practiceQuestion,
          userAnswer: state.practiceAnswer,
        })]);
      }
    }
    state.practiceResultSaved = true;
  }

  function move(delta) {
    if (!state.paper.length) return;
    state.currentIndex = Math.max(0, Math.min(state.paper.length - 1, state.currentIndex + delta));
    setView('quiz');
  }

  function submitPaper() {
    if (state.mode !== 'exam' || state.submitted || !state.paper.length) return;
    state.submitted = true;
    const wrongRecords = window.QuizCore.createWrongRecordsForPaper({
      paperId: state.paperId,
      paper: state.paper,
      answers: state.answers,
    });
    saveWrongRecords(wrongRecords);
    setView('quiz');
  }

  function handleEnterShortcut(event) {
    if (event.key !== 'Enter' || event.isComposing || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const action = window.QuizCore.resolveEnterKeyAction({
      key: event.key,
      view: state.view,
      mode: state.mode,
      hasMode: Boolean(state.mode),
      isPanelView: isPanelView(),
      isEditableTarget: isEditableKeyboardTarget(event.target),
      submitted: state.submitted,
      practiceSubmitted: state.practiceSubmitted,
    });
    if (action === 'none') return;
    event.preventDefault();
    if (action === 'exam-next') move(1);
    if (action === 'practice-submit') submitPracticeAnswer();
    if (action === 'practice-next') drawNextPracticeQuestion();
  }

  function saveWrongRecords(records) {
    if (!records.length) return;
    const history = records.concat(loadWrongRecords());
    writeWrongRecords(history);
  }

  function writeWrongRecords(records) {
    if (records.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    else localStorage.removeItem(STORAGE_KEY);
  }

  function loadWrongRecords() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return window.QuizCore.syncStoredRecordsWithBank(Array.isArray(parsed) ? parsed : [], window.QUESTION_BANK);
    } catch (error) {
      return [];
    }
  }

  function removeWrongRecordsByQuestion(questionId) {
    if (!questionId) return;
    const records = window.QuizCore.removeRecordsForQuestion(loadWrongRecords(), questionId);
    writeWrongRecords(records);
    if (isWrongPractice()) {
      state.practiceQueue = state.practiceQueue.filter((question) => question.id !== questionId);
      state.practiceRoundTotal = Math.max(state.practiceRoundIndex, state.practiceRoundIndex + state.practiceQueue.length);
    }
    render();
  }

  function clearWrongHistory() {
    if (!confirm('确定清空历史错题记录吗？')) return;
    localStorage.removeItem(STORAGE_KEY);
    if (isWrongPractice()) {
      clearPracticeSession();
      applyEmptyPracticeSession('wrong');
      state.mode = '';
      state.view = 'mode-select';
    }
    render();
  }

  function clearSavedPracticeProgress() {
    if (!confirm(`确定清除${practiceTitle()}保存进度吗？当前练习统计和本轮题目会重置。`)) return;
    clearPracticeSession();
    applyEmptyPracticeSession(state.practiceSource);
    state.mode = '';
    state.view = 'mode-select';
    render();
  }

  function excludeCurrentPracticeQuestion() {
    const question = state.practiceQuestion;
    if (state.mode !== 'practice' || isWrongPractice() || !question || !question.id) return;
    if (getAvailablePracticeCount() <= 1) {
      alert('即时刷题至少需要保留一道题。你可以先进入“屏蔽题目”恢复题目。');
      return;
    }
    if (!confirm('确定屏蔽这道题吗？屏蔽后即时刷题不会再抽到它，你可以随时进入顶部的“屏蔽题目”重新启用。')) return;
    saveExcludedPracticeQuestionIds(loadExcludedPracticeQuestionIds().concat(question.id));
    drawNextPracticeQuestion();
  }

  function restoreExcludedPracticeQuestions() {
    const excludedCount = loadExcludedPracticeQuestionIds().length;
    if (!excludedCount) return;
    if (!confirm(`确定恢复全部 ${excludedCount} 道屏蔽题目吗？它们会在下一轮或重新洗题后再次出现。`)) return;
    saveExcludedPracticeQuestionIds([]);
    render();
  }

  function restoreExcludedPracticeQuestion(questionId) {
    if (!questionId) return;
    saveExcludedPracticeQuestionIds(loadExcludedPracticeQuestionIds().filter((item) => item !== questionId));
    render();
  }

  function loadMarkedRecords() {
    try {
      const parsed = JSON.parse(localStorage.getItem(MARKED_STORAGE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      return [];
    }
  }

  function saveMarkedRecords(records) {
    if (records.length) localStorage.setItem(MARKED_STORAGE_KEY, JSON.stringify(records));
    else localStorage.removeItem(MARKED_STORAGE_KEY);
  }

  function clearMarkedRecords() {
    if (!confirm('确定清空全部收藏题目吗？')) return;
    localStorage.removeItem(MARKED_STORAGE_KEY);
    render();
  }

  function markQuestion(question) {
    if (!question || !question.id || isQuestionMarked(question.id)) return;
    const records = loadMarkedRecords();
    saveMarkedRecords([window.QuizCore.createMarkedRecord({ question })].concat(records));
  }

  function unmarkQuestion(questionId) {
    saveMarkedRecords(window.QuizCore.removeRecordsForQuestion(loadMarkedRecords(), questionId));
  }

  function toggleQuestionMark(questionId) {
    const question = questionForAction(questionId);
    if (!question) return;
    if (isQuestionMarked(question.id)) unmarkQuestion(question.id);
    else markQuestion(question);
    render();
  }

  function formatAnswer(answer, options) {
    return window.QuizCore.normalizeAnswer(answer).map((label) => `${label}. ${options[label] || ''}`).join('；');
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value || '';
    return date.toLocaleString('zh-CN', { hour12: false });
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  document.addEventListener('click', (event) => {
    const startModeButton = event.target.closest('[data-start-mode]');
    if (startModeButton) {
      setMode(startModeButton.dataset.startMode);
      return;
    }

    const optionButton = event.target.closest('[data-option]');
    if (optionButton) {
      chooseOption(optionButton.dataset.option);
      return;
    }

    const cardButton = event.target.closest('[data-index]');
    if (cardButton) {
      state.currentIndex = Number(cardButton.dataset.index);
      setView('quiz');
      return;
    }

    const actionButton = event.target.closest('[data-action]');
    if (!actionButton) return;
    const action = actionButton.dataset.action;
    if (action === 'prev') move(-1);
    if (action === 'next') move(1);
    if (action === 'clear' && (state.mode === 'practice' ? !state.practiceSubmitted : !state.submitted)) {
      if (state.mode === 'practice') state.practiceAnswer = [];
      else delete state.answers[currentQuestion().id];
      render();
    }
    if (action === 'history') setView('history');
    if (action === 'bank') setView('bank');
    if (action === 'marked') setView('marked');
    if (action === 'excluded') setView('excluded');
    if (action === 'changelog') setView('changelog');
    if (action === 'back') setView(state.mode ? 'quiz' : 'mode-select');
    if (action === 'mode-select') {
      state.view = 'mode-select';
      render();
    }
    if (action === 'new') state.mode === 'practice' ? reshufflePracticeQuestions() : startPaper();
    if (action === 'clear-history') clearWrongHistory();
    if (action === 'clear-practice-session') clearSavedPracticeProgress();
    if (action === 'clear-marked') clearMarkedRecords();
    if (action === 'restore-excluded') restoreExcludedPracticeQuestion(actionButton.dataset.questionId);
    if (action === 'restore-all-excluded') restoreExcludedPracticeQuestions();
    if (action === 'toggle-mark') toggleQuestionMark(actionButton.dataset.questionId);
    if (action === 'remove-wrong') removeWrongRecordsByQuestion(actionButton.dataset.questionId);
    if (action === 'remove-current-wrong') removeWrongRecordsByQuestion(currentQuestion() && currentQuestion().id);
    if (action === 'exclude-practice-question') excludeCurrentPracticeQuestion();
    if (action === 'practice-submit') submitPracticeAnswer();
    if (action === 'practice-next') drawNextPracticeQuestion();
    if (action === 'practice-skip') drawNextPracticeQuestion();
    if (action === 'practice-reshuffle') reshufflePracticeQuestions();
  });

  document.addEventListener('click', (event) => {
    const filterButton = event.target.closest('[data-bank-filter]');
    if (!filterButton) return;
    const filter = filterButton.dataset.bankFilter;
    document.querySelectorAll('[data-bank-filter]').forEach((button) => {
      button.classList.toggle('active-filter', button.dataset.bankFilter === filter);
    });
    applyBankFilters();
  });

  document.addEventListener('input', (event) => {
    if (!event.target.matches('[data-bank-search]')) return;
    applyBankFilters();
  });

  document.addEventListener('keydown', handleEnterShortcut);

  els.examModeBtn.addEventListener('click', () => setMode('exam'));
  els.homeBtn.addEventListener('click', () => setView('mode-select'));
  els.practiceModeBtn.addEventListener('click', () => setMode('practice'));
  els.excludedBtn.addEventListener('click', () => setView(state.view === 'excluded' ? (state.mode ? 'quiz' : 'mode-select') : 'excluded'));
  els.newPaperBtn.addEventListener('click', () => (state.mode === 'practice' ? reshufflePracticeQuestions() : startPaper()));
  els.bankBtn.addEventListener('click', () => setView(state.view === 'bank' ? (state.mode ? 'quiz' : 'mode-select') : 'bank'));
  els.markedBtn.addEventListener('click', () => setView(state.view === 'marked' ? (state.mode ? 'quiz' : 'mode-select') : 'marked'));
  els.changelogBtn.addEventListener('click', () => setView(state.view === 'changelog' ? (state.mode ? 'quiz' : 'mode-select') : 'changelog'));
  els.themeToggleBtn.addEventListener('click', toggleTheme);
  els.historyBtn.addEventListener('click', () => setView(state.view === 'history' ? 'quiz' : 'history'));
  els.submitBtn.addEventListener('click', submitPaper);

  initTheme();
  restorePracticeSession();
  render();
})();
