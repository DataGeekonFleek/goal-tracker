'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, addWeeks, addDays } from 'date-fns';
import { useAppStore } from '@/lib/store';
import { getIdentities } from '@/lib/firestore/identities';
import { getHabits } from '@/lib/firestore/habits';
import { getHabitLogs, upsertHabitLog } from '@/lib/firestore/habitLogs';
import { getProjects } from '@/lib/firestore/projects';
import { getMilestones, updateMilestone, rolloverMilestone } from '@/lib/firestore/milestones';
import { getTasks, createTask, updateTask } from '@/lib/firestore/tasks';
import { getWeekStart, getWeekEnd } from '@/lib/utils';
import type { Habit, HabitLog, Milestone, Identity } from '@/types';

const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
type DayKey = (typeof DAY_KEYS)[number];

const DAY_LABELS: Record<DayKey, string> = {
  mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun',
};

function toDayKey(date: Date): DayKey {
  // getDay() returns 0=Sun, 1=Mon, …, 6=Sat
  return (['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const)[date.getDay()];
}

interface Props { userId: string; }

export default function WeeklyView({ userId }: Props) {
  const { selectedDate, setSelectedDate } = useAppStore();
  const weekStart = getWeekStart(selectedDate);
  const weekEnd = getWeekEnd(selectedDate);
  const queryClient = useQueryClient();
  const today = new Date();

  // ── Planning checklist (localStorage) ──
  const checklistKey = `lc-checklist-${userId}-${format(weekStart, 'yyyy-MM-dd')}`;
  const loadChecklist = (key: string): Record<string, boolean> => {
    try {
      const s = localStorage.getItem(key);
      return s ? JSON.parse(s) : { rollovers: false, habits: false, milestones: false };
    } catch {
      return { rollovers: false, habits: false, milestones: false };
    }
  };
  const [checked, setChecked] = useState<Record<string, boolean>>(() => loadChecklist(checklistKey));
  useEffect(() => { setChecked(loadChecklist(checklistKey)); }, [checklistKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleCheck = (key: string) => {
    setChecked(prev => {
      const next = { ...prev, [key]: !prev[key] };
      localStorage.setItem(checklistKey, JSON.stringify(next));
      return next;
    });
  };
  const checkedCount = Object.values(checked).filter(Boolean).length;

  // ── Local UI state ──
  // loggedSlots[habitId][slotIdx] = true if that occurrence is logged this week
  const [loggedSlots, setLoggedSlots] = useState<Record<string, boolean[]>>({});
  const [expandedMilestones, setExpandedMilestones] = useState<Set<string>>(new Set());
  const [newTaskInputs, setNewTaskInputs] = useState<Record<string, string>>({});

  // ── Queries ──
  const { data: identities = [] } = useQuery({
    queryKey: ['identities', userId],
    queryFn: () => getIdentities(userId),
  });
  const { data: habits = [] } = useQuery({
    queryKey: ['habits', userId],
    queryFn: () => getHabits(userId),
  });
  const { data: habitLogs = [] } = useQuery({
    queryKey: ['habitLogs', userId],
    queryFn: () => getHabitLogs(userId),
  });
  const { data: projects = [] } = useQuery({
    queryKey: ['projects', userId],
    queryFn: () => getProjects(userId),
  });
  const { data: milestones = [] } = useQuery({
    queryKey: ['milestones', userId],
    queryFn: () => getMilestones(userId),
  });
  const { data: tasks = [] } = useQuery({
    queryKey: ['tasks', userId],
    queryFn: () => getTasks(userId),
  });

  // ── Derived data ──
  const weekStartMs = weekStart.getTime();
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const nextWeekStart = addWeeks(weekStart, 1);
  const nextWeekEnd = getWeekEnd(nextWeekStart);

  const getLog = (habitId: string): HabitLog | undefined =>
    habitLogs.find(l => l.habitId === habitId && l.weekStartDate.getTime() === weekStartMs);

  // Returns an array of length habit.weeklyFrequency — each slot's assigned day (or '')
  const getScheduledDays = (habit: Habit): string[] => {
    const log = getLog(habit.id);
    const days = log?.scheduledDays ?? [];
    return Array.from({ length: habit.weeklyFrequency }, (_, i) => days[i] ?? '');
  };

  // Sync loggedSlots from server when habitLogs data changes
  const habitLogSig = habitLogs
    .filter(l => l.weekStartDate.getTime() === weekStartMs)
    .map(l => `${l.habitId}:${l.occurrences}`)
    .sort()
    .join(',');
  const habitIdSig = habits.map(h => h.id).sort().join(',');

  useEffect(() => {
    if (habits.length === 0) return;
    const slots: Record<string, boolean[]> = {};
    habits.forEach(habit => {
      const log = habitLogs.find(l => l.habitId === habit.id && l.weekStartDate.getTime() === weekStartMs);
      const occurrences = log?.occurrences ?? 0;
      slots[habit.id] = Array.from({ length: habit.weeklyFrequency }, (_, i) => i < occurrences);
    });
    setLoggedSlots(slots);
  }, [habitIdSig, habitLogSig, weekStartMs]); // eslint-disable-line react-hooks/exhaustive-deps

  const weekEndMs = weekEnd.getTime();
  const hasTasksThisWeek = (milestoneId: string) =>
    tasks.some(
      t =>
        t.milestoneId === milestoneId &&
        t.scheduledDate != null &&
        t.scheduledDate.getTime() >= weekStartMs &&
        t.scheduledDate.getTime() <= weekEndMs
    );

  const overdueMilestones = milestones.filter(
    m =>
      m.targetWeekDate.getTime() < weekStartMs &&
      m.status !== 'completed' &&
      !hasTasksThisWeek(m.id)
  );
  const thisWeekMilestones = milestones.filter(m => m.targetWeekDate.getTime() === weekStartMs);
  const activeMilestones = thisWeekMilestones.filter(m => m.status !== 'completed');
  const completedThisWeek = thisWeekMilestones.filter(m => m.status === 'completed');
  const scheduledMilestones = activeMilestones.filter(m => m.scheduledDate != null);
  const unscheduledMilestones = activeMilestones.filter(m => m.scheduledDate == null);
  const spilloverMilestones = milestones.filter(
    m =>
      m.targetWeekDate.getTime() !== weekStartMs &&
      m.status !== 'completed' &&
      hasTasksThisWeek(m.id)
  );

  // ── Mutations ──
  const daysMutation = useMutation({
    mutationFn: ({ habitId, scheduledDays }: { habitId: string; scheduledDays: string[] }) =>
      upsertHabitLog(userId, habitId, weekStart, { scheduledDays }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['habitLogs', userId] }),
  });

  const occurrenceMutation = useMutation({
    mutationFn: ({ habitId, count }: { habitId: string; count: number }) => {
      const freq = habits.find(h => h.id === habitId)?.weeklyFrequency ?? 1;
      return upsertHabitLog(userId, habitId, weekStart, {
        occurrences: count,
        wasSuccessful: count >= freq,
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['habitLogs', userId] }),
  });

  const milestoneMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof updateMilestone>[1] }) =>
      updateMilestone(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['milestones', userId] }),
  });

  const rolloverMutation = useMutation({
    mutationFn: (id: string) => rolloverMilestone(id, weekStart),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['milestones', userId] }),
  });

  const taskToggleMutation = useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      updateTask(id, completed ? { status: 'completed', completedAt: new Date() } : { status: 'pending' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks', userId] }),
  });

  const taskAddMutation = useMutation({
    mutationFn: ({
      milestoneId,
      identityId,
      description,
      order,
    }: {
      milestoneId: string;
      identityId: string;
      description: string;
      order: number;
    }) => createTask(userId, { milestoneId, identityId, description, order }),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['tasks', userId] });
      setNewTaskInputs(prev => ({ ...prev, [vars.milestoneId]: '' }));
    },
  });

  const taskScheduleMutation = useMutation({
    mutationFn: ({ id, scheduledDate }: { id: string; scheduledDate: Date | undefined }) =>
      updateTask(id, { scheduledDate }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks', userId] }),
  });

  // ── Actions ──
  const toggleCircle = (habitId: string, slotIdx: number) => {
    const habit = habits.find(h => h.id === habitId);
    if (!habit) return;
    setLoggedSlots(prev => {
      const current = prev[habitId] ?? Array(habit.weeklyFrequency).fill(false);
      const next = [...current];
      next[slotIdx] = !next[slotIdx];
      occurrenceMutation.mutate({ habitId, count: next.filter(Boolean).length });
      return { ...prev, [habitId]: next };
    });
  };

  const changeHabitDay = (habitId: string, slotIdx: number, dayKey: string) => {
    const habit = habits.find(h => h.id === habitId);
    if (!habit) return;
    const days = getScheduledDays(habit);
    const next = [...days];
    next[slotIdx] = dayKey;
    daysMutation.mutate({ habitId, scheduledDays: next });
  };

  const changeTaskDay = (taskId: string, dayKey: string) => {
    if (!dayKey) {
      taskScheduleMutation.mutate({ id: taskId, scheduledDate: undefined });
      return;
    }
    if (dayKey === 'next') {
      taskScheduleMutation.mutate({
        id: taskId,
        scheduledDate: new Date(format(nextWeekStart, 'yyyy-MM-dd') + 'T12:00:00'),
      });
      return;
    }
    const dayIdx = DAY_KEYS.indexOf(dayKey as DayKey);
    const dayDate = addDays(weekStart, dayIdx);
    taskScheduleMutation.mutate({
      id: taskId,
      scheduledDate: new Date(format(dayDate, 'yyyy-MM-dd') + 'T12:00:00'),
    });
  };

  // ── Per-day data ──
  const getMilestonesForDay = (dayDate: Date): Milestone[] => {
    const dayStr = format(dayDate, 'yyyy-MM-dd');
    return scheduledMilestones.filter(
      m => m.scheduledDate && format(m.scheduledDate, 'yyyy-MM-dd') === dayStr
    );
  };

  const getHabitsForDay = (
    dayKey: DayKey
  ): { habit: Habit; slotIdx: number; isLogged: boolean; identity: Identity | undefined }[] => {
    const result: { habit: Habit; slotIdx: number; isLogged: boolean; identity: Identity | undefined }[] = [];
    habits.forEach(habit => {
      getScheduledDays(habit).forEach((day, idx) => {
        if (day === dayKey) {
          result.push({
            habit,
            slotIdx: idx,
            isLogged: loggedSlots[habit.id]?.[idx] ?? false,
            identity: identities.find(id => id.id === habit.identityId),
          });
        }
      });
    });
    return result;
  };

  // ── Milestone card (shared across day columns and unscheduled section) ──
  const renderMilestoneCard = (milestone: Milestone) => {
    const project = projects.find(p => p.id === milestone.projectId);
    const identity = identities.find(id => id.id === milestone.identityId);
    const isPrimaryWeek = milestone.targetWeekDate.getTime() === weekStartMs;
    const milestoneTasks = tasks.filter(t => {
      if (t.milestoneId !== milestone.id) return false;
      if (!t.scheduledDate) return isPrimaryWeek;
      const d = t.scheduledDate.getTime();
      return d >= weekStartMs && d <= weekEndMs;
    });
    const isExpanded = expandedMilestones.has(milestone.id);
    const isDone = milestone.status === 'completed';

    return (
      <div key={milestone.id} className="border border-stone-200 rounded-lg overflow-hidden bg-white">
        {/* Header row */}
        <div
          className="flex items-center gap-1.5 px-2 py-1.5 cursor-pointer hover:bg-stone-50 transition-colors"
          onClick={() =>
            setExpandedMilestones(prev => {
              const next = new Set(prev);
              next.has(milestone.id) ? next.delete(milestone.id) : next.add(milestone.id);
              return next;
            })
          }
        >
          <button
            className={`w-[15px] h-[15px] rounded border-[1.5px] flex-shrink-0 flex items-center justify-center transition-colors ${
              isDone ? 'bg-stone-900 border-stone-900' : 'border-stone-300 hover:border-stone-500'
            }`}
            onClick={e => {
              e.stopPropagation();
              milestoneMutation.mutate({
                id: milestone.id,
                data: { status: isDone ? 'pending' : 'completed' },
              });
            }}
          >
            {isDone && <span className="text-white font-bold" style={{ fontSize: 9 }}>✓</span>}
          </button>
          {identity && (
            <div
              className="w-[7px] h-[7px] rounded-full flex-shrink-0"
              style={{ backgroundColor: identity.color }}
            />
          )}
          <span className={`flex-1 text-xs font-medium ${isDone ? 'line-through text-stone-400' : 'text-stone-700'}`}>
            {milestone.name}
          </span>
          {project && (
            <span className="text-[10px] text-stone-400 flex-shrink-0 hidden sm:inline">{project.name}</span>
          )}
          <span className="text-[9px] font-semibold uppercase tracking-wider px-1 py-0.5 rounded bg-violet-100 text-violet-700 flex-shrink-0">
            milestone
          </span>
          <span
            className="text-[9px] text-stone-300 flex-shrink-0 inline-block transition-transform"
            style={{ transform: isExpanded ? 'rotate(180deg)' : 'none' }}
          >
            ▼
          </span>
        </div>

        {/* Tasks panel */}
        {isExpanded && (
          <div className="border-t border-stone-100 px-2.5 py-2 bg-stone-50">
            {milestoneTasks.map(task => {
              const taskDayValue = task.scheduledDate
                ? task.scheduledDate >= weekStart && task.scheduledDate <= weekEnd
                  ? toDayKey(task.scheduledDate)
                  : task.scheduledDate >= nextWeekStart && task.scheduledDate <= nextWeekEnd
                  ? 'next'
                  : ''
                : '';
              return (
                <div key={task.id} className="flex items-center gap-1.5 py-0.5">
                  <button
                    className={`w-[13px] h-[13px] rounded border-[1.5px] flex-shrink-0 flex items-center justify-center transition-colors ${
                      task.status === 'completed'
                        ? 'bg-green-500 border-green-500'
                        : 'border-stone-300 hover:border-stone-500'
                    }`}
                    onClick={e => {
                      e.stopPropagation();
                      taskToggleMutation.mutate({ id: task.id, completed: task.status !== 'completed' });
                    }}
                  >
                    {task.status === 'completed' && (
                      <span className="text-white font-bold" style={{ fontSize: 8 }}>✓</span>
                    )}
                  </button>
                  <span
                    className={`flex-1 text-[11px] ${
                      task.status === 'completed' ? 'line-through text-stone-400' : 'text-stone-600'
                    }`}
                  >
                    {task.description}
                  </span>
                  <select
                    className={`text-[10px] border border-stone-200 rounded px-1 py-0.5 text-stone-500 bg-white flex-shrink-0 focus:outline-none ${
                      taskDayValue === 'next' ? 'w-14' : 'w-9'
                    }`}
                    value={taskDayValue}
                    onChange={e => changeTaskDay(task.id, e.target.value)}
                    onClick={e => e.stopPropagation()}
                  >
                    <option value="">—</option>
                    {DAY_KEYS.map(dk => (
                      <option key={dk} value={dk}>{DAY_LABELS[dk]}</option>
                    ))}
                    <option value="next">Next wk</option>
                  </select>
                </div>
              );
            })}
            {/* Add task input */}
            <div className="flex items-center gap-1.5 pt-1.5 mt-1 border-t border-dashed border-stone-200">
              <div className="w-[13px] h-[13px] rounded border-[1.5px] border-dashed border-stone-300 flex-shrink-0" />
              <input
                type="text"
                value={newTaskInputs[milestone.id] ?? ''}
                onChange={e => setNewTaskInputs(prev => ({ ...prev, [milestone.id]: e.target.value }))}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    const text = (newTaskInputs[milestone.id] ?? '').trim();
                    if (text) {
                      taskAddMutation.mutate({
                        milestoneId: milestone.id,
                        identityId: milestone.identityId,
                        description: text,
                        order: milestoneTasks.length,
                      });
                    }
                  }
                  if (e.key === 'Escape') {
                    setNewTaskInputs(prev => ({ ...prev, [milestone.id]: '' }));
                  }
                }}
                onClick={e => e.stopPropagation()}
                placeholder="Add task… Enter to save"
                className="flex-1 text-[11px] text-stone-600 placeholder-stone-300 bg-transparent focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>
    );
  };

  // ── Empty state ──
  if (identities.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-stone-200 p-12 text-center">
        <p className="text-stone-500 mb-4">No identities yet. Create one to get started.</p>
        <Link
          href="/setup"
          className="inline-block px-6 py-3 bg-stone-900 text-white font-medium rounded-lg hover:bg-stone-700 transition-colors"
        >
          Get Started →
        </Link>
      </div>
    );
  }

  // ── Render ──
  return (
    <div className="space-y-4">

      {/* Week navigation */}
      <div className="flex items-center gap-2.5">
        <button
          onClick={() => setSelectedDate(addWeeks(selectedDate, -1))}
          className="w-[30px] h-[30px] border border-stone-200 rounded-lg bg-white flex items-center justify-center text-stone-500 hover:bg-stone-50 transition-colors text-base"
        >
          ‹
        </button>
        <span className="text-[15px] font-semibold tracking-tight text-stone-800">
          Week of {format(weekStart, 'MMM d')} – {format(weekEnd, 'MMM d, yyyy')}
        </span>
        <button
          onClick={() => setSelectedDate(addWeeks(selectedDate, 1))}
          className="w-[30px] h-[30px] border border-stone-200 rounded-lg bg-white flex items-center justify-center text-stone-500 hover:bg-stone-50 transition-colors text-base"
        >
          ›
        </button>
      </div>

      {/* Rollover panel */}
      {overdueMilestones.length > 0 && (
        <div className="bg-amber-50 rounded-xl border border-amber-200 p-5">
          <p className="text-sm font-semibold text-amber-800 mb-3">
            Rollovers from previous weeks ({overdueMilestones.length})
          </p>
          <div className="space-y-2">
            {overdueMilestones.map(m => {
              const project = projects.find(p => p.id === m.projectId);
              return (
                <div
                  key={m.id}
                  className="flex items-center gap-3 bg-white rounded-lg px-4 py-3 border border-amber-100"
                >
                  <div className="flex-1">
                    <p className="text-sm font-medium text-stone-800">{m.name}</p>
                    {project && (
                      <p className="text-xs text-stone-400 mt-0.5">
                        {project.name} · was due {format(m.targetWeekDate, 'MMM d')}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => rolloverMutation.mutate(m.id)}
                      className="text-xs font-medium text-amber-700 hover:text-amber-900 px-2 py-1 rounded hover:bg-amber-50 transition-colors"
                    >
                      Move here
                    </button>
                    <button
                      onClick={() =>
                        milestoneMutation.mutate({ id: m.id, data: { status: 'completed' } })
                      }
                      className="text-xs font-medium text-green-700 hover:text-green-900 px-2 py-1 rounded hover:bg-green-50 transition-colors"
                    >
                      Done
                    </button>
                    <button
                      onClick={() =>
                        milestoneMutation.mutate({ id: m.id, data: { status: 'in_progress' } })
                      }
                      className="text-xs text-stone-400 hover:text-stone-600 px-2 py-1 rounded hover:bg-stone-50 transition-colors"
                    >
                      Skip
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Main two-column layout ── */}
      <div className="flex gap-3.5 items-start">

        {/* Days panel (left) */}
        <div className="flex-[2] flex flex-col gap-1.5">

          {/* Unscheduled milestones for this week + spillovers from other weeks */}
          {(unscheduledMilestones.length > 0 || spilloverMilestones.length > 0) && (
            <div className="bg-white border border-stone-200 rounded-[10px] overflow-hidden">
              <div className="px-3.5 py-2 bg-stone-50 border-b border-stone-100">
                <span className="text-xs font-semibold text-stone-500">Unscheduled this week</span>
              </div>
              <div className="px-2.5 py-1.5 flex flex-col gap-1.5">
                {unscheduledMilestones.map(milestone => {
                  const project = projects.find(p => p.id === milestone.projectId);
                  const identity = identities.find(id => id.id === milestone.identityId);
                  return (
                    <div
                      key={milestone.id}
                      className="flex items-center gap-2 px-2 py-1.5 bg-stone-50 border border-stone-100 rounded-lg"
                    >
                      {identity && (
                        <div
                          className="w-[7px] h-[7px] rounded-full flex-shrink-0"
                          style={{ backgroundColor: identity.color }}
                        />
                      )}
                      <span className="text-xs font-medium text-stone-700 flex-1">{milestone.name}</span>
                      {project && (
                        <span className="text-[11px] text-stone-400">{project.name}</span>
                      )}
                      <select
                        className="text-[10px] border border-stone-200 rounded px-1 py-0.5 text-stone-500 bg-white focus:outline-none"
                        defaultValue=""
                        onChange={e => {
                          const dk = e.target.value;
                          if (!dk) return;
                          const dayIdx = DAY_KEYS.indexOf(dk as DayKey);
                          const dayDate = addDays(weekStart, dayIdx);
                          milestoneMutation.mutate({
                            id: milestone.id,
                            data: {
                              scheduledDate: new Date(format(dayDate, 'yyyy-MM-dd') + 'T12:00:00'),
                            },
                          });
                        }}
                      >
                        <option value="">Assign day…</option>
                        {DAY_KEYS.map(dk => (
                          <option key={dk} value={dk}>{DAY_LABELS[dk]}</option>
                        ))}
                      </select>
                    </div>
                  );
                })}
                {spilloverMilestones.map(m => renderMilestoneCard(m))}
              </div>
            </div>
          )}

          {/* Seven day sections */}
          {weekDays.map((dayDate, dayIdx) => {
            const dayKey = DAY_KEYS[dayIdx];
            const isToday = format(dayDate, 'yyyy-MM-dd') === format(today, 'yyyy-MM-dd');
            const dayMilestones = getMilestonesForDay(dayDate);
            const dayHabits = getHabitsForDay(dayKey);
            const hasItems = dayMilestones.length > 0 || dayHabits.length > 0;

            return (
              <div
                key={dayKey}
                className={`bg-white border rounded-[10px] overflow-hidden ${
                  isToday ? 'border-teal-500' : 'border-stone-200'
                }`}
              >
                <div
                  className={`px-3.5 py-[9px] flex items-baseline gap-2 border-b ${
                    isToday ? 'bg-teal-50 border-teal-100' : 'bg-stone-50 border-stone-100'
                  }`}
                >
                  <span className="text-xs font-semibold text-stone-600">{format(dayDate, 'EEEE')}</span>
                  <span className="text-[11px] text-stone-400">{format(dayDate, 'MMM d')}</span>
                  {isToday && (
                    <span className="text-[10px] font-semibold bg-teal-600 text-white px-1.5 py-0.5 rounded-full uppercase tracking-wide">
                      today
                    </span>
                  )}
                </div>

                <div className="px-2.5 py-1.5 flex flex-col gap-1.5 min-h-[34px]">
                  {!hasItems && (
                    <span className="text-[11px] text-stone-300 italic py-1 px-1">
                      nothing scheduled yet
                    </span>
                  )}

                  {/* Milestones */}
                  {dayMilestones.map(m => renderMilestoneCard(m))}

                  {/* Habits */}
                  {dayHabits.map(({ habit, slotIdx, isLogged, identity }) => (
                    <div
                      key={`${habit.id}-${slotIdx}`}
                      className="flex items-center gap-1.5 px-2 py-1.5 bg-stone-50 border border-stone-100 rounded-lg"
                    >
                      <button
                        className={`w-[15px] h-[15px] rounded border-[1.5px] flex-shrink-0 flex items-center justify-center transition-colors ${
                          isLogged ? 'bg-stone-900 border-stone-900' : 'border-stone-300 hover:border-stone-500'
                        }`}
                        onClick={() => toggleCircle(habit.id, slotIdx)}
                      >
                        {isLogged && <span className="text-white font-bold" style={{ fontSize: 9 }}>✓</span>}
                      </button>
                      {identity && (
                        <div
                          className="w-[7px] h-[7px] rounded-full flex-shrink-0"
                          style={{ backgroundColor: identity.color }}
                        />
                      )}
                      <span className="flex-1 text-xs font-medium text-stone-700">{habit.name}</span>
                      <span className="text-[9px] font-semibold uppercase tracking-wider px-1 py-0.5 rounded bg-stone-100 text-stone-400 flex-shrink-0">
                        habit
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Right column (sticky) */}
        <div className="flex-[1.4] flex flex-col gap-3.5 sticky top-16">

          {/* Planning panel */}
          <div className="bg-white border border-stone-200 rounded-[10px] p-4">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-semibold text-stone-600 uppercase tracking-wider">
                Planning
              </span>
              <span className="text-xs font-semibold text-teal-600">{checkedCount}/3</span>
            </div>
            <div className="h-[3px] bg-stone-100 rounded-full mb-3 overflow-hidden">
              <div
                className="h-full bg-teal-600 rounded-full transition-all duration-300"
                style={{ width: `${(checkedCount / 3) * 100}%` }}
              />
            </div>
            <div className="divide-y divide-stone-100">
              {[
                {
                  key: 'rollovers',
                  label: 'Review rollovers',
                  sub: overdueMilestones.length > 0
                    ? `${overdueMilestones.length} item${overdueMilestones.length !== 1 ? 's' : ''} from last week`
                    : 'Carry forward or close last week',
                },
                { key: 'habits', label: 'Schedule habits', sub: 'Pick days for each habit below' },
                {
                  key: 'milestones',
                  label: 'Schedule milestones',
                  sub: "Assign days to this week's milestones",
                },
              ].map(({ key, label, sub }) => (
                <button
                  key={key}
                  onClick={() => toggleCheck(key)}
                  className="w-full flex items-start gap-2.5 text-left py-2"
                >
                  <div
                    className={`w-[15px] h-[15px] mt-0.5 rounded border-[1.5px] flex-shrink-0 flex items-center justify-center transition-colors ${
                      checked[key] ? 'bg-stone-900 border-stone-900' : 'border-stone-300'
                    }`}
                  >
                    {checked[key] && (
                      <span className="text-white font-bold" style={{ fontSize: 9 }}>✓</span>
                    )}
                  </div>
                  <div>
                    <p
                      className={`text-xs font-medium leading-snug ${
                        checked[key] ? 'line-through text-stone-400' : 'text-stone-700'
                      }`}
                    >
                      {label}
                    </p>
                    <p
                      className={`text-[11px] mt-0.5 leading-tight ${
                        checked[key] ? 'text-stone-300' : 'text-stone-400'
                      }`}
                    >
                      {sub}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Habits section */}
          {habits.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-[10px] px-5 pt-5 pb-3">
              <p className="text-xs font-semibold text-stone-600 uppercase tracking-wider mb-4">Habits</p>
              <div>
                {habits.map((habit, habitIdx) => {
                  const identity = identities.find(id => id.id === habit.identityId);
                  const scheduledDays = getScheduledDays(habit);
                  const slots = loggedSlots[habit.id] ?? Array(habit.weeklyFrequency).fill(false);
                  const color = identity?.color ?? '#1c1917';

                  return (
                    <div
                      key={habit.id}
                      className={`flex items-center gap-2.5 py-3 ${
                        habitIdx > 0 ? 'border-t border-stone-100' : 'pt-0'
                      } ${habitIdx === habits.length - 1 ? 'pb-0' : ''}`}
                    >
                      {/* Habit info */}
                      <div style={{ flex: '0 0 110px' }}>
                        {identity && (
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <div
                              className="w-[7px] h-[7px] rounded-full"
                              style={{ backgroundColor: identity.color }}
                            />
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-400">
                              {identity.name}
                            </span>
                          </div>
                        )}
                        <div className="text-sm font-semibold text-stone-900">{habit.name}</div>
                        <div className="text-[11px] text-stone-400 mt-0.5">
                          {habit.weeklyFrequency}× per week
                        </div>
                        {habit.currentStreak > 0 && (
                          <div className="text-[11px] text-orange-500 font-medium mt-0.5">
                            🔥 {habit.currentStreak} wk streak
                          </div>
                        )}
                      </div>

                      {/* Circles + day pickers */}
                      <div className="flex gap-2 flex-wrap flex-1">
                        {Array.from({ length: habit.weeklyFrequency }, (_, i) => {
                          const isLogged = slots[i] ?? false;
                          const dayVal = scheduledDays[i] ?? '';
                          return (
                            <div key={i} className="flex flex-col items-center gap-1">
                              <div
                                className="w-[30px] h-[30px] rounded-full border-2 flex items-center justify-center cursor-pointer transition-all select-none font-bold text-white"
                                style={{
                                  backgroundColor: isLogged ? color : 'white',
                                  borderColor: color,
                                  fontSize: isLogged ? 12 : 0,
                                }}
                                onClick={() => toggleCircle(habit.id, i)}
                              >
                                ✓
                              </div>
                              <select
                                className={`text-[10px] border rounded-[5px] bg-white cursor-pointer w-9 text-center focus:outline-none ${
                                  dayVal
                                    ? 'border-stone-300 font-medium text-stone-600'
                                    : 'border-stone-200 text-stone-400'
                                }`}
                                style={{ padding: '2px 3px' }}
                                value={dayVal}
                                onChange={e => changeHabitDay(habit.id, i, e.target.value)}
                              >
                                <option value="">—</option>
                                {DAY_KEYS.map(dk => (
                                  <option key={dk} value={dk}>{DAY_LABELS[dk]}</option>
                                ))}
                              </select>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Completed milestones this week */}
          {completedThisWeek.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-[10px] p-4">
              <p className="text-xs font-semibold text-stone-400 uppercase tracking-wider mb-2">
                Completed this week
              </p>
              <div className="space-y-1">
                {completedThisWeek.map(m => {
                  const proj = projects.find(p => p.id === m.projectId);
                  return (
                    <div key={m.id} className="flex items-center gap-2 px-3 py-2 bg-stone-50 rounded-lg">
                      <button
                        onClick={() =>
                          milestoneMutation.mutate({ id: m.id, data: { status: 'pending' } })
                        }
                        className="w-4 h-4 rounded bg-green-500 border-2 border-green-500 flex-shrink-0 flex items-center justify-center"
                      >
                        <span className="text-white" style={{ fontSize: 9 }}>✓</span>
                      </button>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs line-through text-stone-400">{m.name}</p>
                        {proj && <p className="text-[11px] text-stone-300">{proj.name}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Empty state */}
          {habits.length === 0 && thisWeekMilestones.length === 0 && (
            <div className="bg-white rounded-xl border border-stone-200 p-8 text-center">
              <p className="text-stone-500 mb-4 text-sm">
                No habits or milestones scheduled this week.
              </p>
              <Link
                href="/setup"
                className="inline-block px-5 py-2.5 bg-stone-900 text-white text-sm font-medium rounded-lg hover:bg-stone-700 transition-colors"
              >
                + Add habit or project
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
