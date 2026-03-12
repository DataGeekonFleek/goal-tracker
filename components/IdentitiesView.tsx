'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { getIdentities, archiveIdentity, updateIdentity } from '@/lib/firestore/identities';
import { getHabits } from '@/lib/firestore/habits';
import { getProjects } from '@/lib/firestore/projects';
import { getMilestones } from '@/lib/firestore/milestones';
import { IDENTITY_COLORS } from '@/lib/utils';

interface Props {
  userId: string;
}

interface EditState {
  name: string;
  description: string;
  color: string;
}

export default function IdentitiesView({ userId }: Props) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editState, setEditState] = useState<EditState>({ name: '', description: '', color: '' });
  const queryClient = useQueryClient();

  const deleteMutation = useMutation({
    mutationFn: archiveIdentity,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['identities', userId] });
      setConfirmDelete(null);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<EditState> }) =>
      updateIdentity(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['identities', userId] });
      setEditingId(null);
    },
  });

  const { data: identities = [], isLoading: loadingIdentities } = useQuery({
    queryKey: ['identities', userId],
    queryFn: () => getIdentities(userId),
  });

  const { data: habits = [], isLoading: loadingHabits } = useQuery({
    queryKey: ['habits', userId],
    queryFn: () => getHabits(userId),
    enabled: identities.length > 0,
  });

  const { data: projects = [], isLoading: loadingProjects } = useQuery({
    queryKey: ['projects', userId],
    queryFn: () => getProjects(userId),
    enabled: identities.length > 0,
  });

  const { data: milestones = [] } = useQuery({
    queryKey: ['milestones', userId],
    queryFn: () => getMilestones(userId),
    enabled: projects.length > 0,
  });

  const isLoading = loadingIdentities || loadingHabits || loadingProjects;

  const toggle = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const startEdit = (identity: { id: string; name: string; description: string; color: string }) => {
    setEditingId(identity.id);
    setEditState({
      name: identity.name ?? '',
      description: identity.description ?? '',
      color: identity.color ?? IDENTITY_COLORS[0],
    });
    setConfirmDelete(null);
  };

  const saveEdit = () => {
    if (!editingId || !editState.name.trim()) return;
    updateMutation.mutate({
      id: editingId,
      data: { name: editState.name.trim(), description: editState.description.trim(), color: editState.color },
    });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="w-8 h-8 border-2 border-black border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (identities.length === 0) {
    return (
      <div className="text-center py-16">
        <p className="text-gray-500 mb-4">No identities yet.</p>
        <Link
          href="/setup"
          className="inline-block px-6 py-3 bg-black text-white font-medium rounded-lg hover:bg-gray-800 transition-colors"
        >
          Create Your First Identity →
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {identities.map((identity) => {
        const identityHabits = habits.filter((h) => h.identityId === identity.id);
        const identityProjects = projects.filter((p) => p.identityId === identity.id);
        const isExpanded = expanded.has(identity.id);
        const isEditing = editingId === identity.id;
        const total = identityHabits.length + identityProjects.length;

        return (
          <div key={identity.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden">

            {/* ── Edit form ── */}
            {isEditing ? (
              <div className="p-5 space-y-4">
                <div className="flex gap-3">
                  <input
                    type="text"
                    value={editState.name}
                    onChange={(e) => setEditState({ ...editState, name: e.target.value })}
                    placeholder="Identity name"
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
                    autoFocus
                  />
                </div>
                <input
                  type="text"
                  value={editState.description}
                  onChange={(e) => setEditState({ ...editState, description: e.target.value })}
                  placeholder="Description (optional)"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
                />
                <div className="flex gap-2 flex-wrap">
                  {IDENTITY_COLORS.map((color) => (
                    <button
                      key={color}
                      onClick={() => setEditState({ ...editState, color })}
                      className={`w-7 h-7 rounded-full transition-transform ${
                        editState.color === color ? 'ring-2 ring-offset-2 ring-black scale-110' : ''
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-3 pt-1">
                  <button
                    onClick={saveEdit}
                    disabled={!editState.name?.trim() || updateMutation.isPending}
                    className="px-4 py-1.5 bg-black text-white text-sm font-medium rounded-lg hover:bg-gray-800 transition-colors disabled:opacity-40"
                  >
                    {updateMutation.isPending ? 'Saving…' : 'Save'}
                  </button>
                  <button
                    onClick={() => setEditingId(null)}
                    className="text-sm text-gray-500 hover:text-gray-700"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              /* ── Normal header ── */
              <div className="flex items-center">
                <button
                  onClick={() => toggle(identity.id)}
                  className="flex-1 flex items-center gap-4 p-5 text-left hover:bg-gray-50 transition-colors"
                >
                  <div className="w-4 h-4 rounded-full flex-shrink-0" style={{ backgroundColor: identity.color }} />
                  <div className="flex-1">
                    <p className="font-semibold text-gray-900">{identity.name}</p>
                    {identity.description && (
                      <p className="text-sm text-gray-500 mt-0.5">{identity.description}</p>
                    )}
                    <p className="text-xs text-gray-400 mt-1">
                      {identityHabits.length} habit{identityHabits.length !== 1 ? 's' : ''} ·{' '}
                      {identityProjects.length} project{identityProjects.length !== 1 ? 's' : ''}
                    </p>
                  </div>
                  <span className="text-gray-400">{isExpanded ? '▲' : '▼'}</span>
                </button>

                {/* Actions */}
                <div className="flex items-center gap-3 pr-5">
                  <button
                    onClick={() => startEdit(identity)}
                    className="text-xs text-gray-400 hover:text-gray-700 transition-colors"
                  >
                    Edit
                  </button>
                  {confirmDelete === identity.id ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-500">Delete?</span>
                      <button
                        onClick={() => deleteMutation.mutate(identity.id)}
                        disabled={deleteMutation.isPending}
                        className="text-xs font-medium text-red-600 hover:text-red-700 disabled:opacity-50"
                      >
                        Yes
                      </button>
                      <button
                        onClick={() => setConfirmDelete(null)}
                        className="text-xs text-gray-400 hover:text-gray-600"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmDelete(identity.id)}
                      className="text-xs text-gray-400 hover:text-red-500 transition-colors"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* ── Expanded content ── */}
            {isExpanded && !isEditing && (
              <div className="border-t border-gray-100">
                {identityHabits.length > 0 && (
                  <div className="px-5 py-3">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
                      Habits
                    </p>
                    <div className="space-y-2">
                      {identityHabits.map((habit) => (
                        <Link
                          key={habit.id}
                          href={`/habit/${habit.id}`}
                          className="flex items-center justify-between p-3 rounded-lg border border-gray-100 hover:border-gray-300 hover:bg-gray-50 transition-colors"
                        >
                          <div>
                            <p className="text-sm font-medium text-gray-900">{habit.name}</p>
                            <p className="text-xs text-gray-400 mt-0.5">
                              {habit.quarter} {habit.year} · {habit.weeklyFrequency}x/week
                            </p>
                          </div>
                          <div className="text-right">
                            {habit.currentStreak > 0 && (
                              <p className="text-xs font-medium text-orange-500">
                                🔥 {habit.currentStreak}wk streak
                              </p>
                            )}
                            <p className="text-xs text-gray-400">target: {habit.streakTarget}wks</p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {identityProjects.length > 0 && (
                  <div className={`px-5 py-3 ${identityHabits.length > 0 ? 'border-t border-gray-100' : ''}`}>
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
                      Projects
                    </p>
                    <div className="space-y-2">
                      {identityProjects.map((project) => {
                        const projectMilestones = milestones.filter((m) => m.projectId === project.id);
                        const completed = projectMilestones.filter((m) => m.status === 'completed').length;
                        const total = projectMilestones.length;
                        const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
                        return (
                          <Link
                            key={project.id}
                            href={`/project/${project.id}`}
                            className="flex items-center justify-between p-3 rounded-lg border border-gray-100 hover:border-gray-300 hover:bg-gray-50 transition-colors"
                          >
                            <div>
                              <p className="text-sm font-medium text-gray-900">{project.name}</p>
                              <p className="text-xs text-gray-400 mt-0.5">
                                {project.quarter} {project.year} · due {format(project.dueDate, 'MMM d')}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-xs text-gray-500">{pct}% complete</p>
                              <p className="text-xs text-gray-400">{completed}/{total} milestones</p>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Add buttons */}
                <div className="px-5 py-3 border-t border-gray-100 flex items-center gap-3">
                  <Link
                    href={`/setup?identityId=${identity.id}&type=habit`}
                    className="text-xs font-medium text-gray-500 hover:text-black transition-colors"
                  >
                    + Add habit
                  </Link>
                  <span className="text-gray-200">|</span>
                  <Link
                    href={`/setup?identityId=${identity.id}&type=project`}
                    className="text-xs font-medium text-gray-500 hover:text-black transition-colors"
                  >
                    + Add project
                  </Link>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
