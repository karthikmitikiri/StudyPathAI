import {
  GeneratedTask,
  GeneratedWeekPlan,
  Priority,
  SUPPORTED_DAYS,
  Task,
  UserPreferences,
} from '../types';
import {
  addDays,
  formatDateLocal,
  getWeekdayName,
  parseDateLocal,
} from '../utils/date';

const DEFAULT_DESCRIPTION = 'Review the core concepts and practice with targeted exercises.';
const MIN_TASK_MINUTES = 5;
const MAX_TASK_MINUTES = 240;
const MIN_FALLBACK_MINUTES = 1;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const normalizePriority = (value: unknown): Priority => {
  if (typeof value === 'string') {
    const lower = value.trim().toLowerCase();
    if (lower === Priority.HIGH.toLowerCase()) return Priority.HIGH;
    if (lower === Priority.LOW.toLowerCase()) return Priority.LOW;
  }
  return Priority.MEDIUM;
};

const normalizeStudyDays = (days: unknown): string[] => {
  if (!Array.isArray(days)) return [...SUPPORTED_DAYS];
  const normalized = days
    .filter((day): day is string => typeof day === 'string')
    .map(day => SUPPORTED_DAYS.find(d => d.toLowerCase() === day.trim().toLowerCase()))
    .filter((day): day is string => Boolean(day));
  const unique = Array.from(new Set(normalized));
  return unique.length > 0 ? unique : [...SUPPORTED_DAYS];
};

const extractRawWeeks = (raw: unknown): any[] => {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === 'object') {
    const record = raw as Record<string, unknown>;
    if (Array.isArray(record.weeks)) return record.weeks;
    if (Array.isArray(record.plan)) return record.plan;
    if ('weekNumber' in record && Array.isArray(record.tasks)) return [record];
  }
  return [];
};

const normalizeTask = (raw: unknown, fallbackIndex: number): GeneratedTask | null => {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const title =
    typeof record.title === 'string' && record.title.trim()
      ? record.title.trim()
      : `Study Session ${fallbackIndex + 1}`;
  const description =
    typeof record.description === 'string' && record.description.trim()
      ? record.description.trim()
      : DEFAULT_DESCRIPTION;
  const rawMinutes = Number(record.estimatedMinutes);
  const estimatedMinutes = Number.isFinite(rawMinutes)
    ? clamp(Math.round(rawMinutes), MIN_TASK_MINUTES, MAX_TASK_MINUTES)
    : 45;
  const assignedDate =
    typeof record.assignedDate === 'string' ? record.assignedDate.trim() : '';
  const assignedTime =
    typeof record.assignedTime === 'string' && /^\d{1,2}:\d{2}$/.test(record.assignedTime.trim())
      ? record.assignedTime.trim()
      : undefined;

  return {
    title,
    description,
    priority: normalizePriority(record.priority),
    estimatedMinutes,
    assignedDate,
    ...(assignedTime ? { assignedTime } : {}),
  };
};

export interface SchedulingResult {
  plan: GeneratedWeekPlan[];
  studyDates: string[];
}

/**
 * Deterministically enforces all user constraints on an AI-generated plan:
 * - exactly `durationWeeks` weeks
 * - tasks only on selected study days inside the plan range
 * - daily study time (including already scheduled tasks) never exceeds hoursPerDay
 * - existing busy slots are respected
 */
