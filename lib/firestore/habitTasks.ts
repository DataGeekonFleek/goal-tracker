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
import { HabitTask } from '@/types';

const COLLECTION = 'habitTasks';

function fromFirestore(snapshot: DocumentSnapshot): HabitTask {
  const data = snapshot.data()!;
  return {
    id: snapshot.id,
    userId: data.userId,
    habitId: data.habitId,
    description: data.description,
    type: data.type,
    url: data.url ?? undefined,
    order: data.order,
    isArchived: data.isArchived,
    createdAt: data.createdAt?.toDate() ?? new Date(),
    updatedAt: data.updatedAt?.toDate() ?? new Date(),
  };
}

export async function createHabitTask(
  userId: string,
  data: Pick<HabitTask, 'habitId' | 'description' | 'type' | 'order'> & { url?: string }
): Promise<HabitTask> {
  const docRef = await addDoc(collection(db, COLLECTION), {
    userId,
    habitId: data.habitId,
    description: data.description,
    type: data.type,
    url: data.url ?? null,
    order: data.order,
    isArchived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const snapshot = await getDoc(docRef);
  return fromFirestore(snapshot);
}

export async function getHabitTasks(userId: string, habitId: string): Promise<HabitTask[]> {
  const q = query(collection(db, COLLECTION), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map(fromFirestore)
    .filter((t) => !t.isArchived && t.habitId === habitId)
    .sort((a, b) => a.order - b.order);
}

export async function getAllHabitTasks(userId: string): Promise<HabitTask[]> {
  const q = query(collection(db, COLLECTION), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map(fromFirestore)
    .filter((t) => !t.isArchived)
    .sort((a, b) => a.order - b.order);
}

export async function updateHabitTask(
  id: string,
  data: Partial<Pick<HabitTask, 'description' | 'type' | 'url' | 'order' | 'isArchived'>>
): Promise<void> {
  await updateDoc(doc(db, COLLECTION, id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

export async function archiveHabitTask(id: string): Promise<void> {
  await updateHabitTask(id, { isArchived: true });
}
