import { startOfWeek, endOfWeek, format, parseISO, differenceInWeeks, addWeeks } from 'date-fns';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Utility for merging Tailwind CSS classes
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Get the start of the week (Monday) for a given date
 */
export function getWeekStart(date: Date = new Date()): Date {
  return startOfWeek(date, { weekStartsOn: 1 }); // 1 = Monday
}

/**
 * Get the end of the week (Sunday) for a given date
 */
export function getWeekEnd(date: Date = new Date()): Date {
  return endOfWeek(date, { weekStartsOn: 1 });
}

/**
 * Format a date as ISO week string (YYYY-Www)
 */
export function formatWeekISO(date: Date): string {
  return format(date, "RRRR-'W'II");
}

/**
 * Check if two dates are in the same week
 */
export function isSameWeek(date1: Date, date2: Date): boolean {
  const week1 = formatWeekISO(date1);
  const week2 = formatWeekISO(date2);
  return week1 === week2;
}

/**
 * Calculate if a streak is broken based on last completion date
 * Returns true if more than one week has passed without completion
 */
export function isStreakBroken(lastCompletedWeek: Date | undefined): boolean {
  if (!lastCompletedWeek) return true;
  
  const currentWeekStart = getWeekStart();
  const weeksSince = differenceInWeeks(currentWeekStart, lastCompletedWeek);
  
  // Streak is broken if we've missed more than 1 week
  return weeksSince > 1;
}

/**
 * Calculate consecutive weeks of success
 */
export function calculateStreak(
  weeklyProgressRecords: Array<{ weekStartDate: Date; wasSuccessful: boolean }>
): number {
  if (weeklyProgressRecords.length === 0) return 0;
  
  // Sort by date descending (most recent first)
  const sorted = [...weeklyProgressRecords].sort(
    (a, b) => b.weekStartDate.getTime() - a.weekStartDate.getTime()
  );
  
  let streak = 0;
  let expectedWeek = getWeekStart();
  
  for (const record of sorted) {
    if (!record.wasSuccessful) break;
    
    // Check if this record is for the expected week
    if (!isSameWeek(record.weekStartDate, expectedWeek)) break;
    
    streak++;
    expectedWeek = addWeeks(expectedWeek, -1);
  }
  
  return streak;
}

/**
 * Calculate percentage of successful weeks
 */
export function calculateSuccessPercentage(
  totalSuccessful: number,
  totalWeeks: number
): number {
  if (totalWeeks === 0) return 0;
  return Math.round((totalSuccessful / totalWeeks) * 100);
}

/**
 * Get a color from identity order (0-9)
 */
export const IDENTITY_COLORS = [
  '#FF6B6B', // Red
  '#4ECDC4', // Teal
  '#FFE66D', // Yellow
  '#A8E6CF', // Mint
  '#FF8B94', // Pink
  '#C7CEEA', // Lavender
  '#FFDAC1', // Peach
  '#B4A7D6', // Purple
  '#FFB6B9', // Rose
  '#95E1D3', // Aqua
];

export function getIdentityColor(order: number): string {
  return IDENTITY_COLORS[order % IDENTITY_COLORS.length];
}
