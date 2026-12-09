import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { env } from '../config/env.js';

const dbDir = path.dirname(env.databasePath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new DatabaseSync(env.databasePath);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

const schemaPath = path.join(env.rootDir, 'src', 'db', 'schema.sql');
const schemaSql = fs.readFileSync(schemaPath, 'utf8');
db.exec(schemaSql);

const convCols = db.prepare('PRAGMA table_info(conversations)').all();
if (!convCols.some((c) => c.name === 'notes_context')) {
  db.exec('ALTER TABLE conversations ADD COLUMN notes_context TEXT;');
}

function nowIso() {
  return new Date().toISOString();
}

export function ensureSession(sessionId) {
  const now = nowIso();
  const existing = db.prepare('SELECT id FROM sessions WHERE id = ?').get(sessionId);
  if (existing) {
    db.prepare('UPDATE sessions SET last_active_at = ? WHERE id = ?').run(now, sessionId);
    return sessionId;
  }

  db.prepare('INSERT INTO sessions (id, created_at, last_active_at) VALUES (?, ?, ?)').run(
    sessionId,
    now,
    now
  );

  db.prepare(
    `INSERT OR IGNORE INTO student_profiles (
      session_id, display_name, major, enrolled_courses, default_think_mode,
      citation_format, dark_mode, streak_reminders, student_pass_verified, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    sessionId,
    'Alex Rivera',
    'Computer Science & Applied Math',
    JSON.stringify(['MATH 240', 'BIO 204', 'CS 301', 'CHEM 212']),
    0,
    'apa7',
    1,
    1,
    0,
    now
  );

  db.prepare(
    `INSERT OR IGNORE INTO quiz_progress (session_id, total_correct, total_answered, course_mastery, updated_at)
     VALUES (?, 0, 0, ?, ?)`
  ).run(
    sessionId,
    JSON.stringify({ 'MATH 240': 0, 'BIO 204': 0, 'CS 301': 0, 'CHEM 212': 0 }),
    now
  );

  const starterDeadlines = [
    { title: 'MATH 240 · Problem Set 5 (Eigenvalues)', due: 'Due Tomorrow · 11:59 PM', done: 0 },
    { title: 'BIO 204 · Cellular Respiration Lab Report', due: 'Due Thu · 5:00 PM', done: 0 },
    { title: 'CS 301 · Graph BFS & Shortest Path Quiz', due: 'Due Fri · 2:00 PM', done: 0 },
  ];
  const insertDeadline = db.prepare(
    'INSERT INTO study_deadlines (id, session_id, title, due_label, done, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  );
  for (const item of starterDeadlines) {
    insertDeadline.run(crypto.randomUUID(), sessionId, item.title, item.due, item.done, now);
  }

  return sessionId;
}

export function listConversations(sessionId) {
  return db
    .prepare(
      `SELECT id, title, course_scope, notes_context, is_pinned, created_at, updated_at
       FROM conversations
       WHERE session_id = ?
       ORDER BY is_pinned DESC, updated_at DESC`
    )
    .all(sessionId)
    .map((row) => ({
      id: row.id,
      title: row.title,
      courseScope: row.course_scope,
      hasNotes: Boolean(row.notes_context),
      isPinned: Boolean(row.is_pinned),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
}

export function getConversation(sessionId, conversationId) {
  const conv = db
    .prepare(
      `SELECT id, title, course_scope, notes_context, is_pinned, created_at, updated_at
       FROM conversations
       WHERE id = ? AND session_id = ?`
    )
    .get(conversationId, sessionId);

  if (!conv) return null;

  const messages = db
    .prepare(
      `SELECT id, role, content, reasoning, attachment_name, created_at
       FROM messages
       WHERE conversation_id = ?
       ORDER BY created_at ASC, rowid ASC`
    )
    .all(conversationId)
    .map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      reasoning: m.reasoning || null,
      attachmentName: m.attachment_name || null,
      createdAt: m.created_at,
    }));

  return {
    id: conv.id,
    title: conv.title,
    courseScope: conv.course_scope,
    notesContext: conv.notes_context || null,
    isPinned: Boolean(conv.is_pinned),
    createdAt: conv.created_at,
    updatedAt: conv.updated_at,
    messages,
  };
}

export function createConversation(sessionId, { id, title, courseScope = null, notesContext = null }) {
  const convId = id || crypto.randomUUID();
  const now = nowIso();
  db.prepare(
    `INSERT INTO conversations (id, session_id, title, course_scope, notes_context, is_pinned, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
  ).run(convId, sessionId, title, courseScope, notesContext, now, now);
  return getConversation(sessionId, convId);
}

export function updateConversation(sessionId, conversationId, updates) {
  const existing = db
    .prepare('SELECT id FROM conversations WHERE id = ? AND session_id = ?')
    .get(conversationId, sessionId);
  if (!existing) return null;

  const fields = [];
  const values = [];

  if (typeof updates.title === 'string') {
    fields.push('title = ?');
    values.push(updates.title.trim().slice(0, 100));
  }
  if (updates.courseScope !== undefined) {
    fields.push('course_scope = ?');
    values.push(updates.courseScope || null);
  }
  if (updates.notesContext !== undefined) {
    fields.push('notes_context = ?');
    values.push(updates.notesContext || null);
  }
  if (typeof updates.isPinned === 'boolean') {
    fields.push('is_pinned = ?');
    values.push(updates.isPinned ? 1 : 0);
  }

  fields.push('updated_at = ?');
  values.push(nowIso());
  values.push(conversationId, sessionId);

  db.prepare(`UPDATE conversations SET ${fields.join(', ')} WHERE id = ? AND session_id = ?`).run(
    ...values
  );

  return getConversation(sessionId, conversationId);
}

export function addMessage(conversationId, { role, content, reasoning = null, attachmentName = null }) {
  const id = crypto.randomUUID();
  const now = nowIso();
  db.prepare(
    `INSERT INTO messages (id, conversation_id, role, content, reasoning, attachment_name, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, conversationId, role, content, reasoning, attachmentName, now);

  db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(now, conversationId);

  return {
    id,
    role,
    content,
    reasoning,
    attachmentName,
    createdAt: now,
  };
}

export function deleteLastAssistantMessage(sessionId, conversationId) {
  const conv = getConversation(sessionId, conversationId);
  if (!conv) return null;

  const msgs = conv.messages;
  if (msgs.length === 0) return { conv, lastUserMessage: null };

  const last = msgs[msgs.length - 1];
  if (last.role === 'assistant') {
    db.prepare('DELETE FROM messages WHERE id = ?').run(last.id);
  }

  const refreshed = getConversation(sessionId, conversationId);
  const lastUser = [...refreshed.messages].reverse().find((m) => m.role === 'user') || null;
  return { conv: refreshed, lastUserMessage: lastUser };
}

export function clearConversationMessages(sessionId, conversationId) {
  const existing = db
    .prepare('SELECT id FROM conversations WHERE id = ? AND session_id = ?')
    .get(conversationId, sessionId);
  if (!existing) return false;
  db.prepare('DELETE FROM messages WHERE conversation_id = ?').run(conversationId);
  db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').run(nowIso(), conversationId);
  return true;
}

export function deleteConversation(sessionId, conversationId) {
  const res = db
    .prepare('DELETE FROM conversations WHERE id = ? AND session_id = ?')
    .run(conversationId, sessionId);
  return res.changes > 0;
}

export function clearAllConversations(sessionId) {
  const res = db.prepare('DELETE FROM conversations WHERE session_id = ?').run(sessionId);
  return res.changes;
}

export function getProfile(sessionId) {
  ensureSession(sessionId);
  const row = db.prepare('SELECT * FROM student_profiles WHERE session_id = ?').get(sessionId);
  return {
    displayName: row.display_name,
    major: row.major,
    enrolledCourses: JSON.parse(row.enrolled_courses || '[]'),
    defaultThinkMode: Boolean(row.default_think_mode),
    citationFormat: row.citation_format,
    darkMode: Boolean(row.dark_mode),
    streakReminders: Boolean(row.streak_reminders),
    studentPassVerified: Boolean(row.student_pass_verified),
    studentEmail: row.student_email || '',
    updatedAt: row.updated_at,
  };
}

export function updateProfile(sessionId, data) {
  const current = getProfile(sessionId);
  const now = nowIso();

  const next = {
    displayName:
      typeof data.displayName === 'string' && data.displayName.trim()
        ? data.displayName.trim().slice(0, 80)
        : current.displayName,
    major:
      typeof data.major === 'string' && data.major.trim()
        ? data.major.trim().slice(0, 120)
        : current.major,
    enrolledCourses: Array.isArray(data.enrolledCourses)
      ? data.enrolledCourses
          .map((c) => String(c).trim().toUpperCase())
          .filter(Boolean)
          .slice(0, 20)
      : current.enrolledCourses,
    defaultThinkMode:
      typeof data.defaultThinkMode === 'boolean' ? data.defaultThinkMode : current.defaultThinkMode,
    citationFormat: ['apa7', 'mla9', 'ieee', 'chicago'].includes(data.citationFormat)
      ? data.citationFormat
      : current.citationFormat,
    darkMode: typeof data.darkMode === 'boolean' ? data.darkMode : current.darkMode,
    streakReminders:
      typeof data.streakReminders === 'boolean' ? data.streakReminders : current.streakReminders,
    studentPassVerified:
      typeof data.studentPassVerified === 'boolean'
        ? data.studentPassVerified
        : current.studentPassVerified,
    studentEmail:
      typeof data.studentEmail === 'string' ? data.studentEmail.trim().slice(0, 120) : current.studentEmail,
  };

  db.prepare(
    `UPDATE student_profiles
     SET display_name = ?, major = ?, enrolled_courses = ?, default_think_mode = ?,
         citation_format = ?, dark_mode = ?, streak_reminders = ?, student_pass_verified = ?,
         student_email = ?, updated_at = ?
     WHERE session_id = ?`
  ).run(
    next.displayName,
    next.major,
    JSON.stringify(next.enrolledCourses),
    next.defaultThinkMode ? 1 : 0,
    next.citationFormat,
    next.darkMode ? 1 : 0,
    next.streakReminders ? 1 : 0,
    next.studentPassVerified ? 1 : 0,
    next.studentEmail || null,
    now,
    sessionId
  );

  return getProfile(sessionId);
}

export function listDeadlines(sessionId) {
  ensureSession(sessionId);
  return db
    .prepare(
      `SELECT id, title, due_label, done, created_at
       FROM study_deadlines
       WHERE session_id = ?
       ORDER BY created_at DESC`
    )
    .all(sessionId)
    .map((d) => ({
      id: d.id,
      title: d.title,
      due: d.due_label,
      done: Boolean(d.done),
      createdAt: d.created_at,
    }));
}

export function addDeadline(sessionId, { title, due = 'Due Next Week' }) {
  ensureSession(sessionId);
  const id = crypto.randomUUID();
  const now = nowIso();
  db.prepare(
    'INSERT INTO study_deadlines (id, session_id, title, due_label, done, created_at) VALUES (?, ?, ?, ?, 0, ?)'
  ).run(id, sessionId, title.trim().slice(0, 160), due.trim().slice(0, 60), now);
  return { id, title: title.trim(), due: due.trim(), done: false, createdAt: now };
}

export function toggleDeadline(sessionId, deadlineId, done) {
  const res = db
    .prepare('UPDATE study_deadlines SET done = ? WHERE id = ? AND session_id = ?')
    .run(done ? 1 : 0, deadlineId, sessionId);
  return res.changes > 0;
}

export function deleteDeadline(sessionId, deadlineId) {
  const res = db
    .prepare('DELETE FROM study_deadlines WHERE id = ? AND session_id = ?')
    .run(deadlineId, sessionId);
  return res.changes > 0;
}

export function getQuizProgress(sessionId) {
  ensureSession(sessionId);
  const row = db.prepare('SELECT * FROM quiz_progress WHERE session_id = ?').get(sessionId);
  return {
    totalCorrect: row.total_correct,
    totalAnswered: row.total_answered,
    courseMastery: JSON.parse(row.course_mastery || '{}'),
    updatedAt: row.updated_at,
  };
}

export function updateQuizProgress(sessionId, { course, isCorrect }) {
  const current = getQuizProgress(sessionId);
  const totalAnswered = current.totalAnswered + 1;
  const totalCorrect = current.totalCorrect + (isCorrect ? 1 : 0);
  const courseMastery = { ...current.courseMastery };
  if (course) {
    const prev = Number(courseMastery[course] || 0);
    courseMastery[course] = isCorrect ? Math.min(100, prev + 10) : Math.max(0, prev);
  }
  const now = nowIso();
  db.prepare(
    `UPDATE quiz_progress
     SET total_correct = ?, total_answered = ?, course_mastery = ?, updated_at = ?
     WHERE session_id = ?`
  ).run(totalCorrect, totalAnswered, JSON.stringify(courseMastery), now, sessionId);

  return getQuizProgress(sessionId);
}

export function recordExamAttempt(sessionId, { subject, difficulty, score, totalQuestions, durationSeconds, topicBreakdown }) {
  ensureSession(sessionId);
  const id = crypto.randomUUID();
  const now = nowIso();
  db.prepare(
    `INSERT INTO exam_attempts (id, session_id, subject, difficulty, score, total_questions, duration_seconds, topic_breakdown, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    sessionId,
    String(subject || 'General Study').slice(0, 100),
    String(difficulty || 'Undergraduate').slice(0, 40),
    Number(score) || 0,
    Number(totalQuestions) || 0,
    Number(durationSeconds) || 0,
    JSON.stringify(topicBreakdown || []),
    now
  );

  const current = getQuizProgress(sessionId);
  db.prepare(
    'UPDATE quiz_progress SET total_correct = ?, total_answered = ?, updated_at = ? WHERE session_id = ?'
  ).run(
    current.totalCorrect + (Number(score) || 0),
    current.totalAnswered + (Number(totalQuestions) || 0),
    now,
    sessionId
  );

  return {
    id,
    subject,
    difficulty,
    score,
    totalQuestions,
    durationSeconds,
    topicBreakdown,
    createdAt: now,
  };
}

export function listExamAttempts(sessionId) {
  ensureSession(sessionId);
  return db
    .prepare(
      `SELECT id, subject, difficulty, score, total_questions, duration_seconds, topic_breakdown, created_at
       FROM exam_attempts
       WHERE session_id = ?
       ORDER BY created_at DESC
       LIMIT 20`
    )
    .all(sessionId)
    .map((r) => ({
      id: r.id,
      subject: r.subject,
      difficulty: r.difficulty,
      score: r.score,
      totalQuestions: r.total_questions,
      durationSeconds: r.duration_seconds,
      topicBreakdown: JSON.parse(r.topic_breakdown || '[]'),
      createdAt: r.created_at,
    }));
}

export function saveMindMap(sessionId, { topic, tree }) {
  ensureSession(sessionId);
  const id = crypto.randomUUID();
  const now = nowIso();
  db.prepare(
    'INSERT INTO mind_maps (id, session_id, topic, tree_json, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, sessionId, String(topic || 'Mind Map').slice(0, 120), JSON.stringify(tree), now);
  return { id, topic, tree, createdAt: now };
}

export function listMindMaps(sessionId) {
  ensureSession(sessionId);
  return db
    .prepare(
      'SELECT id, topic, tree_json, created_at FROM mind_maps WHERE session_id = ? ORDER BY created_at DESC LIMIT 12'
    )
    .all(sessionId)
    .map((r) => ({
      id: r.id,
      topic: r.topic,
      tree: JSON.parse(r.tree_json || '{}'),
      createdAt: r.created_at,
    }));
}

export function deleteMindMap(sessionId, mindMapId) {
  const res = db
    .prepare('DELETE FROM mind_maps WHERE id = ? AND session_id = ?')
    .run(mindMapId, sessionId);
  return res.changes > 0;
}

export function resetAllSessionData(sessionId) {
  clearAllConversations(sessionId);
  db.prepare('DELETE FROM exam_attempts WHERE session_id = ?').run(sessionId);
  db.prepare('DELETE FROM mind_maps WHERE session_id = ?').run(sessionId);
  db.prepare('UPDATE quiz_progress SET total_correct = 0, total_answered = 0, course_mastery = ?, updated_at = ? WHERE session_id = ?').run(
    JSON.stringify({ 'MATH 240': 0, 'BIO 204': 0, 'CS 301': 0, 'CHEM 212': 0 }),
    nowIso(),
    sessionId
  );
}
