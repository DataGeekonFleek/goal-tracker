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
import { Identity } from '@/types';

const COLLECTION = 'identities';

function fromFirestore(snapshot: DocumentSnapshot): Identity {
  const data = snapshot.data()!;
  return {
    id: snapshot.id,
    userId: data.userId,
    name: data.name,
    description: data.description,
    color: data.color,
    isArchived: data.isArchived,
    createdAt: data.createdAt?.toDate() ?? new Date(),
    updatedAt: data.updatedAt?.toDate() ?? new Date(),
  };
}

export async function createIdentity(
  userId: string,
  data: Pick<Identity, 'name' | 'description' | 'color'>
): Promise<Identity> {
  const docRef = await addDoc(collection(db, COLLECTION), {
    userId,
    name: data.name,
    description: data.description,
    color: data.color,
    isArchived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const snapshot = await getDoc(docRef);
  return fromFirestore(snapshot);
}

export async function getIdentities(userId: string): Promise<Identity[]> {
  const q = query(collection(db, COLLECTION), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map(fromFirestore)
    .filter((i) => !i.isArchived)
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

export async function getIdentity(id: string): Promise<Identity | null> {
  const snapshot = await getDoc(doc(db, COLLECTION, id));
  if (!snapshot.exists()) return null;
  return fromFirestore(snapshot);
}

export async function updateIdentity(
  id: string,
  data: Partial<Pick<Identity, 'name' | 'description' | 'color' | 'isArchived'>>
): Promise<void> {
  await updateDoc(doc(db, COLLECTION, id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}

export async function archiveIdentity(id: string): Promise<void> {
  await updateIdentity(id, { isArchived: true });
}
