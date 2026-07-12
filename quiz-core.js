(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.QuizCore = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  function normalizeAnswer(answer) {
    if (!Array.isArray(answer)) return [];
    return Array.from(new Set(answer.map(String).map((item) => item.trim().toUpperCase()).filter(Boolean))).sort();
  }

  function answersEqual(left, right) {
    const a = normalizeAnswer(left);
    const b = normalizeAnswer(right);
    return a.length === b.length && a.every((item, index) => item === b[index]);
  }

  function resolveThemePreference(storedTheme, prefersDark) {
    if (storedTheme === 'dark' || storedTheme === 'light') return storedTheme;
    return prefersDark ? 'dark' : 'light';
  }

  function resolveEnterKeyAction(details) {
    if (!details || details.key !== 'Enter') return 'none';
    if (details.isEditableTarget || details.isPanelView || details.view !== 'quiz' || !details.hasMode) return 'none';
    if (details.mode === 'exam' && !details.submitted) return 'exam-next';
    if (details.mode === 'practice') return details.practiceSubmitted ? 'practice-next' : 'practice-submit';
    return 'none';
  }

  function shuffle(items, randomFn) {
    const rand = randomFn || Math.random;
    const copy = items.slice();
    for (let index = copy.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(rand() * (index + 1));
      const temp = copy[index];
      copy[index] = copy[swapIndex];
      copy[swapIndex] = temp;
    }
    return copy;
  }

  function sampleQuestions(items, count, label, randomFn) {
    if (!Array.isArray(items) || items.length < count) {
      throw new Error(`${label}不足：需要 ${count} 道，当前 ${Array.isArray(items) ? items.length : 0} 道`);
    }
    return shuffle(items, randomFn).slice(0, count);
  }

  function cloneQuestion(question) {
    return {
      id: question.id,
      sourceNo: question.sourceNo || '',
      type: question.type,
      question: question.question,
      options: Object.assign({}, question.options),
      answer: normalizeAnswer(question.answer),
      explanation: question.explanation || '',
    };
  }

  function buildPaper(bank, singleCount, multipleCount, randomFn) {
    const singles = sampleQuestions(bank.single, singleCount, '单选题', randomFn).map(cloneQuestion);
    const multiples = sampleQuestions(bank.multiple, multipleCount, '多选题', randomFn).map(cloneQuestion);
    return singles.concat(multiples);
  }

  function createWrongRecord(details) {
    return {
      paperId: details.paperId,
      questionId: details.question.id,
      sourceNo: details.question.sourceNo || '',
      type: details.question.type,
      question: details.question.question,
      options: Object.assign({}, details.question.options),
      correctAnswer: normalizeAnswer(details.question.answer),
      userAnswer: normalizeAnswer(details.userAnswer),
      explanation: details.question.explanation || '',
      answeredAt: (details.now || new Date()).toISOString(),
    };
  }

  function createMarkedRecord(details) {
    return {
      questionId: details.question.id,
      sourceNo: details.question.sourceNo || '',
      type: details.question.type,
      question: details.question.question,
      options: Object.assign({}, details.question.options),
      correctAnswer: normalizeAnswer(details.question.answer),
      explanation: details.question.explanation || '',
      markedAt: (details.now || new Date()).toISOString(),
    };
  }

  function questionFromStoredRecord(record) {
    return cloneQuestion({
      id: record.questionId,
      sourceNo: record.sourceNo || '',
      type: record.type,
      question: record.question,
      options: Object.assign({}, record.options),
      answer: normalizeAnswer(record.correctAnswer),
      explanation: record.explanation || '',
    });
  }

  function findQuestionInBank(bank, questionId) {
    const single = Array.isArray(bank && bank.single) ? bank.single : [];
    const multiple = Array.isArray(bank && bank.multiple) ? bank.multiple : [];
    return single.concat(multiple).find((question) => question && question.id === questionId) || null;
  }

  function syncStoredRecordsWithBank(records, bank) {
    return (Array.isArray(records) ? records : []).map((record) => {
      if (!record || !record.questionId) return record;
      const latestQuestion = findQuestionInBank(bank, record.questionId);
      if (!latestQuestion) return record;
      return Object.assign({}, record, {
        sourceNo: latestQuestion.sourceNo || record.sourceNo || '',
        type: latestQuestion.type,
        question: latestQuestion.question,
        options: Object.assign({}, latestQuestion.options),
        correctAnswer: normalizeAnswer(latestQuestion.answer),
        explanation: latestQuestion.explanation || '',
      });
    });
  }

  function removeRecordsForQuestion(records, questionId) {
    return (Array.isArray(records) ? records : []).filter((record) => record && record.questionId !== questionId);
  }

  function answerFor(question, answers) {
    return normalizeAnswer((answers || {})[question.id] || []);
  }

  function classifyPaper(paper, answers) {
    return (paper || []).reduce((groups, question) => {
      const userAnswer = answerFor(question, answers);
      if (!userAnswer.length) {
        groups.unanswered.push(question);
      } else if (answersEqual(userAnswer, question.answer)) {
        groups.correct.push(question);
      } else {
        groups.wrong.push(question);
      }
      return groups;
    }, { correct: [], wrong: [], unanswered: [] });
  }

  function createWrongRecordsForPaper(details) {
    const groups = classifyPaper(details.paper, details.answers);
    return groups.wrong.map((question) => createWrongRecord({
      paperId: details.paperId,
      question,
      userAnswer: answerFor(question, details.answers),
      now: details.now,
    }));
  }

  function questionFromWrongRecord(record) {
    return questionFromStoredRecord(record);
  }

  function buildWrongPracticeBank(records) {
    const bank = { single: [], multiple: [] };
    const seen = new Set();
    (Array.isArray(records) ? records : []).forEach((record) => {
      if (!record || !record.questionId || seen.has(record.questionId)) return;
      if (record.type !== 'single' && record.type !== 'multiple') return;
      if (!record.question || !record.options || !record.correctAnswer) return;
      const question = questionFromWrongRecord(record);
      seen.add(record.questionId);
      bank[question.type].push(question);
    });
    return bank;
  }

  function buildPracticePool(bank) {
    const single = Array.isArray(bank && bank.single) ? bank.single : [];
    const multiple = Array.isArray(bank && bank.multiple) ? bank.multiple : [];
    return single.concat(multiple).map(cloneQuestion);
  }

  function filterPracticeBank(bank, excludedQuestionIds) {
    const excluded = new Set(Array.isArray(excludedQuestionIds) ? excludedQuestionIds : []);
    const filterQuestions = (questions) => (Array.isArray(questions) ? questions : [])
      .filter((question) => question && question.id && !excluded.has(question.id));
    return {
      single: filterQuestions(bank && bank.single),
      multiple: filterQuestions(bank && bank.multiple),
    };
  }

  function attachPracticeQueueMeta(queue, roundTotal) {
    Object.defineProperty(queue, 'roundTotal', {
      value: roundTotal,
      enumerable: false,
      configurable: true,
    });
    return queue;
  }

  function buildPracticeQueue(bank, randomFn) {
    const pool = buildPracticePool(bank);
    if (!pool.length) {
      throw new Error('题库为空，无法开始即时刷题');
    }
    return attachPracticeQueueMeta(shuffle(pool, randomFn), pool.length);
  }

  function takePracticeQuestion(queue, bank, randomFn) {
    const sourceQueue = Array.isArray(queue) ? queue : [];
    let nextQueue = sourceQueue.slice();
    let roundTotal = Number(sourceQueue.roundTotal) || nextQueue.length;
    if (!nextQueue.length) {
      nextQueue = buildPracticeQueue(bank, randomFn);
      roundTotal = nextQueue.roundTotal;
    }
    const question = cloneQuestion(nextQueue.shift());
    return {
      question,
      queue: attachPracticeQueueMeta(nextQueue, roundTotal),
      roundTotal,
      roundIndex: roundTotal - nextQueue.length,
    };
  }

  function normalizePracticeStats(stats) {
    return {
      done: Math.max(0, Number(stats && stats.done) || 0),
      correct: Math.max(0, Number(stats && stats.correct) || 0),
      wrong: Math.max(0, Number(stats && stats.wrong) || 0),
    };
  }

  function createEmptyPracticeSession(source) {
    return {
      source: source === 'wrong' ? 'wrong' : 'all',
      question: null,
      queue: attachPracticeQueueMeta([], 0),
      roundTotal: 0,
      roundIndex: 0,
      answer: [],
      submitted: false,
      resultSaved: false,
      stats: normalizePracticeStats(null),
    };
  }

  function createPracticeSessionSnapshot(details) {
    if (!details || !details.question || !details.question.id) return null;
    return {
      version: 1,
      source: details.source === 'wrong' ? 'wrong' : 'all',
      questionId: details.question.id,
      queueIds: (Array.isArray(details.queue) ? details.queue : [])
        .filter((question) => question && question.id)
        .map((question) => question.id),
      roundTotal: Math.max(0, Number(details.roundTotal) || 0),
      roundIndex: Math.max(0, Number(details.roundIndex) || 0),
      answer: normalizeAnswer(details.answer),
      submitted: Boolean(details.submitted),
      resultSaved: Boolean(details.resultSaved),
      stats: normalizePracticeStats(details.stats),
      savedAt: (details.now || new Date()).toISOString(),
    };
  }

  function resolvePracticeSessionSnapshot(snapshot, bank) {
    if (!snapshot || snapshot.version !== 1 || !snapshot.questionId) return null;
    const question = findQuestionInBank(bank, snapshot.questionId);
    if (!question) return null;
    const queue = (Array.isArray(snapshot.queueIds) ? snapshot.queueIds : [])
      .map((questionId) => findQuestionInBank(bank, questionId))
      .filter(Boolean)
      .map(cloneQuestion);
    const roundTotal = Math.max(1, Number(snapshot.roundTotal) || queue.length + 1);
    return {
      source: snapshot.source === 'wrong' ? 'wrong' : 'all',
      question: cloneQuestion(question),
      queue: attachPracticeQueueMeta(queue, roundTotal),
      roundTotal,
      roundIndex: Math.max(1, Number(snapshot.roundIndex) || roundTotal - queue.length),
      answer: normalizeAnswer(snapshot.answer),
      submitted: Boolean(snapshot.submitted),
      resultSaved: Boolean(snapshot.resultSaved),
      stats: normalizePracticeStats(snapshot.stats),
    };
  }

  function drawPracticeQuestion(bank, randomFn) {
    const pool = buildPracticePool(bank);
    if (!pool.length) {
      throw new Error('题库为空，无法开始即时刷题');
    }
    const rand = randomFn || Math.random;
    return cloneQuestion(pool[Math.floor(rand() * pool.length)]);
  }

  function classifyAnswer(question, answer) {
    const userAnswer = normalizeAnswer(answer);
    if (!userAnswer.length) return 'unanswered';
    return answersEqual(userAnswer, question.answer) ? 'correct' : 'wrong';
  }

  return {
    normalizeAnswer,
    answersEqual,
    resolveThemePreference,
    resolveEnterKeyAction,
    buildPaper,
    createWrongRecord,
    createMarkedRecord,
    classifyPaper,
    createWrongRecordsForPaper,
    questionFromStoredRecord,
    syncStoredRecordsWithBank,
    removeRecordsForQuestion,
    buildWrongPracticeBank,
    buildPracticePool,
    filterPracticeBank,
    buildPracticeQueue,
    takePracticeQuestion,
    createEmptyPracticeSession,
    createPracticeSessionSnapshot,
    resolvePracticeSessionSnapshot,
    drawPracticeQuestion,
    classifyAnswer,
  };
});
