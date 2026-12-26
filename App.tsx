import React, { useState, useEffect, useCallback, useRef } from 'react';
import Layout from './components/Layout';
import SyllabusInput from './components/SyllabusInput';
import PlanGenerator from './components/PlanGenerator';
import Dashboard from './components/Dashboard';
import ChatBot from './components/ChatBot';
import { Subject, UserPreferences, SyllabusData, Task, Priority, SUBJECT_COLORS } from './types';
import { generateStudyPlan } from './services/geminiService';
import { diffInDays, formatDateLocal, parseDateLocal } from './utils/date';
import { BookOpen, Plus, Sparkles, Edit3, Trash2 } from 'lucide-react';

const SUBJECTS_STORAGE_KEY = 'studypath_v6_subjects';
const CURRENT_SUBJECT_STORAGE_KEY = 'studypath_v6_current_subject';

const App: React.FC = () => {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [currentSubjectId, setCurrentSubjectId] = useState<string | null>(null);
  const [view, setView] = useState<'selection' | 'upload' | 'setup' | 'dashboard'>('selection');
  const [activeTab, setActiveTab] = useState<'dashboard' | 'calendar' | 'tasks' | 'chat' | 'exam'>('dashboard');
  const [hydrated, setHydrated] = useState(false);

  const [tempSyllabus, setTempSyllabus] = useState<SyllabusData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SUBJECTS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSubjects(parsed);
          const savedId = localStorage.getItem(CURRENT_SUBJECT_STORAGE_KEY);
          const resolved = parsed.find((subject: Subject) => subject.id === savedId) || parsed[0];
          setCurrentSubjectId(resolved.id);
          setView('dashboard');
        }
      }
    } catch (e) {
      console.error('Failed to load saved subjects:', e);
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(SUBJECTS_STORAGE_KEY, JSON.stringify(subjects));
    } catch (e) {
      console.warn('Unable to persist subjects:', e);
    }
  }, [subjects, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      if (currentSubjectId) {
        localStorage.setItem(CURRENT_SUBJECT_STORAGE_KEY, currentSubjectId);
      } else {
        localStorage.removeItem(CURRENT_SUBJECT_STORAGE_KEY);
      }
    } catch (e) {
      console.warn('Unable to persist active subject:', e);
    }
  }, [currentSubjectId, hydrated]);

  // Reset scroll position when changing views or subjects.
  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
  }, [activeTab, currentSubjectId]);

  const handleSyllabusSubmit = (syllabus: SyllabusData) => {
    setTempSyllabus(syllabus);
    setPlanError(null);
    setView('setup');
  };

  const handlePreferencesComplete = async (prefs: UserPreferences) => {
    if (!tempSyllabus || isLoading) return;
    const today = formatDateLocal(new Date());
    if (!prefs.startDate || prefs.startDate < today) {
      setPlanError('Start date cannot be in the past. Please choose today or a later date.');
      return;
    }
    setIsLoading(true);
    setPlanError(null);
    try {
      const globalTasks = subjects.flatMap(s => s.plan.flatMap(w => w.tasks));
      const subjectName =
        tempSyllabus.subjectName?.trim() ||
        tempSyllabus.fileName.replace(/\.[^.]+$/, '') ||
        'New Subject';
      const aiPlan = await generateStudyPlan(subjectName, tempSyllabus.content, prefs, globalTasks);
      const color = SUBJECT_COLORS[subjects.length % SUBJECT_COLORS.length].bg;

      const newId = crypto.randomUUID();
      const processedPlan = aiPlan.map(week => ({
        weekNumber: week.weekNumber,
        theme: week.theme,
        tasks: week.tasks.map(t => ({
          ...t,
          id: crypto.randomUUID(),
          subjectId: newId,
          subjectName,
          color,
          isCompleted: false,
          weekNumber: week.weekNumber
        }))
      }));

      const newSubject: Subject = {
        id: newId,
        name: subjectName,
        color,
        syllabusContent: tempSyllabus.content,
        plan: processedPlan,
        preferences: prefs,
        createdAt: Date.now()
      };

      setSubjects(prev => [...prev, newSubject]);
      setCurrentSubjectId(newId);
      setTempSyllabus(null);
      setView('dashboard');
      setActiveTab('dashboard');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI Generation failed. Check API Key.';
      setPlanError(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTaskToggle = useCallback((taskId: string) => {
    setSubjects(prev => prev.map(s => ({
      ...s,
      plan: s.plan.map(w => ({
        ...w,
        tasks: w.tasks.map(t => t.id === taskId ? { ...t, isCompleted: !t.isCompleted } : t)
      }))
    })));
  }, []);

  const handleTaskMove = useCallback((taskId: string, newDate: string) => {
    setSubjects(prev => prev.map(s => {
      let sourceWeekIndex = -1;
      let movedTask: Task | null = null;
      s.plan.forEach((week, weekIndex) => {
        const task = week.tasks.find(t => t.id === taskId);
        if (task) {
          sourceWeekIndex = weekIndex;
          movedTask = { ...task, assignedDate: newDate };
        }
      });
      if (!movedTask || sourceWeekIndex < 0) return s;

      let targetWeekIndex = sourceWeekIndex;
      if (s.preferences?.startDate && parseDateLocal(s.preferences.startDate)) {
        const offset = diffInDays(s.preferences.startDate, newDate);
        targetWeekIndex = Math.min(s.plan.length - 1, Math.max(0, Math.floor(offset / 7)));
      }

      if (targetWeekIndex === sourceWeekIndex) {
        return {
          ...s,
          plan: s.plan.map((week, weekIndex) => weekIndex === sourceWeekIndex
            ? { ...week, tasks: week.tasks.map(t => t.id === taskId ? movedTask! : t) }
            : week)
        };
      }

      return {
        ...s,
        plan: s.plan.map((week, weekIndex) => {
          if (weekIndex === sourceWeekIndex) {
            return { ...week, tasks: week.tasks.filter(t => t.id !== taskId) };
          }
          if (weekIndex === targetWeekIndex) {
            return {
              ...week,
              tasks: [...week.tasks, { ...movedTask!, weekNumber: week.weekNumber }]
            };
          }
          return week;
        })
      };
    }));
  }, []);

  const handleAddTask = useCallback((subjectId: string, data: Partial<Task>) => {
    const targetId = subjectId || currentSubjectId;
    if (!targetId) return;
    setSubjects(prev => prev.map(s => {
      if (s.id !== targetId) return s;
      const newPlan = s.plan.map(week => ({ ...week, tasks: [...week.tasks] }));
      if (newPlan.length === 0) {
        newPlan.push({ weekNumber: 1, theme: "Self-Paced Learning", tasks: [] });
      }

      const today = formatDateLocal(new Date());
      const subjectStart =
        s.preferences?.startDate && parseDateLocal(s.preferences.startDate)
          ? s.preferences.startDate
          : today;
      const fallbackDate = today >= subjectStart ? today : subjectStart;
      const assignedDate = data.assignedDate || fallbackDate;
      let weekIndex = 0;
      if (s.preferences?.startDate && parseDateLocal(s.preferences.startDate)) {
        const offset = diffInDays(s.preferences.startDate, assignedDate);
        weekIndex = Math.min(newPlan.length - 1, Math.max(0, Math.floor(offset / 7)));
      }
      const targetWeek = newPlan[weekIndex];
      const weekNumber = targetWeek.weekNumber || weekIndex + 1;
      targetWeek.tasks.push({
        id: crypto.randomUUID(),
        subjectId: s.id,
        subjectName: s.name,
        color: s.color,
        title: data.title?.trim() || "Untitled Task",
        description: data.description || "Manually added task",
        priority: data.priority || Priority.MEDIUM,
        estimatedMinutes: data.estimatedMinutes && data.estimatedMinutes > 0 ? data.estimatedMinutes : 30,
        isCompleted: false,
        weekNumber,
        assignedDate,
        ...(data.assignedTime ? { assignedTime: data.assignedTime } : {})
      });
      return { ...s, plan: newPlan };
    }));
  }, [currentSubjectId]);

  const handleDeleteSubject = (id: string) => {
    if (confirm("Delete this subject? All progress will be cleared.")) {
      try {
        localStorage.removeItem(`studypath_exam_${id}`);
        localStorage.removeItem(`studypath_chat_${id}`);
      } catch (e) {
        console.warn('Unable to clear subject cache:', e);
      }
      setSubjects(prev => {
        const next = prev.filter(s => s.id !== id);
        if (currentSubjectId === id) {
          setCurrentSubjectId(next[0]?.id || null);
          setActiveTab('dashboard');
        }
        if (next.length === 0) setView('selection');
        return next;
      });
    }
  };

  const handleUpdateSubjectName = (id: string, newName: string) => {
    if (!newName.trim()) return;
    setSubjects(prev => prev.map(s => s.id === id ? { ...s, name: newName.trim() } : s));
  };

  const currentSubject = subjects.find(s => s.id === currentSubjectId);

  if (view === 'selection' || (view === 'dashboard' && subjects.length === 0)) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-12 overflow-hidden relative">
        <div className="absolute top-0 left-0 w-full h-1 bg-blue-600/10" />
        <div className="max-w-5xl w-full text-center space-y-16 animate-in zoom-in-95 duration-1000">
          <div className="space-y-6">
            <div className="bg-blue-600 text-white p-7 rounded-[2.5rem] shadow-2xl shadow-blue-200 inline-block mb-4 hover:rotate-12 transition-transform cursor-default">
               <Sparkles className="w-12 h-12" />
            </div>
            <h1 className="text-7xl font-black text-slate-900 tracking-tighter uppercase">StudyPath<span className="text-blue-600">AI</span></h1>
            <p className="text-xl text-slate-400 font-bold uppercase tracking-[0.3em] max-w-2xl mx-auto leading-relaxed">Intelligence-Driven Workspace</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 w-full max-w-4xl mx-auto">
             {subjects.map(s => (
               <div key={s.id} className="relative group">
                 <button onClick={() => { setCurrentSubjectId(s.id); setActiveTab('dashboard'); setView('dashboard'); }} className="w-full bg-white p-12 rounded-[3.5rem] shadow-xl border border-slate-100 text-left hover:shadow-2xl hover:-translate-y-2 transition-all duration-300">
                   <div className={`absolute top-0 left-0 w-2.5 h-full ${s.color} rounded-l-[3.5rem]`} />
                   <h3 className="font-black text-slate-900 text-xl mb-1 truncate pr-16">{s.name}</h3>
                   <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{s.plan.length} Weeks Active</p>
                 </button>
                 <button onClick={() => {
                   const next = prompt("Enter new subject name:", s.name);
                   if (next) handleUpdateSubjectName(s.id, next);
                 }} title="Rename subject" className="absolute top-8 right-8 p-3 text-slate-300 hover:text-blue-600 transition-colors opacity-0 group-hover:opacity-100">
                    <Edit3 className="w-4 h-4" />
                 </button>
                 <button onClick={() => handleDeleteSubject(s.id)} title="Delete subject" className="absolute top-8 right-20 p-3 text-slate-300 hover:text-rose-600 transition-colors opacity-0 group-hover:opacity-100">
                    <Trash2 className="w-4 h-4" />
                 </button>
               </div>
             ))}
             <button
              onClick={() => setView('upload')}
              className="bg-white p-12 rounded-[3.5rem] border-2 border-dashed border-slate-200 text-slate-300 hover:border-blue-400 hover:text-blue-600 transition-all flex flex-col items-center justify-center gap-4 group shadow-sm hover:shadow-xl"
             >
               <Plus className="w-10 h-10 group-hover:scale-110 transition-transform" />
               <span className="font-black uppercase tracking-widest text-[10px]">Add Subject</span>
             </button>
          </div>
        </div>
      </div>
    );
  }

  if (view === 'upload' || view === 'setup') {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-12">
        <div className="w-full max-w-4xl animate-in fade-in slide-in-from-bottom-4 duration-700">
          <button
            onClick={() => { setView('selection'); setPlanError(null); setTempSyllabus(null); }}
            className="mb-12 text-slate-400 hover:text-slate-900 font-black uppercase text-[10px] tracking-[0.3em] transition-colors"
          >
            ← Cancel Session
          </button>
          {view === 'upload' ? (
            <SyllabusInput onSubmit={handleSyllabusSubmit} isLoading={isLoading} />
          ) : (
            <PlanGenerator onComplete={handlePreferencesComplete} isLoading={isLoading} error={planError} />
          )}
        </div>
      </div>
    );
  }

  return (
    <Layout activeTab={activeTab} onTabChange={setActiveTab}>
      <div className="h-full flex flex-col overflow-hidden relative">
        <header className="px-12 py-8 bg-white/70 backdrop-blur-xl border-b border-slate-100 flex items-center justify-between shrink-0 sticky top-0 z-30">
          <div className="flex items-center gap-6">
             <div className={`${currentSubject?.color || 'bg-blue-600'} p-3.5 rounded-2xl shadow-xl shadow-slate-100`}>
               <BookOpen className="w-7 h-7 text-white" />
             </div>
             <div>
               <div className="flex items-center gap-1">
                 <h2 className="text-2xl font-black text-slate-900 tracking-tight uppercase truncate max-w-[300px]">{currentSubject?.name}</h2>
                 <button onClick={() => {
                   const next = prompt("Rename subject:", currentSubject?.name);
                   if (next && currentSubjectId) handleUpdateSubjectName(currentSubjectId, next);
                 }} title="Rename subject" className="p-2 text-slate-300 hover:text-blue-600 transition-colors">
                   <Edit3 className="w-3.5 h-3.5" />
                 </button>
                 <button
                   onClick={() => currentSubjectId && handleDeleteSubject(currentSubjectId)}
                   title="Delete subject"
                   className="p-2 text-slate-300 hover:text-rose-600 transition-colors"
                 >
                   <Trash2 className="w-3.5 h-3.5" />
                 </button>
               </div>
               <span className="text-[10px] font-black text-blue-600 uppercase tracking-widest">Active Workspace</span>
             </div>
          </div>
          <button onClick={() => setView('selection')} className="text-[10px] font-black text-slate-400 hover:text-slate-900 bg-slate-50 px-8 py-3.5 rounded-2xl transition-all uppercase tracking-widest border border-slate-100 shadow-sm">Workspace</button>
        </header>

        <div ref={contentRef} className="flex-1 overflow-auto">
          <div className={activeTab === 'chat' && currentSubject ? 'hidden' : ''}>
            <Dashboard
              subjects={subjects}
              currentSubjectId={currentSubjectId}
              onTaskToggle={handleTaskToggle}
              onTaskMove={handleTaskMove}
              onAddTask={handleAddTask}
              onDeleteSubject={handleDeleteSubject}
              onUpdateSubjectName={handleUpdateSubjectName}
              onNavigate={setActiveTab}
              activeView={activeTab === 'chat' ? 'dashboard' : activeTab}
            />
          </div>
          {activeTab === 'chat' && currentSubject && (
            <div className="p-12 max-w-6xl mx-auto h-full flex flex-col">
              <ChatBot subject={currentSubject} />
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default App;
