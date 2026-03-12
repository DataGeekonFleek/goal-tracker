export type Quarter = 'Q1' | 'Q2' | 'Q3' | 'Q4';

export interface Identity {
  id: string;
  userId: string;
  name: string;
  description: string;
  color: string;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Habit {
  id: string;
  userId: string;
  identityId: string;
  name: string;
  quarter: Quarter;
  year: number;
  weeklyFrequency: number;
  streakTarget: number;
  currentStreak: number;
  longestStreak: number;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type HabitTaskType = 'prep' | 'checklist' | 'resource';

export interface HabitTask {
  id: string;
  userId: string;
  habitId: string;
  description: string;
  type: HabitTaskType;
  url?: string;
  order: number;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface HabitLog {
  id: string;
  userId: string;
  habitId: string;
  weekStartDate: Date;
  occurrences: number;
  scheduledDays: string[];
  wasSuccessful: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type ProjectStatus = 'active' | 'completed' | 'archived';

export interface Project {
  id: string;
  userId: string;
  identityId: string;
  name: string;
  description: string;
  quarter: Quarter;
  year: number;
  dueDate: Date;
  status: ProjectStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type MilestoneStatus = 'pending' | 'in_progress' | 'completed';

export interface Milestone {
  id: string;
  userId: string;
  projectId: string;
  identityId: string;
  name: string;
  targetWeekDate: Date;
  scheduledDate?: Date;
  isPriority: boolean;
  status: MilestoneStatus;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

export type TaskStatus = 'pending' | 'completed' | 'cancelled';

export interface Task {
  id: string;
  userId: string;
  milestoneId?: string;
  identityId?: string;
  description: string;
  status: TaskStatus;
  scheduledDate?: Date;
  completedAt?: Date;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface DayPlan {
  id: string;
  userId: string;
  date: Date;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

export type ViewMode = 'daily' | 'weekly' | 'identities';
