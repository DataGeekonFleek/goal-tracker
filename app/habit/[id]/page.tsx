'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, subWeeks } from 'date-fns';
import { useAuth } from '@/components/AuthProvider';
import { getHabit, updateHabit } from '@/lib/firestore/habits';
import { getIdentity } from '@/lib/firestore/identities';
import { getHabitTasks, createHabitTask, archiveHabitTask } from '@/lib/firestore/habitTasks';
import { getHabitLogs, upsertHabitLog } from '@/lib/firestore/habitLogs';
import { getWeekStart } from '@/lib/utils';
import ProgressRing from '@/components/ProgressRing';

function getLast12Weeks(): Date[] {
  const current = getWeekStart(new Date());
  return Array.from({ length: 12 }, (_, i) => subWeeks(current, 11 - i));
}

export default function HabitDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.uid ?? '';
  const weekStart = getWeekStart(new Date());

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editFreq, setEditFreq] = useState(1);
  const [editStreak, setEditStreak] = useState(13);
  const [newTaskText, setNewTaskText] = useState('');

  const { data: habit } = useQuery({
    queryKey: ['habit', id],
    queryFn: () => getHabit(id),
    enabled: !!id,
  });

  const { data: identity } = useQuery({
    queryKey: ['identity', habit?.identityId],
    queryFn: () => getIdentity(habit!.identityId),
    enabled: !!habit?.identityId,
  });

  const { data: habitTasks = [] } = useQuery({
    queryKey: ['habitTasks', userId, id],
    queryFn: () => getHabitTasks(userId, id),
    enabled: !!userId && !!id,
  });

  const { data: habitLogs = [] } = useQuery({
    queryKey: ['habitLogs', userId, id],
    queryFn: () => getHabitLogs(userId, id),
    enabled: !!userId && !!id,
  });

  const currentLog = habitLogs.find(
    (l) => l.weekStartDate.getTime() === weekStart.getTime()
  );

  const updateMutation = useMutation({
    mutationFn: (data: Parameters<typeof updateHabit>[1]) => updateHabit(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['habit', id] }),
  });

  const occurrenceMutation = useMutation({
    mutationFn: (delta: 1 | -1) => {
      const freq = habit?.weeklyFrequency ?? 1;
      const next = Math.max(0, (currentLog?.occurrences ?? 0) + delta);
      return upsertHabitLog(userId, id, weekStart, {
        occurrences: next,
        wasSuccessful: next >= freq,
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['habitLogs', userId, id] }),
  });

  const addTaskMutation = useMutation({
    mutationFn: (description: string) =>
      createHabitTask(userId, {
        habitId: id,
        description,
        type: 'prep',
        order: habitTasks.length,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['habitTasks', userId, id] });
      setNewTaskText('');
    },
  });

  const archiveTaskMutation = useMutation({
    mutationFn: (taskId: string) => archiveHabitTask(taskId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['habitTasks', userId, id] }),
  });

  const startEdit = () => {
    if (!habit) return;
    setEditName(habit.name);
    setEditFreq(habit.weeklyFrequency);
    setEditStreak(habit.streakTarget);
    setEditing(true);
  };

  const saveEdit = () => {
    updateMutation.mutate({
      name: editName.trim(),
      weeklyFrequency: editFreq,
      streakTarget: editStreak,
    });
    setEditing(false);
  };

  if (!habit) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-black border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const occurrences = currentLog?.occurrences ?? 0;
  const color = identity?.color ?? '#000';
  const weeks = getLast12Weeks();

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-3xl mx-auto flex items-center gap-4">
          <Link href="/" className="text-sm text-gray-500 hover:text-gray-800 transition-colors">
            ← Back
          </Link>
          <div className="flex items-center gap-2 flex-1 min-w-0">
            {identity && (
              <span
                className="w-3 h-3 rounded-full flex-shrink-0"
                style={{ backgroundColor: color }}
              />
            )}
            {editing ? (
              <input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="text-xl font-bold focus:outline-none border-b border-gray-300 focus:border-black bg-transparent min-w-0 flex-1"
                autoFocus
              />
            ) : (
              <h1 className="text-xl font-bold truncate">{habit.name}</h1>
            )}
          </div>
          {editing ? (
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                onClick={saveEdit}
                disabled={!editName.trim()}
                className="px-3 py-1.5 bg-black text-white text-sm font-medium rounded-lg hover:bg-gray-800 disabled:opacity-40 transition-colors"
              >
                Save
              </button>
              <button
                onClick={() => setEditing(false)}
                className="px-3 py-1.5 text-sm text-gray-500 hover:text-gray-800 transition-colors"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={startEdit}
              className="px-3 py-1.5 text-sm text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors flex-shrink-0"
            >
              Edit
            </button>
          )}
        </div>
      </nav>

      <main className="max-w-3xl mx-auto px-6 py-8 space-y-6">

        {/* ── Current week + streaks ── */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-start justify-between mb-6">
            <div>
              <p className="text-sm font-semibold text-gray-700 mb-1">This week</p>
              <p className="text-xs text-gray-400">Week of {format(weekStart, 'MMM d, yyyy')}</p>
            </div>
            <div className="flex items-center gap-6">
              <div className="text-center">
                <p className="text-2xl font-bold text-orange-500">{habit.currentStreak}</p>
                <p className="text-xs text-gray-400 mt-0.5">current streak</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold text-gray-400">{habit.longestStreak}</p>
                <p className="text-xs text-gray-400 mt-0.5">best streak</p>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-6">
            <ProgressRing
              current={occurrences}
              target={habit.weeklyFrequency}
              size={72}
              color={color}
            />
            <div className="flex-1">
              {editing ? (
                <div className="space-y-4">
                  <div>
                    <p className="text-xs text-gray-500 mb-2">Weekly frequency</p>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                        <button
                          key={n}
                          onClick={() => setEditFreq(n)}
                          className={`w-8 h-8 rounded-lg text-sm font-medium transition-colors ${
                            editFreq === n
                              ? 'bg-black text-white'
                              : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 mb-1">Streak target (weeks)</p>
                    <input
                      type="number"
                      min={1}
                      max={52}
                      value={editStreak}
                      onChange={(e) => setEditStreak(Number(e.target.value))}
                      className="w-20 border border-gray-200 rounded-lg px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-black"
                    />
                  </div>
                </div>
              ) : (
                <>
                  <p className="font-semibold text-gray-900 mb-1">
                    {occurrences} / {habit.weeklyFrequency}x this week
                  </p>
                  <p className="text-sm text-gray-400 mb-3">
                    {habit.weeklyFrequency}x/week · streak target: {habit.streakTarget} weeks
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => occurrenceMutation.mutate(-1)}
                      disabled={occurrences === 0}
                      className="w-8 h-8 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 disabled:opacity-30 transition-colors"
                    >
                      –
                    </button>
                    <button
                      onClick={() => occurrenceMutation.mutate(1)}
                      className="w-8 h-8 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors"
                    >
                      +
                    </button>
                    <span className="text-xs text-gray-400 ml-1">Log occurrence</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* ── 12-week history ── */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <p className="text-sm font-semibold text-gray-700 mb-4">12-week history</p>
          <div className="flex items-end gap-2 flex-wrap">
            {weeks.map((weekDate) => {
              const log = habitLogs.find(
                (l) => l.weekStartDate.getTime() === weekDate.getTime()
              );
              const isCurrentWeek = weekDate.getTime() === weekStart.getTime();
              return (
                <div key={weekDate.toISOString()} className="flex flex-col items-center gap-1">
                  <ProgressRing
                    current={log?.occurrences ?? 0}
                    target={habit.weeklyFrequency}
                    size={isCurrentWeek ? 44 : 34}
                    color={log?.wasSuccessful ? '#22c55e' : color}
                  />
                  <p className="text-xs text-gray-400">{format(weekDate, 'M/d')}</p>
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-4 mt-4 text-xs text-gray-400">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-green-500 inline-block flex-shrink-0" />
              Successful week
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-gray-200 inline-block flex-shrink-0" />
              Incomplete / no data
            </span>
          </div>
        </div>

        {/* ── Prep tasks ── */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <p className="text-sm font-semibold text-gray-700 mb-4">Prep tasks</p>
          <div className="space-y-2">
            {habitTasks.map((task) => (
              <div key={task.id} className="flex items-start gap-3 group py-1">
                <div className="flex-1 flex items-start gap-2">
                  <span className="text-xs font-medium uppercase text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded flex-shrink-0 mt-0.5">
                    {task.type}
                  </span>
                  <p className="text-sm text-gray-700">{task.description}</p>
                  {task.url && (
                    <a
                      href={task.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-500 hover:underline text-xs flex-shrink-0"
                    >
                      ↗
                    </a>
                  )}
                </div>
                <button
                  onClick={() => archiveTaskMutation.mutate(task.id)}
                  className="text-gray-300 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all text-lg leading-none flex-shrink-0"
                >
                  ×
                </button>
              </div>
            ))}

            {habitTasks.length === 0 && (
              <p className="text-sm text-gray-400 mb-2">No prep tasks yet.</p>
            )}

            <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
              <input
                type="text"
                value={newTaskText}
                onChange={(e) => setNewTaskText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newTaskText.trim()) {
                    addTaskMutation.mutate(newTaskText.trim());
                  }
                }}
                placeholder="Add prep task… (Enter to save)"
                className="flex-1 text-sm text-gray-700 placeholder-gray-300 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
