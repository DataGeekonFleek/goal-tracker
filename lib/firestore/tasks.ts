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
  deleteField,
  DocumentSnapshot,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Task } from '@/types';

const COLLECTION = 'tasks';

function fromFirestore(snapshot: DocumentSnapshot): Task {
  const data = snapshot.data()!;
  return {
    id: snapshot.id,
    userId: data.userId,
    milestoneId: data.milestoneId ?? undefined,
    identityId: data.identityId ?? undefined,
    description: data.description,
    status: data.status,
    scheduledDate: data.scheduledDate?.toDate() ?? undefined,
    completedAt: data.completedAt?.toDate() ?? undefined,
    order: data.order,
    createdAt: data.createdAt?.toDate() ?? new Date(),
    updatedAt: data.updatedAt?.toDate() ?? new Date(),
  };
}

export async function createTask(
  userId: string,
  data: Pick<Task, 'description' | 'order'> & { milestoneId?: string; identityId?: string; scheduledDate?: Date }
): Promise<Task> {
  const docRef = await addDoc(collection(db, COLLECTION), {
    userId,
    milestoneId: data.milestoneId ?? null,
    identityId: data.identityId ?? null,
    description: data.description,
    status: 'pending',
    scheduledDate: data.scheduledDate ?? null,
    completedAt: null,
    order: data.order,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const snapshot = await getDoc(docRef);
  return fromFirestore(snapshot);
}

export async function getTasks(userId: string, milestoneId?: string): Promise<Task[]> {
  const q = query(collection(db, COLLECTION), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map(fromFirestore)
    .filter((t) => t.status !== 'cancelled' && (!milestoneId || t.milestoneId === milestoneId))
    .sort((a, b) => a.order - b.order);
}

export async function getTasksForDate(userId: string, date: Date): Promise<Task[]> {
  const q = query(collection(db, COLLECTION), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  const dateStr = date.toDateString();
  return snapshot.docs
    .map(fromFirestore)
    .filter((t) => t.status !== 'cancelled' && t.scheduledDate?.toDateString() === dateStr)
    .sort((a, b) => a.order - b.order);
}

export async function getTask(id: string): Promise<Task | null> {
  const snapshot = await getDoc(doc(db, COLLECTION, id));
  if (!snapshot.exists()) return null;
  return fromFirestore(snapshot);
}

export async function updateTask(
  id: string,
  data: Partial<Omit<Task, 'id' | 'createdAt'>>
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  for (const [key, value] of Object.entries(data)) {
    payload[key] = value === undefined ? deleteField() : value;
  }
  await updateDoc(doc(db, COLLECTION, id), payload);
}

export async function completeTask(id: string): Promise<void> {
  await updateTask(id, { status: 'completed', completedAt: new Date() });
}

export async function rescheduleTask(id: string, newDate: Date): Promise<void> {
  await updateTask(id, { scheduledDate: newDate });
}
