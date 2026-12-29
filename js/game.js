// --- Gameplay Loop, Question Generation, Input Handling, Ghost Race HUD & Celebrations ---

const POST_GAME_LOCK_MS = 850;
const QUIT_CONFIRM_TIMEOUT_MS = 2200;
let postGameLockUntil = 0;
let postGameLockTimeout = null;
let quitConfirmArmed = false;
let quitConfirmTimeout = null;

function isPostGameLocked() {
  return Date.now() < postGameLockUntil;
}

function clearPostGameLock() {
  if (postGameLockTimeout) {
    clearTimeout(postGameLockTimeout);
    postGameLockTimeout = null;
  }
  postGameLockUntil = 0;
  if (typeof document !== 'undefined' && document.body && document.body.classList) {
    document.body.classList.remove('post-game-lock');
  }
}

function activatePostGameLock(durationMs = POST_GAME_LOCK_MS) {
  if (postGameLockTimeout) {
    clearTimeout(postGameLockTimeout);
    postGameLockTimeout = null;
  }
  postGameLockUntil = Date.now() + durationMs;
  if (typeof document !== 'undefined') {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    if (document.body && document.body.classList) {
      document.body.classList.add('post-game-lock');
    }
  }
  postGameLockTimeout = setTimeout(() => {
    clearPostGameLock();
  }, durationMs);
}

function setPlayingControlsLocked(locked) {
  const isLocked = Boolean(locked);
  if (typeof document !== 'undefined' && document.body && document.body.classList) {
    document.body.classList.toggle('is-playing-lock', isLocked);
  }
  if (typeof usernameInput !== 'undefined' && usernameInput) {
    usernameInput.disabled = isLocked;
    if (isLocked && typeof usernameInput.blur === 'function') {
      usernameInput.blur();
    }
  }
  if (typeof themeToggleBtn !== 'undefined' && themeToggleBtn) {
    themeToggleBtn.disabled = isLocked;
  }
}

function getDefaultQuitBtnLabel() {
  return isRaceMode ? 'End Race' : isPracticeMode ? 'End Practice' : 'End Game';
}

function resetQuitConfirm() {
  if (quitConfirmTimeout) {
    clearTimeout(quitConfirmTimeout);
    quitConfirmTimeout = null;
  }
  quitConfirmArmed = false;
  if (typeof quitBtn !== 'undefined' && quitBtn) {
    if (quitBtn.classList) quitBtn.classList.remove('is-confirming');
    if (isPlaying && !isReplaying) {
      quitBtn.textContent = getDefaultQuitBtnLabel();
    }
  }
}

function handleQuitButtonClick() {
  if (isReplaying) {
    stopReplay(true);
    return;
  }
  if (!isPlaying) return;
  if (!quitConfirmArmed) {
    quitConfirmArmed = true;
    if (typeof quitBtn !== 'undefined' && quitBtn) {
      if (quitBtn.classList) quitBtn.classList.add('is-confirming');
      quitBtn.textContent = isRaceMode
        ? 'Tap again to end race'
        : isPracticeMode
          ? 'Tap again to end practice'
          : 'Tap again to end game';
    }
    quitConfirmTimeout = setTimeout(() => {
      resetQuitConfirm();
    }, QUIT_CONFIRM_TIMEOUT_MS);
    return;
  }
  resetQuitConfirm();
  finishGame(!isAllMode(activePlayMode), { lockPostGame: false });
}

function drawNextQuizIndex(cfg) {
  const n = cfg.items.length;
  if (currentGameQuizDeckConfigId !== cfg.id || currentGameQuizDeck.length === 0) {
    let unseen = [];
    for (let i = 0; i < n; i++) {
      if (!currentGameSeenKeys.has(`quiz_${i}`)) {
        unseen.push(i);
      }
    }
    if (unseen.length === 0) {
      currentGameSeenKeys.clear();
      unseen = Array.from({ length: n }, (_, i) => i);
    }
    for (let i = unseen.length - 1; i > 0; i--) {
      const j = randomInt(0, i);
      const tmp = unseen[i];
      unseen[i] = unseen[j];
      unseen[j] = tmp;
    }
    if (unseen.length > 1 && currentQuestion && `quiz_${unseen[unseen.length - 1]}` === currentQuestion.key) {
      const swapIdx = randomInt(0, unseen.length - 2);
      const tmp = unseen[unseen.length - 1];
      unseen[unseen.length - 1] = unseen[swapIdx];
      unseen[swapIdx] = tmp;
    }
    currentGameQuizDeck = unseen;
    currentGameQuizDeckConfigId = cfg.id;
  }
  const qIdx = currentGameQuizDeck.pop();
  currentGameSeenKeys.add(`quiz_${qIdx}`);
  return qIdx;
}

function generateRandomQuestion() {
  const cfg = getActiveConfig();
  if (!cfg) return null;

  if (isQuizConfig(cfg)) {
    const items = Array.isArray(cfg.items) ? cfg.items : [];
    if (items.length < 2) return null;
    const { bucket } = ensureQuestionStatsBucket(userId, activeConfigId, activePlayMode);
    const qIdx = drawNextQuizIndex(cfg);
    const key = `quiz_${qIdx}`;
    const dIdx = sampleQuizDistractorIndex(cfg, qIdx);
    const choiceOrder = randomInt(0, 1);
    return buildQuizQuestionFromIndices(
      cfg,
      qIdx,
      dIdx,
      choiceOrder,
      bucket[key] ? { ...bucket[key] } : null
    );
  }

  const samplers = getValidSamplers(cfg);
  if (samplers.length === 0) return null;

  const { bucket } = ensureQuestionStatsBucket(userId, activeConfigId, activePlayMode);
  const sampleMathCandidate = () => {
    const sampleFn = samplers[randomInt(0, samplers.length - 1)];
    const { a, b, c, op } = sampleFn();
    const nums = [a, b, c];
    const validIndices = getValidMissingIndices(a, op, b, c);
    const missingIndex = validIndices[randomInt(0, validIndices.length - 1)];
    const key = `${a}${op}${b}=${c}?${missingIndex}`;
    return {
      nums,
      op,
      missingIndex,
      answer: nums[missingIndex],
      key,
      lastPerf: bucket[key] ? { ...bucket[key] } : null
    };
  };

  const MAX_MATH_ATTEMPTS = 60;
  let candidate = null;
  let foundFresh = false;
  for (let attempt = 0; attempt < MAX_MATH_ATTEMPTS; attempt++) {
    candidate = sampleMathCandidate();
    if (!currentGameSeenKeys.has(candidate.key) && (!currentQuestion || candidate.key !== currentQuestion.key)) {
      foundFresh = true;
      break;
    }
  }

  if (!foundFresh) {
    currentGameSeenKeys.clear();
    if (currentQuestion && currentQuestion.key) {
      currentGameSeenKeys.add(currentQuestion.key);
    }
    for (let attempt = 0; attempt < 25; attempt++) {
      candidate = sampleMathCandidate();
      if (!currentQuestion || candidate.key !== currentQuestion.key) {
        break;
      }
    }
  }

  if (candidate) {
    currentGameSeenKeys.add(candidate.key);
  }
  return candidate;
}

function generatePracticeQuestion() {
  const tracked = getTrackedQuestions(userId, activeConfigId, activePlayMode);
  if (tracked.length === 0) {
    return generateRandomQuestion();
  }

  const cooldownSize = Math.min(PRACTICE_REPEAT_COOLDOWN, Math.max(0, tracked.length - 1));
  const recentSet = cooldownSize > 0 ? new Set(currentGameRecentKeys.slice(-cooldownSize)) : new Set();
  let candidates = cooldownSize > 0
    ? tracked.filter(q => !recentSet.has(q.key))
    : tracked;

  if (candidates.length === 0) {
    candidates = tracked.length > 1 && currentQuestion
      ? tracked.filter(q => q.key !== currentQuestion.key)
      : tracked;
  }

  if (candidates.length === 0) {
    return generateRandomQuestion();
  }

  const picked = candidates[0];
  currentGameRecentKeys.push(picked.key);
  if (currentGameRecentKeys.length > PRACTICE_REPEAT_COOLDOWN) {
    currentGameRecentKeys.shift();
  }

  const cfg = getActiveConfig();
  if (cfg && isQuizConfig(cfg) && Array.isArray(cfg.items) && cfg.items.length >= 2) {
    const qIdx = Math.max(0, Math.min(cfg.items.length - 1, Number(picked.nums && picked.nums[0]) || 0));
    const dIdx = sampleQuizDistractorIndex(cfg, qIdx);
    const choiceOrder = randomInt(0, 1);
    return buildQuizQuestionFromIndices(cfg, qIdx, dIdx, choiceOrder, { ...picked });
  }

  const pickedAnswer = picked.expected !== undefined
    ? picked.expected
    : (Array.isArray(picked.nums) ? picked.nums[picked.missingIndex] : 0);

  return {
    nums: [...picked.nums],
    op: picked.op,
    missingIndex: picked.missingIndex,
    answer: pickedAnswer,
    key: picked.key,
    lastPerf: { ...picked }
  };
}

function generateRaceQuestion() {
  if (raceSessionData && raceSessionData.questionIndex < raceSessionData.session.questions.length) {
    const rawQ = raceSessionData.session.questions[raceSessionData.questionIndex];
    raceSessionData.questionIndex += 1;
    const q = normalizeQuestionRecord(rawQ, activeConfigId);
    const key = getQuestionKeyFromRecord(q);
    currentGameSeenKeys.add(key);
    if (q.op === '?') {
      return {
        nums: [...q.nums],
        op: '?',
        missingIndex: q.missingIndex,
        prompt: q.prompt,
        answer: q.expected,
        distractor: q.distractor,
        choices: q.choices,
        key
      };
    }
    return {
      nums: [...q.nums],
      op: q.op,
      missingIndex: q.missingIndex,
      answer: q.expected,
      key
    };
  }
  return generateRandomQuestion();
}

