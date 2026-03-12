import {
  collection,
  doc,
  addDoc,
  updateDoc,
  getDocs,
  query,
  where,
  serverTimestamp,
  DocumentSnapshot,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { HabitLog } from '@/types';

const COLLECTION = 'habitLogs';

function fromFirestore(snapshot: DocumentSnapshot): HabitLog {
  const data = snapshot.data()!;
  return {
    id: snapshot.id,
    userId: data.userId,
    habitId: data.habitId,
    weekStartDate: data.weekStartDate?.toDate() ?? new Date(),
    occurrences: data.occurrences,
    scheduledDays: data.scheduledDays ?? [],
    wasSuccessful: data.wasSuccessful,
    createdAt: data.createdAt?.toDate() ?? new Date(),
    updatedAt: data.updatedAt?.toDate() ?? new Date(),
  };
}

export async function getHabitLogs(userId: string, habitId?: string): Promise<HabitLog[]> {
  const q = query(collection(db, COLLECTION), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map(fromFirestore)
    .filter((l) => !habitId || l.habitId === habitId)
    .sort((a, b) => b.weekStartDate.getTime() - a.weekStartDate.getTime());
}

export async function getHabitLogForWeek(
  userId: string,
  habitId: string,
  weekStartDate: Date
): Promise<HabitLog | null> {
  const q = query(collection(db, COLLECTION), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  const weekMs = weekStartDate.getTime();
  const match = snapshot.docs
    .map(fromFirestore)
    .find((l) => l.habitId === habitId && l.weekStartDate.getTime() === weekMs);
  return match ?? null;
}

export async function upsertHabitLog(
  userId: string,
  habitId: string,
  weekStartDate: Date,
  data: Partial<Pick<HabitLog, 'occurrences' | 'scheduledDays' | 'wasSuccessful'>>
): Promise<HabitLog> {
  const existing = await getHabitLogForWeek(userId, habitId, weekStartDate);

  if (existing) {
    await updateDoc(doc(db, COLLECTION, existing.id), {
      ...data,
      updatedAt: serverTimestamp(),
    });
    return { ...existing, ...data, updatedAt: new Date() };
  }

  const docRef = await addDoc(collection(db, COLLECTION), {
    userId,
    habitId,
    weekStartDate,
    occurrences: data.occurrences ?? 0,
    scheduledDays: data.scheduledDays ?? [],
    wasSuccessful: data.wasSuccessful ?? false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const snapshot = await getDocs(query(collection(db, COLLECTION), where('userId', '==', userId)));
  const created = snapshot.docs.map(fromFirestore).find((l) => l.id === docRef.id);
  return created!;
}

export async function incrementHabitOccurrence(
  userId: string,
  habitId: string,
  weekStartDate: Date,
  weeklyFrequency: number
): Promise<HabitLog> {
  const existing = await getHabitLogForWeek(userId, habitId, weekStartDate);
  const currentOccurrences = existing?.occurrences ?? 0;
  const newOccurrences = currentOccurrences + 1;
  return upsertHabitLog(userId, habitId, weekStartDate, {
    occurrences: newOccurrences,
    wasSuccessful: newOccurrences >= weeklyFrequency,
  });
}
