import express from 'express';
import {
  deleteMindMap,
  getQuizProgress,
  listConversations,
  listDeadlines,
  listExamAttempts,
  listMindMaps,
  recordExamAttempt,
  saveMindMap,
} from '../db/database.js';
import {
  analyzeWeaknesses,
  generateMindMap,
  generateSimulatedExam,
  predictSmartRevision,
} from '../services/openaiService.js';
import { chatRateLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

router.get('/study-lab/mindmaps', (req, res) => {
  res.json({ mindMaps: listMindMaps(req.sessionId) });
});

router.post('/study-lab/mindmap', chatRateLimiter, async (req, res, next) => {
  try {
    const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
    if (!topic) {
      return res.status(400).json({ error: 'Please enter a topic to generate a mind map.' });
    }
    const tree = await generateMindMap({ topic, notes });
    const saved = saveMindMap(req.sessionId, { topic: tree.root || topic, tree });
    res.json({ mindMap: saved });
  } catch (err) {
    next(err);
  }
});

router.delete('/study-lab/mindmaps/:id', (req, res) => {
  const deleted = deleteMindMap(req.sessionId, req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Mind map not found.' });
  res.json({ ok: true });
});

router.get('/study-lab/exams', (req, res) => {
  res.json({ attempts: listExamAttempts(req.sessionId) });
});

router.post('/study-lab/exam/generate', chatRateLimiter, async (req, res, next) => {
  try {
    const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
    const difficulty =
      typeof req.body?.difficulty === 'string' && req.body.difficulty.trim()
        ? req.body.difficulty.trim()
        : 'Undergraduate';
    const count = Number.parseInt(req.body?.count, 10) || 5;

    if (!subject) {
      return res.status(400).json({ error: 'Please enter an exam subject or topic.' });
    }
    const exam = await generateSimulatedExam({ subject, difficulty, count });
    res.json({ exam });
  } catch (err) {
    next(err);
  }
});

router.post('/study-lab/exam/submit', (req, res) => {
  const { subject, difficulty, score, totalQuestions, durationSeconds, topicBreakdown } = req.body || {};
  if (!subject || typeof score !== 'number' || typeof totalQuestions !== 'number') {
    return res.status(400).json({ error: 'Invalid exam submission payload.' });
  }
  const attempt = recordExamAttempt(req.sessionId, {
    subject,
    difficulty,
    score,
    totalQuestions,
    durationSeconds,
    topicBreakdown,
  });
  res.status(201).json({ attempt });
});

router.post('/study-lab/weakness', chatRateLimiter, async (req, res, next) => {
  try {
    const extraNotes = typeof req.body?.extraNotes === 'string' ? req.body.extraNotes.trim() : '';
    const examAttempts = listExamAttempts(req.sessionId);
    const quizProgress = getQuizProgress(req.sessionId);
    const conversations = listConversations(req.sessionId);

    const report = await analyzeWeaknesses({
      examAttempts,
      quizProgress,
      conversations,
      extraNotes,
    });
    res.json({
      report,
      telemetry: {
        examsAnalyzed: examAttempts.length,
        quizzesAnswered: quizProgress.totalAnswered,
        chatsAnalyzed: conversations.length,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/study-lab/revision', chatRateLimiter, async (req, res, next) => {
  try {
    const targetExamDate =
      typeof req.body?.targetExamDate === 'string' ? req.body.targetExamDate.trim() : '';
    const focusTopics =
      typeof req.body?.focusTopics === 'string' ? req.body.focusTopics.trim() : '';

    const deadlines = listDeadlines(req.sessionId);
    const examAttempts = listExamAttempts(req.sessionId);
    const quizProgress = getQuizProgress(req.sessionId);
    const conversations = listConversations(req.sessionId);

    const prediction = await predictSmartRevision({
      deadlines,
      examAttempts,
      quizProgress,
      conversations,
      targetExamDate,
      focusTopics,
    });
    res.json({ prediction });
  } catch (err) {
    next(err);
  }
});

export default router;
