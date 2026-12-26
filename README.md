# StudyPath AI

Turn a syllabus into a constraint-aware weekly study plan. Gemini proposes the tasks, and a deterministic TypeScript scheduler decides the dates.

## Features

- **Syllabus input:** upload a PDF, DOCX, TXT or MD file, or paste the text.
- **Smart scheduling:** respects your study days, hours per day, duration and time already booked for other subjects.
- **Dashboard:** progress, weekly chart and focus timer.
- **Calendar:** drag and drop to reschedule tasks.
- **Tasks:** week-by-week list with priorities and estimated time.
- **Exam Prep:** questions, summaries and flashcards.
- **AI Tutor:** syllabus-based and general modes.
- **Saved progress:** data is stored in your browser with LocalStorage.

## Tech Stack

| Area | Technology |
|---|---|
| Frontend | React 19, TypeScript |
| Build tool | Vite 6 |
| Styling | Tailwind CSS |
| AI | Gemini 3.5 Flash Lite (`@google/genai`) |
| Documents | pdf.js, mammoth |
| Charts | Recharts |

## Getting Started

### Prerequisites

- Node.js 20 or later
- A Gemini API key from Google AI Studio

### Installation

```bash
git clone <your-repository-url>
cd StudyPath-AI
npm install
```

Create a `.env` file in the project root:

```env
GEMINI_API_KEY=your_api_key_here
```

Start the app:

```bash
npm run dev
```

Open http://localhost:3000.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm run typecheck` | Check TypeScript types |

## How It Works

1. Text is extracted from the syllabus in the browser.
2. Gemini returns a structured JSON study plan.
3. The response is parsed safely.
4. The scheduler reassigns dates and adjusts durations to fit your limits.
5. The plan is saved locally and shown across the app.

## Project Structure

```text
StudyPath-AI/
├── components/     # UI components
├── services/       # Gemini calls and scheduling
├── utils/          # Helper functions
├── App.tsx         # Main state and navigation
├── types.ts        # Shared types
└── vite.config.ts  # Vite configuration
```

## Limitations

- There is no backend, so the API key is included in the browser bundle. Do not deploy publicly with a private key.
- Data does not sync across devices.
- AI features need an internet connection.
- Scanned, image-only PDFs are not supported.

## Roadmap

- Server-side API proxy
- Accounts and cloud sync
- Calendar export
- Spaced repetition
- Unit and end-to-end tests
- Code splitting and streaming tutor replies

## Author

**Mitikiri Karthik**
[GitHub](https://github.com/karthikmitikiri) · [LinkedIn](https://www.linkedin.com/in/karthikmitikiri)