function getAllModeDeckItemKey(x) {
  if (typeof x === 'number') return `quiz_${x}`;
  if (x && typeof x === 'object') {
    if ('qIdx' in x) return `quiz_${x.qIdx}`;
    if (x.key !== undefined) return x.key;
  }
  return '';
}

function requeueAllModeQuestion(question) {
  if (!question) return;
  const item = question.op === '?'
    ? (Array.isArray(question.nums) ? (Number(question.nums[0]) || 0) : 0)
    : {
        nums: [...question.nums],
        op: question.op,
        missingIndex: question.missingIndex,
        answer: question.answer,
        key: question.key
      };
  const itemKey = getAllModeDeckItemKey(item);
  let insertIdx = allModeDeck.length;
  while (
    insertIdx > 0 &&
    (getAllModeDeckItemKey(allModeDeck[insertIdx - 1]) === itemKey ||
      (insertIdx < allModeDeck.length && getAllModeDeckItemKey(allModeDeck[insertIdx]) === itemKey))
  ) {
    insertIdx -= 1;
  }
  const hasAdjacentMatch =
    (insertIdx > 0 && getAllModeDeckItemKey(allModeDeck[insertIdx - 1]) === itemKey) ||
    (insertIdx < allModeDeck.length && getAllModeDeckItemKey(allModeDeck[insertIdx]) === itemKey);
  if (hasAdjacentMatch) {
    allModeDeck.push(item);
  } else {
    allModeDeck.splice(insertIdx, 0, item);
  }
}

function generateAllModeQuestion() {
  const cfg = getActiveConfig();
  if (!cfg || allModeDeck.length === 0) return null;
  const nextItem = allModeDeck.shift();
  const { bucket } = ensureQuestionStatsBucket(userId, activeConfigId, activePlayMode);

  if (isQuizConfig(cfg)) {
    const items = Array.isArray(cfg.items) ? cfg.items : [];
    if (items.length < 2) return null;
    const isRaceItem = nextItem && typeof nextItem === 'object';
    const rawQIdx = isRaceItem ? nextItem.qIdx : nextItem;
    const qIdx = Math.max(0, Math.min(items.length - 1, Number(rawQIdx) || 0));
    let dIdx = isRaceItem ? Number(nextItem.dIdx) : null;
    let choiceOrder =
      isRaceItem && (nextItem.choiceOrder === 0 || nextItem.choiceOrder === 1)
        ? nextItem.choiceOrder
        : null;
    if (dIdx === null || Number.isNaN(dIdx)) {
      dIdx = sampleQuizDistractorIndex(cfg, qIdx);
    }
    if (choiceOrder === null) {
      choiceOrder = randomInt(0, 1);
    }
    const key = `quiz_${qIdx}`;
    return buildQuizQuestionFromIndices(
      cfg,
      qIdx,
      dIdx,
      choiceOrder,
      bucket[key] ? { ...bucket[key] } : null
    );
  }

  return {
    nums: [...nextItem.nums],
    op: nextItem.op,
    missingIndex: nextItem.missingIndex,
    answer: nextItem.answer,
    key: nextItem.key,
    lastPerf: bucket[nextItem.key] ? { ...bucket[nextItem.key] } : null
  };
}

function generateQuestion() {
  if (isAllMode(activePlayMode) && !isPracticeMode) return generateAllModeQuestion();
  if (isRaceMode) return generateRaceQuestion();
  return isPracticeMode ? generatePracticeQuestion() : generateRandomQuestion();
}

function isAudioQuestion(q) {
  return Boolean(
    q &&
    q.op === '?' &&
    (isAudioVal(q.prompt) || (Array.isArray(q.choices) && q.choices.some(c => isAudioVal(c))))
  );
}

function playCurrentQuestionAudio({ delayMs = 0 } = {}) {
  if (!currentQuestion || currentQuestion.op !== '?') return false;
  if (isAudioVal(currentQuestion.prompt)) {
    return playAudioToken(currentQuestion.prompt, {
      delayMs,
      onStart: () => {
        const btn = quizPromptText && quizPromptText.querySelector('.audio-prompt-btn');
        if (btn) btn.classList.add('is-speaking');
      },
      onEnd: () => {
        const btn = quizPromptText && quizPromptText.querySelector('.audio-prompt-btn');
        if (btn) btn.classList.remove('is-speaking');
      }
    });
  }
  if (Array.isArray(currentQuestion.choices) && currentQuestion.choices.every(c => isAudioVal(c))) {
    return playAudioChoiceSequence(currentQuestion.choices, {
      delayMs,
      gapMs: 260,
      onChoiceActive: (idx) => {
        [quizChoice0Btn, quizChoice1Btn].forEach((btn, i) => {
          if (btn) btn.classList.toggle('is-speaking', i === idx);
        });
      }
    });
  }
  return false;
}

function createKeyboardButton(label, dataKey, extraClass = '') {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'kb-key' + (extraClass ? ` ${extraClass}` : '');
  btn.dataset.key = dataKey;
  btn.textContent = label;
  return btn;
}

function renderQuizKeyboard(cfg) {
  if (!quizKeyboardEl) return;
  const index = getTypedPrefixIndex(cfg);
  if (!index) {
    quizKeyboardEl.classList.add('hidden');
    return;
  }

  const layoutKey = `${index.keyboardType}:${index.hasDigits ? 1 : 0}:${index.hasEmDash ? 1 : 0}`;
  if (currentKeyboardLayoutKey !== layoutKey) {
    currentKeyboardLayoutKey = layoutKey;
    quizKeyboardEl.innerHTML = '';

    if (index.keyboardType === 'morse') {
      quizKeyboardEl.className = 'quiz-keyboard is-morse notranslate';
      quizKeyboardEl.append(
        createKeyboardButton('•', '.'),
        createKeyboardButton('−', '-'),
        createKeyboardButton('⌫', 'Backspace', 'kb-key-backspace')
      );
    } else if (index.keyboardType === 'digits') {
      quizKeyboardEl.className = 'quiz-keyboard is-digits notranslate';
      ['1', '2', '3', '4', '5', '6', '7', '8', '9'].forEach((d) => {
        quizKeyboardEl.appendChild(createKeyboardButton(d, d));
      });
      quizKeyboardEl.appendChild(createKeyboardButton('⌫', 'Backspace', 'kb-key-backspace'));
      quizKeyboardEl.appendChild(createKeyboardButton('0', '0'));
    } else {
      quizKeyboardEl.className = 'quiz-keyboard notranslate';
      if (index.hasDigits) {
        const numRow = document.createElement('div');
        numRow.className = 'kb-row';
        ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].forEach((d) => {
          numRow.appendChild(createKeyboardButton(d, d));
        });
        quizKeyboardEl.appendChild(numRow);
      }
      const rows = [
        ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
        ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
        ['z', 'x', 'c', 'v', 'b', 'n', 'm']
      ];
      rows.forEach((letters, rIdx) => {
        const rowEl = document.createElement('div');
        rowEl.className = 'kb-row';
        if (rIdx === 2 && index.hasEmDash) {
          rowEl.appendChild(createKeyboardButton('—', '—', 'kb-key-emdash'));
        }
        letters.forEach((ch) => {
          rowEl.appendChild(createKeyboardButton(ch.toUpperCase(), ch));
        });
        if (rIdx === 2) {
          rowEl.appendChild(createKeyboardButton('⌫', 'Backspace', 'kb-key-backspace'));
        }
        quizKeyboardEl.appendChild(rowEl);
      });
    }
  }

  const activePrefix = (isWrong || isTypedAmbiguous) ? '' : typedAnswer;
  const validChars = getTypedValidNextChars(index, activePrefix);
  const buttons = quizKeyboardEl.querySelectorAll('.kb-key');
  buttons.forEach((btn) => {
    const key = btn.dataset.key;
    if (key === 'Backspace') {
      const disabled = typedAnswer === '';
      btn.disabled = disabled;
      btn.classList.toggle('kb-disabled', disabled);
    } else {
      const disabled = !validChars.has(key);
      btn.disabled = disabled;
      btn.classList.toggle('kb-disabled', disabled);
    }
  });
}

