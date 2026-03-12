import {
  collection,
  doc,
  addDoc,
  updateDoc,
  getDocs,
  getDoc,
  query,
  where,
  serverTimestamp,
  DocumentSnapshot,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Habit } from '@/types';

const COLLECTION = 'habits';

function fromFirestore(snapshot: DocumentSnapshot): Habit {
  const data = snapshot.data()!;
  return {
    id: snapshot.id,
    userId: data.userId,
    identityId: data.identityId,
    name: data.name,
    quarter: data.quarter,
    year: data.year,
    weeklyFrequency: data.weeklyFrequency,
    streakTarget: data.streakTarget,
    currentStreak: data.currentStreak,
    longestStreak: data.longestStreak,
    isArchived: data.isArchived,
    createdAt: data.createdAt?.toDate() ?? new Date(),
    updatedAt: data.updatedAt?.toDate() ?? new Date(),
  };
}

export async function createHabit(
  userId: string,
  data: Pick<Habit, 'identityId' | 'name' | 'quarter' | 'year' | 'weeklyFrequency' | 'streakTarget'>
): Promise<Habit> {
  const docRef = await addDoc(collection(db, COLLECTION), {
    userId,
    identityId: data.identityId,
    name: data.name,
    quarter: data.quarter,
    year: data.year,
    weeklyFrequency: data.weeklyFrequency,
    streakTarget: data.streakTarget,
    currentStreak: 0,
    longestStreak: 0,
    isArchived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const snapshot = await getDoc(docRef);
  return fromFirestore(snapshot);
}

export async function getHabits(userId: string, identityId?: string): Promise<Habit[]> {
  const q = query(collection(db, COLLECTION), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map(fromFirestore)
    .filter((h) => !h.isArchived && (!identityId || h.identityId === identityId))
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

export async function getHabit(id: string): Promise<Habit | null> {
  const snapshot = await getDoc(doc(db, COLLECTION, id));
  if (!snapshot.exists()) return null;
  return fromFirestore(snapshot);
}

export async function updateHabit(
  id: string,
  data: Partial<Omit<Habit, 'id' | 'createdAt'>>
): Promise<void> {
  await updateDoc(doc(db, COLLECTION, id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

export async function archiveHabit(id: string): Promise<void> {
  await updateHabit(id, { isArchived: true });
}
