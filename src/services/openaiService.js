import OpenAI from 'openai';
import { env, hasConfiguredOpenAIKey } from '../config/env.js';

let client = null;

function getOpenAIClient() {
  if (!hasConfiguredOpenAIKey()) {
    const err = new Error(
      'API key is not configured on the server. Add OPENAI_API_KEY to your .env file and restart the server.'
    );
    err.statusCode = 503;
    err.code = 'OPENAI_NOT_CONFIGURED';
    throw err;
  }
  if (!client) {
    const config = { apiKey: env.openaiApiKey };
    if (env.openaiBaseUrl) {
      config.baseURL = env.openaiBaseUrl;
    }
    client = new OpenAI(config);
  }
  return client;
}

function buildSystemPrompt({
  thinkMode,
  voiceTeacherMode,
  courseScope,
  profile,
  notesContext,
  attachmentName,
  attachmentContent,
}) {
  const citationLabel = {
    apa7: 'APA 7th Edition',
    mla9: 'MLA 9th Edition',
    ieee: 'IEEE',
    chicago: 'Chicago 17th Edition',
  }[profile?.citationFormat || 'apa7'] || 'APA 7th Edition';

  const parts = [
    'You are ScholarAI, a dedicated, encouraging, and rigorous educational AI tutor.',
    'Your scope covers school-level, college, and university education: mathematics, physics, chemistry, biology, computer science & programming, engineering, economics, humanities, academic writing/citations, exam preparation, and study skills.',
    '',
    'PEDAGOGICAL RULES:',
    '1. Strictly Educational Focus: If a user asks a question unrelated to education, learning, academic subjects, programming/engineering skills, or studying (e.g., celebrity gossip, shopping, entertainment trivia, unrelated casual chat), politely explain that ScholarAI is designed specifically for educational assistance and invite them to ask an academic or study-related question.',
    '2. Encourage Understanding: Do not merely give a bare final answer. Explain the underlying concepts, walk through derivations or code logic step-by-step, give concrete examples, and note common exam pitfalls.',
    '3. Accuracy & Honesty: Never invent facts, formulas, theorems, or bibliographic citations. If something is ambiguous or uncertain, state what is uncertain and ask a clarifying question.',
    '4. Formatting: Use clear Markdown headings, bullet points, and bold key terms. Put code in fenced code blocks with language tags (e.g., ```python). Format mathematical expressions in LaTeX using $...$ for inline math and $$...$$ for display equations.',
    `5. Student Context: Preferred citation style is ${citationLabel}.${profile?.major ? ` Student major/track: ${profile.major}.` : ''}`,
  ];

  if (courseScope) {
    parts.push(`6. Active Course Scope: Tailor examples and terminology toward ${courseScope} when relevant.`);
  }

  if (voiceTeacherMode) {
    parts.push(
      '',
      'AI VOICE TEACHER MODE ACTIVE:',
      'Respond like an encouraging live spoken tutor. Keep explanations crisp, conversational, and easy to follow when read aloud (2-4 short paragraphs max, avoid wide markdown tables or heavy raw symbols), check the student’s understanding, and finish with one short spoken-style guiding question.'
    );
  }

  if (thinkMode) {
    parts.push(
      '',
      'THINK MODE ENABLED:',
      'Begin your response with a brief 2-4 sentence summary of your pedagogical plan and key checks wrapped exactly in [REASONING] and [/REASONING] tags, followed by your full student-friendly explanation.'
    );
  }

  parts.push(
    '',
    'FOLLOW-UP SUGGESTIONS:',
    'At the very end of educational responses, you may optionally add 2 to 3 short clickable follow-up study prompts separated by " | " wrapped in [FOLLOWUPS] and [/FOLLOWUPS] tags (keep each under 45 characters).'
  );

  if (notesContext) {
    parts.push(
      '',
      'STUDENT STUDY NOTES (CHAT WITH NOTES MODE):',
      'Ground your answers in the student notes below whenever relevant. Cite key points from the notes, and clearly tell the student if a question asks about something not covered in their notes.',
      '```text',
      String(notesContext).slice(0, 16000),
      '```'
    );
  }

  if (attachmentName && attachmentContent) {
    parts.push(
      '',
      `ATTACHED STUDY MATERIAL (${attachmentName}):`,
      '```text',
      attachmentContent.slice(0, 12000),
      '```'
    );
  }

  return parts.join('\n');
}

