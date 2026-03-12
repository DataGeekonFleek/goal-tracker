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
import { DayPlan } from '@/types';

const COLLECTION = 'dayPlans';

function fromFirestore(snapshot: DocumentSnapshot): DayPlan {
  const data = snapshot.data()!;
  return {
    id: snapshot.id,
    userId: data.userId,
    date: data.date?.toDate() ?? new Date(),
    notes: data.notes,
    createdAt: data.createdAt?.toDate() ?? new Date(),
    updatedAt: data.updatedAt?.toDate() ?? new Date(),
  };
}

export async function getDayPlan(userId: string, date: Date): Promise<DayPlan | null> {
  const q = query(collection(db, COLLECTION), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  const dateStr = date.toDateString();
  const match = snapshot.docs
    .map(fromFirestore)
    .find((p) => p.date.toDateString() === dateStr);
  return match ?? null;
}

export async function upsertDayPlan(
  userId: string,
  date: Date,
  notes: string
): Promise<DayPlan> {
  const existing = await getDayPlan(userId, date);

  if (existing) {
    await updateDoc(doc(db, COLLECTION, existing.id), {
      notes,
      updatedAt: serverTimestamp(),
    });
    return { ...existing, notes, updatedAt: new Date() };
  }

  const docRef = await addDoc(collection(db, COLLECTION), {
    userId,
    date,
    notes,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const allDocs = await getDocs(query(collection(db, COLLECTION), where('userId', '==', userId)));
  const created = allDocs.docs.map(fromFirestore).find((p) => p.id === docRef.id);
  return created!;
}
