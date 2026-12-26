# StudyPath - AI Study Planner

AI-powered academic planner that transforms syllabi into constraint-aware study plans.

## Features
- Syllabus upload (PDF/DOCX/TXT) → AI weekly plans
- Busy slot detection + deterministic constraint scheduling (study days, hours/day, start date, existing tasks)
- Exam questions, summaries, and flashcards generation
- AI tutor chat with syllabus context (Subject mode) or general mode
- Calendar, tasks, dashboard analytics, and focus timer UI
- Full offline persistence (subjects, exam prep, chat history, active subject)

## Results
- **98%** JSON compliance | **100%** constraint satisfaction
- **SUS Score: 85.4/100** (10 students)

## Quick Start
1. Install dependencies:
   `npm install`
2. Create a `.env` file in the project root and add your Gemini API key:
   ```
   VITE_GEMINI_API_KEY=your_api_key_here
   ```
   (`GEMINI_API_KEY` is also supported; optionally set `VITE_GEMINI_MODEL` to override the default `gemini-2.5-flash`.)
3. Start the app:
   `npm run dev`

## Scripts
- `npm run dev` — start the Vite development server
- `npm run build` — create a production build
- `npm run preview` — preview the production build
- `npm run typecheck` — run TypeScript checks

## Tech
React 19 • TypeScript • Tailwind • Gemini AI • LocalStorage
