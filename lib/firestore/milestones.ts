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
import { Milestone } from '@/types';

const COLLECTION = 'milestones';

function fromFirestore(snapshot: DocumentSnapshot): Milestone {
  const data = snapshot.data()!;
  return {
    id: snapshot.id,
    userId: data.userId,
    projectId: data.projectId,
    identityId: data.identityId,
    name: data.name,
    targetWeekDate: data.targetWeekDate?.toDate() ?? new Date(),
    scheduledDate: data.scheduledDate?.toDate() ?? undefined,
    isPriority: data.isPriority,
    status: data.status,
    order: data.order,
    createdAt: data.createdAt?.toDate() ?? new Date(),
    updatedAt: data.updatedAt?.toDate() ?? new Date(),
  };
}

export async function createMilestone(
  userId: string,
  data: Pick<Milestone, 'projectId' | 'identityId' | 'name' | 'targetWeekDate' | 'order'>
): Promise<Milestone> {
  const docRef = await addDoc(collection(db, COLLECTION), {
    userId,
    projectId: data.projectId,
    identityId: data.identityId,
    name: data.name,
    targetWeekDate: data.targetWeekDate,
    scheduledDate: null,
    isPriority: false,
    status: 'pending',
    order: data.order,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const snapshot = await getDoc(docRef);
  return fromFirestore(snapshot);
}

export async function getMilestones(userId: string, projectId?: string): Promise<Milestone[]> {
  const q = query(collection(db, COLLECTION), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map(fromFirestore)
    .filter((m) => !projectId || m.projectId === projectId)
    .sort((a, b) => a.order - b.order || a.targetWeekDate.getTime() - b.targetWeekDate.getTime());
}

export async function getMilestonesForWeek(userId: string, weekStartDate: Date): Promise<Milestone[]> {
  const q = query(collection(db, COLLECTION), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  const weekMs = weekStartDate.getTime();
  return snapshot.docs
    .map(fromFirestore)
    .filter((m) => m.status !== 'completed' && m.targetWeekDate.getTime() === weekMs)
    .sort((a, b) => a.order - b.order);
}

export async function getMilestone(id: string): Promise<Milestone | null> {
  const snapshot = await getDoc(doc(db, COLLECTION, id));
  if (!snapshot.exists()) return null;
  return fromFirestore(snapshot);
}

export async function updateMilestone(
  id: string,
  data: Partial<Omit<Milestone, 'id' | 'createdAt'>>
): Promise<void> {
  // Strip undefined values — Firestore rejects them
  const clean = Object.fromEntries(
    Object.entries(data).filter(([, v]) => v !== undefined)
  );
  await updateDoc(doc(db, COLLECTION, id), {
    ...clean,
    updatedAt: serverTimestamp(),
  });
}

export async function rolloverMilestone(id: string, newWeekDate: Date): Promise<void> {
  await updateDoc(doc(db, COLLECTION, id), {
    targetWeekDate: newWeekDate,
    scheduledDate: deleteField(),
    updatedAt: serverTimestamp(),
  });
}
