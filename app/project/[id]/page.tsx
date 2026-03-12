'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format, differenceInDays } from 'date-fns';
import { useAuth } from '@/components/AuthProvider';
import { getProject, updateProject } from '@/lib/firestore/projects';
import { getIdentity } from '@/lib/firestore/identities';
import { getMilestones, createMilestone, updateMilestone } from '@/lib/firestore/milestones';
import { getTasks, createTask, updateTask } from '@/lib/firestore/tasks';
import { getWeekStart } from '@/lib/utils';

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.uid ?? '';

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editDue, setEditDue] = useState('');

  const [expandedMilestones, setExpandedMilestones] = useState<Set<string>>(new Set());
  const [newTaskInputs, setNewTaskInputs] = useState<Record<string, string>>({});
  const [newMilestoneName, setNewMilestoneName] = useState('');
  const [newMilestoneDate, setNewMilestoneDate] = useState('');

  const [editingMilestoneId, setEditingMilestoneId] = useState<string | null>(null);
  const [editMilestoneName, setEditMilestoneName] = useState('');
  const [editMilestoneDate, setEditMilestoneDate] = useState('');
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTaskDesc, setEditTaskDesc] = useState('');

  const { data: project } = useQuery({
    queryKey: ['project', id],
    queryFn: () => getProject(id),
    enabled: !!id,
  });

  const { data: identity } = useQuery({
    queryKey: ['identity', project?.identityId],
    queryFn: () => getIdentity(project!.identityId),
    enabled: !!project?.identityId,
  });

  const { data: milestones = [] } = useQuery({
    queryKey: ['milestones', userId, id],
    queryFn: () => getMilestones(userId, id),
    enabled: !!userId && !!id,
  });

  const { data: tasks = [] } = useQuery({
    queryKey: ['tasks', userId, id],
    queryFn: () => getTasks(userId),
    enabled: !!userId && !!id,
  });

  const updateProjectMutation = useMutation({
    mutationFn: (data: Parameters<typeof updateProject>[1]) => updateProject(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['project', id] }),
  });

  const milestoneMutation = useMutation({
    mutationFn: ({ milestoneId, status }: { milestoneId: string; status: 'pending' | 'in_progress' | 'completed' }) =>
      updateMilestone(milestoneId, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['milestones', userId, id] }),
  });

  const addMilestoneMutation = useMutation({
    mutationFn: ({ name, targetWeekDate }: { name: string; targetWeekDate: Date }) =>
      createMilestone(userId, {
        projectId: id,
        identityId: project!.identityId,
        name,
        targetWeekDate: getWeekStart(targetWeekDate),
        order: milestones.length,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['milestones', userId, id] });
      setNewMilestoneName('');
      setNewMilestoneDate('');
    },
  });

  const taskToggleMutation = useMutation({
    mutationFn: ({ taskId, status }: { taskId: string; status: 'pending' | 'completed' }) =>
      updateTask(taskId, {
        status,
        completedAt: status === 'completed' ? new Date() : undefined,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks', userId, id] }),
  });

  const addTaskMutation = useMutation({
    mutationFn: ({ milestoneId, description }: { milestoneId: string; description: string }) => {
      const milestoneTasks = tasks.filter((t) => t.milestoneId === milestoneId);
      return createTask(userId, {
        milestoneId,
        identityId: project!.identityId,
        description,
        order: milestoneTasks.length,
      });
    },
    onSuccess: (_, { milestoneId }) => {
      queryClient.invalidateQueries({ queryKey: ['tasks', userId, id] });
      setNewTaskInputs((prev) => ({ ...prev, [milestoneId]: '' }));
    },
  });

  const editMilestoneMutation = useMutation({
    mutationFn: ({ milestoneId, name, targetWeekDate }: { milestoneId: string; name: string; targetWeekDate: Date }) =>
      updateMilestone(milestoneId, { name, targetWeekDate: getWeekStart(targetWeekDate) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['milestones', userId, id] });
      setEditingMilestoneId(null);
    },
  });

  const editTaskMutation = useMutation({
    mutationFn: ({ taskId, description }: { taskId: string; description: string }) =>
      updateTask(taskId, { description }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tasks', userId, id] });
      setEditingTaskId(null);
    },
  });

  const deleteTaskMutation = useMutation({
    mutationFn: (taskId: string) => updateTask(taskId, { status: 'cancelled' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['tasks', userId, id] }),
  });

  const startEdit = () => {
    if (!project) return;
    setEditName(project.name);
    setEditDesc(project.description ?? '');
    setEditDue(format(project.dueDate, 'yyyy-MM-dd'));
    setEditing(true);
  };

  const saveEdit = () => {
    if (!editName.trim() || !editDue) return;
    updateProjectMutation.mutate({
      name: editName.trim(),
      description: editDesc.trim(),
      dueDate: new Date(editDue + 'T12:00:00'),
    });
    setEditing(false);
  };

  const toggleMilestone = (milestoneId: string) => {
    setExpandedMilestones((prev) => {
      const next = new Set(prev);
      next.has(milestoneId) ? next.delete(milestoneId) : next.add(milestoneId);
      return next;
    });
  };

  const startMilestoneEdit = (milestone: { id: string; name: string; targetWeekDate: Date }) => {
    setEditingMilestoneId(milestone.id);
    setEditMilestoneName(milestone.name);
    setEditMilestoneDate(format(milestone.targetWeekDate, 'yyyy-MM-dd'));
  };

  const saveMilestoneEdit = (milestoneId: string) => {
    if (!editMilestoneName.trim() || !editMilestoneDate) return;
    editMilestoneMutation.mutate({
      milestoneId,
      name: editMilestoneName.trim(),
      targetWeekDate: new Date(editMilestoneDate + 'T12:00:00'),
    });
  };

  const startTaskEdit = (task: { id: string; description: string; status: string }) => {
    if (task.status === 'completed') return;
    setEditingTaskId(task.id);
    setEditTaskDesc(task.description);
  };

  if (!project) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-black border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const color = identity?.color ?? '#000';
  const activeMilestones = milestones.filter((m) => m.status !== 'completed');
  const completedMilestones = milestones.filter((m) => m.status === 'completed');
  const totalCount = milestones.length;
  const completedCount = completedMilestones.length;
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const daysRemaining = differenceInDays(project.dueDate, new Date());
  const dueSoon = daysRemaining >= 0 && daysRemaining <= 7;
  const overdue = daysRemaining < 0;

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
              <h1 className="text-xl font-bold truncate">{project.name}</h1>
            )}
          </div>
          {editing ? (
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                onClick={saveEdit}
                disabled={!editName.trim() || !editDue}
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

        {/* ── Project overview ── */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          {editing ? (
            <div className="space-y-4">
              <div>
                <p className="text-xs text-gray-500 mb-1">Description</p>
                <textarea
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  rows={3}
                  placeholder="Project description (optional)"
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black resize-none"
                />
              </div>
              <div>
                <p className="text-xs text-gray-500 mb-1">Due date</p>
                <input
                  type="date"
                  value={editDue}
                  onChange={(e) => setEditDue(e.target.value)}
                  className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-black"
                />
              </div>
            </div>
          ) : (
            <>
              {project.description && (
                <p className="text-sm text-gray-600 mb-4">{project.description}</p>
              )}
              <div className="flex items-center gap-6 mb-4">
                <div>
                  <p className="text-xs text-gray-400 mb-0.5">Quarter</p>
                  <p className="text-sm font-medium text-gray-900">{project.quarter} {project.year}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400 mb-0.5">Due date</p>
                  <p className="text-sm font-medium text-gray-900">{format(project.dueDate, 'MMM d, yyyy')}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400 mb-0.5">Time left</p>
                  {overdue ? (
                    <p className="text-sm font-medium text-red-500">
                      {Math.abs(daysRemaining)}d overdue
                    </p>
                  ) : dueSoon ? (
                    <p className="text-sm font-medium text-amber-500">
                      {daysRemaining}d remaining
                    </p>
                  ) : (
                    <p className="text-sm font-medium text-gray-900">
                      {daysRemaining}d remaining
                    </p>
                  )}
                </div>
              </div>
            </>
          )}

          {/* Progress bar */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-sm font-semibold text-gray-700">Progress</p>
              <p className="text-sm text-gray-500">{completedCount} / {totalCount} milestones · {pct}%</p>
            </div>
            <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${pct}%`, backgroundColor: color }}
              />
            </div>
          </div>
        </div>

        {/* ── Active milestones ── */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <p className="text-sm font-semibold text-gray-700 mb-4">Milestones</p>

          {activeMilestones.length === 0 && completedMilestones.length === 0 && (
            <p className="text-sm text-gray-400 mb-4">No milestones yet.</p>
          )}

          <div className="space-y-3">
            {activeMilestones.map((milestone) => {
              const milestoneTasks = tasks.filter((t) => t.milestoneId === milestone.id);
              const isExpanded = expandedMilestones.has(milestone.id);
              const taskInput = newTaskInputs[milestone.id] ?? '';

              return (
                <div key={milestone.id} className="border border-gray-100 rounded-lg overflow-hidden">
                  {editingMilestoneId === milestone.id ? (
                    <div className="flex items-center gap-2 p-3">
                      <input
                        value={editMilestoneName}
                        onChange={(e) => setEditMilestoneName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveMilestoneEdit(milestone.id);
                          if (e.key === 'Escape') setEditingMilestoneId(null);
                        }}
                        className="flex-1 text-sm font-medium border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-black"
                        autoFocus
                      />
                      <input
                        type="date"
                        value={editMilestoneDate}
                        onChange={(e) => setEditMilestoneDate(e.target.value)}
                        className="text-xs border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-black"
                      />
                      <button
                        onClick={() => saveMilestoneEdit(milestone.id)}
                        disabled={!editMilestoneName.trim() || !editMilestoneDate || editMilestoneMutation.isPending}
                        className="px-2 py-1 bg-black text-white text-xs font-medium rounded hover:bg-gray-800 disabled:opacity-40 transition-colors"
                      >
                        Save
                      </button>
                      <button
                        onClick={() => setEditingMilestoneId(null)}
                        className="text-xs text-gray-400 hover:text-gray-700"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-start gap-3 p-3">
                      <button
                        onClick={() =>
                          milestoneMutation.mutate({ milestoneId: milestone.id, status: 'completed' })
                        }
                        className="w-5 h-5 rounded border-2 border-gray-300 hover:border-green-500 flex-shrink-0 mt-0.5 transition-colors"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900">{milestone.name}</p>
                        <p className="text-xs text-gray-400 mt-0.5">
                          Week of {format(milestone.targetWeekDate, 'MMM d')}
                          {milestone.isPriority && (
                            <span className="ml-2 text-orange-500 font-medium">⚑ Priority</span>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          onClick={() => startMilestoneEdit(milestone)}
                          className="text-xs text-gray-400 hover:text-gray-700 transition-colors px-1 py-1"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => toggleMilestone(milestone.id)}
                          className="text-xs text-gray-400 hover:text-gray-700 transition-colors px-2 py-1"
                        >
                          {isExpanded ? '▲' : '▼'} {milestoneTasks.length} task{milestoneTasks.length !== 1 ? 's' : ''}
                        </button>
                      </div>
                    </div>
                  )}

                  {isExpanded && (
                    <div className="border-t border-gray-100 px-3 pb-3 pt-2 space-y-1.5">
                      {milestoneTasks.map((task) => {
                        const isDone = task.status === 'completed';
                        const isEditingTask = editingTaskId === task.id;
                        return (
                          <div key={task.id} className="flex items-start gap-2 group">
                            <button
                              onClick={() => taskToggleMutation.mutate({ taskId: task.id, status: isDone ? 'pending' : 'completed' })}
                              className={`w-4 h-4 rounded border flex-shrink-0 mt-0.5 flex items-center justify-center transition-colors ${
                                isDone
                                  ? 'bg-green-500 border-green-500'
                                  : 'border-gray-300 hover:border-black'
                              }`}
                            >
                              {isDone && <span className="text-white text-xs leading-none">✓</span>}
                            </button>
                            {isEditingTask ? (
                              <>
                                <input
                                  value={editTaskDesc}
                                  onChange={(e) => setEditTaskDesc(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && editTaskDesc.trim()) {
                                      editTaskMutation.mutate({ taskId: task.id, description: editTaskDesc.trim() });
                                    }
                                    if (e.key === 'Escape') setEditingTaskId(null);
                                  }}
                                  className="flex-1 text-sm border border-gray-300 rounded px-2 py-0.5 focus:outline-none focus:ring-2 focus:ring-black"
                                  autoFocus
                                />
                                <button
                                  onClick={() => setEditingTaskId(null)}
                                  className="text-xs text-gray-400 hover:text-gray-700 flex-shrink-0 mt-0.5"
                                >
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <p
                                  onClick={() => startTaskEdit(task)}
                                  className={`text-sm flex-1 ${
                                    isDone
                                      ? 'line-through text-gray-400 cursor-default'
                                      : 'text-gray-700 hover:text-black cursor-pointer'
                                  }`}
                                >
                                  {task.description}
                                </p>
                                {!isDone && (
                                  <button
                                    onClick={() => deleteTaskMutation.mutate(task.id)}
                                    className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-400 transition-all text-sm flex-shrink-0 mt-0.5"
                                  >
                                    ✕
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })}
                      <div className="flex items-center gap-2 pt-1 border-t border-gray-100 mt-1">
                        <input
                          type="text"
                          value={taskInput}
                          onChange={(e) =>
                            setNewTaskInputs((prev) => ({ ...prev, [milestone.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && taskInput.trim()) {
                              addTaskMutation.mutate({ milestoneId: milestone.id, description: taskInput.trim() });
                            } else if (e.key === 'Escape') {
                              setNewTaskInputs((prev) => ({ ...prev, [milestone.id]: '' }));
                            }
                          }}
                          placeholder="Add task… (Enter to save)"
                          className="flex-1 text-sm text-gray-700 placeholder-gray-300 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* ── Completed milestones ── */}
          {completedMilestones.length > 0 && (
            <div className={`space-y-2 ${activeMilestones.length > 0 ? 'mt-4 pt-4 border-t border-gray-100' : ''}`}>
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide">Completed</p>
              {completedMilestones.map((milestone) => (
                <div key={milestone.id} className="flex items-center gap-3 p-3 border border-gray-100 rounded-lg opacity-60">
                  <button
                    onClick={() =>
                      milestoneMutation.mutate({ milestoneId: milestone.id, status: 'pending' })
                    }
                    className="w-5 h-5 rounded border border-green-400 bg-green-50 flex items-center justify-center flex-shrink-0"
                  >
                    <span className="text-green-500 text-xs leading-none">✓</span>
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-500 line-through">{milestone.name}</p>
                    <p className="text-xs text-gray-400">Week of {format(milestone.targetWeekDate, 'MMM d')}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* ── Add milestone ── */}
          <div className="mt-4 pt-4 border-t border-gray-100">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-3">Add milestone</p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newMilestoneName}
                onChange={(e) => setNewMilestoneName(e.target.value)}
                placeholder="Milestone name"
                className="flex-1 text-sm px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-black"
              />
              <input
                type="date"
                value={newMilestoneDate}
                onChange={(e) => setNewMilestoneDate(e.target.value)}
                className="text-sm px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-black"
              />
              <button
                onClick={() => {
                  if (!newMilestoneName.trim() || !newMilestoneDate) return;
                  addMilestoneMutation.mutate({
                    name: newMilestoneName.trim(),
                    targetWeekDate: new Date(newMilestoneDate + 'T12:00:00'),
                  });
                }}
                disabled={!newMilestoneName.trim() || !newMilestoneDate || addMilestoneMutation.isPending}
                className="px-3 py-2 bg-black text-white text-sm font-medium rounded-lg hover:bg-gray-800 disabled:opacity-40 transition-colors whitespace-nowrap"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