function renderQuestion() {
  if (!currentQuestion) return;
  const activeCfg = getActiveConfig();
  const isQuiz = currentQuestion.op === '?' || isQuizConfig(activeCfg);

  if (questionLastPerf) {
    if (isPracticeMode && currentQuestion.lastPerf) {
      const lp = currentQuestion.lastPerf;
      const secStr = `${((lp.durationMs || 0) / 1000).toFixed(1)}s`;
      const hadMistake = lp.wrong > 0 || lp.right === 0;
      const expectedStr = String(lp.expected !== undefined ? lp.expected : currentQuestion.answer);
      const wrongTyped = (lp.answers || []).filter(a => a !== expectedStr);

      if (hadMistake) {
        const wrongText = wrongTyped.length > 0
          ? wrongTyped.map(w => `✗ ${formatQuizAnswerText(w)}`).join(' ')
          : `${lp.wrong} wrong`;
        questionLastPerf.textContent = `Last: ${wrongText} · ${secStr} avg`;
      } else {
        questionLastPerf.textContent = `Last: ✓ · ${secStr} avg`;
      }
      questionLastPerf.classList.toggle('had-wrong', hadMistake);
      questionLastPerf.classList.remove('hidden');
    } else {
      questionLastPerf.classList.add('hidden');
    }
  }

  if (isQuiz) {
    const promptVal = String(currentQuestion.prompt || '');
    const promptIsMap = isMapVal(promptVal);
    const promptIsVisualFlag = isFlagTokenVal(promptVal);
    const promptIsAudio = isAudioVal(promptVal);
    const promptIsVisual = promptIsMap || promptIsVisualFlag || promptIsAudio;
    const choices = currentQuestion.choices || ['', ''];
    const choicesAreAudio = choices.some(c => isAudioVal(String(c ?? '')));
    const isTypedLive = isPlaying && !isReplaying && isTypedMode(activePlayMode);
    const isTypedReplay = Boolean(
      isReplaying &&
      replaySessionData &&
      replaySessionData.session &&
      isTypedMode(replaySessionData.session.mode)
    );
    const isTypedDisplay = isTypedLive || isTypedReplay;
    const showPracticeReveal = Boolean(isPracticeMode && isWrong && !isReplaying && !isTypedLive);
    if (equationCard) {
      equationCard.classList.toggle('has-map-prompt', promptIsMap);
      equationCard.classList.toggle('has-visual-flag-prompt', promptIsVisualFlag);
      equationCard.classList.toggle('has-audio-prompt', promptIsAudio);
      equationCard.classList.toggle('is-replay-card', Boolean(isReplaying));
      equationCard.classList.toggle('is-practice-paused', Boolean(showPracticeReveal && isPracticeWrongPaused));
    }
    if (mathEqGroup) mathEqGroup.classList.add('hidden');
    if (quizPromptGroup) quizPromptGroup.classList.remove('hidden');
    if (quizPromptLabel) {
      quizPromptLabel.textContent = formatConfigLabel(activeCfg);
    }
    if (quizSpeakBtn) {
      if (isPlaying && !isReplaying && (promptIsAudio || choicesAreAudio)) {
        const canSpeakAudio = isSpeechSynthesisSupported();
        quizSpeakBtn.classList.toggle('hidden', !canSpeakAudio);
        const speakLabel = choicesAreAudio ? 'Replay both audio choices' : 'Replay audio';
        quizSpeakBtn.title = speakLabel;
        quizSpeakBtn.setAttribute('aria-label', speakLabel);
      } else {
        const speakPayload = isSpeechSynthesisSupported() && isPracticeMode && !isReplaying
          ? getStudyPromptSpeakPayload(activeCfg, currentQuestion, showPracticeReveal)
          : null;
        const canSpeak = Boolean(speakPayload && hasSpeechVoiceForLang(speakPayload.lang));
        quizSpeakBtn.classList.toggle('hidden', !canSpeak);
        quizSpeakBtn.title = 'Listen to pronunciation';
        quizSpeakBtn.setAttribute('aria-label', 'Listen to pronunciation');
      }
    }
    syncAutoSpeakBtnUI(activeCfg);
    if (quizPracticeNote) {
      const showPracticeNote = Boolean(showPracticeReveal && currentQuestion.note);
      quizPracticeNote.textContent = showPracticeNote ? `💡 ${currentQuestion.note}` : '';
      quizPracticeNote.classList.toggle('hidden', !showPracticeNote);
    }
    if (quizPracticeHint) {
      quizPracticeHint.classList.toggle('hidden', !(showPracticeReveal && isPracticeWrongPaused));
    }
    if (quizPromptText) {
      const isFlagPrompt = !promptIsVisual && Boolean(activeCfg && activeCfg.isFlagPrompt);
      quizPromptText.classList.toggle('is-flag', isFlagPrompt);
      quizPromptText.classList.toggle('is-map', promptIsMap);
      quizPromptText.classList.toggle('is-visual-flag', promptIsVisualFlag);
      quizPromptText.classList.toggle('is-audio', promptIsAudio);
      quizPromptText.classList.toggle('is-sentence', !promptIsVisual && !isFlagPrompt && promptVal.length > 26);
      quizPromptText.classList.toggle('is-very-long', !promptIsVisual && !isFlagPrompt && promptVal.length > 42);
      if (promptIsMap) {
        quizPromptText.innerHTML = renderGeoMapSvg(promptVal, { variant: 'prompt' });
      } else if (promptIsVisualFlag) {
        quizPromptText.innerHTML = renderGeoFlagHtml(promptVal, { variant: 'prompt' });
      } else if (promptIsAudio) {
        const subText = (isReplaying || showPracticeReveal)
          ? escapeHtml(getAudioTokenLabel(promptVal))
          : 'Tap to hear';
        quizPromptText.innerHTML =
          `<button type="button" class="audio-prompt-btn" aria-label="Play audio">` +
          `<span class="audio-prompt-icon" aria-hidden="true">🔊</span>` +
          `<span class="audio-prompt-sub">${subText}</span>` +
          `</button>`;
      } else if (promptVal.includes('___')) {
        quizPromptText.innerHTML = renderQuizPromptTextHtml(promptVal);
      } else {
        quizPromptText.textContent = promptVal;
      }
    }
    if (isTypedDisplay) {
      if (quizChoicesEl) quizChoicesEl.classList.add('hidden');
      if (typedAnswerBar && typedAnswerText) {
        typedAnswerBar.classList.remove('hidden');
        typedAnswerText.className = 'typed-answer-text';
        if (typedAnswer === '') {
          typedAnswerText.classList.add('empty');
          typedAnswerText.textContent = 'Type…';
        } else if (isWrong) {
          void typedAnswerText.offsetWidth;
          typedAnswerText.classList.add('wrong');
          typedAnswerText.textContent = typedAnswer;
        } else if (isTypedAmbiguous) {
          typedAnswerText.classList.add('ambiguous');
          typedAnswerText.textContent = `${typedAnswer} · more specific`;
        } else if (isTypedReplay) {
          typedAnswerText.classList.add('right');
          typedAnswerText.textContent = typedAnswer;
        } else {
          typedAnswerText.textContent = typedAnswer;
        }
      }
      if (isTypedLive) {
        renderQuizKeyboard(activeCfg);
      }
      return;
    }

    if (typedAnswerBar) typedAnswerBar.classList.add('hidden');
    if (quizChoice0Btn && quizChoice1Btn) {
      const isFlagChoice = Boolean(activeCfg && activeCfg.isFlagChoice);
      const anyVisualChoice = choices.some(c => isVisualVal(String(c ?? '')));
      const maxChoiceLen = choices.reduce((max, c) => Math.max(max, String(c ?? '').length), 0);
      if (quizChoicesEl) {
        quizChoicesEl.classList.toggle('is-stacked', !isFlagChoice && !anyVisualChoice && maxChoiceLen > 24);
      }
      [quizChoice0Btn, quizChoice1Btn].forEach((btn, idx) => {
        const cText = String(choices[idx] ?? '');
        const choiceIsMap = isMapVal(cText);
        const choiceIsVisualFlag = isFlagTokenVal(cText);
        const choiceIsAudio = isAudioVal(cText);
        const choiceIsVisual = choiceIsMap || choiceIsVisualFlag || choiceIsAudio;
        btn.classList.toggle('is-flag', !choiceIsVisual && isFlagChoice);
        btn.classList.toggle('is-map', choiceIsMap);
        btn.classList.toggle('is-visual-flag', choiceIsVisualFlag);
        btn.classList.toggle('is-audio-choice', choiceIsAudio);
        btn.classList.toggle('is-long', !choiceIsVisual && !isFlagChoice && cText.length > 22);
        if (choiceIsMap) {
          btn.innerHTML = renderGeoMapSvg(cText, { variant: 'choice' });
        } else if (choiceIsVisualFlag) {
          btn.innerHTML = renderGeoFlagHtml(cText, { variant: 'choice' });
        } else if (choiceIsAudio) {
          const revealChoiceLabel = Boolean(
            isReplaying ||
            showPracticeReveal ||
            (typedAnswer !== '' && (cText === typedAnswer || (isWrong && cText === String(currentQuestion.answer))))
          );
          const tagText = revealChoiceLabel ? escapeHtml(getAudioTokenLabel(cText)) : String(idx + 1);
          btn.innerHTML =
            `<span class="audio-choice-icon" aria-hidden="true">🔊</span>` +
            `<span class="audio-choice-tag">${tagText}</span>`;
        } else {
          btn.textContent = cText;
        }
        btn.classList.remove('wrong', 'right');
        if (typedAnswer !== '') {
          if (cText === typedAnswer) {
            btn.classList.add(isWrong ? 'wrong' : 'right');
          } else if (isWrong && !isReplaying && cText === String(currentQuestion.answer)) {
            btn.classList.add('right');
          }
        }
      });
    }
    return;
  }

  if (equationCard) {
    equationCard.classList.remove('has-map-prompt', 'has-visual-flag-prompt', 'has-audio-prompt', 'is-replay-card', 'is-practice-paused');
  }

  if (mathEqGroup) mathEqGroup.classList.remove('hidden');
  if (quizPromptGroup) quizPromptGroup.classList.add('hidden');
  if (typedAnswerBar) typedAnswerBar.classList.add('hidden');
  if (quizSpeakBtn) quizSpeakBtn.classList.add('hidden');
  if (quizAutoSpeakBtn) quizAutoSpeakBtn.classList.add('hidden');
  if (quizPracticeNote) {
    quizPracticeNote.textContent = '';
    quizPracticeNote.classList.add('hidden');
  }
  if (quizPracticeHint) quizPracticeHint.classList.add('hidden');

  const slots = [slot0, slot1, slot2];
  slotOp.textContent = currentQuestion.op === '-' ? '−' : currentQuestion.op;

  slots.forEach((slotEl, idx) => {
    slotEl.className = 'eq-item';
    if (idx === currentQuestion.missingIndex) {
      slotEl.classList.add('question-slot');
      if (typedAnswer === '') {
        slotEl.classList.add('empty');
        slotEl.textContent = '?';
      } else {
        slotEl.textContent = typedAnswer;
        if (isWrong) {
          void slotEl.offsetWidth;
          slotEl.classList.add('wrong');
        }
      }
    } else {
      slotEl.textContent = currentQuestion.nums[idx];
    }
  });
}

