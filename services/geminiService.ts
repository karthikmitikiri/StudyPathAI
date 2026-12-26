import { GoogleGenAI, Type } from '@google/genai';
import {
  ChatMessage,
  ExamPrepData,
  GeneratedWeekPlan,
  Priority,
  Task,
  UserPreferences,
} from '../types';
import { enforcePlanConstraints, getMinutesByDate } from './planScheduler';

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const MAX_SYLLABUS_CHARS = 30000;

const getApiKey = (): string => {
  const apiKey =
    import.meta.env.VITE_GEMINI_API_KEY ||
    import.meta.env.VITE_API_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.API_KEY;
  if (!apiKey) {
    throw new Error(
      'Gemini API key not found. Add VITE_GEMINI_API_KEY to your .env file.'
    );
  }
  return apiKey;
};

const getModel = (): string => import.meta.env.VITE_GEMINI_MODEL || DEFAULT_MODEL;

const getClient = () => new GoogleGenAI({ apiKey: getApiKey() });

const truncate = (value: string, maxLength: number) =>
  value.length > maxLength ? `${value.slice(0, maxLength)}\n...[truncated]` : value;

/**
 * Parses model JSON output defensively, stripping markdown fences and extracting
 * the first valid JSON array/object if the model added commentary.
 */
export const parseJsonSafely = <T>(text: string | undefined | null, fallback: T): T => {
  if (!text) return fallback;
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // Try to extract the outermost JSON array/object from surrounding prose.
    const candidates = [cleaned.indexOf('['), cleaned.indexOf('{')].filter(i => i >= 0);
    for (const startIndex of candidates.sort((a, b) => a - b)) {
      const openChar = cleaned[startIndex];
      const closeChar = openChar === '[' ? ']' : '}';
      const endIndex = cleaned.lastIndexOf(closeChar);
      if (endIndex > startIndex) {
        try {
          return JSON.parse(cleaned.slice(startIndex, endIndex + 1)) as T;
        } catch {
          // continue to next candidate
        }
      }
    }
    return fallback;
  }
};

const PLAN_SCHEMA = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      weekNumber: { type: Type.INTEGER },
      theme: { type: Type.STRING },
      tasks: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            priority: {
              type: Type.STRING,
              enum: [Priority.HIGH, Priority.MEDIUM, Priority.LOW],
            },
            estimatedMinutes: { type: Type.INTEGER },
            assignedDate: { type: Type.STRING },
          },
          required: ['title', 'description', 'priority', 'estimatedMinutes', 'assignedDate'],
        },
      },
    },
    required: ['weekNumber', 'theme', 'tasks'],
  },
};

const EXAM_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    questions: { type: Type.ARRAY, items: { type: Type.STRING } },
    summaries: { type: Type.ARRAY, items: { type: Type.STRING } },
    flashcards: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          answer: { type: Type.STRING },
        },
        required: ['question', 'answer'],
      },
    },
  },
  required: ['questions', 'summaries', 'flashcards'],
};

const countGeneratedTasks = (value: unknown): number => {
  if (!Array.isArray(value)) {
    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      if (Array.isArray(record.weeks)) return countGeneratedTasks(record.weeks);
      if (Array.isArray(record.plan)) return countGeneratedTasks(record.plan);
      if (Array.isArray(record.tasks)) return record.tasks.length;
    }
    return 0;
  }
  return value.reduce<number>((total, week) => {
    if (week && typeof week === 'object') {
      const tasks = (week as Record<string, unknown>).tasks;
      if (Array.isArray(tasks)) return total + tasks.length;
    }
    return total;
  }, 0);
};

const buildPlanPrompt = (
  subjectName: string,
  syllabusText: string,
  preferences: UserPreferences,
  busySummary: string,
  reminder: string
): string => `
You are an expert academic study planner. Create a detailed, constraint-aware study plan.

Subject: ${subjectName}

Syllabus:
${truncate(syllabusText, MAX_SYLLABUS_CHARS)}

Study Preferences:
- Start date: ${preferences.startDate} (YYYY-MM-DD)
- Duration: ${preferences.durationWeeks} weeks
- Study days: ${preferences.studyDays.join(', ')}
- Available time: ${preferences.hoursPerDay} hours per day

Already scheduled time by date (subtract these from the daily capacity above):
${busySummary || 'None'}

Return a JSON array with exactly ${preferences.durationWeeks} week objects. Each week object must have:
- weekNumber (1 to ${preferences.durationWeeks})
- theme (short descriptive theme)
- tasks (array of 3-6 actionable study tasks)

Each task must have:
- title (concise and specific)
- description (what to study/practice)
- priority ("High", "Medium", or "Low")
- estimatedMinutes (20-120 minutes)
- assignedDate (YYYY-MM-DD)

Hard rules:
1. Every assignedDate must fall within the ${preferences.durationWeeks}-week range starting ${preferences.startDate}.
2. Every assignedDate must be one of the selected study days: ${preferences.studyDays.join(', ')}.
3. Total estimatedMinutes for any date (including already scheduled time above) must not exceed ${preferences.hoursPerDay * 60} minutes.
4. Cover the whole syllabus progressively, building from fundamentals to advanced topics and ending with review/exam practice.
5. Assign dates sequentially across weeks so week N tasks fall in the Nth week.
${reminder}
`;

