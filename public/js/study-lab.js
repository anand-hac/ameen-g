(function () {
  const {
    apiFetch,
    escapeHtml,
    setupSidebarShell,
    syncProfileHeaderAndTheme,
    setupThemeToggleButton,
    loadSidebarPinnedLinks,
  } = window.ScholarShared;

  setupSidebarShell();
  setupThemeToggleButton('theme-toggle-btn');
  syncProfileHeaderAndTheme();
  loadSidebarPinnedLinks('sidebar-saved-chats');

  const tabBtns = document.querySelectorAll('.lab-tab-btn');
  const panels = {
    mindmap: document.getElementById('panel-mindmap'),
    exam: document.getElementById('panel-exam'),
    weakness: document.getElementById('panel-weakness'),
    revision: document.getElementById('panel-revision'),
  };

  function activateTab(tabKey) {
    const key = panels[tabKey] ? tabKey : 'mindmap';
    tabBtns.forEach(function (btn) {
      const isSelected = btn.getAttribute('data-lab-tab') === key;
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      if (isSelected) {
        btn.className =
          'lab-tab-btn inline-flex items-center gap-2 rounded-full px-4 py-2 font-label text-label-md border border-transparent bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container transition-colors';
      } else {
        btn.className =
          'lab-tab-btn inline-flex items-center gap-2 rounded-full px-4 py-2 font-label text-label-md border border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors';
      }
    });

    Object.keys(panels).forEach(function (k) {
      if (k === key) {
        panels[k].classList.remove('hidden');
        panels[k].classList.add('flex');
      } else {
        panels[k].classList.add('hidden');
        panels[k].classList.remove('flex');
      }
    });

    if (window.location.hash !== '#' + key) {
      window.history.replaceState({}, '', '#' + key);
    }
  }

  tabBtns.forEach(function (btn) {
    btn.addEventListener('click', () => activateTab(btn.getAttribute('data-lab-tab')));
  });

  window.addEventListener('hashchange', function () {
    activateTab((window.location.hash || '#mindmap').slice(1));
  });
  activateTab((window.location.hash || '#mindmap').slice(1));

  // 1. AI MIND MAP GENERATOR
  const mindmapForm = document.getElementById('mindmap-form');
  const mindmapTopicInput = document.getElementById('mindmap-topic-input');
  const mindmapNotesInput = document.getElementById('mindmap-notes-input');
  const mindmapGenerateBtn = document.getElementById('mindmap-generate-btn');
  const mindmapError = document.getElementById('mindmap-error');
  const mindmapWorkspace = document.getElementById('mindmap-workspace');
  const mindmapTitleBadge = document.getElementById('mindmap-title-badge');
  const mindmapSvgHost = document.getElementById('mindmap-svg-host');
  const nodeDetailTitle = document.getElementById('node-detail-title');
  const nodeDetailBody = document.getElementById('node-detail-body');
  const nodeAskTutorLink = document.getElementById('node-ask-tutor-link');
  const savedMindmapsList = document.getElementById('saved-mindmaps-list');

  let currentSvgMarkup = '';

  function selectInspectorNode(title, detail, rootTopic) {
    nodeDetailTitle.textContent = title;
    nodeDetailBody.textContent = detail || 'Explore this concept further in Tutor Chat.';
    nodeAskTutorLink.href =
      '/?prompt=' + encodeURIComponent(`Explain "${title}" in the context of ${rootTopic} with an example.`);
    nodeAskTutorLink.classList.remove('hidden');
    nodeAskTutorLink.classList.add('inline-flex');
  }

  function renderMindMapSvg(tree) {
    const branches = Array.isArray(tree.branches) ? tree.branches : [];
    const totalLeaves = branches.reduce((sum, b) => sum + Math.max(1, (b.children || []).length), 0);
    const width = 920;
    const height = Math.max(420, totalLeaves * 58 + 80);
    const rootX = 125;
    const rootY = height / 2;
    const branchX = 415;
    const childX = 740;
    const palette = ['#2563EB', '#22C55E', '#F59E0B', '#A855F7', '#EC4899', '#06B6D4'];

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('class', 'w-full h-auto min-w-[680px]');
    svg.setAttribute('xmlns', svgNS);

    let leafCursor = 0;
    const leafSlotHeight = (height - 60) / Math.max(1, totalLeaves);

    function drawCurve(x1, y1, x2, y2, color) {
      const path = document.createElementNS(svgNS, 'path');
      const midX = (x1 + x2) / 2;
      path.setAttribute('d', `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', color);
      path.setAttribute('stroke-width', '2');
      path.setAttribute('stroke-opacity', '0.55');
      svg.appendChild(path);
    }

    function drawNode(x, y, label, fill, textColor, w, h, onClick) {
      const g = document.createElementNS(svgNS, 'g');
      g.setAttribute('class', 'cursor-pointer');

      const rect = document.createElementNS(svgNS, 'rect');
      rect.setAttribute('x', x - w / 2);
      rect.setAttribute('y', y - h / 2);
      rect.setAttribute('width', w);
      rect.setAttribute('height', h);
      rect.setAttribute('rx', '12');
      rect.setAttribute('fill', fill);
      rect.setAttribute('stroke', 'rgba(148, 163, 184, 0.35)');
      rect.setAttribute('stroke-width', '1');
      g.appendChild(rect);

      const text = document.createElementNS(svgNS, 'text');
      text.setAttribute('x', x);
      text.setAttribute('y', y + 4);
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('fill', textColor);
      text.setAttribute('font-family', '"Instrument Sans", sans-serif');
      text.setAttribute('font-size', '12.5');
      text.setAttribute('font-weight', '600');
      const short = String(label || '').length > 26 ? String(label).slice(0, 23) + '...' : String(label || '');
      text.textContent = short;
      g.appendChild(text);

      g.addEventListener('click', onClick);
      svg.appendChild(g);
    }

    branches.forEach(function (branch, bIdx) {
      const color = palette[bIdx % palette.length];
      const children = Array.isArray(branch.children) && branch.children.length > 0 ? branch.children : [];
      const count = Math.max(1, children.length);
      const startSlot = leafCursor;
      const endSlot = leafCursor + count - 1;
      const branchY = 30 + ((startSlot + endSlot) / 2 + 0.5) * leafSlotHeight;

      drawCurve(rootX + 85, rootY, branchX - 90, branchY, color);

      children.forEach(function (child) {
        const childY = 30 + (leafCursor + 0.5) * leafSlotHeight;
        leafCursor += 1;
        drawCurve(branchX + 90, branchY, childX - 95, childY, color);
        drawNode(childX, childY, child.label, '#1D1F27', '#E1E2ED', 190, 36, function () {
          selectInspectorNode(child.label, child.detail, tree.root);
        });
      });

      if (children.length === 0) leafCursor += 1;

      drawNode(branchX, branchY, branch.label, color, '#FFFFFF', 180, 40, function () {
        selectInspectorNode(branch.label, branch.summary, tree.root);
      });
    });

    drawNode(rootX, rootY, tree.root, '#2563EB', '#EEEFFF', 175, 48, function () {
      selectInspectorNode(tree.root, tree.summary, tree.root);
    });

    mindmapSvgHost.innerHTML = '';
    mindmapSvgHost.appendChild(svg);
    currentSvgMarkup = svg.outerHTML;
    mindmapTitleBadge.textContent = tree.root;
    mindmapWorkspace.classList.remove('hidden');
    mindmapWorkspace.classList.add('grid');
    selectInspectorNode(tree.root, tree.summary, tree.root);
  }

  async function loadSavedMindMaps() {
    try {
      const { mindMaps } = await apiFetch('/api/study-lab/mindmaps');
      savedMindmapsList.innerHTML = '';
      if (!mindMaps || mindMaps.length === 0) {
        savedMindmapsList.innerHTML =
          '<span class="font-body text-body-sm text-light-outline dark:text-dark-outline">No saved mind maps yet.</span>';
        return;
      }
      mindMaps.forEach(function (mm) {
        const chip = document.createElement('div');
        chip.className =
          'inline-flex items-center gap-1 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 pl-3 pr-1.5 py-1';
        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:underline';
        openBtn.textContent = mm.topic;
        openBtn.addEventListener('click', () => renderMindMapSvg(mm.tree));

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.ariaLabel = 'Delete mind map';
        delBtn.className = 'inline-flex items-center justify-center w-5 h-5 rounded-full text-light-outline dark:text-dark-outline hover:text-light-error dark:hover:text-dark-error';
        delBtn.innerHTML = '<span class="material-symbols-outlined text-[14px]">close</span>';
        delBtn.addEventListener('click', async function () {
          await apiFetch('/api/study-lab/mindmaps/' + encodeURIComponent(mm.id), { method: 'DELETE' });
          loadSavedMindMaps();
        });

        chip.appendChild(openBtn);
        chip.appendChild(delBtn);
        savedMindmapsList.appendChild(chip);
      });
    } catch {
      // ignore
    }
  }

  mindmapForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    const topic = mindmapTopicInput.value.trim();
    if (!topic) return;
    mindmapError.classList.add('hidden');
    mindmapGenerateBtn.disabled = true;
    mindmapGenerateBtn.querySelector('span:last-child').textContent = 'Generating...';
    try {
      const { mindMap } = await apiFetch('/api/study-lab/mindmap', {
        method: 'POST',
        body: JSON.stringify({ topic, notes: mindmapNotesInput.value.trim() }),
      });
      renderMindMapSvg(mindMap.tree);
      await loadSavedMindMaps();
    } catch (err) {
      mindmapError.textContent = err.message || 'Could not generate mind map.';
      mindmapError.classList.remove('hidden');
    } finally {
      mindmapGenerateBtn.disabled = false;
      mindmapGenerateBtn.querySelector('span:last-child').textContent = 'Generate Mind Map';
    }
  });

  document.getElementById('mindmap-download-svg').addEventListener('click', function () {
    if (!currentSvgMarkup) return;
    const blob = new Blob([currentSvgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'scholarai-mindmap.svg';
    a.click();
    URL.revokeObjectURL(url);
  });

  // 2. AI EXAM SIMULATOR
  const examSetupForm = document.getElementById('exam-setup-form');
  const examSetupCard = document.getElementById('exam-setup-card');
  const examRunnerCard = document.getElementById('exam-runner-card');
  const examResultsCard = document.getElementById('exam-results-card');
  const examError = document.getElementById('exam-error');
  const examStartBtn = document.getElementById('exam-start-btn');
  const examHistoryList = document.getElementById('exam-history-list');

  let examState = null;

  function formatMMSS(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  }

  function stopExamTimer() {
    if (examState && examState.timerId) {
      clearInterval(examState.timerId);
      examState.timerId = null;
    }
  }

  function renderExamQuestion() {
    const q = examState.questions[examState.index];
    document.getElementById('exam-runner-title').textContent = examState.examTitle;
    document.getElementById('exam-runner-meta').textContent =
      `Question ${examState.index + 1} of ${examState.questions.length}`;
    document.getElementById('exam-q-topic').textContent = q.topic || examState.subject;
    document.getElementById('exam-q-text').textContent = q.question;

    const flagBtn = document.getElementById('exam-flag-btn');
    const isFlagged = Boolean(examState.flagged[examState.index]);
    flagBtn.classList.toggle('border-warning', isFlagged);
    flagBtn.classList.toggle('text-warning', isFlagged);

    const pills = document.getElementById('exam-nav-pills');
    pills.innerHTML = '';
    examState.questions.forEach(function (_item, idx) {
      const pill = document.createElement('button');
      pill.type = 'button';
      const answered = examState.answers[idx] !== undefined;
      const active = idx === examState.index;
      const flagged = examState.flagged[idx];
      pill.className =
        'w-8 h-8 rounded-lg font-label text-label-sm border transition-colors ' +
        (active
          ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container border-transparent'
          : flagged
            ? 'border-warning text-warning bg-warning/10'
            : answered
              ? 'bg-light-surface-container dark:bg-dark-surface-container border-light-primary dark:border-dark-primary text-light-on-surface dark:text-dark-on-surface'
              : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant/60 dark:border-dark-outline-variant/60 text-light-on-surface-variant dark:text-dark-on-surface-variant');
      pill.textContent = String(idx + 1);
      pill.addEventListener('click', function () {
        examState.index = idx;
        renderExamQuestion();
      });
      pills.appendChild(pill);
    });

    const grid = document.getElementById('exam-options-grid');
    grid.innerHTML = '';
    const letters = ['A', 'B', 'C', 'D'];
    (q.options || []).forEach(function (opt, idx) {
      const selected = examState.answers[examState.index] === idx;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        'text-left rounded-lg border px-4 py-3 flex items-center gap-3 font-body text-body-md transition-colors ' +
        (selected
          ? 'border-light-primary dark:border-dark-primary bg-light-primary-container/15 dark:bg-dark-primary-container/25 text-light-on-surface dark:text-dark-on-surface'
          : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-bright dark:hover:bg-dark-surface-bright');
      btn.innerHTML =
        `<span class="w-6 h-6 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest flex items-center justify-center font-label text-label-sm shrink-0">${letters[idx]}</span>` +
        `<span>${escapeHtml(opt)}</span>`;
      btn.addEventListener('click', function () {
        examState.answers[examState.index] = idx;
        renderExamQuestion();
      });
      grid.appendChild(btn);
    });

    document.getElementById('exam-prev-btn').disabled = examState.index === 0;
    document.getElementById('exam-next-btn').disabled = examState.index >= examState.questions.length - 1;
  }

  async function submitSimulatedExam() {
    if (!examState) return;
    stopExamTimer();
    const elapsed = Math.max(1, examState.totalSeconds - examState.remainingSeconds);

    let score = 0;
    const topicStats = {};
    examState.questions.forEach(function (q, idx) {
      const chosen = examState.answers[idx];
      const correct = chosen === Number(q.correctIndex);
      if (correct) score += 1;
      const t = q.topic || examState.subject;
      if (!topicStats[t]) topicStats[t] = { topic: t, correct: 0, total: 0 };
      topicStats[t].total += 1;
      if (correct) topicStats[t].correct += 1;
    });

    const topicBreakdown = Object.values(topicStats);
    try {
      await apiFetch('/api/study-lab/exam/submit', {
        method: 'POST',
        body: JSON.stringify({
          subject: examState.subject,
          difficulty: examState.difficulty,
          score,
          totalQuestions: examState.questions.length,
          durationSeconds: elapsed,
          topicBreakdown,
        }),
      });
    } catch {
      // ignore
    }

    examRunnerCard.classList.add('hidden');
    examRunnerCard.classList.remove('flex');
    examResultsCard.classList.remove('hidden');
    examResultsCard.classList.add('flex');

    const pct = Math.round((score / examState.questions.length) * 100);
    let html = `
      <div class="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-light-outline-variant/40 dark:border-dark-outline-variant/40">
        <div>
          <h3 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">${escapeHtml(examState.examTitle)} — Results</h3>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Completed in ${formatMMSS(elapsed)} · Difficulty: ${escapeHtml(examState.difficulty)}</p>
        </div>
        <div class="flex items-center gap-3">
          <span class="font-display text-headline-md text-light-primary dark:text-dark-primary tabular-nums">${score} / ${examState.questions.length} (${pct}%)</span>
          <button id="exam-new-btn" type="button" class="rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container px-4 py-1.5 font-label text-label-md">New Exam</button>
        </div>
      </div>
      <div class="flex flex-col gap-3">
    `;

    examState.questions.forEach(function (q, idx) {
      const chosen = examState.answers[idx];
      const correct = chosen === Number(q.correctIndex);
      const chosenText = chosen !== undefined ? q.options[chosen] : 'No answer selected';
      const correctText = q.options[q.correctIndex];
      const askUrl = '/?prompt=' + encodeURIComponent(`Explain this exam question step-by-step: "${q.question}"`);
      html += `
        <div class="rounded-lg bg-light-surface-container-high dark:bg-dark-surface-container-high border ${correct ? 'border-success/50' : 'border-light-error/50 dark:border-dark-error/50'} p-4 flex flex-col gap-1.5">
          <div class="flex items-center justify-between gap-2">
            <span class="font-label text-label-sm ${correct ? 'text-success' : 'text-light-error dark:text-dark-error'}">${correct ? 'Correct' : 'Missed'} · ${escapeHtml(q.topic || examState.subject)}</span>
            <a href="${askUrl}" class="font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline">Ask Tutor →</a>
          </div>
          <p class="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">${idx + 1}. ${escapeHtml(q.question)}</p>
          <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Your answer: <strong>${escapeHtml(chosenText)}</strong> · Correct: <strong class="text-success">${escapeHtml(correctText)}</strong></p>
          <p class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">${escapeHtml(q.explanation)}</p>
        </div>
      `;
    });

    html += '</div>';
    examResultsCard.innerHTML = html;
    document.getElementById('exam-new-btn').addEventListener('click', function () {
      examResultsCard.classList.add('hidden');
      examResultsCard.classList.remove('flex');
      examSetupCard.classList.remove('hidden');
    });

    loadExamHistory();
  }

  async function loadExamHistory() {
    try {
      const { attempts } = await apiFetch('/api/study-lab/exams');
      examHistoryList.innerHTML = '';
      if (!attempts || attempts.length === 0) {
        examHistoryList.innerHTML =
          '<span class="font-body text-body-sm text-light-outline dark:text-dark-outline">No simulated exams taken yet.</span>';
        return;
      }
      attempts.forEach(function (a) {
        const pct = a.totalQuestions ? Math.round((a.score / a.totalQuestions) * 100) : 0;
        const row = document.createElement('div');
        row.className =
          'flex flex-wrap items-center justify-between gap-2 rounded-lg bg-light-surface-container-high dark:bg-dark-surface-container-high px-3.5 py-2.5';
        row.innerHTML =
          `<div><span class="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">${escapeHtml(a.subject)}</span> <span class="font-body text-body-sm text-light-outline dark:text-dark-outline">· ${escapeHtml(a.difficulty)}</span></div>` +
          `<div class="font-label text-label-md text-light-primary dark:text-dark-primary tabular-nums">${a.score}/${a.totalQuestions} (${pct}%) · ${formatMMSS(a.durationSeconds)}</div>`;
        examHistoryList.appendChild(row);
      });
    } catch {
      // ignore
    }
  }

  examSetupForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    const subject = document.getElementById('exam-subject-input').value.trim();
    const difficulty = document.getElementById('exam-difficulty-select').value;
    const count = Number.parseInt(document.getElementById('exam-count-select').value, 10);
    const minutes = Number.parseInt(document.getElementById('exam-minutes-select').value, 10);
    if (!subject) return;

    examError.classList.add('hidden');
    examStartBtn.disabled = true;
    examStartBtn.querySelector('span:last-child').textContent = 'Generating Exam...';
    try {
      const { exam } = await apiFetch('/api/study-lab/exam/generate', {
        method: 'POST',
        body: JSON.stringify({ subject, difficulty, count }),
      });

      const totalSeconds = minutes * 60;
      examState = {
        subject,
        difficulty,
        examTitle: exam.examTitle,
        questions: exam.questions,
        index: 0,
        answers: {},
        flagged: {},
        totalSeconds,
        remainingSeconds: totalSeconds,
        timerId: null,
      };

      examSetupCard.classList.add('hidden');
      examResultsCard.classList.add('hidden');
      examRunnerCard.classList.remove('hidden');
      examRunnerCard.classList.add('flex');
      document.getElementById('exam-timer-text').textContent = formatMMSS(totalSeconds);

      examState.timerId = setInterval(function () {
        examState.remainingSeconds -= 1;
        document.getElementById('exam-timer-text').textContent = formatMMSS(
          Math.max(0, examState.remainingSeconds)
        );
        if (examState.remainingSeconds <= 0) {
          submitSimulatedExam();
        }
      }, 1000);

      renderExamQuestion();
    } catch (err) {
      examError.textContent = err.message || 'Could not generate simulated exam.';
      examError.classList.remove('hidden');
    } finally {
      examStartBtn.disabled = false;
      examStartBtn.querySelector('span:last-child').textContent = 'Start Simulated Exam';
    }
  });

  document.getElementById('exam-prev-btn').addEventListener('click', function () {
    if (examState && examState.index > 0) {
      examState.index -= 1;
      renderExamQuestion();
    }
  });
  document.getElementById('exam-next-btn').addEventListener('click', function () {
    if (examState && examState.index < examState.questions.length - 1) {
      examState.index += 1;
      renderExamQuestion();
    }
  });
  document.getElementById('exam-flag-btn').addEventListener('click', function () {
    if (examState) {
      examState.flagged[examState.index] = !examState.flagged[examState.index];
      renderExamQuestion();
    }
  });
  document.getElementById('exam-submit-btn').addEventListener('click', submitSimulatedExam);

  // 3. AI WEAKNESS DETECTOR
  const weaknessScanBtn = document.getElementById('weakness-scan-btn');
  const weaknessNotesInput = document.getElementById('weakness-notes-input');
  const weaknessError = document.getElementById('weakness-error');
  const weaknessResults = document.getElementById('weakness-results');

  weaknessScanBtn.addEventListener('click', async function () {
    weaknessError.classList.add('hidden');
    weaknessScanBtn.disabled = true;
    weaknessScanBtn.querySelector('span:last-child').textContent = 'Scanning Performance...';
    try {
      const { report, telemetry } = await apiFetch('/api/study-lab/weakness', {
        method: 'POST',
        body: JSON.stringify({ extraNotes: weaknessNotesInput.value.trim() }),
      });

      let html = `
        <div class="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-lg flex flex-col gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span class="font-label text-label-sm text-light-primary dark:text-dark-primary">Exams: ${telemetry.examsAnalyzed} · Quizzes: ${telemetry.quizzesAnswered} · Study Chats: ${telemetry.chatsAnalyzed}</span>
              <h3 class="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">Readiness Score: ${Number(report.readinessScore) || 0}%</h3>
            </div>
          </div>
          <p class="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">${escapeHtml(report.overallSummary)}</p>
          ${Array.isArray(report.strengths) && report.strengths.length ? `<div class="flex flex-wrap gap-2 pt-1">${report.strengths.map((s) => `<span class="rounded-full bg-success/15 text-success px-3 py-1 font-label text-label-sm">${escapeHtml(s)}</span>`).join('')}</div>` : ''}
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
      `;

      (report.weaknesses || []).forEach(function (w) {
        const sevClass =
          w.severity === 'High'
            ? 'bg-light-error-container/40 dark:bg-dark-error-container/40 text-light-error dark:text-dark-error'
            : w.severity === 'Medium'
              ? 'bg-warning/20 text-warning'
              : 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container';
        const promptUrl = '/?prompt=' + encodeURIComponent(w.tutorPrompt || `Help me strengthen my understanding of ${w.topic}`);
        html += `
          <article class="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-md flex flex-col justify-between gap-3">
            <div class="flex flex-col gap-2">
              <div class="flex items-center justify-between gap-2">
                <h4 class="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">${escapeHtml(w.topic)}</h4>
                <span class="rounded-full px-2.5 py-0.5 font-label text-label-sm ${sevClass}">${escapeHtml(w.severity)} Priority</span>
              </div>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"><strong>Root cause:</strong> ${escapeHtml(w.rootCause)}</p>
              <p class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface"><strong>Fix plan:</strong> ${escapeHtml(w.actionPlan)}</p>
            </div>
            <a href="${promptUrl}" class="inline-flex items-center justify-center gap-1.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-1.5 font-label text-label-sm text-light-primary dark:text-dark-primary hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high">
              <span class="material-symbols-outlined text-[15px]">school</span>
              <span>Practice with Tutor</span>
            </a>
          </article>
        `;
      });
      html += '</div>';

      weaknessResults.innerHTML = html;
      weaknessResults.classList.remove('hidden');
      weaknessResults.classList.add('flex');
    } catch (err) {
      weaknessError.textContent = err.message || 'Could not run weakness scan.';
      weaknessError.classList.remove('hidden');
    } finally {
      weaknessScanBtn.disabled = false;
      weaknessScanBtn.querySelector('span:last-child').textContent = 'Run AI Weakness Scan';
    }
  });

  // 4. SMART REVISION PREDICTOR
  const revisionPredictBtn = document.getElementById('revision-predict-btn');
  const revisionDateInput = document.getElementById('revision-date-input');
  const revisionTopicsInput = document.getElementById('revision-topics-input');
  const revisionError = document.getElementById('revision-error');
  const revisionResults = document.getElementById('revision-results');

  revisionPredictBtn.addEventListener('click', async function () {
    revisionError.classList.add('hidden');
    revisionPredictBtn.disabled = true;
    revisionPredictBtn.querySelector('span:last-child').textContent = 'Predicting Schedule...';
    try {
      const { prediction } = await apiFetch('/api/study-lab/revision', {
        method: 'POST',
        body: JSON.stringify({
          targetExamDate: revisionDateInput.value.trim(),
          focusTopics: revisionTopicsInput.value.trim(),
        }),
      });

      let html = `
        <div class="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-lg flex flex-col gap-2">
          <h3 class="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">Retention &amp; Revision Forecast</h3>
          <p class="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(prediction.summary)}</p>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
      `;

      (prediction.predictions || []).forEach(function (p) {
        const ret = Math.min(100, Math.max(0, Number(p.retentionPct) || 0));
        const urgClass =
          p.urgency === 'Urgent Today'
            ? 'bg-light-error-container/40 dark:bg-dark-error-container/40 text-light-error dark:text-dark-error'
            : p.urgency === 'Review Soon'
              ? 'bg-warning/20 text-warning'
              : 'bg-success/15 text-success';
        const promptUrl = '/?prompt=' + encodeURIComponent(p.tutorPrompt || `Quickly review and quiz me on ${p.topic}`);
        html += `
          <article class="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-md flex flex-col justify-between gap-3">
            <div class="flex flex-col gap-2">
              <div class="flex items-center justify-between gap-2">
                <h4 class="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">${escapeHtml(p.topic)}</h4>
                <span class="rounded-full px-2.5 py-0.5 font-label text-label-sm ${urgClass}">${escapeHtml(p.urgency)}</span>
              </div>
              <div class="flex items-center justify-between font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                <span>Estimated Retention: ${ret}%</span>
                <span>${Number(p.recommendedMinutes) || 20} min review</span>
              </div>
              <div class="w-full h-2 rounded-full bg-light-surface-container-highest dark:bg-dark-surface-container-highest overflow-hidden">
                <div class="h-full rounded-full bg-light-primary-container dark:bg-dark-primary-container" style="width: ${ret}%;"></div>
              </div>
              <p class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(p.reason)}</p>
            </div>
            <a href="${promptUrl}" class="inline-flex items-center justify-center gap-1.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-1.5 font-label text-label-sm text-light-primary dark:text-dark-primary hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high">
              <span class="material-symbols-outlined text-[15px]">replay</span>
              <span>Revise with Tutor</span>
            </a>
          </article>
        `;
      });
      html += '</div>';

      if (Array.isArray(prediction.dailySchedule) && prediction.dailySchedule.length > 0) {
        html += `
          <div class="rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-gutter-lg flex flex-col gap-3">
            <h3 class="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">Recommended Revision Schedule</h3>
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
              ${prediction.dailySchedule
                .map(
                  (d) => `
                  <div class="rounded-lg bg-light-surface-container-high dark:bg-dark-surface-container-high p-3.5 flex flex-col gap-1.5">
                    <span class="font-label text-label-sm text-light-primary dark:text-dark-primary">${escapeHtml(d.day)}</span>
                    <h4 class="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">${escapeHtml(d.focus)}</h4>
                    <ul class="list-disc pl-4 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant space-y-1">
                      ${(d.tasks || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
                    </ul>
                  </div>`
                )
                .join('')}
            </div>
          </div>
        `;
      }

      revisionResults.innerHTML = html;
      revisionResults.classList.remove('hidden');
      revisionResults.classList.add('flex');
    } catch (err) {
      revisionError.textContent = err.message || 'Could not predict revision schedule.';
      revisionError.classList.remove('hidden');
    } finally {
      revisionPredictBtn.disabled = false;
      revisionPredictBtn.querySelector('span:last-child').textContent = 'Predict Revision Schedule';
    }
  });

  loadSavedMindMaps();
  loadExamHistory();
})();