function getOpponentStatsAt(timeline, elapsedMs) {
  const { segments, totalDurationMs } = timeline;
  const clampedMs = Math.min(Math.max(0, elapsedMs), totalDurationMs);
  let rCount = 0;
  let wCount = 0;
  let activeSeg = segments[segments.length - 1] || null;
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (clampedMs >= seg.endMs) {
      rCount += seg.question.right > 0 ? 1 : 0;
      wCount += seg.question.wrong || 0;
    } else {
      activeSeg = seg;
      seg.events.forEach((ev) => {
        if (clampedMs >= ev.triggerMs) {
          if (ev.isRight) rCount += 1;
          else wCount += 1;
        }
      });
      break;
    }
  }

  let activeTyped = '';
  let activeWrong = false;
  if (activeSeg) {
    activeSeg.events.forEach((ev) => {
      if (clampedMs >= ev.triggerMs && clampedMs < ev.clearMs) {
        activeTyped = ev.value;
        activeWrong = !ev.isRight;
      } else if (clampedMs >= ev.triggerMs && ev.isRight) {
        activeTyped = ev.value;
        activeWrong = false;
      }
    });
  }

  return {
    right: rCount,
    wrong: wCount,
    score: rCount - wCount,
    activeSeg,
    activeTyped,
    activeWrong,
    totalQuestions: segments.length,
    isFinished: clampedMs >= totalDurationMs
  };
}

function renderOpponentQuestion(oppName, oppStats) {
  if (!raceOppEq || !oppStats || !oppStats.activeSeg) return;
  const q = normalizeQuestionRecord(oppStats.activeSeg.question, activeConfigId);
  if (raceOppName) {
    raceOppName.textContent = `👀 ${oppName}`;
  }
  if (raceOppStep) {
    raceOppStep.textContent = oppStats.isFinished
      ? `Done (${oppStats.totalQuestions} Qs)`
      : `Q ${oppStats.activeSeg.index + 1}/${oppStats.totalQuestions}`;
  }
  if (q.op === '?') {
    if (raceOppMath) raceOppMath.classList.add('hidden');
    if (raceOppQuiz) {
      raceOppQuiz.classList.remove('hidden');
      const slotClass =
        'race-opp-slot' +
        (oppStats.activeTyped === '' ? ' empty' : oppStats.activeWrong ? ' wrong' : ' right');
      const promptHtml = isFlagTokenVal(q.prompt)
        ? `<span class="race-opp-mini-flag">${renderGeoVisualHtml(q.prompt, { variant: 'mini' })}</span>`
        : isMapVal(q.prompt)
          ? `<span class="race-opp-mini-map">${renderGeoMapSvg(q.prompt, { variant: 'mini' })}</span>`
          : isAudioVal(q.prompt)
            ? (isReplaying ? `🔊 ${escapeHtml(getAudioTokenLabel(q.prompt))}` : '🔊')
            : escapeHtml(q.prompt);
      let ansHtml;
      if (oppStats.activeTyped === '') {
        ansHtml = '?';
      } else if (isFlagTokenVal(oppStats.activeTyped)) {
        ansHtml = `<span class="race-opp-mini-flag">${renderGeoVisualHtml(oppStats.activeTyped, { variant: 'mini' })}</span>`;
      } else if (isMapVal(oppStats.activeTyped)) {
        ansHtml = `<span class="race-opp-mini-map">${renderGeoMapSvg(oppStats.activeTyped, { variant: 'mini' })}</span>`;
      } else if (isAudioVal(oppStats.activeTyped)) {
        ansHtml = isReplaying ? `🔊 ${escapeHtml(getAudioTokenLabel(oppStats.activeTyped))}` : '🔊';
      } else {
        ansHtml = escapeHtml(oppStats.activeTyped);
      }
      raceOppQuiz.innerHTML = `${promptHtml} → <span class="${slotClass}">${ansHtml}</span>`;
    }
    return;
  }

  if (raceOppMath) raceOppMath.classList.remove('hidden');
  if (raceOppQuiz) raceOppQuiz.classList.add('hidden');

  if (raceOppOp) {
    raceOppOp.textContent = q.op === '-' ? '−' : q.op;
  }
  const oppSlots = [raceOppSlot0, raceOppSlot1, raceOppSlot2];
  oppSlots.forEach((slotEl, idx) => {
    if (!slotEl) return;
    slotEl.className = 'race-opp-item';
    if (idx === q.missingIndex) {
      slotEl.classList.add('race-opp-slot');
      if (oppStats.activeTyped === '') {
        slotEl.classList.add('empty');
        slotEl.textContent = '?';
      } else {
        slotEl.textContent = oppStats.activeTyped;
        if (oppStats.activeWrong) {
          slotEl.classList.add('wrong');
        } else {
          slotEl.classList.add('right');
        }
      }
    } else {
      slotEl.textContent = q.nums[idx];
    }
  });
}

function updateRaceHud() {
  if (!isRaceMode || !raceSessionData || !raceHudBar) return;
  const elapsedMs = isAllMode(activePlayMode) ? getAllModeElapsedMs() : (Date.now() - gameStartTime);
  const oppStats = getOpponentStatsAt(raceSessionData.timeline, elapsedMs);
  const oppName = raceSessionData.session.username || 'Opponent';

  if (isAllMode(activePlayMode)) {
    const myDone = rightCount;
    const oppDone = oppStats.right;
    const diff = myDone - oppDone;
    const totalQ = allModeTargetCount || Math.max(1, oppStats.totalQuestions);
    if (raceVsText) {
      raceVsText.textContent = `⚔️ You: ${myDone}/${totalQ} vs ${oppName}: ${oppDone}/${totalQ}`;
    }
    if (raceDiffBadge) {
      raceDiffBadge.className =
        'race-diff-badge ' + (diff > 0 ? 'ahead' : diff < 0 ? 'behind' : 'tied');
      raceDiffBadge.textContent = diff > 0 ? `+${diff}` : diff < 0 ? `${diff}` : 'Tied';
    }
    return;
  }

  const myScore = rightCount - wrongCount;
  const oppScore = oppStats.score;
  const diff = myScore - oppScore;

  if (raceVsText) {
    raceVsText.textContent = `⚔️ You: ${myScore} vs ${oppName}: ${oppScore}`;
  }
  if (raceDiffBadge) {
    raceDiffBadge.className =
      'race-diff-badge ' + (diff > 0 ? 'ahead' : diff < 0 ? 'behind' : 'tied');
    raceDiffBadge.textContent = diff > 0 ? `+${diff}` : diff < 0 ? `${diff}` : 'Tied';
  }
}

function tickRaceHud() {
  if (!isPlaying || !isRaceMode || !raceSessionData) return;
  updateRaceHud();
  raceRafId = requestAnimationFrame(tickRaceHud);
}

function getAllModeElapsedMs(
  nowMs = Date.now(),
  startMs = gameStartTime,
  wrong = wrongCount,
  penaltyMs = typeof ALL_MODE_WRONG_PENALTY_MS === 'number' ? ALL_MODE_WRONG_PENALTY_MS : 3000
) {
  const rawElapsedMs = Math.max(0, nowMs - startMs);
  const wrongPenaltyMs = Math.max(0, Number(wrong) || 0) * Math.max(0, Number(penaltyMs) || 0);
  return rawElapsedMs + wrongPenaltyMs;
}

function clearTimerPenaltyFlash() {
  if (typeof timerPenaltyTimeout !== 'undefined' && timerPenaltyTimeout) {
    clearTimeout(timerPenaltyTimeout);
    timerPenaltyTimeout = null;
  }
  if (typeof timerPenaltyFlash === 'undefined' || !timerPenaltyFlash) return;
  timerPenaltyFlash.classList.remove('animate');
  timerPenaltyFlash.classList.add('hidden');
}

function flashTimerPenalty(
  penaltyMs = typeof ALL_MODE_WRONG_PENALTY_MS === 'number' ? ALL_MODE_WRONG_PENALTY_MS : 3000
) {
  if (typeof timerPenaltyFlash === 'undefined' || !timerPenaltyFlash) return;
  if (typeof timerPenaltyTimeout !== 'undefined' && timerPenaltyTimeout) {
    clearTimeout(timerPenaltyTimeout);
    timerPenaltyTimeout = null;
  }
  const sec = Math.max(1, Math.round((Number(penaltyMs) || 3000) / 1000));
  timerPenaltyFlash.textContent = `+${sec}s`;
  timerPenaltyFlash.classList.remove('hidden', 'animate');
  void timerPenaltyFlash.offsetWidth;
  timerPenaltyFlash.classList.add('animate');
  if (typeof timerPenaltyTimeout !== 'undefined') {
    timerPenaltyTimeout = setTimeout(() => {
      timerPenaltyTimeout = null;
      if (timerPenaltyFlash) {
        timerPenaltyFlash.classList.remove('animate');
        timerPenaltyFlash.classList.add('hidden');
      }
    }, 780);
  }
}

function stopStopwatch() {
  if (stopwatchRafId) {
    cancelAnimationFrame(stopwatchRafId);
    stopwatchRafId = null;
  }
}

function tickStopwatch() {
  if (!isPlaying || isReplaying || !isAllMode(activePlayMode)) {
    stopwatchRafId = null;
    return;
  }
  const elapsedMs = getAllModeElapsedMs();
  timerDisplay.textContent = formatDurationMs(elapsedMs);
  if (isRaceMode) {
    updateRaceHud();
  }
  stopwatchRafId = requestAnimationFrame(tickStopwatch);
}

function updateHud() {
  const isAllLive = isPlaying && !isReplaying && isAllMode(activePlayMode);
  const isAllReplay = Boolean(
    isReplaying &&
    replaySessionData &&
    replaySessionData.session &&
    isAllMode(replaySessionData.session.mode)
  );
  if (isAllLive || isAllReplay) {
    const targetCount = isAllReplay
      ? (replaySessionData.session.targetCount ||
          Math.max(
            rightCount,
            replaySessionData.timeline.segments.filter(s => s.question.right > 0).length
          ))
      : allModeTargetCount;
    if (hudScoreLabel) hudScoreLabel.textContent = 'Progress';
    scoreDisplay.textContent = `${rightCount} / ${targetCount}`;
    rightDisplay.textContent = rightCount;
    wrongDisplay.textContent = wrongCount;
    const elapsedMs = isAllReplay ? replayElapsedMs : getAllModeElapsedMs();
    timerDisplay.textContent = formatDurationMs(elapsedMs);
    if (isRaceMode && isAllLive) {
      updateRaceHud();
    }
    return;
  }

  if (hudScoreLabel) hudScoreLabel.textContent = 'Score';
  const score = rightCount - wrongCount;
  scoreDisplay.textContent = score;
  rightDisplay.textContent = rightCount;
  wrongDisplay.textContent = wrongCount;
  timerDisplay.textContent = `${timeLeft}s`;
  if (isRaceMode) {
    updateRaceHud();
  }
}

