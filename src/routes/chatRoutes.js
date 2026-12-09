import express from 'express';
import {
  addMessage,
  createConversation,
  deleteLastAssistantMessage,
  getConversation,
  getProfile,
  updateConversation,
} from '../db/database.js';
import { generateConversationTitle, generateTutorReply, transcribeAudio } from '../services/openaiService.js';
import { chatRateLimiter } from '../middleware/rateLimiter.js';
import { hasConfiguredOpenAIKey, env } from '../config/env.js';

const router = express.Router();

const MAX_MESSAGE_LENGTH = 8000;
const MAX_ATTACHMENT_CHARS = 30000;

router.get('/health', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: hasConfiguredOpenAIKey(),
    model: env.openaiModel,
  });
});

router.post('/chat', chatRateLimiter, async (req, res, next) => {
  try {
    const {
      conversationId,
      message,
      thinkMode = false,
      voiceTeacherMode = false,
      courseScope = null,
      notesContext = undefined,
      attachmentName = null,
      attachmentContent = null,
    } = req.body || {};

    const cleanMessage = typeof message === 'string' ? message.trim() : '';
    const cleanAttachName =
      typeof attachmentName === 'string' && attachmentName.trim()
        ? attachmentName.trim().slice(0, 120)
        : null;
    const cleanAttachContent =
      typeof attachmentContent === 'string'
        ? attachmentContent.slice(0, MAX_ATTACHMENT_CHARS)
        : null;
    const cleanNotesContext =
      typeof notesContext === 'string' && notesContext.trim()
        ? notesContext.trim().slice(0, MAX_ATTACHMENT_CHARS)
        : notesContext === null
          ? null
          : undefined;

    if (!cleanMessage && !cleanAttachName) {
      return res.status(400).json({ error: 'Please enter an educational question before sending.' });
    }

    if (cleanMessage.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({
        error: `Message is too long (maximum ${MAX_MESSAGE_LENGTH} characters).`,
      });
    }

    const effectiveMessage =
      cleanMessage || `Please summarize the attached file (${cleanAttachName}) and explain its key concepts.`;

    let conv = null;
    let isNewConversation = false;
    let activeCourseScope =
      typeof courseScope === 'string' && courseScope.trim() ? courseScope.trim() : null;
    let activeNotesContext = cleanNotesContext !== undefined ? cleanNotesContext : null;

    if (conversationId) {
      conv = getConversation(req.sessionId, conversationId);
      if (!conv) {
        return res.status(404).json({ error: 'Conversation not found.' });
      }
      const updates = {};
      if (courseScope !== undefined && courseScope !== conv.courseScope) {
        updates.courseScope = activeCourseScope;
      }
      if (cleanNotesContext !== undefined && cleanNotesContext !== conv.notesContext) {
        updates.notesContext = cleanNotesContext;
      }
      if (Object.keys(updates).length > 0) {
        conv = updateConversation(req.sessionId, conv.id, updates);
      }
      activeCourseScope = conv.courseScope;
      activeNotesContext = conv.notesContext;
    } else {
      isNewConversation = true;
    }

    const profile = getProfile(req.sessionId);

    const historyForAI = [
      ...(conv ? conv.messages : []),
      { role: 'user', content: effectiveMessage },
    ];

    const [aiResult, generatedTitle] = await Promise.all([
      generateTutorReply({
        messages: historyForAI,
        thinkMode: Boolean(thinkMode),
        voiceTeacherMode: Boolean(voiceTeacherMode),
        courseScope: activeCourseScope,
        profile,
        notesContext: activeNotesContext,
        attachmentName: cleanAttachName,
        attachmentContent: cleanAttachContent,
      }),
      isNewConversation ? generateConversationTitle(effectiveMessage) : Promise.resolve(null),
    ]);

    if (isNewConversation) {
      const initialTitle =
        generatedTitle ||
        (effectiveMessage.length <= 44
          ? effectiveMessage
          : effectiveMessage.slice(0, 41).trim() + '...');
      conv = createConversation(req.sessionId, {
        title: initialTitle,
        courseScope: activeCourseScope,
        notesContext: activeNotesContext,
      });
    }

    const userMsg = addMessage(conv.id, {
      role: 'user',
      content: effectiveMessage,
      attachmentName: cleanAttachName,
    });

    const assistantMsg = addMessage(conv.id, {
      role: 'assistant',
      content: aiResult.content,
      reasoning: aiResult.reasoning,
    });

    const updatedConv = getConversation(req.sessionId, conv.id);

    res.json({
      conversation: updatedConv,
      userMessage: userMsg,
      assistantMessage: assistantMsg,
      followups: aiResult.followups || [],
    });
  } catch (err) {
    next(err);
  }
});

router.post('/chat/regenerate', chatRateLimiter, async (req, res, next) => {
  try {
    const { conversationId, thinkMode = false } = req.body || {};
    if (!conversationId) {
      return res.status(400).json({ error: 'conversationId is required.' });
    }

    const conv = getConversation(req.sessionId, conversationId);
    if (!conv) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }

    const lastUser = [...conv.messages].reverse().find((m) => m.role === 'user');
    if (!lastUser) {
      return res.status(400).json({ error: 'No user prompt found to regenerate.' });
    }

    const lastUserIdx = conv.messages.map((m) => m.id).lastIndexOf(lastUser.id);
    const historyForAI = conv.messages.slice(0, lastUserIdx + 1);
    const profile = getProfile(req.sessionId);

    const aiResult = await generateTutorReply({
      messages: historyForAI,
      thinkMode: Boolean(thinkMode),
      voiceTeacherMode: Boolean(req.body?.voiceTeacherMode),
      courseScope: conv.courseScope,
      notesContext: conv.notesContext,
      profile,
    });

    deleteLastAssistantMessage(req.sessionId, conversationId);

    const assistantMsg = addMessage(conversationId, {
      role: 'assistant',
      content: aiResult.content,
      reasoning: aiResult.reasoning,
    });

    const updatedConv = getConversation(req.sessionId, conversationId);
    res.json({
      conversation: updatedConv,
      assistantMessage: assistantMsg,
      followups: aiResult.followups || [],
    });
  } catch (err) {
    next(err);
  }
});

router.post('/voice/transcribe', chatRateLimiter, async (req, res, next) => {
  try {
    const { audioBase64, mimeType } = req.body || {};
    if (!audioBase64 || typeof audioBase64 !== 'string') {
      return res.status(400).json({ error: 'Audio recording data is required.' });
    }
    if (audioBase64.length > 3_500_000) {
      return res.status(400).json({ error: 'Audio clip is too long. Please keep voice prompts under 45 seconds.' });
    }
    const text = await transcribeAudio({ base64Data: audioBase64, mimeType });
    res.json({ text });
  } catch (err) {
    next(err);
  }
});

export default router;
