(function () {
  const {
    escapeHtml,
    apiFetch,
    setupSidebarShell,
    syncProfileHeaderAndTheme,
    setupThemeToggleButton,
  } = window.ScholarShared;

  const state = {
    thinkMode: false,
    voiceTeacherMode: false,
    activeCourse: null,
    notesContext: null,
    attachedFile: null,
    inChat: false,
    activeChatId: null,
    conversations: [],
    profile: null,
    isSending: false,
    isListening: false,
    activeUtterance: null,
    activeSpeakBtn: null,
  };

  const sidebarShell = setupSidebarShell();
  const newChatBtn = document.getElementById('new-chat-btn');
  const brandHomeBtn = document.getElementById('brand-home-btn');
  const emptyState = document.getElementById('empty-state');
  const chatView = document.getElementById('chat-view');
  const heroComposerSlot = document.getElementById('hero-composer-slot');
  const dockedComposerSlot = document.getElementById('docked-composer-slot');
  const chatForm = document.getElementById('chat-form');
  const chatInput = document.getElementById('chat-input');
  const sendBtn = document.getElementById('send-btn');
  const sendBtnIcon = document.getElementById('send-btn-icon');
  const thinkToggleBtn = document.getElementById('think-toggle-btn');
  const attachFileBtn = document.getElementById('attach-file-btn');
  const fileUploadInput = document.getElementById('file-upload-input');
  const attachedChipsRow = document.getElementById('attached-chips-row');
  const composerStatusRow = document.getElementById('composer-status-row');
  const voiceMicBtn = document.getElementById('voice-mic-btn');
  const voiceMicIcon = document.getElementById('voice-mic-icon');
  const messagesContainer = document.getElementById('messages-container');
  const messagesScroll = document.getElementById('messages-scroll');
  const activeCourseBadge = document.getElementById('active-course-badge');
  const activeCourseLabel = document.getElementById('active-course-label');
  const clearCourseScopeBtn = document.getElementById('clear-course-scope-btn');
  const chatActionsBar = document.getElementById('chat-actions-bar');
  const exportChatBtn = document.getElementById('export-chat-btn');
  const clearCurrentChatBtn = document.getElementById('clear-current-chat-btn');
  const voiceTeacherToggleBtn = document.getElementById('voice-teacher-toggle-btn');
  const sidebarVoiceTeacherBtn = document.getElementById('sidebar-voice-teacher-btn');
  const heroVoiceBtn = document.getElementById('hero-voice-btn');
  const openNotesModalBtn = document.getElementById('open-notes-modal-btn');
  const heroNotesBtn = document.getElementById('hero-notes-btn');
  const voiceTeacherBar = document.getElementById('voice-teacher-bar');
  const voiceTeacherStatus = document.getElementById('voice-teacher-status');
  const voiceAutoListenCb = document.getElementById('voice-auto-listen-cb');
  const voiceTeacherSpeakBtn = document.getElementById('voice-teacher-speak-btn');
  const voiceTeacherStopBtn = document.getElementById('voice-teacher-stop-btn');

  const pinnedSection = document.getElementById('pinned-section');
  const pinnedList = document.getElementById('pinned-list');
  const recentsList = document.getElementById('recents-list');
  const clearAllChatsBtn = document.getElementById('clear-all-chats-btn');

  const toolModal = document.getElementById('tool-modal');
  const modalTitle = document.getElementById('modal-title');
  const modalIcon = document.getElementById('modal-icon');
  const modalBody = document.getElementById('modal-body');
  const closeModalBtn = document.getElementById('close-modal-btn');

  if (window.marked) {
    window.marked.setOptions({ gfm: true, breaks: true });
  }

  function showComposerStatus(text, isError) {
    if (!text) {
      composerStatusRow.innerHTML = '';
      composerStatusRow.classList.add('hidden');
      composerStatusRow.classList.remove('flex');
      return;
    }
    composerStatusRow.className =
      'flex items-center justify-between px-2 text-body-sm font-body ' +
      (isError ? 'text-light-error dark:text-dark-error' : 'text-light-primary dark:text-dark-primary');
    composerStatusRow.textContent = text;
  }

  function autoResizeTextarea() {
    chatInput.style.height = 'auto';
    const nextHeight = Math.min(chatInput.scrollHeight, 160);
    chatInput.style.height = nextHeight + 'px';
    chatInput.style.overflowY = chatInput.scrollHeight > 160 ? 'auto' : 'hidden';
  }

  function updateSendButtonState() {
    const hasContent = chatInput.value.trim().length > 0 || Boolean(state.attachedFile);
    sendBtn.disabled = state.isSending || !hasContent;
    sendBtnIcon.textContent = state.isSending ? 'hourglass_top' : 'arrow_upward';
  }

  function scrollToBottom() {
    requestAnimationFrame(function () {
      messagesScroll.scrollTop = messagesScroll.scrollHeight;
    });
  }

  function enterChatMode() {
    if (!state.inChat) {
      state.inChat = true;
      emptyState.classList.add('hidden');
      chatView.classList.remove('hidden');
      dockedComposerSlot.appendChild(chatForm);
    }
    if (state.activeChatId) {
      chatActionsBar.classList.remove('hidden');
      chatActionsBar.classList.add('flex');
    }
  }

  function resetToNewChat() {
    stopSpeech();
    state.inChat = false;
    state.activeChatId = null;
    state.notesContext = null;
    renderAttachedChip();
    messagesContainer.innerHTML = '';
    chatView.classList.add('hidden');
    emptyState.classList.remove('hidden');
    chatActionsBar.classList.add('hidden');
    chatActionsBar.classList.remove('flex');
    heroComposerSlot.appendChild(chatForm);
    chatInput.value = '';
    autoResizeTextarea();
    updateSendButtonState();
    renderConversationSidebar();
    if (sidebarShell.closeMobileSidebar) sidebarShell.closeMobileSidebar();
    const url = new URL(window.location.href);
    url.searchParams.delete('chat');
    window.history.replaceState({}, '', url.pathname);
    chatInput.focus();
  }

  function setCourseScope(courseCode) {
    state.activeCourse = courseCode || null;
    if (state.activeCourse) {
      activeCourseLabel.textContent = state.activeCourse;
      activeCourseBadge.classList.remove('hidden');
      activeCourseBadge.classList.add('inline-flex');
    } else {
      activeCourseBadge.classList.add('hidden');
      activeCourseBadge.classList.remove('inline-flex');
    }
  }

  function setThinkMode(enabled) {
    state.thinkMode = Boolean(enabled);
    thinkToggleBtn.setAttribute('aria-pressed', state.thinkMode ? 'true' : 'false');
    if (state.thinkMode) {
      thinkToggleBtn.classList.add(
        'bg-light-primary-container/20',
        'dark:bg-dark-primary-container/25',
        'text-light-primary',
        'dark:text-dark-primary'
      );
    } else {
      thinkToggleBtn.classList.remove(
        'bg-light-primary-container/20',
        'dark:bg-dark-primary-container/25',
        'text-light-primary',
        'dark:text-dark-primary'
      );
    }
  }

  function renderRichMarkdown(targetEl, rawMarkdown) {
    const mathTokens = [];
    let text = String(rawMarkdown || '');

    const codeTokens = [];
    text = text.replace(/```[\s\S]*?```|`[^`\n]+`/g, function (match) {
      const key = `@@CODETOKEN_${codeTokens.length}@@`;
      codeTokens.push(match);
      return key;
    });

    text = text.replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]+?)\$/g, function (match) {
      const key = `MATHTOKEN_${mathTokens.length}_END`;
      mathTokens.push(match);
      return key;
    });

    text = text.replace(/@@CODETOKEN_(\d+)@@/g, function (_m, idx) {
      return codeTokens[Number(idx)];
    });

    let html = window.marked ? window.marked.parse(text) : escapeHtml(text).replace(/\n/g, '<br>');
    if (window.DOMPurify) {
      html = window.DOMPurify.sanitize(html);
    }

    html = html.replace(/MATHTOKEN_(\d+)_END/g, function (_m, idx) {
      return escapeHtml(mathTokens[Number(idx)]);
    });

    targetEl.innerHTML = html;

    targetEl.querySelectorAll('pre').forEach(function (pre) {
      const codeEl = pre.querySelector('code');
      const codeText = codeEl ? codeEl.textContent : pre.textContent;
      let langLabel = 'Code / Derivation';
      if (codeEl && codeEl.className) {
        const langMatch = codeEl.className.match(/language-([a-zA-Z0-9_+-]+)/);
        if (langMatch) langLabel = langMatch[1].toUpperCase();
      }

      const card = document.createElement('div');
      card.className =
        'my-3 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant/60 dark:border-dark-outline-variant/60 overflow-hidden';

      const header = document.createElement('div');
      header.className =
        'flex items-center justify-between px-3.5 py-2 border-b border-light-outline-variant/40 dark:border-dark-outline-variant/40';
      header.innerHTML = `<span class="font-label text-label-sm text-light-outline dark:text-dark-outline">${escapeHtml(langLabel)}</span>`;

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className =
        'inline-flex items-center gap-1 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface';
      copyBtn.innerHTML =
        '<span class="material-symbols-outlined text-[14px]">content_copy</span><span>Copy</span>';
      copyBtn.addEventListener('click', async function () {
        await copyText(codeText, copyBtn, '14px');
      });
      header.appendChild(copyBtn);

      const newPre = document.createElement('pre');
      newPre.className =
        'p-3.5 overflow-x-auto font-code text-code-md text-light-on-surface dark:text-dark-on-surface m-0';
      const newCode = document.createElement('code');
      newCode.textContent = codeText;
      newPre.appendChild(newCode);

      card.appendChild(header);
      card.appendChild(newPre);
      pre.replaceWith(card);
    });

    if (window.renderMathInElement) {
      try {
        window.renderMathInElement(targetEl, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '\\[', right: '\\]', display: true },
            { left: '$', right: '$', display: false },
            { left: '\\(', right: '\\)', display: false },
          ],
          throwOnError: false,
        });
      } catch {
        // ignore
      }
    }
  }

  async function copyText(text, btnEl, iconSize) {
    const size = iconSize || '15px';
    const originalHtml = btnEl.innerHTML;
    try {
      await navigator.clipboard.writeText(text);
      btnEl.innerHTML = `<span class="material-symbols-outlined text-[${size}] text-success">check</span><span class="text-success">Copied</span>`;
    } catch {
      btnEl.innerHTML = `<span class="material-symbols-outlined text-[${size}]">check</span><span>Copied</span>`;
    }
    setTimeout(function () {
      btnEl.innerHTML = originalHtml;
    }, 1500);
  }

  function stopSpeech() {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (state.activeSpeakBtn) {
      state.activeSpeakBtn.innerHTML =
        '<span class="material-symbols-outlined text-[15px]">volume_up</span><span>Listen</span>';
      state.activeSpeakBtn = null;
    }
    state.activeUtterance = null;
  }

  function stripMarkdownForSpeech(md) {
    return String(md || '')
      .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/#{1,6}\s+/g, '')
      .replace(/\$\$[\s\S]*?\$\$/g, ' equation ')
      .replace(/\$([^$]+)\$/g, '$1')
      .replace(/\n+/g, '. ');
  }

  function toggleSpeak(text, btnEl) {
    if (!('speechSynthesis' in window)) {
      showComposerStatus('Text-to-speech is not supported in this browser.', true);
      return;
    }
    if (state.activeSpeakBtn === btnEl) {
      stopSpeech();
      return;
    }
    stopSpeech();
    const clean = stripMarkdownForSpeech(text);
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.rate = 1.0;
    utterance.onend = stopSpeech;
    utterance.onerror = stopSpeech;
    state.activeUtterance = utterance;
    state.activeSpeakBtn = btnEl;
    btnEl.innerHTML =
      '<span class="material-symbols-outlined text-[15px] text-light-primary dark:text-dark-primary">stop_circle</span><span class="text-light-primary dark:text-dark-primary">Stop</span>';
    window.speechSynthesis.speak(utterance);
  }

  function appendUserMessage(text, attachmentName) {
    const wrapper = document.createElement('div');
    wrapper.className = 'flex justify-end';
    const bubble = document.createElement('div');
    bubble.className =
      'max-w-[82%] rounded-xl bg-light-surface-container-high dark:bg-dark-surface-container-high px-4 py-3 flex flex-col gap-2';

    if (attachmentName) {
      const chip = document.createElement('span');
      chip.className =
        'inline-flex items-center gap-1.5 self-start rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container px-2.5 py-0.5 font-label text-label-sm';
      chip.innerHTML = `<span class="material-symbols-outlined text-[14px]">description</span><span>${escapeHtml(attachmentName)}</span>`;
      bubble.appendChild(chip);
    }

    const p = document.createElement('p');
    p.className =
      'font-body text-body-lg text-light-on-surface dark:text-dark-on-surface text-pretty whitespace-pre-wrap break-words';
    p.textContent = text;
    bubble.appendChild(p);
    wrapper.appendChild(bubble);
    messagesContainer.appendChild(wrapper);
    scrollToBottom();
  }

  function appendTypingIndicator() {
    const typingEl = document.createElement('div');
    typingEl.id = 'typing-indicator';
    typingEl.className = 'flex items-center gap-3.5';
    typingEl.innerHTML = `
      <div class="w-8 h-8 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
        <span class="material-symbols-outlined text-[18px]">school</span>
      </div>
      <div class="inline-flex items-center gap-2.5 rounded-xl bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 px-4 py-2.5 text-light-on-surface-variant dark:text-dark-on-surface-variant font-body text-body-md">
        <span>ScholarAI is thinking</span>
        <span class="inline-flex items-center gap-1" aria-hidden="true">
          <span class="typing-dot"></span>
          <span class="typing-dot"></span>
          <span class="typing-dot"></span>
        </span>
      </div>
    `;
    messagesContainer.appendChild(typingEl);
    scrollToBottom();
    return typingEl;
  }

  function appendErrorCard(errorMessage, retryFn) {
    const wrapper = document.createElement('div');
    wrapper.className = 'flex items-start gap-3.5';
    wrapper.innerHTML = `
      <div class="w-8 h-8 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-error dark:text-dark-error flex items-center justify-center shrink-0 mt-0.5">
        <span class="material-symbols-outlined text-[18px]">error</span>
      </div>
      <div class="flex-1 min-w-0 rounded-lg bg-light-error-container/30 dark:bg-dark-error-container/30 border border-light-error/40 dark:border-dark-error/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p class="font-body text-body-md text-light-error dark:text-dark-error">${escapeHtml(errorMessage)}</p>
        <button type="button" class="retry-btn inline-flex items-center gap-1.5 rounded-full border border-light-error dark:border-dark-error px-3 py-1 font-label text-label-sm text-light-error dark:text-dark-error hover:bg-light-error-container/40 shrink-0 self-start sm:self-auto">
          <span class="material-symbols-outlined text-[15px]">refresh</span>
          <span>Retry</span>
        </button>
      </div>
    `;
    const retryBtn = wrapper.querySelector('.retry-btn');
    retryBtn.addEventListener('click', function () {
      wrapper.remove();
      retryFn();
    });
    messagesContainer.appendChild(wrapper);
    scrollToBottom();
  }

  function appendAssistantMessage(msg, options) {
    const opts = options || {};
    const wrapper = document.createElement('div');
    wrapper.className = 'assistant-turn flex items-start gap-3.5';

    const avatar = document.createElement('div');
    avatar.className =
      'w-8 h-8 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0 mt-0.5';
    avatar.innerHTML = '<span class="material-symbols-outlined text-[18px]">school</span>';
    wrapper.appendChild(avatar);

    const body = document.createElement('div');
    body.className = 'flex-1 min-w-0 flex flex-col gap-3';

    if (msg.reasoning) {
      const details = document.createElement('details');
      details.className =
        'rounded-lg bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant/60 dark:border-dark-outline-variant/60 px-3.5 py-2';
      const summary = document.createElement('summary');
      summary.className =
        'cursor-pointer list-none flex items-center gap-2 font-label text-label-md text-light-primary dark:text-dark-primary select-none';
      summary.innerHTML =
        '<span class="material-symbols-outlined text-[16px]">psychology</span><span>Step-by-step reasoning</span><span class="material-symbols-outlined text-[16px] ml-auto">expand_more</span>';
      const reasonText = document.createElement('p');
      reasonText.className =
        'mt-2 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-pre-wrap';
      reasonText.textContent = msg.reasoning;
      details.appendChild(summary);
      details.appendChild(reasonText);
      body.appendChild(details);
    }

    const markdownContainer = document.createElement('div');
    markdownContainer.className =
      'markdown-body font-body text-light-on-surface dark:text-dark-on-surface max-w-prose text-pretty';
    renderRichMarkdown(markdownContainer, msg.content);
    body.appendChild(markdownContainer);

    const actionsRow = document.createElement('div');
    actionsRow.className = 'flex flex-wrap items-center gap-1 pt-0.5';

    const copyRespBtn = document.createElement('button');
    copyRespBtn.type = 'button';
    copyRespBtn.className =
      'inline-flex items-center gap-1 rounded-lg px-2 py-1 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change';
    copyRespBtn.innerHTML =
      '<span class="material-symbols-outlined text-[15px]">content_copy</span><span>Copy</span>';
    copyRespBtn.addEventListener('click', function () {
      copyText(msg.content, copyRespBtn, '15px');
    });
    actionsRow.appendChild(copyRespBtn);

    const speakBtn = document.createElement('button');
    speakBtn.type = 'button';
    speakBtn.className =
      'inline-flex items-center gap-1 rounded-lg px-2 py-1 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change';
    speakBtn.innerHTML =
      '<span class="material-symbols-outlined text-[15px]">volume_up</span><span>Listen</span>';
    speakBtn.addEventListener('click', function () {
      toggleSpeak(msg.content, speakBtn);
    });
    actionsRow.appendChild(speakBtn);

    if (opts.isLatest) {
      const regenBtn = document.createElement('button');
      regenBtn.type = 'button';
      regenBtn.className =
        'regen-btn inline-flex items-center gap-1 rounded-lg px-2 py-1 font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change';
      regenBtn.innerHTML =
        '<span class="material-symbols-outlined text-[15px]">refresh</span><span>Regenerate</span>';
      regenBtn.addEventListener('click', handleRegenerate);
      actionsRow.appendChild(regenBtn);
    }

    body.appendChild(actionsRow);

    if (opts.followups && opts.followups.length > 0) {
      const chipsRow = document.createElement('div');
      chipsRow.className = 'flex flex-wrap items-center gap-2 pt-1';
      opts.followups.forEach(function (label) {
        const chipBtn = document.createElement('button');
        chipBtn.type = 'button';
        chipBtn.className =
          'inline-flex items-center rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant/70 dark:border-dark-outline-variant/70 text-light-on-surface dark:text-dark-on-surface px-3.5 py-1.5 font-label text-label-md transition-colors duration-state-change hover:bg-light-surface-bright dark:hover:bg-dark-surface-bright';
        chipBtn.textContent = label;
        chipBtn.addEventListener('click', function () {
          handleUserSubmit(label);
        });
        chipsRow.appendChild(chipBtn);
      });
      body.appendChild(chipsRow);
    }

    wrapper.appendChild(body);
    messagesContainer.appendChild(wrapper);
    scrollToBottom();
  }

  function renderConversationMessages(messages, followups) {
    messagesContainer.innerHTML = '';
    const lastAssistantIdx = messages.map((m) => m.role).lastIndexOf('assistant');
    messages.forEach(function (msg, idx) {
      if (msg.role === 'user') {
        appendUserMessage(msg.content, msg.attachmentName);
      } else {
        const isLatest = idx === lastAssistantIdx;
        appendAssistantMessage(msg, {
          isLatest,
          followups: isLatest ? followups : [],
        });
      }
    });
  }

  async function handleUserSubmit(overrideText) {
    if (state.isSending) return;
    const raw = typeof overrideText === 'string' ? overrideText : chatInput.value;
    const text = raw.trim();
    const attachment = state.attachedFile;

    if (!text && !attachment) {
      updateSendButtonState();
      return;
    }

    const displayMessage =
      text || `Summarize ${attachment.name} and explain its key concepts.`;

    enterChatMode();

    if (typeof overrideText !== 'string') {
      chatInput.value = '';
      autoResizeTextarea();
    }
    state.attachedFile = null;
    renderAttachedChip();
    showComposerStatus('');

    state.isSending = true;
    updateSendButtonState();

    messagesContainer.querySelectorAll('.regen-btn').forEach((b) => b.remove());

    appendUserMessage(displayMessage, attachment ? attachment.name : null);
    const typingEl = appendTypingIndicator();

    const executeRequest = async () => {
      state.isSending = true;
      updateSendButtonState();
      const indicator = typingEl.parentNode ? typingEl : appendTypingIndicator();

      try {
        const payload = await apiFetch('/api/chat', {
          method: 'POST',
          body: JSON.stringify({
            conversationId: state.activeChatId,
            message: displayMessage,
            thinkMode: state.thinkMode,
            voiceTeacherMode: state.voiceTeacherMode,
            courseScope: state.activeCourse,
            notesContext: state.notesContext ? state.notesContext.content : undefined,
            attachmentName: attachment ? attachment.name : null,
            attachmentContent: attachment ? attachment.content : null,
          }),
        });

        if (indicator.parentNode) indicator.remove();
        state.activeChatId = payload.conversation.id;
        chatActionsBar.classList.remove('hidden');
        chatActionsBar.classList.add('flex');

        appendAssistantMessage(payload.assistantMessage, {
          isLatest: true,
          followups: payload.followups || [],
        });

        if (state.voiceTeacherMode) {
          speakVoiceTeacherReply(payload.assistantMessage.content);
        }

        await refreshConversations();
      } catch (err) {
        if (indicator.parentNode) indicator.remove();
        appendErrorCard(err.message || 'Unable to reach ScholarAI tutor.', executeRequest);
      } finally {
        state.isSending = false;
        updateSendButtonState();
        chatInput.focus();
      }
    };

    await executeRequest();
  }

  async function handleRegenerate() {
    if (state.isSending || !state.activeChatId) return;
    stopSpeech();
    state.isSending = true;
    updateSendButtonState();

    const turns = messagesContainer.querySelectorAll('.assistant-turn');
    const lastTurn = turns[turns.length - 1];
    if (lastTurn) lastTurn.remove();

    const typingEl = appendTypingIndicator();
    try {
      const payload = await apiFetch('/api/chat/regenerate', {
        method: 'POST',
        body: JSON.stringify({
          conversationId: state.activeChatId,
          thinkMode: state.thinkMode,
          voiceTeacherMode: state.voiceTeacherMode,
        }),
      });
      if (typingEl.parentNode) typingEl.remove();
      appendAssistantMessage(payload.assistantMessage, {
        isLatest: true,
        followups: payload.followups || [],
      });
      await refreshConversations();
    } catch (err) {
      if (typingEl.parentNode) typingEl.remove();
      appendErrorCard(err.message || 'Could not regenerate response.', handleRegenerate);
    } finally {
      state.isSending = false;
      updateSendButtonState();
    }
  }

  async function refreshConversations() {
    try {
      const { conversations } = await apiFetch('/api/conversations');
      state.conversations = conversations || [];
      renderConversationSidebar();
    } catch {
      // ignore
    }
  }

  function createSidebarConvItem(conv) {
    const li = document.createElement('li');
    li.className = 'group relative flex items-center gap-1';

    const isActive = state.activeChatId === conv.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.setAttribute('data-chat-id', conv.id);
    btn.className =
      'chat-history-item flex-1 min-w-0 text-left px-3 py-1.5 pr-14 rounded-lg font-body text-body-md truncate transition-colors duration-state-change ' +
      (isActive
        ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface');
    btn.textContent = conv.title;
    btn.title = conv.title;
    btn.addEventListener('click', function () {
      openConversation(conv.id);
    });

    const actions = document.createElement('div');
    actions.className =
      'absolute right-1.5 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity';

    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.title = conv.isPinned ? 'Unpin conversation' : 'Pin conversation';
    pinBtn.setAttribute('aria-label', pinBtn.title);
    pinBtn.className =
      'inline-flex items-center justify-center w-6 h-6 rounded-md text-light-outline dark:text-dark-outline hover:text-light-primary dark:hover:text-dark-primary hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest';
    pinBtn.innerHTML = `<span class="material-symbols-outlined text-[14px]" style="font-variation-settings: 'FILL' ${conv.isPinned ? 1 : 0};">push_pin</span>`;
    pinBtn.addEventListener('click', async function (e) {
      e.stopPropagation();
      try {
        await apiFetch(`/api/conversations/${encodeURIComponent(conv.id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ isPinned: !conv.isPinned }),
        });
        await refreshConversations();
      } catch (err) {
        showComposerStatus(err.message, true);
      }
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.title = 'Delete conversation';
    delBtn.setAttribute('aria-label', 'Delete conversation');
    delBtn.className =
      'inline-flex items-center justify-center w-6 h-6 rounded-md text-light-outline dark:text-dark-outline hover:text-light-error dark:hover:text-dark-error hover:bg-light-surface-container-highest dark:hover:bg-dark-surface-container-highest';
    delBtn.innerHTML = '<span class="material-symbols-outlined text-[14px]">delete</span>';
    delBtn.addEventListener('click', async function (e) {
      e.stopPropagation();
      try {
        await apiFetch(`/api/conversations/${encodeURIComponent(conv.id)}`, {
          method: 'DELETE',
        });
        if (state.activeChatId === conv.id) {
          resetToNewChat();
        }
        await refreshConversations();
      } catch (err) {
        showComposerStatus(err.message, true);
      }
    });

    actions.appendChild(pinBtn);
    actions.appendChild(delBtn);
    li.appendChild(btn);
    li.appendChild(actions);
    return li;
  }

  function renderConversationSidebar() {
    const pinned = state.conversations.filter((c) => c.isPinned);
    const recents = state.conversations.filter((c) => !c.isPinned);

    pinnedList.innerHTML = '';
    if (pinned.length > 0) {
      pinnedSection.classList.remove('hidden');
      pinned.forEach((c) => pinnedList.appendChild(createSidebarConvItem(c)));
    } else {
      pinnedSection.classList.add('hidden');
    }

    recentsList.innerHTML = '';
    if (recents.length === 0 && pinned.length === 0) {
      const emptyLi = document.createElement('li');
      emptyLi.className =
        'px-3 py-1.5 font-body text-body-sm text-light-outline dark:text-dark-outline';
      emptyLi.textContent = 'No saved conversations yet';
      recentsList.appendChild(emptyLi);
      clearAllChatsBtn.classList.add('hidden');
    } else {
      clearAllChatsBtn.classList.remove('hidden');
      if (recents.length === 0) {
        const emptyLi = document.createElement('li');
        emptyLi.className =
          'px-3 py-1.5 font-body text-body-sm text-light-outline dark:text-dark-outline';
        emptyLi.textContent = 'All chats are pinned';
        recentsList.appendChild(emptyLi);
      } else {
        recents.forEach((c) => recentsList.appendChild(createSidebarConvItem(c)));
      }
    }
  }

  async function openConversation(conversationId) {
    stopSpeech();
    try {
      const { conversation } = await apiFetch(
        `/api/conversations/${encodeURIComponent(conversationId)}`
      );
      if (!conversation) return;
      state.activeChatId = conversation.id;
      state.notesContext = conversation.notesContext
        ? { title: 'Saved Study Notes', content: conversation.notesContext }
        : null;
      renderAttachedChip();
      enterChatMode();
      setCourseScope(conversation.courseScope || null);
      renderConversationMessages(conversation.messages || [], []);
      renderConversationSidebar();
      if (sidebarShell.closeMobileSidebar) sidebarShell.closeMobileSidebar();
      const url = new URL(window.location.href);
      url.searchParams.set('chat', conversation.id);
      window.history.replaceState({}, '', `${url.pathname}?${url.searchParams.toString()}`);
    } catch (err) {
      showComposerStatus(err.message || 'Could not load conversation.', true);
    }
  }

  attachFileBtn.addEventListener('click', function () {
    fileUploadInput.value = '';
    fileUploadInput.click();
  });

  fileUploadInput.addEventListener('change', function () {
    const file = fileUploadInput.files && fileUploadInput.files[0];
    if (!file) return;
    if (file.size > 150 * 1024) {
      showComposerStatus('Please attach a text or code file under 150 KB.', true);
      return;
    }

    const reader = new FileReader();
    reader.onload = function () {
      state.attachedFile = {
        name: file.name,
        content: String(reader.result || ''),
      };
      renderAttachedChip();
      updateSendButtonState();
      showComposerStatus('');
      chatInput.focus();
    };
    reader.onerror = function () {
      showComposerStatus('Could not read the selected file.', true);
    };
    reader.readAsText(file);
  });

  function renderAttachedChip() {
    attachedChipsRow.innerHTML = '';
    if (!state.attachedFile && !state.notesContext) {
      attachedChipsRow.classList.add('hidden');
      attachedChipsRow.classList.remove('flex');
      return;
    }

    if (state.notesContext) {
      const notesChip = document.createElement('span');
      notesChip.className =
        'inline-flex items-center gap-1.5 rounded-full bg-light-primary-container/15 dark:bg-dark-primary-container/25 text-light-primary dark:text-dark-primary pl-3 pr-2 py-1 font-label text-label-md';
      const lenLabel = `${Math.max(1, Math.round(state.notesContext.content.length / 100) / 10)}k chars`;
      notesChip.innerHTML = `<span class="material-symbols-outlined text-[15px]">menu_book</span><span>Notes: ${escapeHtml(state.notesContext.title)} (${lenLabel})</span>`;

      const rmNotesBtn = document.createElement('button');
      rmNotesBtn.type = 'button';
      rmNotesBtn.setAttribute('aria-label', 'Clear study notes context');
      rmNotesBtn.className = 'inline-flex items-center justify-center rounded-full p-0.5 hover:opacity-80';
      rmNotesBtn.innerHTML = '<span class="material-symbols-outlined text-[16px]">close</span>';
      rmNotesBtn.addEventListener('click', async function () {
        state.notesContext = null;
        renderAttachedChip();
        if (state.activeChatId) {
          await apiFetch(`/api/conversations/${encodeURIComponent(state.activeChatId)}`, {
            method: 'PATCH',
            body: JSON.stringify({ notesContext: null }),
          }).catch(() => {});
        }
      });
      notesChip.appendChild(rmNotesBtn);
      attachedChipsRow.appendChild(notesChip);
    }

    if (state.attachedFile) {
      const chip = document.createElement('span');
      chip.className =
        'inline-flex items-center gap-1.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container pl-3 pr-2 py-1 font-label text-label-md';
      chip.innerHTML = `<span class="material-symbols-outlined text-[15px]">description</span><span>${escapeHtml(state.attachedFile.name)}</span>`;

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.setAttribute('aria-label', `Remove ${state.attachedFile.name}`);
      removeBtn.className = 'inline-flex items-center justify-center rounded-full p-0.5 hover:opacity-80';
      removeBtn.innerHTML = '<span class="material-symbols-outlined text-[16px]">close</span>';
      removeBtn.addEventListener('click', function () {
        state.attachedFile = null;
        renderAttachedChip();
        updateSendButtonState();
      });
      chip.appendChild(removeBtn);
      attachedChipsRow.appendChild(chip);
    }

    attachedChipsRow.classList.remove('hidden');
    attachedChipsRow.classList.add('flex');
  }

  function setVoiceTeacherMode(enabled) {
    state.voiceTeacherMode = Boolean(enabled);
    voiceTeacherToggleBtn.setAttribute('aria-pressed', state.voiceTeacherMode ? 'true' : 'false');
    if (state.voiceTeacherMode) {
      voiceTeacherToggleBtn.classList.add(
        'bg-light-primary-container',
        'dark:bg-dark-primary-container',
        'text-light-on-primary-container',
        'dark:text-dark-on-primary-container',
        'border-transparent'
      );
      voiceTeacherBar.classList.remove('hidden');
      voiceTeacherBar.classList.add('flex');
      voiceTeacherStatus.textContent = 'AI Voice Teacher active — click Speak or type a question';
    } else {
      voiceTeacherToggleBtn.classList.remove(
        'bg-light-primary-container',
        'dark:bg-dark-primary-container',
        'text-light-on-primary-container',
        'dark:text-dark-on-primary-container',
        'border-transparent'
      );
      voiceTeacherBar.classList.add('hidden');
      voiceTeacherBar.classList.remove('flex');
      stopSpeech();
    }
  }

  function speakVoiceTeacherReply(markdown) {
    if (!('speechSynthesis' in window)) {
      voiceTeacherStatus.textContent = 'Text-to-speech unavailable in this browser.';
      return;
    }
    stopSpeech();
    const clean = stripMarkdownForSpeech(markdown);
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.rate = 1.02;
    voiceTeacherStatus.textContent = 'Voice Teacher is speaking...';
    utterance.onend = function () {
      voiceTeacherStatus.textContent = 'Voice Teacher ready — your turn!';
      if (
        state.voiceTeacherMode &&
        voiceAutoListenCb &&
        voiceAutoListenCb.checked &&
        !speechApiBlocked &&
        recognition &&
        !state.isListening
      ) {
        startVoiceCapture();
      }
    };
    utterance.onerror = function () {
      voiceTeacherStatus.textContent = 'Voice Teacher ready.';
    };
    window.speechSynthesis.speak(utterance);
  }

  voiceTeacherToggleBtn.addEventListener('click', function () {
    setVoiceTeacherMode(!state.voiceTeacherMode);
  });

  if (sidebarVoiceTeacherBtn) {
    sidebarVoiceTeacherBtn.addEventListener('click', function () {
      setVoiceTeacherMode(true);
      if (sidebarShell.closeMobileSidebar) sidebarShell.closeMobileSidebar();
      chatInput.focus();
    });
  }

  if (heroVoiceBtn) {
    heroVoiceBtn.addEventListener('click', function () {
      setVoiceTeacherMode(true);
      chatInput.focus();
    });
  }

  voiceTeacherSpeakBtn.addEventListener('click', function () {
    stopSpeech();
    toggleVoiceCapture();
  });

  voiceTeacherStopBtn.addEventListener('click', function () {
    stopSpeech();
    stopVoiceCapture();
    voiceTeacherStatus.textContent = 'Voice Teacher muted — tap Speak anytime';
  });

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let speechApiBlocked = !SpeechRecognition;
  let mediaRecorder = null;
  let mediaStream = null;
  let recordedChunks = [];

  function setListeningUI(active, statusText) {
    state.isListening = active;
    if (active) {
      voiceMicBtn.classList.add(
        'bg-light-error-container',
        'dark:bg-dark-error-container',
        'text-light-error',
        'dark:text-dark-error',
        'animate-pulse'
      );
      voiceMicIcon.textContent = 'stop_circle';
      if (voiceTeacherSpeakBtn) {
        voiceTeacherSpeakBtn.innerHTML =
          '<span class="material-symbols-outlined text-[15px]">stop_circle</span><span>Stop &amp; Send</span>';
      }
      if (statusText) showComposerStatus(statusText);
    } else {
      voiceMicBtn.classList.remove(
        'bg-light-error-container',
        'dark:bg-dark-error-container',
        'text-light-error',
        'dark:text-dark-error',
        'animate-pulse'
      );
      voiceMicIcon.textContent = 'mic';
      if (voiceTeacherSpeakBtn) {
        voiceTeacherSpeakBtn.innerHTML =
          '<span class="material-symbols-outlined text-[15px]">mic</span><span>Speak</span>';
      }
    }
  }

  async function startMediaRecorderCapture() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      showComposerStatus(
        'Voice recording is unavailable in this browser. Type your question and use Listen or Voice Teacher to hear replies.',
        true
      );
      return;
    }

    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
      recordedChunks = [];
      mediaRecorder = mimeType ? new MediaRecorder(mediaStream, { mimeType }) : new MediaRecorder(mediaStream);

      mediaRecorder.ondataavailable = function (e) {
        if (e.data && e.data.size > 0) recordedChunks.push(e.data);
      };

      mediaRecorder.onstop = async function () {
        const activeMime = (mediaRecorder && mediaRecorder.mimeType) || 'audio/webm';
        if (mediaStream) {
          mediaStream.getTracks().forEach((t) => t.stop());
          mediaStream = null;
        }
        setListeningUI(false);

        if (recordedChunks.length === 0) return;
        const blob = new Blob(recordedChunks, { type: activeMime });
        recordedChunks = [];

        showComposerStatus('Transcribing voice...');
        if (state.voiceTeacherMode) voiceTeacherStatus.textContent = 'Transcribing your voice...';

        try {
          const base64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const res = String(reader.result || '');
              resolve(res.split(',')[1] || '');
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });

          const { text } = await apiFetch('/api/voice/transcribe', {
            method: 'POST',
            body: JSON.stringify({ audioBase64: base64, mimeType: activeMime }),
          });

          if (!text || !text.trim()) {
            showComposerStatus('No speech detected. Try speaking closer to the microphone.', true);
            if (state.voiceTeacherMode) voiceTeacherStatus.textContent = 'Voice Teacher ready — tap Speak';
            return;
          }

          chatInput.value = text.trim();
          autoResizeTextarea();
          updateSendButtonState();
          showComposerStatus('');

          if (state.voiceTeacherMode && !state.isSending) {
            voiceTeacherStatus.textContent = 'Voice Teacher thinking...';
            handleUserSubmit();
          } else {
            chatInput.focus();
          }
        } catch (err) {
          showComposerStatus(err.message || 'Voice transcription failed.', true);
          if (state.voiceTeacherMode) voiceTeacherStatus.textContent = 'Voice Teacher ready';
        }
      };

      mediaRecorder.start();
      setListeningUI(true, 'Recording voice... click Stop/Mic when done.');
      if (state.voiceTeacherMode) voiceTeacherStatus.textContent = 'Recording... tap Stop & Send when done';
    } catch (err) {
      setListeningUI(false);
      const msg =
        err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')
          ? 'Microphone permission denied. Please allow mic access or type your question.'
          : 'No usable microphone detected. You can type your question and still use Voice Teacher audio replies.';
      showComposerStatus(msg, true);
    }
  }

  if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onstart = function () {
      setListeningUI(true, 'Listening... speak your academic question.');
    };

    recognition.onresult = function (event) {
      let transcript = '';
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript;
      }
      chatInput.value = transcript.trim();
      autoResizeTextarea();
      updateSendButtonState();
    };

    recognition.onerror = function (event) {
      setListeningUI(false);
      if (event.error === 'network' || event.error === 'service-not-allowed') {
        speechApiBlocked = true;
        showComposerStatus('');
        startMediaRecorderCapture();
        return;
      }
      const msg =
        event.error === 'not-allowed'
          ? 'Microphone permission denied. Please allow mic access in your browser.'
          : event.error === 'no-speech'
            ? 'No speech detected. Try again or type your question.'
            : `Voice input unavailable (${event.error}). Try typing your question.`;
      showComposerStatus(msg, true);
    };

    recognition.onend = function () {
      if (mediaRecorder && mediaRecorder.state === 'recording') return;
      setListeningUI(false);
      if (state.voiceTeacherMode) {
        voiceTeacherStatus.textContent = 'Voice Teacher ready';
        if (chatInput.value.trim().length > 0 && !state.isSending) {
          handleUserSubmit();
          return;
        }
      }
      chatInput.focus();
    };
  }

  function startVoiceCapture() {
    if (state.isListening) return;
    if (!speechApiBlocked && recognition) {
      try {
        recognition.start();
      } catch {
        speechApiBlocked = true;
        startMediaRecorderCapture();
      }
    } else {
      startMediaRecorderCapture();
    }
  }

  function stopVoiceCapture() {
    if (mediaRecorder && mediaRecorder.state === 'recording') {
      mediaRecorder.stop();
    }
    if (recognition && state.isListening) {
      try { recognition.stop(); } catch {}
    }
  }

  function toggleVoiceCapture() {
    if (state.isListening) {
      stopVoiceCapture();
    } else {
      startVoiceCapture();
    }
  }

  voiceMicBtn.addEventListener('click', toggleVoiceCapture);

  chatForm.addEventListener('submit', function (e) {
    e.preventDefault();
    handleUserSubmit();
  });

  chatInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleUserSubmit();
    }
  });

  chatInput.addEventListener('input', function () {
    autoResizeTextarea();
    updateSendButtonState();
  });

  thinkToggleBtn.addEventListener('click', function () {
    setThinkMode(!state.thinkMode);
  });

  clearCourseScopeBtn.addEventListener('click', function () {
    setCourseScope(null);
  });

  newChatBtn.addEventListener('click', resetToNewChat);
  brandHomeBtn.addEventListener('click', resetToNewChat);

  exportChatBtn.addEventListener('click', function () {
    if (!state.activeChatId) return;
    window.location.href = `/api/conversations/${encodeURIComponent(state.activeChatId)}/export`;
  });

  clearCurrentChatBtn.addEventListener('click', function () {
    if (!state.activeChatId) return;
    openConfirmModal(
      'Clear current conversation?',
      'This will remove all messages in the current chat thread.',
      'Clear chat',
      async function () {
        await apiFetch(`/api/conversations/${encodeURIComponent(state.activeChatId)}/clear`, {
          method: 'POST',
        });
        messagesContainer.innerHTML = '';
        showComposerStatus('Conversation cleared. Ask a new question below.');
      }
    );
  });

  clearAllChatsBtn.addEventListener('click', function () {
    openConfirmModal(
      'Clear all conversations?',
      'This will permanently delete all saved and pinned conversations in your workspace.',
      'Clear all',
      async function () {
        await apiFetch('/api/conversations', { method: 'DELETE' });
        resetToNewChat();
        await refreshConversations();
      }
    );
  });

  document.querySelectorAll('.quick-prompt-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      handleUserSubmit(btn.getAttribute('data-quick-prompt'));
    });
  });

  function closeModal() {
    toolModal.classList.add('hidden');
    toolModal.classList.remove('flex');
  }

  function openConfirmModal(title, message, confirmLabel, onConfirm) {
    modalTitle.textContent = title;
    modalIcon.textContent = 'warning';
    modalBody.innerHTML = '';

    const p = document.createElement('p');
    p.className = 'font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant';
    p.textContent = message;

    const row = document.createElement('div');
    row.className = 'flex items-center justify-end gap-2 pt-2';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className =
      'rounded-full border border-light-outline-variant dark:border-dark-outline-variant px-4 py-1.5 font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', closeModal);

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className =
      'rounded-full bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error px-4 py-1.5 font-label text-label-md hover:opacity-90';
    confirmBtn.textContent = confirmLabel;
    confirmBtn.addEventListener('click', async function () {
      confirmBtn.disabled = true;
      try {
        await onConfirm();
      } finally {
        closeModal();
      }
    });

    row.appendChild(cancelBtn);
    row.appendChild(confirmBtn);
    modalBody.appendChild(p);
    modalBody.appendChild(row);
    toolModal.classList.remove('hidden');
    toolModal.classList.add('flex');
  }

  function openToolModal(key) {
    const configs = {
      'study-guides': {
        title: 'Study Guides',
        icon: 'menu_book',
        items: [
          {
            title: 'MATH 240 · Eigenvalues & Diagonalization',
            meta: 'Step-by-step proofs, characteristic polynomial & worked examples',
            prompt: 'Explain eigenvalues, eigenvectors, and matrix diagonalization step-by-step with a 2x2 example.',
          },
          {
            title: 'CHEM 212 · Substitution & Elimination',
            meta: 'SN1, SN2, E1, E2 decision matrix & stereochemistry',
            prompt: 'How do I systematically distinguish between SN1, SN2, E1, and E2 reactions on an organic chemistry exam?',
          },
        ],
        link: { href: '/study-hub.html', label: 'Open Flashcards, Focus Timer & Deadlines →' },
      },
      'formula-lab': {
        title: 'Formula & Code Lab',
        icon: 'functions',
        items: [
          {
            title: 'Calculus & Differential Equations Helper',
            meta: 'Integration techniques, series convergence & ODEs',
            prompt: 'Walk me through solving a second-order linear homogeneous ODE with complex roots.',
          },
          {
            title: 'CS 301 · Python Graph BFS & DFS Template',
            meta: 'Time & space complexity walkthrough',
            prompt: 'Write a clean Python Breadth-First Search (BFS) for an unweighted graph and explain its O(V + E) complexity.',
          },
        ],
      },
      'more-tools': {
        title: 'AI Study Suite & Tools',
        icon: 'apps',
        items: [
          {
            title: 'AI Mind Map Generator',
            meta: 'Turn any topic or notes into an interactive visual concept map',
            href: '/study-lab.html#mindmap',
          },
          {
            title: 'AI Exam Simulator',
            meta: 'Timed mock exams with grading & step-by-step review',
            href: '/study-lab.html#exam',
          },
          {
            title: 'AI Weakness Detector',
            meta: 'Scan exam & quiz history to pinpoint weak concepts',
            href: '/study-lab.html#weakness',
          },
          {
            title: 'Smart Revision Predictor',
            meta: 'Forgetting-curve retention risk & daily study schedule',
            href: '/study-lab.html#revision',
          },
        ],
        link: { href: '/study-hub.html', label: 'Go to Study Hub (Flashcards & Pomodoro) →' },
      },
    };

    if (key === 'student-pass') {
      modalTitle.textContent = 'Claim Student Pass';
      modalIcon.textContent = 'card_giftcard';
      modalBody.innerHTML = '';

      const p = document.createElement('p');
      p.className = 'font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant';
      p.textContent = state.profile?.studentPassVerified
        ? `Your Student Pass is active for ${state.profile.studentEmail || 'your university workspace'}.`
        : 'Enter your university .edu email to activate Student Pass preferences in your local workspace.';
      modalBody.appendChild(p);

      if (!state.profile?.studentPassVerified) {
        const form = document.createElement('form');
        form.className = 'flex flex-col sm:flex-row gap-2 pt-1';
        form.innerHTML = `
          <input id="pass-email-input" type="email" required placeholder="alex.rivera@university.edu" class="flex-1 rounded-lg bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary">
          <button type="submit" class="rounded-lg bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container px-4 py-2 font-label text-label-md hover:opacity-90 shrink-0">Activate Pass</button>
        `;
        form.addEventListener('submit', async function (e) {
          e.preventDefault();
          const email = form.querySelector('#pass-email-input').value.trim();
          if (!email) return;
          const { profile } = await apiFetch('/api/profile', {
            method: 'PUT',
            body: JSON.stringify({ studentPassVerified: true, studentEmail: email }),
          });
          state.profile = profile;
          await syncProfileHeaderAndTheme();
          closeModal();
        });
        modalBody.appendChild(form);
      }

      toolModal.classList.remove('hidden');
      toolModal.classList.add('flex');
      return;
    }

    const cfg = configs[key];
    if (!cfg) return;
    modalTitle.textContent = cfg.title;
    modalIcon.textContent = cfg.icon;
    modalBody.innerHTML = '';

    cfg.items.forEach(function (item) {
      const cardBtn = document.createElement('button');
      cardBtn.type = 'button';
      cardBtn.className =
        'w-full text-left rounded-lg bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-3.5 hover:bg-light-surface-bright dark:hover:bg-dark-surface-bright transition-colors duration-state-change flex flex-col gap-1';
      cardBtn.innerHTML =
        `<span class="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">${escapeHtml(item.title)}</span>` +
        `<span class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(item.meta)}</span>`;
      cardBtn.addEventListener('click', function () {
        closeModal();
        if (item.href) {
          window.location.href = item.href;
        } else if (item.course) {
          setCourseScope(item.course);
        } else if (item.prompt) {
          handleUserSubmit(item.prompt);
        }
      });
      modalBody.appendChild(cardBtn);
    });

    if (cfg.link) {
      const linkEl = document.createElement('a');
      linkEl.href = cfg.link.href;
      linkEl.className =
        'mt-1 inline-flex items-center justify-center rounded-full border border-light-outline-variant dark:border-dark-outline-variant px-4 py-2 font-label text-label-md text-light-primary dark:text-dark-primary hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high';
      linkEl.textContent = cfg.link.label;
      modalBody.appendChild(linkEl);
    }

    toolModal.classList.remove('hidden');
    toolModal.classList.add('flex');
  }

  function openSearchModal() {
    modalTitle.textContent = 'Search study chats';
    modalIcon.textContent = 'search';
    modalBody.innerHTML = '';

    const input = document.createElement('input');
    input.type = 'search';
    input.placeholder = 'Filter saved conversations by title...';
    input.className =
      'w-full rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant px-4 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary';

    const resultsBox = document.createElement('div');
    resultsBox.className = 'flex flex-col gap-2 max-h-64 overflow-y-auto';

    function renderResults(q) {
      resultsBox.innerHTML = '';
      const matches = state.conversations.filter(function (c) {
        if (!q) return true;
        return (
          c.title.toLowerCase().includes(q) ||
          (c.courseScope && c.courseScope.toLowerCase().includes(q))
        );
      });

      if (matches.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'px-3 py-2 font-body text-body-sm text-light-outline dark:text-dark-outline';
        empty.textContent = state.conversations.length === 0
          ? 'No conversations yet. Ask ScholarAI a question to get started.'
          : 'No matching conversations found.';
        resultsBox.appendChild(empty);
        return;
      }

      matches.forEach(function (item) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className =
          'w-full text-left rounded-lg px-3 py-2 hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high flex items-center justify-between gap-2';
        btn.innerHTML =
          `<span class="font-body text-body-md text-light-on-surface dark:text-dark-on-surface truncate">${escapeHtml(item.title)}</span>` +
          `<span class="font-label text-label-sm text-light-outline dark:text-dark-outline shrink-0">${escapeHtml(item.courseScope || 'General')}</span>`;
        btn.addEventListener('click', function () {
          closeModal();
          openConversation(item.id);
        });
        resultsBox.appendChild(btn);
      });
    }

    input.addEventListener('input', function () {
      renderResults(input.value.trim().toLowerCase());
    });

    modalBody.appendChild(input);
    modalBody.appendChild(resultsBox);
    renderResults('');
    toolModal.classList.remove('hidden');
    toolModal.classList.add('flex');
    input.focus();
  }

  function openNotesModal() {
    modalTitle.textContent = 'Chat with Your Notes';
    modalIcon.textContent = 'description';
    modalBody.innerHTML = '';

    const desc = document.createElement('p');
    desc.className =
      'font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant';
    desc.textContent =
      'Paste lecture notes or upload a text/markdown/code file. ScholarAI will ground every answer in your notes for this conversation.';

    const titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.placeholder = 'Notes title (e.g., BIO 204 Lecture 6)';
    titleInput.value = (state.notesContext && state.notesContext.title) || '';
    titleInput.className =
      'w-full rounded-lg bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary';

    const notesArea = document.createElement('textarea');
    notesArea.rows = 6;
    notesArea.placeholder = 'Paste your study notes, formulas, or syllabus excerpt here...';
    notesArea.value = (state.notesContext && state.notesContext.content) || '';
    notesArea.className =
      'w-full rounded-lg bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.txt,.md,.csv,.json,.js,.ts,.py,.java,.c,.cpp,.h,.html,.css,.tex,.log';
    fileInput.className = 'hidden';
    fileInput.addEventListener('change', function () {
      const f = fileInput.files && fileInput.files[0];
      if (!f || f.size > 150 * 1024) return;
      const r = new FileReader();
      r.onload = function () {
        if (!titleInput.value.trim()) titleInput.value = f.name;
        notesArea.value = String(r.result || '').slice(0, 16000);
      };
      r.readAsText(f);
    });

    const footer = document.createElement('div');
    footer.className = 'flex flex-wrap items-center justify-between gap-2 pt-1';

    const uploadBtn = document.createElement('button');
    uploadBtn.type = 'button';
    uploadBtn.className =
      'inline-flex items-center gap-1.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant px-3.5 py-1.5 font-label text-label-md text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high';
    uploadBtn.innerHTML = '<span class="material-symbols-outlined text-[16px]">upload_file</span><span>Load from file</span>';
    uploadBtn.addEventListener('click', () => fileInput.click());

    const actions = document.createElement('div');
    actions.className = 'flex items-center gap-2';

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className =
      'rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container px-4 py-1.5 font-label text-label-md hover:opacity-90';
    saveBtn.textContent = 'Use Notes in Chat';
    saveBtn.addEventListener('click', async function () {
      const content = notesArea.value.trim();
      if (!content) return;
      state.notesContext = {
        title: titleInput.value.trim() || 'Study Notes',
        content: content.slice(0, 16000),
      };
      renderAttachedChip();
      if (state.activeChatId) {
        await apiFetch(`/api/conversations/${encodeURIComponent(state.activeChatId)}`, {
          method: 'PATCH',
          body: JSON.stringify({ notesContext: state.notesContext.content }),
        }).catch(() => {});
      }
      closeModal();
      if (sidebarShell.closeMobileSidebar) sidebarShell.closeMobileSidebar();
      chatInput.placeholder = 'Ask a question about your notes...';
      chatInput.focus();
    });

    actions.appendChild(saveBtn);
    footer.appendChild(uploadBtn);
    footer.appendChild(actions);

    modalBody.appendChild(desc);
    modalBody.appendChild(titleInput);
    modalBody.appendChild(notesArea);
    modalBody.appendChild(fileInput);
    modalBody.appendChild(footer);
    toolModal.classList.remove('hidden');
    toolModal.classList.add('flex');
    if (sidebarShell.closeMobileSidebar) sidebarShell.closeMobileSidebar();
    notesArea.focus();
  }

  if (openNotesModalBtn) openNotesModalBtn.addEventListener('click', openNotesModal);
  if (heroNotesBtn) heroNotesBtn.addEventListener('click', openNotesModal);

  document.querySelectorAll('[data-tool-modal]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (sidebarShell.closeMobileSidebar) sidebarShell.closeMobileSidebar();
      openToolModal(btn.getAttribute('data-tool-modal'));
    });
  });

  document.getElementById('open-search-btn').addEventListener('click', openSearchModal);
  closeModalBtn.addEventListener('click', closeModal);
  toolModal.addEventListener('click', function (e) {
    if (e.target === toolModal) closeModal();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !toolModal.classList.contains('hidden')) {
      closeModal();
    }
  });

  async function init() {
    setupThemeToggleButton('theme-toggle-btn');
    updateSendButtonState();

    const [profile] = await Promise.all([
      syncProfileHeaderAndTheme(),
      refreshConversations(),
    ]);

    if (profile) {
      state.profile = profile;
      setThinkMode(profile.defaultThinkMode);
    }

    const params = new URLSearchParams(window.location.search);
    const chatParam = params.get('chat');
    const courseParam = params.get('course');
    const promptParam = params.get('prompt');
    if (courseParam) setCourseScope(courseParam);
    if (chatParam) {
      await openConversation(chatParam);
    } else if (promptParam && promptParam.trim()) {
      await handleUserSubmit(promptParam.trim());
    }
  }

  init();
})();
