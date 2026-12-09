import express from 'express';
import {
  clearAllConversations,
  clearConversationMessages,
  deleteConversation,
  getConversation,
  listConversations,
  updateConversation,
} from '../db/database.js';

const router = express.Router();

router.get('/conversations', (req, res) => {
  const conversations = listConversations(req.sessionId);
  res.json({ conversations });
});

router.get('/conversations/:id', (req, res) => {
  const conversation = getConversation(req.sessionId, req.params.id);
  if (!conversation) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  res.json({ conversation });
});

router.patch('/conversations/:id', (req, res) => {
  const { title, isPinned, courseScope, notesContext } = req.body || {};
  const updated = updateConversation(req.sessionId, req.params.id, {
    title,
    isPinned,
    courseScope,
    notesContext,
  });
  if (!updated) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  res.json({ conversation: updated });
});

router.post('/conversations/:id/clear', (req, res) => {
  const cleared = clearConversationMessages(req.sessionId, req.params.id);
  if (!cleared) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  res.json({ ok: true, conversation: getConversation(req.sessionId, req.params.id) });
});

router.delete('/conversations/:id', (req, res) => {
  const deleted = deleteConversation(req.sessionId, req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }
  res.json({ ok: true });
});

router.delete('/conversations', (req, res) => {
  const count = clearAllConversations(req.sessionId);
  res.json({ ok: true, deletedCount: count });
});

router.get('/conversations/:id/export', (req, res) => {
  const conversation = getConversation(req.sessionId, req.params.id);
  if (!conversation) {
    return res.status(404).json({ error: 'Conversation not found.' });
  }

  const lines = [
    `ScholarAI Study Conversation: ${conversation.title}`,
    `Course Scope: ${conversation.courseScope || 'General'}`,
    `Exported: ${new Date().toISOString()}`,
    '='.repeat(60),
    '',
  ];

  for (const msg of conversation.messages) {
    const label = msg.role === 'user' ? 'STUDENT' : 'SCHOLARAI TUTOR';
    const time = new Date(msg.createdAt).toLocaleString();
    lines.push(`[${label}] (${time})`);
    if (msg.attachmentName) {
      lines.push(`Attachment: ${msg.attachmentName}`);
    }
    if (msg.reasoning) {
      lines.push(`Step-by-step reasoning: ${msg.reasoning}`);
    }
    lines.push(msg.content);
    lines.push('');
    lines.push('-'.repeat(40));
    lines.push('');
  }

  const safeFilename = conversation.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'scholarai-chat';

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}.txt"`);
  res.send(lines.join('\n'));
});

export default router;