function schedulePracticeWrongAdvance(delayMs) {
  if (quizChoiceLockTimeout) {
    clearTimeout(quizChoiceLockTimeout);
    quizChoiceLockTimeout = null;
  }
  quizChoiceLockTimeout = setTimeout(() => {
    quizChoiceLockTimeout = null;
    isPracticeWrongPaused = false;
    if (isPlaying && !isReplaying) {
      nextQuestion();
    }
  }, delayMs);
}

function advanceFromPracticeWrong() {
  if (!isPlaying || isReplaying || !isPracticeWrongPaused) return false;
  if (Date.now() - practiceWrongShownAt < 220) return true;
  if (quizChoiceLockTimeout) {
    clearTimeout(quizChoiceLockTimeout);
    quizChoiceLockTimeout = null;
  }
  isPracticeWrongPaused = false;
  nextQuestion();
  return true;
}

function nextQuestion() {
  if (quizChoiceLockTimeout) {
    clearTimeout(quizChoiceLockTimeout);
    quizChoiceLockTimeout = null;
  }
  isPracticeWrongPaused = false;
  if (equationCard) {
    equationCard.classList.remove('is-practice-paused');
  }
  stopStudySpeech();
  if (quizPracticeNote) {
    quizPracticeNote.textContent = '';
    quizPracticeNote.classList.add('hidden');
  }
  if (quizPracticeHint) {
    quizPracticeHint.classList.add('hidden');
  }
  currentQuestion = generateQuestion();
  typedAnswer = '';
  isWrong = false;
  isTypedAmbiguous = false;
  questionStartTime = Date.now();
  currentQuestionRecord = currentQuestion
    ? {
        nums: [...currentQuestion.nums],
        op: currentQuestion.op,
        missingIndex: currentQuestion.missingIndex,
        prompt: currentQuestion.prompt,
        expected: currentQuestion.answer,
        distractor: currentQuestion.distractor,
        choices: currentQuestion.choices ? [...currentQuestion.choices] : undefined,
        answers: [],
        wrongAnswers: [],
        right: 0,
        wrong: 0,
        durationMs: 0
      }
    : null;
  renderQuestion();
  if (isPlaying && !isReplaying && isAudioQuestion(currentQuestion)) {
    playCurrentQuestionAudio({ delayMs: currentGameQuestions.length === 0 ? 0 : 160 });
  } else if (isPlaying && isPracticeMode && !isReplaying && studyAutoSpeak && isSpeechSynthesisSupported()) {
    const payload = getStudyPromptSpeakPayload(getActiveConfig(), currentQuestion, false);
    if (payload && hasSpeechVoiceForLang(payload.lang)) {
      speakStudyText(payload.text, payload.lang);
    }
  }
}

function handleChoiceInput(choiceIdx) {
  if (!isPlaying || isReplaying || !currentQuestion || currentQuestion.op !== '?') return;
  if (isPracticeWrongPaused) {
    advanceFromPracticeWrong();
    return;
  }
  if (quizChoiceLockTimeout) return;
  if (isAudioQuestion(currentQuestion)) {
    stopQuizAudioPlayback();
  }
  const choices = currentQuestion.choices || [];
  if (choiceIdx < 0 || choiceIdx >= choices.length) return;

  playKeyClickSound();
  const chosenText = String(choices[choiceIdx]);
  const expectedStr = String(currentQuestion.answer);

  if (chosenText === expectedStr) {
    rightCount += 1;
    currentStreak += 1;
    playRightSound(currentStreak);
    if (currentQuestionRecord) {
      currentQuestionRecord.answers.push(chosenText);
      currentQuestionRecord.right = 1;
      currentQuestionRecord.durationMs = Date.now() - questionStartTime;
      currentGameQuestions.push(currentQuestionRecord);
      updateQuestionLastPerformance(userId, activeConfigId, currentQuestionRecord, activePlayMode);
      currentQuestionRecord = null;
    }
    updateHud();
    if (isAllMode(activePlayMode) && allModeDeck.length === 0) {
      finishGame(true, { lockPostGame: true });
      return;
    }
    nextQuestion();
    return;
  }

  // Wrong choice on 2-choice question: deduct 1 point (or requeue in 'all' mode), flash wrong/right briefly, and move to next question
  wrongCount += 1;
  currentStreak = 0;
  typedAnswer = chosenText;
  isWrong = true;
  playWrongSound();
  if (currentQuestionRecord) {
    currentQuestionRecord.answers.push(chosenText);
    currentQuestionRecord.wrongAnswers.push(chosenText);
    currentQuestionRecord.wrong = 1;
    currentQuestionRecord.right = 0;
    currentQuestionRecord.durationMs = Date.now() - questionStartTime;
    currentGameQuestions.push(currentQuestionRecord);
    updateQuestionLastPerformance(userId, activeConfigId, currentQuestionRecord, activePlayMode);
    currentQuestionRecord = null;
  }
  if (isAllMode(activePlayMode) && !isPracticeMode) {
    requeueAllModeQuestion(currentQuestion);
    flashTimerPenalty();
  }
  updateHud();
  if (isPracticeMode) {
    isPracticeWrongPaused = true;
    practiceWrongShownAt = Date.now();
    renderQuestion();
    let autoSpoke = false;
    if (isAudioQuestion(currentQuestion) && isSpeechSynthesisSupported()) {
      const correctToken = isAudioVal(currentQuestion.prompt)
        ? currentQuestion.prompt
        : String(currentQuestion.answer);
      autoSpoke = playAudioToken(correctToken, { delayMs: 180 });
    } else if (studyAutoSpeak && isSpeechSynthesisSupported()) {
      const payload = getStudyPromptSpeakPayload(getActiveConfig(), currentQuestion, true);
      if (payload && hasSpeechVoiceForLang(payload.lang)) {
        speakStudyText(payload.text, payload.lang);
        autoSpoke = true;
      }
    }
    schedulePracticeWrongAdvance((currentQuestion.note || autoSpoke) ? 2800 : 1200);
  } else {
    renderQuestion();
    quizChoiceLockTimeout = setTimeout(() => {
      quizChoiceLockTimeout = null;
      if (isPlaying && !isReplaying) {
        nextQuestion();
      }
    }, 190);
  }
}

function handleDigitInput(digitStr) {
  if (!isPlaying || isReplaying || !currentQuestion || currentQuestion.op === '?') return;
  if (quizChoiceLockTimeout) return;

  playKeyClickSound();

  // Wrong question automatically erases the answer when a new answer starts being typed
  if (isWrong) {
    typedAnswer = '';
    isWrong = false;
  }

  typedAnswer += digitStr;
  const expectedStr = String(currentQuestion.answer);

  // Right question automatically goes to the next question
  if (typedAnswer === expectedStr) {
    rightCount += 1;
    currentStreak += 1;
    playRightSound(currentStreak);
    if (currentQuestionRecord) {
      currentQuestionRecord.answers.push(typedAnswer);
      currentQuestionRecord.right = 1;
      currentQuestionRecord.durationMs = Date.now() - questionStartTime;
      currentGameQuestions.push(currentQuestionRecord);
      updateQuestionLastPerformance(userId, activeConfigId, currentQuestionRecord, activePlayMode);
      currentQuestionRecord = null;
    }
    updateHud();
    if (isAllMode(activePlayMode) && allModeDeck.length === 0) {
      finishGame(true, { lockPostGame: true });
      return;
    }
    nextQuestion();
    return;
  }

  // If the expected answer starts with the typed prefix (e.g. multi-digit or leading '-'), wait for next key
  if (expectedStr.startsWith(typedAnswer)) {
    renderQuestion();
    return;
  }

  // Otherwise, the typed answer is wrong
  wrongCount += 1;
  currentStreak = 0;
  isWrong = true;
  playWrongSound();
  if (currentQuestionRecord) {
    currentQuestionRecord.answers.push(typedAnswer);
    currentQuestionRecord.wrongAnswers.push(typedAnswer);
    currentQuestionRecord.wrong += 1;
    currentQuestionRecord.durationMs = Date.now() - questionStartTime;
    if (isAllMode(activePlayMode) && !isPracticeMode) {
      currentQuestionRecord.right = 0;
      currentGameQuestions.push(currentQuestionRecord);
      updateQuestionLastPerformance(userId, activeConfigId, currentQuestionRecord, activePlayMode);
      currentQuestionRecord = null;
    }
  }
  if (isAllMode(activePlayMode) && !isPracticeMode) {
    requeueAllModeQuestion(currentQuestion);
    flashTimerPenalty();
    updateHud();
    renderQuestion();
    quizChoiceLockTimeout = setTimeout(() => {
      quizChoiceLockTimeout = null;
      if (isPlaying && !isReplaying) {
        nextQuestion();
      }
    }, 190);
    return;
  }
  updateHud();
  renderQuestion();
}