export const generateStudyPlan = async (
  subjectName: string,
  syllabusText: string,
  preferences: UserPreferences,
  existingGlobalSchedule: Task[] = []
): Promise<GeneratedWeekPlan[]> => {
  const ai = getClient();
  const busyByDate = getMinutesByDate(existingGlobalSchedule);
  const busySummary = Object.entries(busyByDate)
    .map(([date, minutes]) => `${date}: ${minutes}m`)
    .join(', ')
    .slice(0, 2000);

  const requestPlan = async (reminder = '') => {
    const response = await ai.models.generateContent({
      model: getModel(),
      contents: buildPlanPrompt(subjectName, syllabusText, preferences, busySummary, reminder),
      config: {
        responseMimeType: 'application/json',
        responseSchema: PLAN_SCHEMA,
        temperature: 0.4,
      },
    });
    return parseJsonSafely<unknown>(response.text, null);
  };

  let parsed = await requestPlan();
  if (countGeneratedTasks(parsed) === 0) {
    parsed = await requestPlan(
      '\nIMPORTANT: The previous response was empty or unparseable. You MUST return a non-empty JSON array following the exact schema.'
    );
  }

  if (countGeneratedTasks(parsed) === 0) {
    throw new Error('The AI returned an empty study plan. Please try again.');
  }

  const { plan } = enforcePlanConstraints(parsed, preferences, existingGlobalSchedule);
  return plan;
};

const toStringArray = (value: unknown): string[] =>
  Array.isArray(value)
    ? value
        .map(item => (typeof item === 'string' ? item.trim() : ''))
        .filter(item => item.length > 0)
    : [];

export const generateExamPrep = async (
  subjectName: string,
  syllabus: string
): Promise<ExamPrepData> => {
  const ai = getClient();
  const prompt = `
Subject: ${subjectName}

Syllabus content:
${truncate(syllabus, MAX_SYLLABUS_CHARS)}

Create exam preparation material based strictly on the syllabus above:
1. 10 high-yield exam questions.
2. 5 concise core-concept summaries.
3. 8 interactive flashcards with a question and answer.

Return JSON only with the fields "questions", "summaries", and "flashcards".
`;

  const response = await ai.models.generateContent({
    model: getModel(),
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: EXAM_SCHEMA,
      temperature: 0.5,
    },
  });

  const parsed = parseJsonSafely<Record<string, unknown>>(response.text, {});
  const record = parsed && typeof parsed === 'object' ? parsed : {};
  const rawFlashcards = Array.isArray(record.flashcards) ? record.flashcards : [];
  const flashcards = rawFlashcards
    .map(card => {
      if (!card || typeof card !== 'object') return null;
      const { question, answer } = card as Record<string, unknown>;
      if (typeof question !== 'string' || typeof answer !== 'string') return null;
      if (!question.trim() || !answer.trim()) return null;
      return { question: question.trim(), answer: answer.trim() };
    })
    .filter((card): card is { question: string; answer: string } => card !== null);

  const data: ExamPrepData = {
    questions: toStringArray(record.questions),
    summaries: toStringArray(record.summaries),
    flashcards,
  };

  if (
    data.questions.length === 0 &&
    data.summaries.length === 0 &&
    data.flashcards.length === 0
  ) {
    throw new Error('The AI returned empty exam preparation material. Please try again.');
  }

  return data;
};

export const getAITutorResponse = async (
  subjectName: string,
  syllabus: string,
  chatHistory: ChatMessage[],
  userQuery: string,
  mode: 'rag' | 'general' = 'rag'
): Promise<string> => {
  const ai = getClient();
  const systemInstruction =
    mode === 'rag'
      ? `You are a specialist tutor for ${subjectName}. Answer strictly using the following syllabus when relevant, and say so if the answer is not covered by it. Be clear and concise.\n\nSyllabus:\n${truncate(syllabus, MAX_SYLLABUS_CHARS)}`
      : 'You are a helpful general academic assistant. Help the student with study techniques, explanations, and any academic question. Be clear and concise.';

  const history = (Array.isArray(chatHistory) ? chatHistory : [])
    .filter(message => message && typeof message.text === 'string' && message.text.trim())
    .slice(-20)
    .map(message => ({
      role: message.role === 'model' ? 'model' : 'user',
      parts: [{ text: message.text }],
    }));

  const result = await ai.models.generateContent({
    model: getModel(),
    contents: [...history, { role: 'user', parts: [{ text: userQuery }] }],
    config: {
      systemInstruction,
      temperature: 0.6,
      maxOutputTokens: 1024,
    },
  });

  const text = result.text?.trim();
  return text || "I'm sorry, I couldn't process that request.";
};
