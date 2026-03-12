'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { useAuth } from '@/components/AuthProvider';
import { getIdentities, createIdentity } from '@/lib/firestore/identities';
import { createHabit } from '@/lib/firestore/habits';
import { createHabitTask } from '@/lib/firestore/habitTasks';
import { createProject } from '@/lib/firestore/projects';
import { createMilestone } from '@/lib/firestore/milestones';
import { createTask } from '@/lib/firestore/tasks';
import { IDENTITY_COLORS, getWeekStart } from '@/lib/utils';
import { Quarter, HabitTaskType, Identity } from '@/types';

const QUARTERS: Quarter[] = ['Q1', 'Q2', 'Q3', 'Q4'];

function getCurrentQuarter(): Quarter {
  const month = new Date().getMonth();
  if (month < 3) return 'Q1';
  if (month < 6) return 'Q2';
  if (month < 9) return 'Q3';
  return 'Q4';
}

type CommitmentType = 'habit' | 'project';

interface HabitTaskDraft {
  description: string;
  type: HabitTaskType;
  url: string;
}

interface TaskDraft {
  description: string;
  scheduledDate: string;
}

interface MilestoneDraft {
  name: string;
  targetWeekDate: string;
  tasks: TaskDraft[];
}

function SetupInner() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  // Pre-fill from URL params: ?identityId=xxx&type=habit|project
  const presetIdentityId = searchParams.get('identityId') ?? '';
  const presetType = (searchParams.get('type') ?? '') as CommitmentType | '';

  useEffect(() => {
    if (!loading && !user) router.push('/login');
  }, [user, loading, router]);

  const initialStep = presetIdentityId ? (presetType ? 3 : 2) : 1;
  const [step, setStep] = useState(initialStep);

  // Identity
  const [identityMode, setIdentityMode] = useState<'select' | 'create'>('select');
  const [selectedIdentityId, setSelectedIdentityId] = useState(presetIdentityId);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newColor, setNewColor] = useState(IDENTITY_COLORS[0]);

  // Type fork
  const [commitmentType, setCommitmentType] = useState<CommitmentType | null>(
    presetType || null
  );

  // Habit form
  const [habitName, setHabitName] = useState('');
  const [habitQuarter, setHabitQuarter] = useState<Quarter>(getCurrentQuarter());
  const [habitYear, setHabitYear] = useState(new Date().getFullYear());
  const [habitFrequency, setHabitFrequency] = useState(3);
  const [habitStreakTarget, setHabitStreakTarget] = useState(13);
  const [habitTasks, setHabitTasks] = useState<HabitTaskDraft[]>([]);

  // Project form
  const [projName, setProjName] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projQuarter, setProjQuarter] = useState<Quarter>(getCurrentQuarter());
  const [projYear, setProjYear] = useState(new Date().getFullYear());
  const [projDueDate, setProjDueDate] = useState('');
  const [milestones, setMilestones] = useState<MilestoneDraft[]>([
    { name: '', targetWeekDate: '', tasks: [] },
  ]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const { data: identities = [], isLoading: identitiesLoading } = useQuery({
    queryKey: ['identities', user?.uid],
    queryFn: () => getIdentities(user!.uid),
    enabled: !!user,
  });

  // Auto-switch to create mode when no identities exist
  useEffect(() => {
    if (!identitiesLoading && identities.length === 0) {
      setIdentityMode('create');
    }
  }, [identities, identitiesLoading]);

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-black border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const totalSteps = commitmentType === 'project' ? 6 : 5;
  const isFinalStep =
    (commitmentType === 'habit' && step === 5) ||
    (commitmentType === 'project' && step === 6);

  const getStepTitle = () => {
    if (step === 1) return 'Your Identity';
    if (step === 2) return 'What are you building?';
    if (commitmentType === 'habit') {
      return (['', '', '', 'Habit Details', 'Prep Tasks & Resources', 'Review & Save'] as const)[step];
    }
    return (['', '', '', 'Project Details', 'Milestones', 'Tasks', 'Review & Save'] as const)[step];
  };

  const canProceed = (): boolean => {
    switch (step) {
      case 1:
        return identityMode === 'select' ? !!selectedIdentityId : newName.trim().length > 0;
      case 2:
        return commitmentType !== null;
      case 3:
        if (commitmentType === 'habit') return habitName.trim().length > 0;
        return projName.trim().length > 0 && projDueDate.length > 0;
      case 4:
        if (commitmentType === 'project') {
          return milestones.some((m) => m.name.trim() && m.targetWeekDate);
        }
        return true;
      default:
        return true;
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      let identityId = selectedIdentityId;
      if (identityMode === 'create') {
        const identity = await createIdentity(user.uid, {
          name: newName.trim(),
          description: newDesc.trim(),
          color: newColor,
        });
        identityId = identity.id;
      }

      if (commitmentType === 'habit') {
        const habit = await createHabit(user.uid, {
          identityId,
          name: habitName.trim(),
          quarter: habitQuarter,
          year: habitYear,
          weeklyFrequency: habitFrequency,
          streakTarget: habitStreakTarget,
        });
        for (let i = 0; i < habitTasks.length; i++) {
          const t = habitTasks[i];
          if (t.description.trim()) {
            await createHabitTask(user.uid, {
              habitId: habit.id,
              description: t.description.trim(),
              type: t.type,
              url: t.url || undefined,
              order: i,
            });
          }
        }
        router.push(`/habit/${habit.id}`);
      } else {
        const project = await createProject(user.uid, {
          identityId,
          name: projName.trim(),
          description: projDesc.trim(),
          quarter: projQuarter,
          year: projYear,
          dueDate: new Date(projDueDate),
        });
        let order = 0;
        for (const m of milestones) {
          if (!m.name.trim() || !m.targetWeekDate) continue;
          const targetWeekDate = getWeekStart(new Date(m.targetWeekDate));
          const milestone = await createMilestone(user.uid, {
            projectId: project.id,
            identityId,
            name: m.name.trim(),
            targetWeekDate,
            order: order++,
          });
          for (let i = 0; i < m.tasks.length; i++) {
            const t = m.tasks[i];
            const desc = t.description.trim();
            if (desc) {
              await createTask(user.uid, {
                milestoneId: milestone.id,
                identityId,
                description: desc,
                scheduledDate: t.scheduledDate ? new Date(t.scheduledDate + 'T12:00:00') : undefined,
                order: i,
              });
            }
          }
        }
        router.push(`/project/${project.id}`);
      }
    } catch (e) {
      setError((e as Error).message ?? 'Something went wrong');
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-start justify-center pt-16 px-4 pb-16">
      <div className="w-full max-w-lg">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm text-gray-500">Step {step} of {totalSteps}</p>
            <button
              onClick={() => router.push('/')}
              className="text-sm text-gray-400 hover:text-gray-600 transition-colors"
            >
              Cancel
            </button>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">{getStepTitle()}</h1>
          <div className="mt-3 h-1.5 bg-gray-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-black rounded-full transition-all duration-300"
              style={{ width: `${(step / totalSteps) * 100}%` }}
            />
          </div>
        </div>

        {/* Step content */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">

          {/* ─── Step 1: Identity ─── */}
          {step === 1 && (
            <div className="space-y-5">
              {identities.length > 0 && (
                <div className="flex gap-2 p-1 bg-gray-100 rounded-lg">
                  <button
                    onClick={() => setIdentityMode('select')}
                    className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-colors ${
                      identityMode === 'select'
                        ? 'bg-white shadow-sm text-gray-900'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    Existing
                  </button>
                  <button
                    onClick={() => setIdentityMode('create')}
                    className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-colors ${
                      identityMode === 'create'
                        ? 'bg-white shadow-sm text-gray-900'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    New
                  </button>
                </div>
              )}

              {identityMode === 'select' && (
                <div>
                  {identitiesLoading ? (
                    <div className="flex justify-center py-6">
                      <div className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                    </div>
                  ) : identities.length === 0 ? (
                    <p className="text-sm text-gray-500 text-center py-4">
                      No identities yet.{' '}
                      <button
                        onClick={() => setIdentityMode('create')}
                        className="text-black font-medium underline"
                      >
                        Create one
                      </button>
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {identities.map((identity) => (
                        <button
                          key={identity.id}
                          onClick={() => setSelectedIdentityId(identity.id)}
                          className={`w-full flex items-center gap-3 p-3 rounded-lg border transition-colors text-left ${
                            selectedIdentityId === identity.id
                              ? 'border-black bg-gray-50'
                              : 'border-gray-200 hover:border-gray-300'
                          }`}
                        >
                          <div
                            className="w-3.5 h-3.5 rounded-full flex-shrink-0"
                            style={{ backgroundColor: identity.color }}
                          />
                          <div className="flex-1">
                            <p className="font-medium text-sm text-gray-900">{identity.name}</p>
                            {identity.description && (
                              <p className="text-xs text-gray-400 mt-0.5">{identity.description}</p>
                            )}
                          </div>
                          {selectedIdentityId === identity.id && (
                            <span className="text-black font-bold">✓</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {identityMode === 'create' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                    <input
                      type="text"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="e.g. Fitness, Creative Work"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
                      autoFocus
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Description{' '}
                      <span className="text-gray-400 font-normal">(optional)</span>
                    </label>
                    <input
                      type="text"
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                      placeholder="I am becoming someone who..."
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Color</label>
                    <div className="flex gap-2 flex-wrap">
                      {IDENTITY_COLORS.map((color) => (
                        <button
                          key={color}
                          onClick={() => setNewColor(color)}
                          className={`w-8 h-8 rounded-full transition-transform ${
                            newColor === color ? 'ring-2 ring-offset-2 ring-black scale-110' : ''
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ─── Step 2: Type fork ─── */}
          {step === 2 && (
            <div className="space-y-3">
              <p className="text-sm text-gray-500 mb-4">
                What kind of commitment are you adding?
              </p>
              <button
                onClick={() => setCommitmentType('habit')}
                className={`w-full flex items-start gap-4 p-4 rounded-lg border-2 transition-colors text-left ${
                  commitmentType === 'habit'
                    ? 'border-black bg-gray-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <span className="text-2xl">🔁</span>
                <div>
                  <p className="font-semibold text-gray-900">Habit</p>
                  <p className="text-sm text-gray-500 mt-0.5">
                    A recurring weekly commitment. Track consistency and build streaks.
                  </p>
                </div>
              </button>
              <button
                onClick={() => setCommitmentType('project')}
                className={`w-full flex items-start gap-4 p-4 rounded-lg border-2 transition-colors text-left ${
                  commitmentType === 'project'
                    ? 'border-black bg-gray-50'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <span className="text-2xl">🚀</span>
                <div>
                  <p className="font-semibold text-gray-900">Project</p>
                  <p className="text-sm text-gray-500 mt-0.5">
                    A time-boxed initiative with milestones and a due date.
                  </p>
                </div>
              </button>
            </div>
          )}

          {/* ─── Step 3H: Habit details ─── */}
          {step === 3 && commitmentType === 'habit' && (
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Habit name</label>
                <input
                  type="text"
                  value={habitName}
                  onChange={(e) => setHabitName(e.target.value)}
                  placeholder="e.g. Meditate, Run, Read"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Quarter</label>
                  <div className="flex gap-1.5">
                    {QUARTERS.map((q) => (
                      <button
                        key={q}
                        onClick={() => setHabitQuarter(q)}
                        className={`flex-1 py-2 text-xs font-medium rounded-lg border transition-colors ${
                          habitQuarter === q
                            ? 'bg-black text-white border-black'
                            : 'border-gray-200 text-gray-600 hover:border-gray-400'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Year</label>
                  <input
                    type="number"
                    value={habitYear}
                    onChange={(e) => setHabitYear(parseInt(e.target.value) || new Date().getFullYear())}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Weekly frequency —{' '}
                  <span className="font-normal text-gray-500">{habitFrequency}x per week</span>
                </label>
                <div className="flex gap-2">
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                    <button
                      key={n}
                      onClick={() => setHabitFrequency(n)}
                      className={`w-9 h-9 rounded-full text-sm font-medium transition-colors ${
                        habitFrequency === n
                          ? 'bg-black text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Streak target{' '}
                  <span className="text-gray-400 font-normal">(consecutive weeks)</span>
                </label>
                <input
                  type="number"
                  value={habitStreakTarget}
                  onChange={(e) =>
                    setHabitStreakTarget(Math.max(1, parseInt(e.target.value) || 1))
                  }
                  min={1}
                  max={52}
                  className="w-28 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
                />
                <p className="text-xs text-gray-400 mt-1">13 = full quarter</p>
              </div>
            </div>
          )}

          {/* ─── Step 3P: Project details ─── */}
          {step === 3 && commitmentType === 'project' && (
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Project name</label>
                <input
                  type="text"
                  value={projName}
                  onChange={(e) => setProjName(e.target.value)}
                  placeholder="e.g. Launch beta, Write the book"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description{' '}
                  <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <textarea
                  value={projDesc}
                  onChange={(e) => setProjDesc(e.target.value)}
                  placeholder="What does success look like?"
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent resize-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Quarter</label>
                  <div className="flex gap-1.5">
                    {QUARTERS.map((q) => (
                      <button
                        key={q}
                        onClick={() => setProjQuarter(q)}
                        className={`flex-1 py-2 text-xs font-medium rounded-lg border transition-colors ${
                          projQuarter === q
                            ? 'bg-black text-white border-black'
                            : 'border-gray-200 text-gray-600 hover:border-gray-400'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Year</label>
                  <input
                    type="number"
                    value={projYear}
                    onChange={(e) => setProjYear(parseInt(e.target.value) || new Date().getFullYear())}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Due date</label>
                <input
                  type="date"
                  value={projDueDate}
                  onChange={(e) => setProjDueDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
                />
              </div>
            </div>
          )}

          {/* ─── Step 4H: Prep tasks & resources ─── */}
          {step === 4 && commitmentType === 'habit' && (
            <div className="space-y-4">
              <p className="text-sm text-gray-500">
                Add prep tasks, checklist steps, or resources.{' '}
                <span className="text-gray-400">All optional — you can add more later.</span>
              </p>
              {habitTasks.map((task, i) => (
                <div key={i} className="flex gap-2 items-start">
                  <select
                    value={task.type}
                    onChange={(e) => {
                      const updated = [...habitTasks];
                      updated[i] = { ...updated[i], type: e.target.value as HabitTaskType };
                      setHabitTasks(updated);
                    }}
                    className="px-2 py-2 border border-gray-300 rounded-lg text-xs text-gray-600 focus:outline-none focus:ring-2 focus:ring-black"
                  >
                    <option value="prep">Prep</option>
                    <option value="checklist">Checklist</option>
                    <option value="resource">Resource</option>
                  </select>
                  <input
                    type="text"
                    value={task.description}
                    onChange={(e) => {
                      const updated = [...habitTasks];
                      updated[i] = { ...updated[i], description: e.target.value };
                      setHabitTasks(updated);
                    }}
                    placeholder={task.type === 'resource' ? 'Resource name' : 'Description'}
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
                  />
                  {task.type === 'resource' && (
                    <input
                      type="url"
                      value={task.url}
                      onChange={(e) => {
                        const updated = [...habitTasks];
                        updated[i] = { ...updated[i], url: e.target.value };
                        setHabitTasks(updated);
                      }}
                      placeholder="https://..."
                      className="w-36 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
                    />
                  )}
                  <button
                    onClick={() => setHabitTasks(habitTasks.filter((_, idx) => idx !== i))}
                    className="mt-2 text-gray-400 hover:text-red-500 transition-colors text-sm"
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button
                onClick={() =>
                  setHabitTasks([...habitTasks, { description: '', type: 'prep', url: '' }])
                }
                className="text-sm text-blue-600 hover:text-blue-700 font-medium"
              >
                + Add task
              </button>
            </div>
          )}

          {/* ─── Step 4P: Milestones ─── */}
          {step === 4 && commitmentType === 'project' && (
            <div className="space-y-4">
              <p className="text-sm text-gray-500">
                Break your project into milestones. Assign each one a target week.
              </p>
              {milestones.map((m, i) => (
                <div key={i} className="p-4 rounded-lg border border-gray-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                      Milestone {i + 1}
                    </p>
                    {milestones.length > 1 && (
                      <button
                        onClick={() => setMilestones(milestones.filter((_, idx) => idx !== i))}
                        className="text-xs text-gray-400 hover:text-red-500 transition-colors"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={m.name}
                    onChange={(e) => {
                      const updated = [...milestones];
                      updated[i] = { ...updated[i], name: e.target.value };
                      setMilestones(updated);
                    }}
                    placeholder="e.g. Design mockups complete"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
                  />
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Target week</label>
                    <input
                      type="date"
                      value={m.targetWeekDate}
                      onChange={(e) => {
                        const updated = [...milestones];
                        updated[i] = { ...updated[i], targetWeekDate: e.target.value };
                        setMilestones(updated);
                      }}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
                    />
                  </div>
                </div>
              ))}
              <button
                onClick={() =>
                  setMilestones([...milestones, { name: '', targetWeekDate: '', tasks: [] }])
                }
                className="text-sm text-blue-600 hover:text-blue-700 font-medium"
              >
                + Add milestone
              </button>
            </div>
          )}

          {/* ─── Step 5P: Tasks per milestone ─── */}
          {step === 5 && commitmentType === 'project' && (
            <div className="space-y-4">
              <p className="text-sm text-gray-500">
                Add tasks to each milestone.{' '}
                <span className="text-gray-400">Optional — you can add more later.</span>
              </p>
              {milestones.map((m, i) => {
                if (!m.name.trim()) return null;
                return (
                  <div key={i} className="p-4 rounded-lg border border-gray-200 space-y-3">
                    <p className="text-sm font-medium text-gray-800">{m.name}</p>
                    {m.tasks.map((task, j) => (
                      <div key={j} className="flex gap-2 items-center">
                        <input
                          type="text"
                          value={task.description}
                          onChange={(e) => {
                            const updated = [...milestones];
                            updated[i].tasks[j] = { ...updated[i].tasks[j], description: e.target.value };
                            setMilestones(updated);
                          }}
                          placeholder="Task description"
                          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
                        />
                        <input
                          type="date"
                          value={task.scheduledDate}
                          onChange={(e) => {
                            const updated = [...milestones];
                            updated[i].tasks[j] = { ...updated[i].tasks[j], scheduledDate: e.target.value };
                            setMilestones(updated);
                          }}
                          className="px-2 py-2 border border-gray-300 rounded-lg text-xs text-gray-600 focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent"
                        />
                        <button
                          onClick={() => {
                            const updated = [...milestones];
                            updated[i].tasks = updated[i].tasks.filter((_, idx) => idx !== j);
                            setMilestones(updated);
                          }}
                          className="text-gray-400 hover:text-red-500 transition-colors flex-shrink-0"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                    <button
                      onClick={() => {
                        const updated = [...milestones];
                        updated[i].tasks = [...updated[i].tasks, { description: '', scheduledDate: '' }];
                        setMilestones(updated);
                      }}
                      className="text-xs text-blue-600 hover:text-blue-700 font-medium"
                    >
                      + Add task
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* ─── Step 5H / 6P: Review & Save ─── */}
          {isFinalStep && (
            <div className="space-y-4">
              <ReviewRow label="Identity">
                <IdentityChip
                  identities={identities}
                  mode={identityMode}
                  selectedId={selectedIdentityId}
                  newName={newName}
                  newColor={newColor}
                />
              </ReviewRow>

              {commitmentType === 'habit' && (
                <>
                  <ReviewRow label="Habit">{habitName}</ReviewRow>
                  <ReviewRow label="Quarter">{habitQuarter} {habitYear}</ReviewRow>
                  <ReviewRow label="Frequency">{habitFrequency}x / week</ReviewRow>
                  <ReviewRow label="Streak target">{habitStreakTarget} weeks</ReviewRow>
                  {habitTasks.filter((t) => t.description.trim()).length > 0 && (
                    <ReviewRow label="Tasks">
                      <ul className="space-y-1">
                        {habitTasks
                          .filter((t) => t.description.trim())
                          .map((t, i) => (
                            <li key={i} className="text-sm text-gray-700">
                              <span className="text-xs text-gray-400 uppercase mr-1">{t.type}</span>
                              {t.description}
                            </li>
                          ))}
                      </ul>
                    </ReviewRow>
                  )}
                </>
              )}

              {commitmentType === 'project' && (
                <>
                  <ReviewRow label="Project">{projName}</ReviewRow>
                  {projDesc && <ReviewRow label="Description">{projDesc}</ReviewRow>}
                  <ReviewRow label="Quarter">{projQuarter} {projYear}</ReviewRow>
                  <ReviewRow label="Due date">
                    {projDueDate ? format(new Date(projDueDate), 'MMM d, yyyy') : '—'}
                  </ReviewRow>
                  <ReviewRow label="Milestones">
                    <ul className="space-y-1">
                      {milestones
                        .filter((m) => m.name.trim())
                        .map((m, i) => {
                          const taskCount = m.tasks.filter((t) => t.description.trim()).length;
                          return (
                            <li key={i} className="text-sm text-gray-700">
                              {m.name}
                              {taskCount > 0 && (
                                <span className="text-gray-400 text-xs ml-1.5">
                                  {taskCount} task{taskCount !== 1 ? 's' : ''}
                                </span>
                              )}
                            </li>
                          );
                        })}
                    </ul>
                  </ReviewRow>
                </>
              )}
            </div>
          )}

          {error && (
            <p className="mt-4 text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between mt-6">
          {step > 1 ? (
            <button
              onClick={() => setStep(step - 1)}
              className="px-5 py-2.5 text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors"
            >
              ← Back
            </button>
          ) : (
            <div />
          )}

          {isFinalStep ? (
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-6 py-2.5 bg-black text-white text-sm font-medium rounded-lg hover:bg-gray-800 transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save →'}
            </button>
          ) : (
            <button
              onClick={() => setStep(step + 1)}
              disabled={!canProceed()}
              className="px-6 py-2.5 bg-black text-white text-sm font-medium rounded-lg hover:bg-gray-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Next →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Helpers ───

function ReviewRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-4">
      <span className="text-sm font-medium text-gray-500 w-28 flex-shrink-0">{label}</span>
      <span className="text-sm text-gray-900">{children}</span>
    </div>
  );
}

export default function SetupPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-black border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <SetupInner />
    </Suspense>
  );
}

function IdentityChip({
  identities,
  mode,
  selectedId,
  newName,
  newColor,
}: {
  identities: Identity[];
  mode: 'select' | 'create';
  selectedId: string;
  newName: string;
  newColor: string;
}) {
  const color = mode === 'create' ? newColor : identities.find((i) => i.id === selectedId)?.color;
  const name = mode === 'create' ? newName : identities.find((i) => i.id === selectedId)?.name;
  if (!name) return <span className="text-gray-400">—</span>;
  return (
    <span className="flex items-center gap-2">
      <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: color }} />
      {name}
    </span>
  );
}