export const enforcePlanConstraints = (
  rawPlan: unknown,
  preferences: UserPreferences,
  existingGlobalSchedule: Task[] = []
): SchedulingResult => {
  const durationWeeks = clamp(Math.round(Number(preferences.durationWeeks) || 1), 1, 52);
  const hoursPerDay = clamp(Number(preferences.hoursPerDay) || 2, 0.5, 24);
  const dailyCapacity = Math.max(1, Math.floor(hoursPerDay * 60));
  const studyDays = normalizeStudyDays(preferences.studyDays);
  const studyDaySet = new Set(studyDays);

  const startDate =
    parseDateLocal(preferences.startDate) ??
    parseDateLocal(formatDateLocal(new Date())) ??
    new Date();

  // Determine the allowed study dates for each week.
  const weekDates: string[][] = [];
  const allDates: string[] = [];
  for (let week = 0; week < durationWeeks; week += 1) {
    const dates: string[] = [];
    for (let offset = 0; offset < 7; offset += 1) {
      const date = addDays(startDate, week * 7 + offset);
      if (studyDaySet.has(getWeekdayName(date))) {
        const dateStr = formatDateLocal(date);
        dates.push(dateStr);
        allDates.push(dateStr);
      }
    }
    weekDates.push(dates);
  }
  const allDateSet = new Set(allDates);
  const weekIndexByDate = new Map<string, number>();
  weekDates.forEach((dates, index) => dates.forEach(date => weekIndexByDate.set(date, index)));

  // Capacity per study date, reduced by tasks that already exist in other subjects.
  const busyMinutes = new Map<string, number>();
  existingGlobalSchedule.forEach(task => {
    if (!task?.assignedDate) return;
    const minutes = Number(task.estimatedMinutes);
    if (!Number.isFinite(minutes) || minutes <= 0) return;
    busyMinutes.set(task.assignedDate, (busyMinutes.get(task.assignedDate) || 0) + minutes);
  });

  const remainingCapacity = new Map<string, number>();
  allDates.forEach(date => {
    const busy = busyMinutes.get(date) || 0;
    remainingCapacity.set(date, Math.max(0, dailyCapacity - Math.floor(busy)));
  });

  // Normalize the AI weeks to the requested duration, preserving any extra tasks.
  const rawWeeks = extractRawWeeks(rawPlan);
  const weeks: GeneratedWeekPlan[] = [];
  for (let index = 0; index < durationWeeks; index += 1) {
    const raw = rawWeeks[index];
    const rawRecord = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
    const rawTheme = rawRecord && typeof rawRecord.theme === 'string' ? rawRecord.theme.trim() : '';
    const theme = rawTheme || `Week ${index + 1}: Review & Consolidation`;
    const rawTasks = rawRecord && Array.isArray(rawRecord.tasks) ? rawRecord.tasks : [];
    const tasks = rawTasks
      .map((task: unknown, taskIndex: number) => normalizeTask(task, taskIndex))
      .filter((task: GeneratedTask | null): task is GeneratedTask => task !== null);
    weeks.push({ weekNumber: index + 1, theme, tasks });
  }
  // Fold tasks from any extra AI weeks into the final week so nothing is lost.
  for (let index = durationWeeks; index < rawWeeks.length; index += 1) {
    const raw = rawWeeks[index];
    if (!raw || typeof raw !== 'object') continue;
    const rawTasks = (raw as Record<string, unknown>).tasks;
    if (!Array.isArray(rawTasks)) continue;
    rawTasks.forEach((task: unknown, taskIndex: number) => {
      const normalized = normalizeTask(task, taskIndex);
      if (normalized) weeks[durationWeeks - 1].tasks.push(normalized);
    });
  }

  // Guarantee each week has at least one actionable task.
  weeks.forEach(week => {
    if (week.tasks.length === 0) {
      week.tasks.push({
        title: `Review: ${week.theme}`,
        description:
          'Consolidate your notes, revisit weak areas, and complete practice problems for this week.',
        priority: Priority.MEDIUM,
        estimatedMinutes: Math.min(45, dailyCapacity),
        assignedDate: '',
      });
    }
  });

  const allTasks = weeks.flatMap(week => week.tasks);
  const totalRequestedMinutes = allTasks.reduce((sum, task) => sum + task.estimatedMinutes, 0);
  const totalAvailableMinutes = allDates.reduce(
    (sum, date) => sum + (remainingCapacity.get(date) || 0),
    0
  );

  if (totalRequestedMinutes > 0 && totalAvailableMinutes <= 0) {
    throw new Error(
      'No free study time is available for the selected days. Reduce existing tasks or adjust your schedule.'
    );
  }

  // If the plan asks for more time than exists, scale task durations proportionally.
  if (totalRequestedMinutes > totalAvailableMinutes) {
    const factor = totalAvailableMinutes / totalRequestedMinutes;
    allTasks.forEach(task => {
      task.estimatedMinutes = Math.max(
        MIN_FALLBACK_MINUTES,
        Math.floor(task.estimatedMinutes * factor)
      );
    });
    let sum = allTasks.reduce((total, task) => total + task.estimatedMinutes, 0);
    // Trim overflow from the longest tasks first.
    const sorted = [...allTasks].sort((a, b) => b.estimatedMinutes - a.estimatedMinutes);
    let cursor = 0;
    while (sum > totalAvailableMinutes && sorted.length > 0) {
      const task = sorted[cursor % sorted.length];
      if (task.estimatedMinutes > MIN_FALLBACK_MINUTES) {
        task.estimatedMinutes -= 1;
        sum -= 1;
      } else if (sorted.every(t => t.estimatedMinutes <= MIN_FALLBACK_MINUTES)) {
        // Pathological case: capacity is smaller than the task count. Merge minutes
        // by dropping tasks is not desirable, so keep 1 minute each and rely on
        // placement to respect per-day limits where possible.
        break;
      }
      cursor += 1;
    }
  }

  const pickDateForTask = (
    task: GeneratedTask,
    weekIndex: number
  ): string | null => {
    const preferred = task.assignedDate;
    if (
      preferred &&
      allDateSet.has(preferred) &&
      weekIndexByDate.get(preferred) === weekIndex &&
      (remainingCapacity.get(preferred) || 0) >= task.estimatedMinutes
    ) {
      return preferred;
    }

    const fits = (date: string) =>
      (remainingCapacity.get(date) || 0) >= task.estimatedMinutes;

    // Prefer a date in the task's week, closest to the AI's preferred date if valid.
    const sameWeek = weekDates[weekIndex].filter(date => (remainingCapacity.get(date) || 0) > 0);
    const fittingSameWeek = sameWeek.filter(fits);
    if (fittingSameWeek.length > 0) {
      if (preferred && allDateSet.has(preferred)) {
        const preferredTime = parseDateLocal(preferred)?.getTime() ?? 0;
        return fittingSameWeek.reduce((best, date) => {
          const bestDiff = Math.abs((parseDateLocal(best)?.getTime() ?? 0) - preferredTime);
          const dateDiff = Math.abs((parseDateLocal(date)?.getTime() ?? 0) - preferredTime);
          return dateDiff < bestDiff ? date : best;
        });
      }
      return fittingSameWeek[0];
    }

    // Then spill into later weeks, then earlier weeks.
    const laterWeeks = allDates.slice(
      weekDates.slice(0, weekIndex).reduce((sum, dates) => sum + dates.length, 0) +
        weekDates[weekIndex].length
    );
    const laterFit = laterWeeks.find(fits);
    if (laterFit) return laterFit;

    const earlierDates = allDates.slice(
      0,
      weekDates.slice(0, weekIndex).reduce((sum, dates) => sum + dates.length, 0)
    );
    const earlierFit = earlierDates.find(fits);
    if (earlierFit) return earlierFit;

    // No date can hold the full duration: place on the date with the most room and
    // shrink the task so the daily capacity is still never exceeded.
    const anyDate = allDates.filter(date => (remainingCapacity.get(date) || 0) > 0);
    if (anyDate.length === 0) return null;
    const best = anyDate.reduce((bestDate, date) =>
      (remainingCapacity.get(date) || 0) > (remainingCapacity.get(bestDate) || 0)
        ? date
        : bestDate
    );
    task.estimatedMinutes = Math.max(
      MIN_FALLBACK_MINUTES,
      Math.min(task.estimatedMinutes, remainingCapacity.get(best) || MIN_FALLBACK_MINUTES)
    );
    return best;
  };

  weeks.forEach((week, weekIndex) => {
    week.tasks.forEach(task => {
      const date = pickDateForTask(task, weekIndex);
      if (!date) {
        // Capacity is exhausted; keep the task on the last valid study date without
        // exceeding capacity by shrinking it to the remaining room (may be 0 in an
        // extreme edge case, so skip scheduling it rather than violating constraints).
        const candidates = allDates.filter(d => (remainingCapacity.get(d) || 0) > 0);
        if (candidates.length === 0) {
          // Remove tasks that cannot be scheduled to preserve the hard constraints.
          task.estimatedMinutes = 0;
          task.assignedDate = weekDates[weekIndex][0] || allDates[0] || '';
          return;
        }
        const fallback = candidates[0];
        task.estimatedMinutes = Math.min(task.estimatedMinutes, remainingCapacity.get(fallback) || 1);
        task.assignedDate = fallback;
        remainingCapacity.set(
          fallback,
          Math.max(0, (remainingCapacity.get(fallback) || 0) - task.estimatedMinutes)
        );
        return;
      }
      task.assignedDate = date;
      remainingCapacity.set(
        date,
        Math.max(0, (remainingCapacity.get(date) || 0) - task.estimatedMinutes)
      );
    });
    // Drop any zero-minute placeholders (should only happen in impossible edge cases).
    week.tasks = week.tasks.filter(task => task.estimatedMinutes > 0);
    // Sort tasks by scheduled date while preserving generation order for ties.
    week.tasks.sort((a, b) => a.assignedDate.localeCompare(b.assignedDate));
  });

  return { plan: weeks, studyDates: allDates };
};

/** Returns total scheduled minutes per date for a list of tasks. */
export const getMinutesByDate = (tasks: Task[]): Record<string, number> =>
  tasks.reduce<Record<string, number>>((acc, task) => {
    if (!task?.assignedDate) return acc;
    const minutes = Number(task.estimatedMinutes);
    if (!Number.isFinite(minutes) || minutes <= 0) return acc;
    acc[task.assignedDate] = (acc[task.assignedDate] || 0) + minutes;
    return acc;
  }, {});