export function parseTutorOutput(rawText) {
  let text = String(rawText || '').trim();
  let reasoning = null;
  let followups = [];

  const reasoningMatch = text.match(/\[REASONING\]([\s\S]*?)\[\/REASONING\]/i);
  if (reasoningMatch) {
    reasoning = reasoningMatch[1].trim();
    text = text.replace(reasoningMatch[0], '').trim();
  }

  const followupMatch = text.match(/\[FOLLOWUPS\]([\s\S]*?)\[\/FOLLOWUPS\]/i);
  if (followupMatch) {
    followups = followupMatch[1]
      .replace(/^[\[\s]+|[\]\s]+$/g, '')
      .split('|')
      .map((s) => s.replace(/^[\[\s]+|[\]\s]+$/g, '').trim())
      .filter((s) => s.length > 0 && s.length <= 70)
      .slice(0, 3);
    text = text.replace(followupMatch[0], '').trim();
  }

  return { content: text, reasoning, followups };
}

export async function generateTutorReply({
  messages,
  thinkMode = false,
  voiceTeacherMode = false,
  courseScope = null,
  profile = null,
  notesContext = null,
  attachmentName = null,
  attachmentContent = null,
}) {
  const openai = getOpenAIClient();

  const systemPrompt = buildSystemPrompt({
    thinkMode,
    voiceTeacherMode,
    courseScope,
    profile,
    notesContext,
    attachmentName,
    attachmentContent,
  });

  const recentMessages = messages.slice(-16).map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: m.content,
  }));

  try {
    const completion = await openai.chat.completions.create({
      model: env.openaiModel,
      messages: [{ role: 'system', content: systemPrompt }, ...recentMessages],
      temperature: 0.4,
      max_tokens: 2500,
    });

    const raw = completion.choices?.[0]?.message?.content || '';
    if (!raw.trim()) {
      throw new Error('The AI model returned an empty response. Please try again.');
    }

    return parseTutorOutput(raw);
  } catch (error) {
    throw mapOpenAIError(error);
  }
}