function handleTypedCharInput(rawKey) {
  if (!isPlaying || isReplaying || !currentQuestion || currentQuestion.op !== '?') return;
  if (!isTypedMode(activePlayMode)) return;
  if (quizChoiceLockTimeout) return;

  const activeCfg = getActiveConfig();
  const index = getTypedPrefixIndex(activeCfg);
  if (!index) return;

  if (rawKey === 'Backspace') {
    if (!typedAnswer) return;
    playKeyClickSound();
    if (isWrong || isTypedAmbiguous) {
      typedAnswer = '';
      isWrong = false;
      isTypedAmbiguous = false;
    } else {
      typedAnswer = typedAnswer.slice(0, -1);
    }
    renderQuestion();
    return;
  }

  const ch = normalizeTypedKeyInput(rawKey, index);
  if (!ch) return;

  const basePrefix = (isWrong || isTypedAmbiguous) ? '' : typedAnswer;
  const validNextChars = getTypedValidNextChars(index, basePrefix);
  if (!validNextChars.has(ch)) {
    return;
  }

  if (isAudioQuestion(currentQuestion)) {
    stopQuizAudioPlayback();
  }
  playKeyClickSound();
  isWrong = false;
  isTypedAmbiguous = false;

  const candidate = basePrefix + ch;
  const result = evaluateTypedPrefix(index, currentQuestion.prompt, currentQuestion.answer, candidate);

  if (result.status === 'right') {
    rightCount += 1;
    currentStreak += 1;
    playRightSound(currentStreak);
    if (currentQuestionRecord) {
      currentQuestionRecord.answers.push(String(currentQuestion.answer));
      currentQuestionRecord.right = 1;
      currentQuestionRecord.durationMs = Date.now() - questionStartTime;
      currentGameQuestions.push(currentQuestionRecord);
      updateQuestionLastPerformance(userId, activeConfigId, currentQuestionRecord, activePlayMode);
      currentQuestionRecord = null;
    }
    updateHud();
    if (isAllMode(activePlayMode) && allModeDeck.length === 0) {
      finishGame(true, { lockPostGame: true });
      return;
    }
    nextQuestion();
    return;
  }

  if (result.status === 'continue') {
    typedAnswer = candidate;
    renderQuestion();
    return;
  }

  if (result.status === 'ambiguous') {
    typedAnswer = candidate;
    isTypedAmbiguous = true;
    renderQuestion();
    return;
  }

  // Wrong enabled keystroke: clear on next key & retry in place (no skip, no reveal)
  wrongCount += 1;
  currentStreak = 0;
  isWrong = true;
  typedAnswer = candidate;
  playWrongSound();
  if (currentQuestionRecord) {
    currentQuestionRecord.answers.push(candidate);
    currentQuestionRecord.wrongAnswers.push(candidate);
    currentQuestionRecord.wrong += 1;
    currentQuestionRecord.durationMs = Date.now() - questionStartTime;
  }
  if (isAllMode(activePlayMode) && !isPracticeMode) {
    flashTimerPenalty();
  }
  updateHud();
  renderQuestion();
}

function stopCelebration() {
  if (celebrationRafId) {
    cancelAnimationFrame(celebrationRafId);
    celebrationRafId = null;
  }
  if (celebrationCanvas) {
    celebrationCanvas.classList.add('hidden');
    const ctx = celebrationCanvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, celebrationCanvas.width, celebrationCanvas.height);
    }
  }
}

function triggerCelebration(isNewHigh = false) {
  playVictorySound(isNewHigh);
  if (lastResult) {
    lastResult.classList.remove('celebrate-pop');
    void lastResult.offsetWidth;
    lastResult.classList.add('celebrate-pop');
  }

  if (!celebrationCanvas) return;
  stopCelebration();

  const dpr = window.devicePixelRatio || 1;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  celebrationCanvas.width = vw * dpr;
  celebrationCanvas.height = vh * dpr;
  celebrationCanvas.classList.remove('hidden');

  const ctx = celebrationCanvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  let originX = vw / 2;
  let originY = Math.min(vh * 0.25, 160);
  if (lastResult) {
    const rect = lastResult.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      originX = rect.left + rect.width / 2;
      originY = rect.top + rect.height / 2;
    }
  }

  const colors = isNewHigh
    ? ['#16a34a', '#22c55e', '#f59e0b', '#fbbf24', '#2563eb', '#ec4899', '#8b5cf6']
    : ['#2563eb', '#3b82f6', '#16a34a', '#f59e0b', '#ec4899', '#06b6d4'];

  const count = isNewHigh ? 90 : 55;
  const particles = [];

  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.15;
    const speed = (isNewHigh ? 6.5 : 5.2) + Math.random() * (isNewHigh ? 8.5 : 6.5);
    particles.push({
      x: originX + (Math.random() - 0.5) * 90,
      y: originY + (Math.random() - 0.5) * 24,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - Math.random() * 2.5,
      w: 6 + Math.random() * 6,
      h: 4 + Math.random() * 5,
      color: colors[i % colors.length],
      rotation: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.25,
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.08 + Math.random() * 0.08,
      isCircle: i % 5 === 0,
      opacity: 1
    });
  }

  const startMs = performance.now();
  const maxDurationMs = 2400;

  function frame(now) {
    const elapsed = now - startMs;
    ctx.clearRect(0, 0, vw, vh);

    let alive = 0;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.wobble += p.wobbleSpeed;
      p.x += p.vx + Math.sin(p.wobble) * 0.6;
      p.y += p.vy;
      p.vx *= 0.985;
      p.vy = p.vy * 0.985 + 0.26;
      p.rotation += p.spin;

      if (elapsed > maxDurationMs * 0.65) {
        p.opacity = Math.max(0, 1 - (elapsed - maxDurationMs * 0.65) / (maxDurationMs * 0.35));
      }

      if (p.y < vh + 30 && p.opacity > 0.02) {
        alive += 1;
        ctx.save();
        ctx.globalAlpha = p.opacity;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        if (p.isCircle) {
          ctx.beginPath();
          ctx.arc(0, 0, p.w * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.cos(p.wobble));
        }
        ctx.restore();
      }
    }

    if (alive > 0 && elapsed < maxDurationMs) {
      celebrationRafId = requestAnimationFrame(frame);
    } else {
      stopCelebration();
    }
  }

  celebrationRafId = requestAnimationFrame(frame);
}

let pendingFullscreenPromise = null;

function enterAndroidImmersiveFullscreen() {
  if (!/Android/i.test(navigator.userAgent)) return Promise.resolve();
  if (document.fullscreenElement) return Promise.resolve();
  if (pendingFullscreenPromise) return pendingFullscreenPromise;
  const docEl = document.documentElement;
  if (docEl.requestFullscreen) {
    pendingFullscreenPromise = docEl
      .requestFullscreen({ navigationUI: 'hide' })
      .catch(() => {})
      .finally(() => {
        pendingFullscreenPromise = null;
      });
    return pendingFullscreenPromise;
  }
  return Promise.resolve();
}

function getOneMinRemainingSeconds(
  nowMs = Date.now(),
  startMs = gameStartTime,
  durationSec = GAME_DURATION_SECONDS
) {
  const elapsedMs = Math.max(0, nowMs - startMs);
  const remainingMs = Math.max(0, durationSec * 1000 - elapsedMs);
  return Math.ceil(remainingMs / 1000);
}

function syncOneMinTimer() {
  if (!isPlaying || isReplaying || isAllMode(activePlayMode)) return;
  const nextTimeLeft = getOneMinRemainingSeconds();
  if (nextTimeLeft === timeLeft) return;
  const prevTimeLeft = timeLeft;
  timeLeft = nextTimeLeft;
  updateHud();
  if (timeLeft >= 1 && timeLeft <= 5 && timeLeft < prevTimeLeft) {
    playCountdownTickSound(timeLeft);
  }
  if (timeLeft <= 0) {
    finishGame(true, { lockPostGame: true });
  }
}

