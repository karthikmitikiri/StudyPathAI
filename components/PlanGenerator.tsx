import React, { useState } from 'react';
import { UserPreferences, SUPPORTED_DAYS } from '../types';
import { ArrowRight, BookOpen, Calendar, Clock, AlertTriangle } from 'lucide-react';
import { formatDateLocal } from '../utils/date';

interface PlanGeneratorProps {
  onComplete: (prefs: UserPreferences) => void;
  isLoading: boolean;
  error?: string | null;
}

const PlanGenerator: React.FC<PlanGeneratorProps> = ({ onComplete, isLoading, error }) => {
  const [prefs, setPrefs] = useState<UserPreferences>({
    studyDays: ["Monday", "Wednesday", "Friday"],
    hoursPerDay: 2,
    durationWeeks: 4,
    startDate: formatDateLocal(new Date())
  });

  const todayStr = formatDateLocal(new Date());

  const toggleDay = (day: string) => {
    setPrefs(p => ({
      ...p,
      studyDays: p.studyDays.includes(day) ? p.studyDays.filter(d => d !== day) : [...p.studyDays, day]
    }));
  };

  const handleStartDateChange = (value: string) => {
    // Never allow a date before today (also enforced by the input's min attribute).
    const safeValue = value && value < todayStr ? todayStr : value;
    setPrefs(prev => ({ ...prev, startDate: safeValue }));
  };

  const updateNumber = (
    field: 'hoursPerDay' | 'durationWeeks',
    rawValue: string,
    min: number,
    max: number
  ) => {
    const parsed = parseInt(rawValue, 10);
    const value = Number.isNaN(parsed) ? min : Math.min(max, Math.max(min, parsed));
    setPrefs(prev => ({ ...prev, [field]: value }));
  };

  const canSubmit = !isLoading && prefs.studyDays.length > 0 && Boolean(prefs.startDate) && prefs.startDate >= todayStr;

  return (
    <div className="max-w-xl mx-auto space-y-8 animate-in fade-in duration-700">
      <div className="text-center">
        <h2 className="text-3xl font-extrabold text-slate-900">Customise your path</h2>
        <p className="text-slate-500 mt-2">How do you want to tackle this subject?</p>
      </div>

      <div className="bg-white p-8 rounded-3xl shadow-xl border border-slate-100 space-y-6">
        <div>
          <label className="text-sm font-bold text-slate-700 flex items-center gap-2 mb-4">
            <Calendar className="w-4 h-4 text-blue-600" /> Which days can you study?
          </label>
          <div className="flex flex-wrap gap-2">
            {SUPPORTED_DAYS.map(day => (
              <button
                key={day}
                onClick={() => toggleDay(day)}
                className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
                  prefs.studyDays.includes(day)
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-200'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {day.slice(0,3)}
              </button>
            ))}
          </div>
          {prefs.studyDays.length === 0 && (
            <p className="text-xs font-bold text-rose-500 mt-3">Select at least one study day.</p>
          )}
          {!prefs.startDate && (
            <p className="text-xs font-bold text-rose-500 mt-3">Choose a start date.</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="text-sm font-bold text-slate-700 block mb-3">Start Date</label>
            <input
              type="date"
              min={todayStr}
              value={prefs.startDate}
              onChange={e => handleStartDateChange(e.target.value)}
              className="w-full bg-slate-50 border-none rounded-xl p-3 text-sm font-semibold focus:ring-2 focus:ring-blue-500 outline-none"
            />
            <p className="text-[10px] font-bold text-slate-400 mt-2 uppercase tracking-wider">Today or later</p>
          </div>
          <div>
            <label className="text-sm font-bold text-slate-700 block mb-3">Intensity (h/day)</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="1"
                max="12"
                value={prefs.hoursPerDay}
                onChange={e => updateNumber('hoursPerDay', e.target.value, 1, 12)}
                className="w-full bg-slate-50 border-none rounded-xl p-3 focus:ring-2 focus:ring-blue-500 outline-none"
              />
              <Clock className="w-5 h-5 text-slate-400 shrink-0" />
            </div>
          </div>
          <div>
            <label className="text-sm font-bold text-slate-700 block mb-3">Duration (weeks)</label>
            <input
              type="number"
              min="1"
              max="52"
              value={prefs.durationWeeks}
              onChange={e => updateNumber('durationWeeks', e.target.value, 1, 52)}
              className="w-full bg-slate-50 border-none rounded-xl p-3 focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-3 bg-rose-50 border border-rose-100 text-rose-700 px-5 py-4 rounded-2xl text-sm font-bold">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <button
          onClick={() => onComplete(prefs)}
          disabled={!canSubmit}
          className="w-full py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-2xl font-bold text-lg shadow-xl hover:shadow-2xl hover:-translate-y-1 transition-all disabled:opacity-50 flex items-center justify-center gap-3"
        >
          {isLoading ? (
            <><div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Generating Plan...</>
          ) : (
            <><BookOpen className="w-6 h-6" /> Generate Study Plan <ArrowRight className="w-5 h-5" /></>
          )}
        </button>
      </div>
    </div>
  );
};

export default PlanGenerator;
