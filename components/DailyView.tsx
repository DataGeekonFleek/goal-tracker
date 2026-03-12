'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, addDays, subDays } from 'date-fns';
import { useAppStore } from '@/lib/store';
import { getIdentities } from '@/lib/firestore/identities';
import { getHabits } from '@/lib/firestore/habits';
import { getHabitLogs, upsertHabitLog } from '@/lib/firestore/habitLogs';
import { getMilestones } from '@/lib/firestore/milestones';
import { getProjects } from '@/lib/firestore/projects';
import { getTasks, createTask, updateTask } from '@/lib/firestore/tasks';
import { getWeekStart } from '@/lib/utils';

interface Props {
  userId: string;
}

const DAY_NAMES = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_ABBR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// ── Pomodoro ─────────────────────────────────────────────────────────────────

const fmtTime = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

type PomoMode = 'work' | 'short' | 'long';
const POMO_BASE: Record<PomoMode, number> = { work: 25, short: 5, long: 15 };

function PomodoroCard() {
  const [mode, setMode] = useState<PomoMode>('work');
  const [workDur, setWorkDur] = useState(25);
  const [sec, setSec] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [session, setSession] = useState(0);
  const [btnLabel, setBtnLabel] = useState<string>('Start');
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTimer = useCallback(() => {
    if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
    setRunning(false);
  }, []);

  const switchMode = (m: PomoMode) => {
    stopTimer();
    setMode(m);
    setSec(m === 'work' ? workDur * 60 : POMO_BASE[m] * 60);
    setBtnLabel('Start');
  };

  const resetTimer = () => {
    stopTimer();
    setSec(mode === 'work' ? workDur * 60 : POMO_BASE[mode] * 60);
    setBtnLabel('Start');
  };

  const toggle = () => {
    if (running) {
      stopTimer();
      setBtnLabel('Resume');
    } else {
      setRunning(true);
      setBtnLabel('Pause');
      intervalRef.current = setInterval(() => {
        setSec((prev) => {
          if (prev <= 1) {
            stopTimer();
            if (mode === 'work') setSession((s) => Math.min(s + 1, 4));
            setBtnLabel('✓ Done!');
            setTimeout(() => setBtnLabel('Start'), 2000);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
  };

  const changeDur = (min: number) => {
    setWorkDur(min);
    if (mode === 'work') { stopTimer(); setSec(min * 60); setBtnLabel('Start'); }
  };

  useEffect(() => () => { if (intervalRef.current) clearInterval(intervalRef.current); }, []);

  const timeColor = running && mode === 'work' ? 'text-teal-600' : mode !== 'work' ? 'text-amber-600' : 'text-stone-900';

  return (
    <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-stone-100">
        <span className="text-sm">🍅</span>
        <span className="text-[10px] font-bold uppercase tracking-widest text-stone-500">Pomodoro</span>
      </div>
      <div className="p-4">
        <div className="flex gap-1 bg-stone-100 rounded-lg p-1 mb-4">
          {(['work', 'short', 'long'] as PomoMode[]).map((m) => (
            <button key={m} onClick={() => switchMode(m)}
              className={`flex-1 py-1 rounded-md text-[11px] font-medium transition-all ${
                mode === m ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-700'
              }`}>
              {m === 'work' ? 'Work' : m === 'short' ? 'Short Break' : 'Long Break'}
            </button>
          ))}
        </div>
        <div className="text-center mb-3">
          <div className={`text-5xl font-light tracking-tight tabular-nums leading-none mb-1 ${timeColor}`}>
            {fmtTime(sec)}
          </div>
          <div className="text-[11px] text-stone-400">Session {Math.min(session + 1, 4)} of 4</div>
        </div>
        <div className="flex justify-center gap-1.5 mb-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className={`w-1.5 h-1.5 rounded-full ${
              i < session ? 'bg-teal-500' : i === session ? 'bg-teal-400 opacity-50' : 'bg-stone-200'
            }`} />
          ))}
        </div>
        <div className="flex items-center justify-center gap-2 mb-3">
          <button onClick={resetTimer}
            className="w-9 h-9 rounded-lg bg-stone-100 text-stone-500 hover:bg-stone-200 transition-colors text-base"
            title="Reset">↺</button>
          <button onClick={toggle}
            className="px-6 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-sm font-semibold min-w-[88px] transition-colors">
            {btnLabel}
          </button>
        </div>
        <div className="flex items-center justify-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase text-stone-400 mr-1">Duration:</span>
          {[15, 25, 50].map((min) => (
            <button key={min} onClick={() => changeDur(min)}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
                workDur === min ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white border-stone-200 text-stone-500 hover:border-stone-400'
              }`}>
              {min} min
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Calendar placeholder ──────────────────────────────────────────────────────

function CalendarCard({ date }: { date: Date }) {
  return (
    <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-stone-100">
        <div className="flex items-center gap-2">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="4" width="18" height="18" rx="2" stroke="#4285f4" strokeWidth="2" fill="white"/>
            <path d="M16 2v4M8 2v4M3 10h18" stroke="#4285f4" strokeWidth="2"/>
            <rect x="8" y="14" width="3" height="3" fill="#ea4335"/>
          </svg>
          <span className="text-[10px] font-bold uppercase tracking-widest text-stone-500">Google Calendar</span>
        </div>
        <span className="text-[10px] text-stone-400">{format(date, 'EEE, MMM d')}</span>
      </div>
      <div className="py-1.5">
        {[
          { time: '9:00 AM', name: 'Team standup', dur: '30 min', color: '#3b82f6' },
          { time: '11:00 AM', name: 'Design review', dur: '1 hr', color: '#3b82f6' },
        ].map((ev) => (
          <div key={ev.time} className="flex items-start gap-2.5 px-4 py-1.5">
            <div className="w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0" style={{ background: ev.color }} />
            <span className="text-[11px] text-stone-400 w-12 flex-shrink-0">{ev.time}</span>
            <div><div className="text-xs text-stone-800">{ev.name}</div><div className="text-[10px] text-stone-400">{ev.dur}</div></div>
          </div>
        ))}
        <div className="flex items-center gap-1.5 px-4 py-1">
          <div className="w-1.5 h-1.5 rounded-full bg-red-400 flex-shrink-0" />
          <div className="flex-1 h-px bg-red-200" />
          <span className="text-[10px] text-red-400 font-semibold">Now</span>
        </div>
        {[
          { time: '2:00 PM', name: 'Deep work block', dur: '2 hrs', color: '#0d9488' },
          { time: '4:30 PM', name: '1:1 with manager', dur: '30 min', color: '#3b82f6' },
        ].map((ev) => (
          <div key={ev.time} className="flex items-start gap-2.5 px-4 py-1.5">
            <div className="w-1.5 h-1.5 rounded-full mt-1.5 flex-shrink-0" style={{ background: ev.color }} />
            <span className="text-[11px] text-stone-400 w-12 flex-shrink-0">{ev.time}</span>
            <div><div className="text-xs text-stone-800">{ev.name}</div><div className="text-[10px] text-stone-400">{ev.dur}</div></div>
          </div>
        ))}
      </div>
      <div className="px-4 py-2 border-t border-stone-100">
        <span className="text-[11px] text-stone-400">↗ Connect Google Calendar</span>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function DailyView({ userId }: Props) {
  const { selectedDate, setSelectedDate } = useAppStore();
  const queryClient = useQueryClient();

  const today = new Date(selectedDate);
  today.setHours(0, 0, 0, 0);
  const todayStr = today.toDateString();
  const dayName = DAY_NAMES[today.getDay()];
  const dayAbbr = DAY_ABBR[today.getDay()];
  const weekStart = getWeekStart(today);
  const yesterday = subDays(today, 1);
  const yesterdayStr = yesterday.toDateString();
  const isActualToday = today.toDateString() === new Date().toDateString();

  const [filterProject, setFilterProject] = useState<string>('all');
  const [filterMilestone, setFilterMilestone] = useState<string>('all');
  const [showHabits, setShowHabits] = useState(true);
  const [viewMode, setViewMode] = useState<'grouped' | 'custom'>('grouped');
  const [rolloverOpen, setRolloverOpen] = useState(true);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [addingFor, setAddingFor] = useState<string | null>(null);
  const [addDesc, setAddDesc] = useState('');
  const [addMilestoneId, setAddMilestoneId] = useState('');
  const [customOrder, setCustomOrder] = useState<string[]>([]);
  const dragSrcRef = useRef<string | null>(null);

  useEffect(() => {
    setFilterProject('all');
    setFilterMilestone('all');
    setRolloverOpen(true);
    setAddingFor(null);
    setRescheduleId(null);
  }, [todayStr]);

  // ── Queries ──
  const { data: identities = [] } = useQuery({ queryKey: ['identities', userId], queryFn: () => getIdentities(userId) });
  const { data: habits = [] } = useQuery({ queryKey: ['habits', userId], queryFn: () => getHabits(userId) });
  const { data: habitLogs = [] } = useQuery({ queryKey: ['habitLogs', userId], queryFn: () => getHabitLogs(userId) });
  const { data: milestones = [] } = useQuery({ queryKey: ['milestones', userId], queryFn: () => getMilestones(userId) });
  const { data: projects = [] } = useQuery({ queryKey: ['projects', userId], queryFn: () => getProjects(userId) });
  const { data: allTasks = [] } = useQuery({ queryKey: ['tasks', userId], queryFn: () => getTasks(userId) });

  const getLogForWeek = (habitId: string) =>
    habitLogs.find((l) => l.habitId === habitId && l.weekStartDate.getTime() === weekStart.getTime());

  const todaysHabits = habits.filter((h) => {
    if (h.isArchived) return false;
    const log = getLogForWeek(h.id);
    return log?.scheduledDays?.includes(dayName);
  });

  const todaysTasks = allTasks.filter((t) => t.status !== 'cancelled' && t.scheduledDate?.toDateString() === todayStr);
  const rolloverTasks = allTasks.filter((t) => t.status === 'pending' && t.scheduledDate?.toDateString() === yesterdayStr);
  const activeProjects = projects.filter((p) => p.status === 'active');

  interface ProjectGroup {
    id: string;
    name: string;
    color: string;
    identityName?: string;
    milestones: typeof milestones;
    tasks: typeof allTasks;
  }

  const projectGroups: ProjectGroup[] = activeProjects
    .map((proj) => {
      const identity = identities.find((i) => i.id === proj.identityId);
      const projMilestones = milestones.filter((m) => m.projectId === proj.id);
      const projTasks = todaysTasks.filter((t) => {
        const ms = milestones.find((m) => m.id === t.milestoneId);
        return ms?.projectId === proj.id;
      });
      return { id: proj.id, name: proj.name, color: identity?.color ?? '#a8a29e', identityName: identity?.name, milestones: projMilestones, tasks: projTasks };
    })
    .filter((g) => g.tasks.length > 0);

  const miscTasks = todaysTasks.filter((t) => !t.milestoneId);
  const miscGroup: ProjectGroup = { id: 'misc', name: 'Misc', color: '#a8a29e', identityName: 'Ad-hoc tasks', milestones: [], tasks: miscTasks };
  const allGroups: ProjectGroup[] = [...projectGroups, miscGroup];

  const milestoneOptions = filterProject === 'all'
    ? milestones.filter((m) => todaysTasks.some((t) => t.milestoneId === m.id))
    : milestones.filter((m) => activeProjects.find((p) => p.id === filterProject)?.id && m.projectId === filterProject);

  useEffect(() => {
    const ids = todaysTasks.map((t) => t.id);
    setCustomOrder((prev) => {
      const existing = prev.filter((id) => ids.includes(id));
      const newIds = ids.filter((id) => !prev.includes(id));
      return [...existing, ...newIds];
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [todaysTasks.length]);

  // ── Mutations ──
  const taskMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof updateTask>[1] }) => updateTask(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks', userId] }),
  });

  const createTaskMutation = useMutation({
    mutationFn: (data: Parameters<typeof createTask>[1]) => createTask(userId, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks', userId] }),
  });

  const occurrenceMutation = useMutation({
    mutationFn: ({ habitId, delta }: { habitId: string; delta: 1 | -1 }) => {
      const log = getLogForWeek(habitId);
      const freq = habits.find((h) => h.id === habitId)?.weeklyFrequency ?? 1;
      const next = Math.max(0, (log?.occurrences ?? 0) + delta);
      return upsertHabitLog(userId, habitId, weekStart, { occurrences: next, wasSuccessful: next >= freq });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['habitLogs', userId] }),
  });

  const openAddFor = (projectId: string, firstMilestoneId = '') => {
    setAddingFor(projectId); setAddDesc(''); setAddMilestoneId(firstMilestoneId);
  };

  const submitAdd = (forceProjectId?: string) => {
    const desc = addDesc.trim();
    if (!desc) return;
    const pid = forceProjectId ?? addingFor;
    if (pid === 'misc' || !pid) {
      createTaskMutation.mutate({ description: desc, scheduledDate: today, order: Date.now() });
    } else {
      const ms = milestones.find((m) => m.id === addMilestoneId);
      createTaskMutation.mutate({
        description: desc,
        milestoneId: addMilestoneId || undefined,
        identityId: ms?.identityId ?? projects.find((p) => p.id === pid)?.identityId ?? undefined,
        scheduledDate: today,
        order: Date.now(),
      });
    }
    setAddingFor(null); setAddDesc(''); setAddMilestoneId('');
  };

  const handleDragStart = (id: string) => { dragSrcRef.current = id; };
  const handleDrop = (targetId: string) => {
    const src = dragSrcRef.current;
    if (!src || src === targetId) return;
    setCustomOrder((prev) => {
      const arr = [...prev];
      const si = arr.indexOf(src); const di = arr.indexOf(targetId);
      arr.splice(si, 1); arr.splice(di, 0, src);
      return arr;
    });
    dragSrcRef.current = null;
  };

  const taskVisible = (task: typeof allTasks[0]) => {
    if (filterProject !== 'all') {
      if (filterProject === 'misc') { if (task.milestoneId) return false; }
      else { const ms = milestones.find((m) => m.id === task.milestoneId); if (ms?.projectId !== filterProject) return false; }
    }
    if (filterMilestone !== 'all' && task.milestoneId !== filterMilestone) return false;
    return true;
  };

  const renderTaskRow = (task: typeof allTasks[0], opts: { showDrag?: boolean; showProjectBadge?: boolean } = {}) => {
    const ms = milestones.find((m) => m.id === task.milestoneId);
    const isDone = task.status === 'completed';
    return (
      <div key={task.id}
        className="flex items-center gap-2 px-3 py-1.5 hover:bg-stone-50 transition-colors"
        draggable={opts.showDrag}
        onDragStart={opts.showDrag ? () => handleDragStart(task.id) : undefined}
        onDragOver={opts.showDrag ? (e) => e.preventDefault() : undefined}
        onDrop={opts.showDrag ? () => handleDrop(task.id) : undefined}
      >
        {opts.showDrag && <span className="text-xs text-stone-300 cursor-grab flex-shrink-0 select-none">⠿</span>}
        <button
          onClick={() => taskMutation.mutate({ id: task.id, data: isDone ? { status: 'pending' } : { status: 'completed', completedAt: new Date() } })}
          className={`w-3.5 h-3.5 rounded border-2 flex-shrink-0 flex items-center justify-center transition-colors ${
            isDone ? 'bg-stone-900 border-stone-900' : 'border-stone-300 hover:border-stone-600'
          }`}
        >
          {isDone && <span className="text-white" style={{ fontSize: 8 }}>✓</span>}
        </button>
        <span className={`text-sm flex-1 leading-snug ${isDone ? 'line-through text-stone-400' : 'text-stone-800'}`}>
          {task.description}
        </span>
        {opts.showProjectBadge && (() => {
          const projMs = milestones.find((m) => m.id === task.milestoneId);
          const proj = projects.find((p) => p.id === projMs?.projectId);
          const identity = identities.find((i) => i.id === proj?.identityId);
          const color = identity?.color ?? '#a8a29e';
          return proj ? (
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded flex-shrink-0 whitespace-nowrap"
              style={{ color, background: color + '20' }}>
              {proj.name}
            </span>
          ) : null;
        })()}
        {ms && (
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-violet-100 text-violet-700 flex-shrink-0 whitespace-nowrap">
            {ms.name}
          </span>
        )}
      </div>
    );
  };

  const orderedTasks = customOrder
    .map((id) => todaysTasks.find((t) => t.id === id))
    .filter((t): t is typeof allTasks[0] => !!t && taskVisible(t));

  const AddTaskRow = ({ groupId, groupMilestones }: { groupId: string; groupMilestones: typeof milestones }) => (
    <div className="flex items-center gap-2 px-3 py-2 border-t border-stone-100 bg-stone-50">
      <div className="w-3.5 h-3.5 border-2 border-stone-200 rounded flex-shrink-0 bg-white" />
      <input autoFocus value={addDesc} onChange={(e) => setAddDesc(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') submitAdd(groupId); if (e.key === 'Escape') setAddingFor(null); }}
        placeholder="New task…"
        className="flex-1 border-b border-stone-200 focus:border-teal-500 outline-none text-sm bg-transparent py-0.5 text-stone-900 placeholder-stone-300"
      />
      {groupId !== 'misc' && groupMilestones.length > 0 && (
        <select value={addMilestoneId} onChange={(e) => setAddMilestoneId(e.target.value)}
          className="border border-stone-200 rounded-md px-2 py-0.5 text-[11px] text-stone-500 bg-white outline-none"
          style={{ appearance: 'none' }}>
          <option value="">Milestone…</option>
          {groupMilestones.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      )}
      <button onClick={() => submitAdd(groupId)} className="px-2.5 py-0.5 bg-teal-600 hover:bg-teal-700 text-white rounded text-[11px] font-medium transition-colors">Add</button>
      <button onClick={() => setAddingFor(null)} className="text-stone-400 hover:text-stone-600 text-sm leading-none">×</button>
    </div>
  );

  return (
    <div className="flex gap-4 items-start">

      {/* ══ LEFT: Tasks panel ══ */}
      <div className="flex-[2] min-w-0">

        {/* Date nav */}
        <div className="flex items-center gap-3 mb-4">
          <button onClick={() => setSelectedDate(subDays(selectedDate, 1))}
            className="w-7 h-7 border border-stone-200 bg-white rounded-md flex items-center justify-center text-stone-500 hover:bg-stone-50 text-sm transition-colors">
            ‹
          </button>
          <span className="text-lg font-semibold text-stone-900">{format(today, 'EEEE, MMM d, yyyy')}</span>
          {isActualToday && (
            <span className="bg-teal-50 text-teal-700 border border-teal-200 rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
              Today
            </span>
          )}
          <button onClick={() => setSelectedDate(addDays(selectedDate, 1))}
            className="w-7 h-7 border border-stone-200 bg-white rounded-md flex items-center justify-center text-stone-500 hover:bg-stone-50 text-sm transition-colors">
            ›
          </button>
        </div>

        {/* Filter bar */}
        <div className="flex items-center gap-1.5 bg-white border border-stone-200 rounded-lg px-2.5 py-1.5 mb-3 overflow-x-auto flex-shrink-0">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 flex-shrink-0 mr-1">Filter:</span>

          <button onClick={() => { setFilterProject('all'); setFilterMilestone('all'); }}
            className={`flex-shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
              filterProject === 'all' ? 'bg-stone-900 border-stone-900 text-white' : 'bg-white border-stone-200 text-stone-500 hover:border-stone-400'
            }`}>All</button>

          {projectGroups.map((g) => (
            <button key={g.id} onClick={() => {
              if (filterProject === g.id) { setFilterProject('all'); setFilterMilestone('all'); }
              else { setFilterProject(g.id); setFilterMilestone('all'); }
            }} className={`flex-shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
              filterProject === g.id ? 'bg-stone-900 border-stone-900 text-white' : 'bg-white border-stone-200 text-stone-500 hover:border-stone-400'
            }`}>{g.name}</button>
          ))}

          {miscTasks.length > 0 && (
            <button onClick={() => { setFilterProject(filterProject === 'misc' ? 'all' : 'misc'); setFilterMilestone('all'); }}
              className={`flex-shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
                filterProject === 'misc' ? 'bg-stone-900 border-stone-900 text-white' : 'bg-white border-stone-200 text-stone-500 hover:border-stone-400'
              }`}>Misc</button>
          )}

          <div className="w-px h-3.5 bg-stone-200 flex-shrink-0 mx-1" />

          <select value={filterMilestone} onChange={(e) => setFilterMilestone(e.target.value)}
            className="flex-shrink-0 border border-stone-200 rounded-full px-2.5 py-0.5 text-[11px] text-stone-500 bg-white outline-none cursor-pointer"
            style={{ appearance: 'none', paddingRight: 20 }}>
            <option value="all">All Milestones</option>
            {milestoneOptions.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>

          <div className="w-px h-3.5 bg-stone-200 flex-shrink-0 mx-1" />

          <button onClick={() => setShowHabits((v) => !v)}
            className={`flex-shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
              showHabits ? 'bg-teal-600 border-teal-600 text-white' : 'bg-white border-stone-200 text-stone-500'
            }`}>
            {showHabits ? '☑' : '☐'} Habits
          </button>

          <button onClick={() => setViewMode((v) => (v === 'grouped' ? 'custom' : 'grouped'))}
            className="flex-shrink-0 ml-auto px-2.5 py-0.5 rounded-md text-[11px] font-medium border border-stone-200 bg-white text-stone-500 hover:bg-stone-50 transition-colors whitespace-nowrap">
            {viewMode === 'grouped' ? '☰ Custom Order' : '⊞ Group by Project'}
          </button>
        </div>

        {/* Rollover panel */}
        {rolloverTasks.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl mb-3 overflow-hidden">
            <button onClick={() => setRolloverOpen((v) => !v)}
              className="w-full flex items-center justify-between px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                  ⚑ Rollover from {DAY_ABBR[yesterday.getDay()]}
                </span>
                <span className="bg-amber-200 text-amber-900 rounded-full px-1.5 py-px text-[10px] font-bold">
                  {rolloverTasks.length}
                </span>
              </div>
              <span className="text-[10px] text-amber-700" style={{ transform: rolloverOpen ? '' : 'rotate(-90deg)', display: 'inline-block', transition: 'transform 0.2s' }}>▼</span>
            </button>

            {rolloverOpen && (
              <div className="border-t border-amber-200">
                {rolloverTasks.map((task) => {
                  const ms = milestones.find((m) => m.id === task.milestoneId);
                  const proj = projects.find((p) => p.id === ms?.projectId);
                  const isRS = rescheduleId === task.id;
                  return (
                    <div key={task.id} className="px-3 py-2 border-b border-amber-100 last:border-b-0">
                      <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                        <span className="text-sm text-amber-900 flex-1">{task.description}</span>
                        {proj && <span className="text-[10px] font-medium px-1.5 py-px rounded bg-stone-100 text-stone-500">{proj.name}</span>}
                        {ms && <span className="text-[10px] font-medium px-1.5 py-px rounded bg-violet-100 text-violet-700">{ms.name}</span>}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button onClick={() => taskMutation.mutate({ id: task.id, data: { status: 'completed', completedAt: new Date() } })}
                          className="text-[11px] font-medium px-2 py-0.5 rounded border bg-green-50 border-green-200 text-green-700 hover:bg-green-500 hover:text-white hover:border-green-500 transition-colors">
                          ✓ Done
                        </button>
                        <button onClick={() => taskMutation.mutate({ id: task.id, data: { status: 'cancelled' } })}
                          className="text-[11px] font-medium px-2 py-0.5 rounded border bg-white border-stone-200 text-stone-500 hover:bg-red-50 hover:border-red-200 hover:text-red-600 transition-colors">
                          × Cancel
                        </button>
                        <button onClick={() => taskMutation.mutate({ id: task.id, data: { scheduledDate: today } })}
                          className="text-[11px] font-medium px-2 py-0.5 rounded border bg-white border-amber-200 text-amber-700 hover:bg-amber-50 transition-colors">
                          → Keep today
                        </button>
                        <button onClick={() => { setRescheduleId(isRS ? null : task.id); setRescheduleDate(format(addDays(today, 1), 'yyyy-MM-dd')); }}
                          className="text-[11px] font-medium px-2 py-0.5 rounded border bg-white border-blue-200 text-blue-600 hover:bg-blue-50 transition-colors">
                          📅 Reschedule
                        </button>
                      </div>
                      {isRS && (
                        <div className="flex items-center gap-2 mt-2 flex-wrap">
                          <span className="text-[11px] text-stone-400">Move to:</span>
                          <input type="date" value={rescheduleDate} onChange={(e) => setRescheduleDate(e.target.value)}
                            className="text-[11px] border border-blue-200 rounded px-2 py-0.5 text-blue-700 bg-blue-50 outline-none" />
                          <button onClick={() => { if (rescheduleDate) { taskMutation.mutate({ id: task.id, data: { scheduledDate: new Date(rescheduleDate + 'T12:00:00') } }); setRescheduleId(null); } }}
                            className="text-[11px] font-medium px-2.5 py-0.5 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors">
                            Confirm
                          </button>
                          <button onClick={() => setRescheduleId(null)} className="text-[11px] text-stone-400 hover:text-stone-600">Cancel</button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Grouped view */}
        {viewMode === 'grouped' && (
          <div>
            {allGroups
              .filter((g) => filterProject === 'all' || filterProject === g.id)
              .map((group) => {
                const visibleTasks = group.tasks.filter(taskVisible);
                return (
                  <div key={group.id} className="bg-white border border-stone-200 rounded-xl mb-2.5 overflow-hidden">
                    <div className="flex items-center gap-2 px-3 py-2"
                      style={{ borderLeft: `3px solid ${group.color}`, background: group.color + '0d' }}>
                      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: group.color }} />
                      <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: group.color }}>{group.name}</span>
                      {group.identityName && <span className="text-[10px] text-stone-400">· {group.identityName}</span>}
                      <span className="text-[10px] text-stone-400">{visibleTasks.length} task{visibleTasks.length !== 1 ? 's' : ''}</span>
                      <button onClick={() => openAddFor(group.id, group.milestones[0]?.id ?? '')}
                        className="ml-auto text-[11px] font-medium text-teal-600 hover:underline">
                        + Add task
                      </button>
                    </div>
                    <div className="py-1">
                      {visibleTasks.map((task) => renderTaskRow(task))}
                      {visibleTasks.length === 0 && (
                        <p className="text-xs text-stone-400 px-3 py-2">No tasks match filter.</p>
                      )}
                    </div>
                    {addingFor === group.id && <AddTaskRow groupId={group.id} groupMilestones={group.milestones} />}
                  </div>
                );
              })}
          </div>
        )}

        {/* Custom order (flat) view */}
        {viewMode === 'custom' && (
          <div>
            <p className="text-[11px] text-stone-400 mb-2 px-0.5">Drag ⠿ to reorder · all projects combined</p>
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden mb-2.5">
              {orderedTasks.length === 0
                ? <p className="text-xs text-stone-400 px-3 py-3">No tasks match filter.</p>
                : orderedTasks.map((task) => renderTaskRow(task, { showDrag: true, showProjectBadge: true }))
              }
              <div className="flex items-center gap-2 px-3 py-2 border-t border-stone-100 bg-stone-50">
                {addingFor === 'misc-flat' ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-stone-200 rounded flex-shrink-0 bg-white" />
                    <input autoFocus value={addDesc} onChange={(e) => setAddDesc(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') submitAdd('misc'); if (e.key === 'Escape') setAddingFor(null); }}
                      placeholder="New task…"
                      className="flex-1 border-b border-stone-200 focus:border-teal-500 outline-none text-sm bg-transparent py-0.5 text-stone-900 placeholder-stone-300" />
                    <button onClick={() => submitAdd('misc')} className="px-2.5 py-0.5 bg-teal-600 text-white rounded text-[11px] font-medium">Add</button>
                    <button onClick={() => setAddingFor(null)} className="text-stone-400 text-sm">×</button>
                  </>
                ) : (
                  <button onClick={() => { setAddingFor('misc-flat'); setAddDesc(''); }}
                    className="text-xs font-medium text-teal-600 hover:underline">+ Add to Misc</button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Habits */}
        {showHabits && todaysHabits.length > 0 && (
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="flex items-center gap-2 px-3 py-2 border-b border-stone-100">
              <span className="text-[11px] font-bold uppercase tracking-wider text-stone-500">Habits Today</span>
              <span className="text-[10px] text-stone-400 ml-auto">scheduled for {dayAbbr}</span>
            </div>
            {todaysHabits.map((habit) => {
              const log = getLogForWeek(habit.id);
              const occurrences = log?.occurrences ?? 0;
              const identity = identities.find((i) => i.id === habit.identityId);
              // Slot i is "done" when i < occurrences (same sequential-fill model as WeeklyView)
              const slotIdx = (log?.scheduledDays ?? []).indexOf(dayName);
              const isSlotDone = slotIdx >= 0 && slotIdx < occurrences;
              return (
                <div key={habit.id} className="flex items-center gap-2.5 px-3 py-2 border-b border-stone-100 last:border-b-0 hover:bg-stone-50 transition-colors">
                  <div onClick={() => occurrenceMutation.mutate({ habitId: habit.id, delta: isSlotDone ? -1 : 1 })}
                    className={`border-2 rounded-full flex-shrink-0 flex items-center justify-center cursor-pointer transition-all ${
                      isSlotDone ? 'bg-teal-600 border-teal-600' : 'border-stone-300 hover:border-teal-500'
                    }`}
                    style={{ width: 18, height: 18 }}>
                    {isSlotDone && <span className="text-white" style={{ fontSize: 9 }}>✓</span>}
                  </div>
                  <span className="text-sm flex-1 text-stone-800">{habit.name}</span>
                  {identity && (
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded-full"
                      style={{ background: identity.color + '18', color: identity.color }}>
                      {identity.name}
                    </span>
                  )}
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button onClick={() => occurrenceMutation.mutate({ habitId: habit.id, delta: -1 })}
                      disabled={occurrences === 0}
                      className="w-6 h-6 rounded bg-stone-100 text-stone-500 text-xs hover:bg-stone-200 disabled:opacity-30 transition-colors">–</button>
                    <span className="text-[11px] text-stone-500 tabular-nums w-8 text-center">{occurrences}/{habit.weeklyFrequency}</span>
                    <button onClick={() => occurrenceMutation.mutate({ habitId: habit.id, delta: 1 })}
                      className="w-6 h-6 rounded bg-stone-100 text-stone-500 text-xs hover:bg-stone-200 transition-colors">+</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Empty state */}
        {todaysTasks.length === 0 && rolloverTasks.length === 0 && todaysHabits.length === 0 && (
          <div className="bg-white border border-stone-200 rounded-xl px-5 py-8 text-center">
            <p className="text-stone-500 text-sm mb-1">Nothing scheduled for this day.</p>
            <p className="text-xs text-stone-400">
              Schedule tasks and habits in the{' '}
              <button onClick={() => useAppStore.getState().setViewMode('weekly')}
                className="underline hover:text-stone-600 transition-colors">Weekly view</button>.
            </p>
          </div>
        )}

      </div>

      {/* ══ RIGHT: Pomodoro + Calendar ══ */}
      <div className="flex-[0.85] flex flex-col gap-3.5 sticky top-16 min-w-0">
        <CalendarCard date={today} />
        <PomodoroCard />
      </div>

    </div>
  );
}
