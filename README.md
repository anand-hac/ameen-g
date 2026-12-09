# ScholarAI — Educational AI Chatbot Portal

ScholarAI is a full-stack, responsive educational AI tutor built on the Stitch UI design system.

## Features

- **Educational AI Tutor**: Covers school-level, college, and university subjects (STEM, programming, engineering, humanities, academic writing, and exam preparation) with step-by-step **Think Mode** reasoning and polite redirection for non-educational queries.
- **Rich Chat Interface**: `Enter` to send, `Shift + Enter` for new lines, Markdown + **KaTeX** math rendering, syntax-framed code blocks with Copy buttons, typing indicator, auto-scroll, error retry cards, **Copy**, **Listen / Stop** (TTS), **Regenerate**, **Export TXT**, **Clear chat**, and **Light/Dark** theme toggle.
- **Chat with Your Notes**: Upload or paste study notes per conversation; notes context persists in SQLite and grounds AI answers.
- **AI Voice Teacher**: Conversational voice tutoring with `SpeechRecognition` + automatic `MediaRecorder` server-side audio transcription fallback (`/api/voice/transcribe`) and Text-to-Speech replies.
- **AI Study Lab (`/study-lab.html`)**:
  - **AI Mind Map Generator**: Interactive clickable SVG concept maps with Concept Inspector & SVG export.
  - **AI Exam Simulator**: Timed mock exams with flagging, grading, AI explanations, and persisted attempt history.
  - **AI Weakness Detector**: Scans exam/quiz/chat history to diagnose weak concepts and provide remediation plans.
  - **Smart Revision Predictor**: Predicts retention risk from deadlines and performance and builds a multi-day revision schedule.
- **Study Hub & Quiz Tracker**: Active recall flashcards, Pomodoro focus timer, persisted deadlines (`/study-hub.html`), interactive quiz tracker (`/quiz-progress.html`), and student preferences (`/profile-settings.html`).

## Setup & Run

```bash
npm install
cp .env.example .env
# Set OPENAI_API_KEY in .env (supports OpenAI sk-... or Gemini AQ.../AIza...)
npm start
```

Open `http://localhost:3000` in your browser.
