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
import { Project } from '@/types';

const COLLECTION = 'projects';

function fromFirestore(snapshot: DocumentSnapshot): Project {
  const data = snapshot.data()!;
  return {
    id: snapshot.id,
    userId: data.userId,
    identityId: data.identityId,
    name: data.name,
    description: data.description,
    quarter: data.quarter,
    year: data.year,
    dueDate: data.dueDate?.toDate() ?? new Date(),
    status: data.status,
    createdAt: data.createdAt?.toDate() ?? new Date(),
    updatedAt: data.updatedAt?.toDate() ?? new Date(),
  };
}

export async function createProject(
  userId: string,
  data: Pick<Project, 'identityId' | 'name' | 'description' | 'quarter' | 'year' | 'dueDate'>
): Promise<Project> {
  const docRef = await addDoc(collection(db, COLLECTION), {
    userId,
    identityId: data.identityId,
    name: data.name,
    description: data.description,
    quarter: data.quarter,
    year: data.year,
    dueDate: data.dueDate,
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const snapshot = await getDoc(docRef);
  return fromFirestore(snapshot);
}

export async function getProjects(userId: string, identityId?: string): Promise<Project[]> {
  const q = query(collection(db, COLLECTION), where('userId', '==', userId));
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map(fromFirestore)
    .filter((p) => p.status !== 'archived' && (!identityId || p.identityId === identityId))
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}

export async function getProject(id: string): Promise<Project | null> {
  const snapshot = await getDoc(doc(db, COLLECTION, id));
  if (!snapshot.exists()) return null;
  return fromFirestore(snapshot);
}

export async function updateProject(
  id: string,
  data: Partial<Omit<Project, 'id' | 'createdAt'>>
): Promise<void> {
  await updateDoc(doc(db, COLLECTION, id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
}