async function startGame(practice = false, raceTargetSession = null) {
  enterAndroidImmersiveFullscreen();
  if (isPlaying || isLoadingStudyPack) return;
  clearPostGameLock();
  resetQuitConfirm();
  stopCelebration();
  stopStopwatch();
  clearTimerPenaltyFlash();
  if (raceRafId) {
    cancelAnimationFrame(raceRafId);
    raceRafId = null;
  }
  if (isReplaying) {
    stopReplay(false);
  }
  saveUsername(usernameInput.value);
  closeNewConfigPanel();

  if (raceTargetSession && raceTargetSession.configId && configs.some(c => c.id === raceTargetSession.configId)) {
    activeConfigId = raceTargetSession.configId;
    if (raceTargetSession.mode) {
      const normRaceMode = normalizeGameMode(raceTargetSession.mode);
      activeTimingMode = getTimingMode(normRaceMode);
      activeInputMode = getInputMode(normRaceMode);
      localStorage.setItem(STORAGE_KEYS.activeGameMode, activeTimingMode);
      localStorage.setItem(STORAGE_KEYS.activeInputMode, activeInputMode);
    }
    localStorage.setItem(STORAGE_KEYS.activeConfigId, activeConfigId);
    renderConfigsUI();
    renderLeaderboard();
    renderReview();
  }

  const activeCfg = getActiveConfig();
  if (!raceTargetSession && typeof isConfigIncompatibleWithInput === 'function' && isConfigIncompatibleWithInput(activeCfg)) {
    return;
  }
  if (activeCfg && activeCfg.geoRegion === 'ch' && typeof preloadSwissCantonFlags === 'function') {
    preloadSwissCantonFlags();
  }
  if (activeCfg && activeCfg.isLazyStudy && !activeCfg.studyDataLoaded && typeof ensureStudyConfigLoaded === "function") {
    isLoadingStudyPack = true;
    const prevPlayText = playBtn ? playBtn.textContent : "";
    const prevPracticeText = practiceBtn ? practiceBtn.textContent : "";
    if (playBtn) {
      playBtn.disabled = true;
      if (!practice && !raceTargetSession) playBtn.textContent = "Loading…";
    }
    if (practiceBtn) {
      practiceBtn.disabled = true;
      if (practice) practiceBtn.textContent = "Loading…";
    }
    let loaded = false;
    try {
      loaded = await ensureStudyConfigLoaded(activeCfg);
    } finally {
      isLoadingStudyPack = false;
      if (playBtn) {
        playBtn.disabled = false;
        if (typeof updatePlayButtonLabel === 'function') {
          updatePlayButtonLabel();
        } else {
          playBtn.textContent = prevPlayText || "Play 1-Minute Game";
        }
      }
      if (practiceBtn) {
        practiceBtn.disabled = false;
        practiceBtn.textContent = prevPracticeText || "Practice Weak & Slow";
      }
    }
    if (!loaded || isPlaying) {
      if (!loaded) {
        showAppNotice("Could not load this study pack. Please check your connection and try again.", { isError: true });
      }
      return;
    }
  }
  if (!isConfigPlayable(activeCfg)) return;
  const isQuiz = isQuizConfig(activeCfg);
  if (
    isQuiz &&
    Array.isArray(activeCfg.items) &&
    activeCfg.items[0] &&
    (isAudioVal(activeCfg.items[0][0]) || isAudioVal(activeCfg.items[0][1])) &&
    !isSpeechSynthesisSupported()
  ) {
    showAppNotice('Audio playback requires Web Speech API support in your browser.', { isError: true });
  }

  const resolvedPlayMode = raceTargetSession
    ? normalizeGameMode(raceTargetSession.mode)
    : (practice
        ? (isTypedMode(activeGameMode) && isTypedEligibleConfig(activeCfg) ? '1min_type' : '1min')
        : getEffectiveGameModeForConfig(activeCfg, activeTimingMode, activeInputMode));

  allModeDeck = [];
  allModeTargetCount = 0;

  if (isAllMode(resolvedPlayMode)) {
    if (raceTargetSession && Array.isArray(raceTargetSession.questions) && raceTargetSession.questions.length > 0) {
      const pendingWrongByKey = new Map();
      raceTargetSession.questions.forEach((rawQ) => {
        const nq = normalizeQuestionRecord(rawQ, activeCfg.id);
        const key = getQuestionKeyFromRecord(nq);
        const pendingWrong = pendingWrongByKey.get(key) || 0;
        if (pendingWrong > 0) {
          if (nq.right > 0) {
            pendingWrongByKey.set(key, pendingWrong - 1);
          }
          return;
        }
        if (nq.op === '?') {
          allModeDeck.push({
            qIdx: Number(nq.nums && nq.nums[0]) || 0,
            dIdx: Number(nq.nums && nq.nums[1]),
            choiceOrder: nq.missingIndex === 1 ? 1 : 0
          });
        } else {
          allModeDeck.push({
            nums: [...nq.nums],
            op: nq.op,
            missingIndex: nq.missingIndex,
            answer: nq.expected,
            key
          });
        }
        if (nq.right === 0) {
          pendingWrongByKey.set(key, pendingWrong + 1);
        }
      });
    } else {
      allModeDeck = buildAllModeDeck(activeCfg, ALL_MODE_MAX_QUESTIONS);
    }
    allModeTargetCount = allModeDeck.length;
    if (allModeTargetCount === 0) return;
  }

  activePlayMode = resolvedPlayMode;
  isPlaying = true;
  isRaceMode = Boolean(raceTargetSession && Array.isArray(raceTargetSession.questions) && raceTargetSession.questions.length > 0);
  isPracticeMode = !isRaceMode && Boolean(practice);
  raceSessionData = isRaceMode
    ? {
        session: raceTargetSession,
        timeline: buildReplayTimeline(raceTargetSession),
        questionIndex: 0
      }
    : null;
  timeLeft = GAME_DURATION_SECONDS;
  rightCount = 0;
  wrongCount = 0;
  currentStreak = 0;
  currentQuestion = null;
  gameStartTime = Date.now();
  currentGameQuestions = [];
  currentGameQuizDeck = [];
  currentGameQuizDeckConfigId = '';
  currentGameSeenKeys = new Set();
  currentGameRecentKeys = [];
  currentQuestionRecord = null;
  getAudioContext();

  const isTyped = isQuiz && isTypedMode(resolvedPlayMode);
  if (isTyped) {
    currentKeyboardLayoutKey = '';
    getTypedPrefixIndex(activeCfg);
  }
  isTypedAmbiguous = false;

  if (replayPanel) replayPanel.classList.add('hidden');
  if (replayRaceChartWrap) replayRaceChartWrap.classList.add('hidden');
  if (replayResultBanner) replayResultBanner.classList.add('hidden');
  if (raceHudBar) raceHudBar.classList.toggle('hidden', !isRaceMode);
  if (raceOppEq) raceOppEq.classList.add('hidden');
  keypad.classList.toggle('hidden', isQuiz);
  if (quizChoicesEl) {
    quizChoicesEl.classList.remove('replay-compact');
    quizChoicesEl.classList.toggle('hidden', !isQuiz || isTyped);
  }
  if (quizKeyboardEl) {
    quizKeyboardEl.classList.toggle('hidden', !isTyped);
  }
  if (typedAnswerBar) {
    typedAnswerBar.classList.toggle('hidden', !isTyped);
  }
  gameView.classList.toggle('is-quiz-mode', isQuiz && !isTyped);
  gameView.classList.toggle('is-typed-mode', isTyped);
  gameView.classList.toggle('is-math-mode', !isQuiz);
  gameView.classList.toggle('is-race-mode', isRaceMode);
  if (gameLandscapeBtn) gameLandscapeBtn.classList.remove('hidden');
  quitBtn.textContent = getDefaultQuitBtnLabel();
  setPlayingControlsLocked(true);
  deleteUserBtn.classList.add('hidden');
  updateInstallBtnVisibility();
  if (userView) userView.classList.remove('active');
  if (typeof statsView !== 'undefined' && statsView) statsView.classList.remove('active');
  homeView.classList.remove('active');
  gameView.classList.add('active');
  updateLandscapeToggleUI();
  applyGameplayOrientation();

  updateHud();
  nextQuestion();

  clearInterval(timerInterval);
  timerInterval = null;
  if (isAllMode(activePlayMode)) {
    tickStopwatch();
  } else {
    if (isRaceMode) {
      raceRafId = requestAnimationFrame(tickRaceHud);
    }
    timerInterval = setInterval(syncOneMinTimer, 150);
  }
}

function startRace(targetSession) {
  if (!targetSession || !Array.isArray(targetSession.questions) || targetSession.questions.length === 0) return;
  startGame(false, targetSession);
}

