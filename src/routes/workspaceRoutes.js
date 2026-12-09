import express from 'express';
import {
  addDeadline,
  deleteDeadline,
  getProfile,
  getQuizProgress,
  listDeadlines,
  resetAllSessionData,
  toggleDeadline,
  updateProfile,
  updateQuizProgress,
} from '../db/database.js';
import { generatePracticeQuiz } from '../services/openaiService.js';
import { chatRateLimiter } from '../middleware/rateLimiter.js';

const router = express.Router();

router.get('/profile', (req, res) => {
  res.json({ profile: getProfile(req.sessionId) });
});

router.put('/profile', (req, res) => {
  const profile = updateProfile(req.sessionId, req.body || {});
  res.json({ profile });
});

router.get('/deadlines', (req, res) => {
  res.json({ deadlines: listDeadlines(req.sessionId) });
});

router.post('/deadlines', (req, res) => {
  const { title, due } = req.body || {};
  if (!title || typeof title !== 'string' || !title.trim()) {
    return res.status(400).json({ error: 'Deadline title is required.' });
  }
  const item = addDeadline(req.sessionId, { title, due: due || 'Due Next Week' });
  res.status(201).json({ deadline: item });
});

router.patch('/deadlines/:id', (req, res) => {
  const ok = toggleDeadline(req.sessionId, req.params.id, Boolean(req.body?.done));
  if (!ok) return res.status(404).json({ error: 'Deadline not found.' });
  res.json({ ok: true });
});

router.delete('/deadlines/:id', (req, res) => {
  const ok = deleteDeadline(req.sessionId, req.params.id);
  if (!ok) return res.status(404).json({ error: 'Deadline not found.' });
  res.json({ ok: true });
});

router.get('/quiz-progress', (req, res) => {
  res.json({ progress: getQuizProgress(req.sessionId) });
});

router.post('/quiz-progress', (req, res) => {
  const { course, isCorrect } = req.body || {};
  const progress = updateQuizProgress(req.sessionId, {
    course: typeof course === 'string' ? course : null,
    isCorrect: Boolean(isCorrect),
  });
  res.json({ progress });
});

router.post('/quiz/generate', chatRateLimiter, async (req, res, next) => {
  try {
    const course = typeof req.body?.course === 'string' && req.body.course.trim()
      ? req.body.course.trim()
      : 'University STEM';
    const questions = await generatePracticeQuiz(course);
    res.json({ questions });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-all', (req, res) => {
  resetAllSessionData(req.sessionId);
  res.json({ ok: true });
});

export default router;