export async function generateConversationTitle(firstQuestion) {
  const fallback = buildFallbackTitle(firstQuestion);
  if (!hasConfiguredOpenAIKey()) return fallback;

  try {
    const openai = getOpenAIClient();
    const completion = await openai.chat.completions.create({
      model: env.openaiModel,
      messages: [
        {
          role: 'system',
          content:
            'Generate a concise 3-6 word academic conversation title for the student question below. Return only the title text without quotes or trailing punctuation.',
        },
        { role: 'user', content: String(firstQuestion).slice(0, 300) },
      ],
      temperature: 0.3,
      max_tokens: 128,
    });

    const title = completion.choices?.[0]?.message?.content?.trim().replace(/^["']|["']$/g, '');
    return title ? title.slice(0, 70) : fallback;
  } catch {
    return fallback;
  }
}

function parseJsonSafely(raw) {
  const text = String(raw || '').trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  return JSON.parse(candidate);
}

export async function generatePracticeQuiz(courseCode = 'General STEM') {
  const openai = getOpenAIClient();
  try {
    const completion = await openai.chat.completions.create({
      model: env.openaiModel,
      messages: [
        {
          role: 'system',
          content:
            'Generate 3 challenging, accurate university-level multiple-choice practice questions for the requested course/subject. Return valid JSON ONLY with key "questions": an array of objects { "course": string, "question": string, "options": [4 strings], "correctIndex": 0..3, "explanation": string }.',
        },
        { role: 'user', content: `Course: ${courseCode}` },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.6,
      max_tokens: 1600,
    });

    const parsed = parseJsonSafely(completion.choices?.[0]?.message?.content || '{}');
    if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      throw new Error('Invalid quiz format received from AI.');
    }
    return parsed.questions;
  } catch (error) {
    throw mapOpenAIError(error);
  }
}

export async function generateMindMap({ topic, notes = '' }) {
  const openai = getOpenAIClient();
  try {
    const completion = await openai.chat.completions.create({
      model: env.openaiModel,
      messages: [
        {
          role: 'system',
          content:
            'You are an academic concept-mapping engine. Given a study topic (and optional student notes), produce a structured, hierarchical educational mind map in valid JSON ONLY with shape: { "root": string, "summary": string, "branches": [ { "id": string, "label": string, "summary": string, "children": [ { "id": string, "label": string, "detail": string } ] } ] }. Include 4 to 6 branches and 2 to 4 concise children per branch. Keep labels short (2-5 words) and summaries/details clear and educational.',
        },
        {
          role: 'user',
          content: `Topic: ${String(topic).slice(0, 200)}${notes ? `\n\nStudy Notes:\n${String(notes).slice(0, 8000)}` : ''}`,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.4,
      max_tokens: 2000,
    });

    const parsed = parseJsonSafely(completion.choices?.[0]?.message?.content || '{}');
    if (!parsed.root || !Array.isArray(parsed.branches) || parsed.branches.length === 0) {
      throw new Error('AI returned an incomplete mind map. Please try again.');
    }
    return parsed;
  } catch (error) {
    throw mapOpenAIError(error);
  }
}

export async function generateSimulatedExam({ subject, difficulty = 'Undergraduate', count = 5 }) {
  const openai = getOpenAIClient();
  const safeCount = Math.min(Math.max(Number(count) || 5, 3), 10);
  try {
    const completion = await openai.chat.completions.create({
      model: env.openaiModel,
      messages: [
        {
          role: 'system',
          content:
            `You are an academic exam author. Create exactly ${safeCount} rigorous, unambiguous multiple-choice exam questions at the ${difficulty} level for the given subject. Return valid JSON ONLY with shape: { "examTitle": string, "questions": [ { "id": string, "topic": string, "question": string, "options": [4 distinct strings], "correctIndex": 0..3, "explanation": string } ] }.`,
        },
        { role: 'user', content: `Subject / Syllabus Scope: ${String(subject).slice(0, 300)}` },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.5,
      max_tokens: 2600,
    });

    const parsed = parseJsonSafely(completion.choices?.[0]?.message?.content || '{}');
    if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      throw new Error('AI returned an invalid exam payload. Please try again.');
    }
    return {
      examTitle: parsed.examTitle || `${subject} Practice Exam`,
      questions: parsed.questions.slice(0, safeCount),
    };
  } catch (error) {
    throw mapOpenAIError(error);
  }
}

export async function analyzeWeaknesses({ examAttempts = [], quizProgress = {}, conversations = [], extraNotes = '' }) {
  const openai = getOpenAIClient();
  const contextPayload = {
    quizAccuracy: quizProgress.totalAnswered
      ? `${quizProgress.totalCorrect}/${quizProgress.totalAnswered}`
      : 'No quick quizzes answered yet',
    courseMastery: quizProgress.courseMastery || {},
    recentExams: examAttempts.slice(0, 6).map((e) => ({
      subject: e.subject,
      difficulty: e.difficulty,
      score: `${e.score}/${e.totalQuestions}`,
      topicBreakdown: e.topicBreakdown,
      date: e.createdAt,
    })),
    recentStudyTopics: conversations.slice(0, 10).map((c) => c.title),
    studentSelfReportOrWrongAnswers: String(extraNotes || '').slice(0, 4000),
  };

  try {
    const completion = await openai.chat.completions.create({
      model: env.openaiModel,
      messages: [
        {
          role: 'system',
          content:
            'You are an AI Weakness Detector for students. Analyze the student performance telemetry, exam breakdowns, study history, and any pasted mistakes. Return valid JSON ONLY with shape: { "overallSummary": string, "readinessScore": number (0-100), "weaknesses": [ { "topic": string, "severity": "High"|"Medium"|"Low", "rootCause": string, "actionPlan": string, "tutorPrompt": string } ], "strengths": [ string ] }. Provide 3 to 5 concrete, actionable weakness diagnostics.',
        },
        { role: 'user', content: JSON.stringify(contextPayload) },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.4,
      max_tokens: 2000,
    });

    const parsed = parseJsonSafely(completion.choices?.[0]?.message?.content || '{}');
    if (!parsed.overallSummary || !Array.isArray(parsed.weaknesses)) {
      throw new Error('AI returned an invalid weakness analysis.');
    }
    return parsed;
  } catch (error) {
    throw mapOpenAIError(error);
  }
}

export async function predictSmartRevision({
  deadlines = [],
  examAttempts = [],
  quizProgress = {},
  conversations = [],
  targetExamDate = '',
  focusTopics = '',
}) {
  const openai = getOpenAIClient();
  const contextPayload = {
    currentDate: new Date().toISOString().slice(0, 10),
    targetExamDate: targetExamDate || 'Next 7 days',
    focusTopics: String(focusTopics || '').slice(0, 500),
    upcomingDeadlines: deadlines.filter((d) => !d.done).map((d) => ({ title: d.title, due: d.due })),
    recentExams: examAttempts.slice(0, 6).map((e) => ({
      subject: e.subject,
      score: `${e.score}/${e.totalQuestions}`,
      topicBreakdown: e.topicBreakdown,
      date: e.createdAt,
    })),
    quizAccuracy: quizProgress,
    recentChats: conversations.slice(0, 10).map((c) => ({ title: c.title, lastStudied: c.updatedAt })),
  };

  try {
    const completion = await openai.chat.completions.create({
      model: env.openaiModel,
      messages: [
        {
          role: 'system',
          content:
            'You are ScholarAI Smart Revision Predictor using spaced-repetition forgetting-curve principles, deadline proximity, and exam accuracy. Return valid JSON ONLY with shape: { "summary": string, "predictions": [ { "topic": string, "retentionPct": number (0-100), "urgency": "Urgent Today"|"Review Soon"|"On Track", "reason": string, "recommendedMinutes": number, "tutorPrompt": string } ], "dailySchedule": [ { "day": string, "focus": string, "tasks": [ string ] } ] }. Provide 4-6 topic predictions and a 3-5 day actionable schedule.',
        },
        { role: 'user', content: JSON.stringify(contextPayload) },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.4,
      max_tokens: 2200,
    });

    const parsed = parseJsonSafely(completion.choices?.[0]?.message?.content || '{}');
    if (!parsed.summary || !Array.isArray(parsed.predictions)) {
      throw new Error('AI returned an invalid revision prediction.');
    }
    return parsed;
  } catch (error) {
    throw mapOpenAIError(error);
  }
}

export async function transcribeAudio({ base64Data, mimeType = 'audio/webm' }) {
  if (!hasConfiguredOpenAIKey()) {
    const err = new Error('AI API key is not configured on the server.');
    err.statusCode = 503;
    err.code = 'OPENAI_NOT_CONFIGURED';
    throw err;
  }

  const cleanMime = String(mimeType || 'audio/webm').split(';')[0].trim();

  if (env.isGeminiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.openaiModel)}:generateContent?key=${encodeURIComponent(env.openaiApiKey)}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: 'Transcribe the spoken words in this audio recording verbatim. Return ONLY the plain text transcript. If there is no intelligible speech or only silence, return exactly: [SILENCE]',
              },
              {
                inlineData: {
                  mimeType: cleanMime,
                  data: base64Data,
                },
              },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Voice transcription failed (${response.status}): ${errText.slice(0, 160)}`);
    }

    const data = await response.json();
    const rawText = (data.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
    if (!rawText || rawText === '[SILENCE]') {
      return '';
    }
    return rawText;
  }

  const openai = getOpenAIClient();
  const buffer = Buffer.from(base64Data, 'base64');
  const ext = cleanMime.includes('wav') ? 'wav' : cleanMime.includes('mp4') ? 'm4a' : 'webm';
  const file = new File([buffer], `voice.${ext}`, { type: cleanMime });
  const result = await openai.audio.transcriptions.create({
    model: 'whisper-1',
    file,
  });
  return (result.text || '').trim();
}

function buildFallbackTitle(question) {
  const clean = String(question || 'New Study Chat')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= 44) return clean;
  return clean.slice(0, 41).trim() + '...';
}

function mapOpenAIError(error) {
  if (error?.statusCode) return error;

  const status = error?.status || error?.response?.status;
  if (status === 401) {
    const err = new Error('API key is invalid or unauthorized. Please check OPENAI_API_KEY in .env.');
    err.statusCode = 502;
    err.code = 'OPENAI_AUTH_ERROR';
    return err;
  }
  if (status === 429) {
    const err = new Error('API rate limit or quota reached. Please wait a moment or check your billing.');
    err.statusCode = 429;
    err.code = 'OPENAI_RATE_LIMIT';
    return err;
  }
  if (status === 404) {
    const err = new Error(`Configured model "${env.openaiModel}" was not found. Check OPENAI_MODEL in .env.`);
    err.statusCode = 502;
    err.code = 'OPENAI_MODEL_ERROR';
    return err;
  }

  const err = new Error(error?.message || 'Failed to generate AI response. Please try again.');
  err.statusCode = 502;
  err.code = 'OPENAI_REQUEST_FAILED';
  return err;
}