async function finishGame(saveScore, options = {}) {
  clearInterval(timerInterval);
  timerInterval = null;
  stopStopwatch();
  clearTimerPenaltyFlash();
  resetQuitConfirm();
  setPlayingControlsLocked(false);
  if (quizChoiceLockTimeout) {
    clearTimeout(quizChoiceLockTimeout);
    quizChoiceLockTimeout = null;
  }
  isPracticeWrongPaused = false;
  if (equationCard) {
    equationCard.classList.remove('is-practice-paused');
  }
  stopStudySpeech();
  if (quizPracticeNote) {
    quizPracticeNote.textContent = '';
    quizPracticeNote.classList.add('hidden');
  }
  if (quizPracticeHint) {
    quizPracticeHint.classList.add('hidden');
  }
  if (quizSpeakBtn) {
    quizSpeakBtn.classList.add('hidden');
  }
  if (quizAutoSpeakBtn) {
    quizAutoSpeakBtn.classList.add('hidden');
  }
  if (raceRafId) {
    cancelAnimationFrame(raceRafId);
    raceRafId = null;
  }
  const finishedMode = normalizeGameMode(activePlayMode);
  const finishedIsAll = isAllMode(finishedMode);
  const finishedTargetCount = allModeTargetCount;
  const completedAll =
    finishedIsAll &&
    finishedTargetCount > 0 &&
    rightCount >= finishedTargetCount &&
    allModeDeck.length === 0;
  isPlaying = false;
  const wasPractice = isPracticeMode;
  const wasRace = isRaceMode;
  const finishedRaceSession = raceSessionData ? raceSessionData.session : null;
  isPracticeMode = false;
  isRaceMode = false;
  raceSessionData = null;
  activePlayMode = '1min';
  allModeDeck = [];
  allModeTargetCount = 0;
  isTypedAmbiguous = false;
  if (raceHudBar) raceHudBar.classList.add('hidden');
  if (raceOppEq) raceOppEq.classList.add('hidden');
  if (quizKeyboardEl) quizKeyboardEl.classList.add('hidden');
  if (typedAnswerBar) typedAnswerBar.classList.add('hidden');

  const finishNowMs = Date.now();
  const rawDurationMs = Math.max(1, finishNowMs - gameStartTime);
  const gameDurationMs = !finishedIsAll
    ? Math.min(GAME_DURATION_SECONDS * 1000, rawDurationMs)
    : Math.max(1, getAllModeElapsedMs(finishNowMs, gameStartTime, wrongCount));

  if (currentQuestionRecord && currentQuestionRecord.wrong > 0) {
    const endTimeMs = !finishedIsAll
      ? Math.min(Date.now(), gameStartTime + GAME_DURATION_SECONDS * 1000)
      : Date.now();
    currentQuestionRecord.durationMs = Math.max(0, endTimeMs - questionStartTime);
    currentGameQuestions.push(currentQuestionRecord);
    updateQuestionLastPerformance(userId, activeConfigId, currentQuestionRecord, finishedMode);
    currentQuestionRecord = null;
  }
  flushQuestionStatsToStorage();

  const finalScore = rightCount - wrongCount;
  const normalizedQuestions = currentGameQuestions.map(q => normalizeQuestionRecord(q, activeConfigId));

  deleteUserBtn.classList.remove('hidden');
  updateInstallBtnVisibility();
  if (gameLandscapeBtn) gameLandscapeBtn.classList.add('hidden');
  gameView.classList.remove('active', 'is-quiz-mode', 'is-typed-mode', 'is-math-mode', 'is-race-mode');
  applyGameplayOrientation();
  homeView.classList.add('active');
  if (options && options.lockPostGame) {
    activatePostGameLock();
  }
  updateAllSwitcherRowsOverflow();

  if (finishedIsAll) {
    const shouldSaveLocal = Boolean(normalizedQuestions.length > 0 && (saveScore || !completedAll));
    let opponentRecord = null;
    if (wasRace && finishedRaceSession) {
      const oppRight = typeof finishedRaceSession.right === 'number' ? finishedRaceSession.right : 0;
      const oppWrong = typeof finishedRaceSession.wrong === 'number' ? finishedRaceSession.wrong : 0;
      const oppScore = typeof finishedRaceSession.score === 'number'
        ? finishedRaceSession.score
        : oppRight - oppWrong;
      opponentRecord = {
        username: finishedRaceSession.username || 'Opponent',
        score: oppScore,
        right: oppRight,
        wrong: oppWrong,
        durationMs: finishedRaceSession.durationMs || GAME_DURATION_SECONDS * 1000,
        targetCount: finishedRaceSession.targetCount || oppRight,
        questions: (finishedRaceSession.questions || []).map(q => normalizeQuestionRecord(q, activeConfigId))
      };
    }

    if (shouldSaveLocal) {
      const sessionRecord = {
        userId,
        username,
        configId: activeConfigId,
        mode: finishedMode,
        completedAll,
        targetCount: finishedTargetCount,
        playedAt: Date.now(),
        isPractice: wasRace || !completedAll || !saveScore,
        isRace: wasRace,
        opponent: opponentRecord,
        score: finalScore,
        right: rightCount,
        wrong: wrongCount,
        durationMs: gameDurationMs,
        questions: normalizedQuestions
      };
      lastCompletedSession = sessionRecord;
      saveGameReviewToStorage(sessionRecord);
      renderReview();

      if (replayLastBtn) replayLastBtn.classList.toggle('hidden', normalizedQuestions.length === 0);

      const penaltySec = Math.round(
        (wrongCount * (typeof ALL_MODE_WRONG_PENALTY_MS === 'number' ? ALL_MODE_WRONG_PENALTY_MS : 3000)) / 1000
      );
      const wrongPenaltyText = wrongCount > 0 ? ` (+${penaltySec}s)` : '';

      if (!saveScore || !completedAll) {
        lastResult.classList.remove('new-high-score');
        lastScoreLabel.textContent = `Ended Early (${rightCount}/${finishedTargetCount}) · Not Ranked`;
        lastScoreValue.textContent = formatDurationMs(gameDurationMs);
        lastScoreDetail.textContent = `${rightCount}/${finishedTargetCount} right · ${wrongCount} wrong${wrongPenaltyText}`;
        lastResult.classList.remove('hidden');
        return;
      }

      if (wasRace && opponentRecord) {
        const oppName = opponentRecord.username;
        const oppDurMs = opponentRecord.durationMs;
        const diffMs = gameDurationMs - oppDurMs;
        lastResult.classList.toggle('new-high-score', diffMs < 0);
        if (diffMs < 0) {
          lastScoreLabel.textContent = `🏆 Beat ${oppName} by ${formatDurationMs(-diffMs)}! · Not Ranked`;
        } else if (diffMs === 0) {
          lastScoreLabel.textContent = `🤝 Tied with ${oppName}! · Not Ranked`;
        } else {
          lastScoreLabel.textContent = `⚔️ Race vs ${oppName} (+${formatDurationMs(diffMs)}) · Not Ranked`;
        }
        lastScoreValue.textContent = formatDurationMs(gameDurationMs);
        lastScoreDetail.textContent =
          `You: ${formatDurationMs(gameDurationMs)} (${wrongCount}✗) · ${oppName}: ${formatDurationMs(oppDurMs)} (${opponentRecord.wrong}✗)`;
        lastResult.classList.remove('hidden');
        triggerCelebration(diffMs < 0);
        return;
      }

      const isPlausible = typeof isPlausibleTimeSession === 'function'
        ? isPlausibleTimeSession(gameDurationMs, sessionRecord)
        : true;
      if (!isPlausible) {
        lastResult.classList.remove('new-high-score');
        lastScoreLabel.textContent = 'Completed · Too Fast to Rank';
        lastScoreValue.textContent = formatDurationMs(gameDurationMs);
        lastScoreDetail.textContent = `${rightCount}/${finishedTargetCount} right · ${wrongCount} wrong${wrongPenaltyText}`;
        lastResult.classList.remove('hidden');
        return;
      }

      const boardsForMode = typeof getLeaderboardsMapForMode === 'function'
        ? getLeaderboardsMapForMode(finishedMode)
        : timeLeaderboardsMap;
      const cachedEntry = boardsForMode[activeConfigId] && boardsForMode[activeConfigId][userId];
      const hasCached = Boolean(cachedEntry && typeof cachedEntry.durationMs === 'number' && cachedEntry.durationMs > 0);
      const isInitialNewBest = typeof isBetterTimeAttackResult === 'function'
        ? isBetterTimeAttackResult(gameDurationMs, wrongCount, cachedEntry)
        : (!hasCached || gameDurationMs < cachedEntry.durationMs);
      const isFasterTime = !hasCached || gameDurationMs < cachedEntry.durationMs;
      const isCleanerTie = hasCached && isInitialNewBest && gameDurationMs === cachedEntry.durationMs;
      lastResult.classList.toggle('new-high-score', isInitialNewBest);
      lastScoreLabel.textContent = isFasterTime
        ? '★ New Best Time!'
        : (isCleanerTie ? '★ New Best (Fewer Mistakes)!' : 'Last Time');
      lastScoreValue.textContent = formatDurationMs(gameDurationMs);
      lastScoreDetail.textContent = `${rightCount}/${finishedTargetCount} right · ${wrongCount} wrong${wrongPenaltyText}`;
      lastResult.classList.remove('hidden');
      triggerCelebration(isInitialNewBest);
      await submitTimeToLeaderboard(gameDurationMs, sessionRecord, finishedMode);
    } else {
      renderReview();
    }
    return;
  }

  if (saveScore) {
    let opponentRecord = null;
    if (wasRace && finishedRaceSession) {
      const oppRight = typeof finishedRaceSession.right === 'number' ? finishedRaceSession.right : 0;
      const oppWrong = typeof finishedRaceSession.wrong === 'number' ? finishedRaceSession.wrong : 0;
      const oppScore = typeof finishedRaceSession.score === 'number'
        ? finishedRaceSession.score
        : oppRight - oppWrong;
      opponentRecord = {
        username: finishedRaceSession.username || 'Opponent',
        score: oppScore,
        right: oppRight,
        wrong: oppWrong,
        durationMs: finishedRaceSession.durationMs || GAME_DURATION_SECONDS * 1000,
        questions: (finishedRaceSession.questions || []).map(q => normalizeQuestionRecord(q, activeConfigId))
      };
    }

    const sessionRecord = {
      userId,
      username,
      configId: activeConfigId,
      mode: finishedMode,
      playedAt: Date.now(),
      isPractice: wasPractice || wasRace,
      isRace: wasRace,
      opponent: opponentRecord,
      score: finalScore,
      right: rightCount,
      wrong: wrongCount,
      durationMs: gameDurationMs,
      questions: normalizedQuestions
    };
    lastCompletedSession = sessionRecord;
    saveGameReviewToStorage(sessionRecord);
    renderReview();

    const hasReplayableQuestions = normalizedQuestions.length > 0;
    if (replayLastBtn) replayLastBtn.classList.toggle('hidden', !hasReplayableQuestions);

    if (wasRace && opponentRecord) {
      const oppName = opponentRecord.username;
      const oppRight = opponentRecord.right;
      const oppWrong = opponentRecord.wrong;
      const oppScore = opponentRecord.score;
      const diff = finalScore - oppScore;
      const diffStr = diff > 0 ? `+${diff}` : String(diff);

      lastResult.classList.toggle('new-high-score', diff > 0);
      if (diff > 0) {
        lastScoreLabel.textContent = `🏆 Beat ${oppName}! (${diffStr}) · Not Ranked`;
      } else if (diff === 0) {
        lastScoreLabel.textContent = `🤝 Tied with ${oppName}! · Not Ranked`;
      } else {
        lastScoreLabel.textContent = `⚔️ Race vs ${oppName} (${diffStr}) · Not Ranked`;
      }
      lastScoreValue.textContent = finalScore;
      lastScoreDetail.textContent = `You: ${finalScore} (${rightCount}✓ ${wrongCount}✗) · ${oppName}: ${oppScore} (${oppRight}✓ ${oppWrong}✗)`;
      lastResult.classList.remove('hidden');
      triggerCelebration(diff > 0);
    } else if (wasPractice) {
      lastResult.classList.remove('new-high-score');
      lastScoreLabel.textContent = 'Practice Score (Not Ranked)';
      lastScoreValue.textContent = finalScore;
      lastScoreDetail.textContent = `${rightCount} right · ${wrongCount} wrong`;
      lastResult.classList.remove('hidden');
      triggerCelebration(false);
    } else {
      const boardsForMode = typeof getLeaderboardsMapForMode === 'function'
        ? getLeaderboardsMapForMode(finishedMode)
        : leaderboardsMap;
      const cachedEntry = boardsForMode[activeConfigId] && boardsForMode[activeConfigId][userId];
      const isInitialNewHigh =
        finalScore > 0 &&
        (!cachedEntry || typeof cachedEntry.score !== 'number' || finalScore > cachedEntry.score);
      lastResult.classList.toggle('new-high-score', isInitialNewHigh);
      lastScoreLabel.textContent = isInitialNewHigh ? '★ New High Score!' : 'Last Score';
      lastScoreValue.textContent = finalScore;
      lastScoreDetail.textContent = `${rightCount} right · ${wrongCount} wrong`;
      lastResult.classList.remove('hidden');
      triggerCelebration(isInitialNewHigh);
      await submitScoreToLeaderboard(finalScore, sessionRecord, finishedMode);
    }
  } else {
    renderReview();
  }
}
