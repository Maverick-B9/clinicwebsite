import {
  collection, addDoc, updateDoc, getDocs,
  query, where, serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import type { VitalInvestigationNote } from '../../types';

/** Convert a positive integer to uppercase Roman numerals (1 -> I, 4 -> IV, etc.) */
export function toRoman(num: number): string {
  if (!Number.isFinite(num) || num <= 0) return String(num);
  const numerals: [number, string][] = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
    [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let n = Math.floor(num);
  let result = '';
  for (const [value, symbol] of numerals) {
    while (n >= value) {
      result += symbol;
      n -= value;
    }
  }
  return result;
}

/** Get all unique vitals & investigations for a patient (sorted by itemNumber ascending) */
export async function listPatientVitalsInvestigations(
  patientId: string,
): Promise<{ number: number; label: string }[]> {
  const snap = await getDocs(collection(db, 'patients', patientId, 'symptomNotes'));
  const seen = new Map<number, string>();
  snap.docs.forEach(d => {
    const data = d.data();
    if (data.noteCategory !== 'VITAL_INVESTIGATION') return;
    const num = Number(data.itemNumber);
    if (!seen.has(num)) {
      seen.set(num, data.itemLabel || '');
    }
  });
  return Array.from(seen.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([number, label]) => ({ number, label }));
}

/** Get all notes for a specific vital/investigation number across all visits */
export async function getVitalInvestigationHistory(
  patientId: string,
  itemNumber: number,
): Promise<VitalInvestigationNote[]> {
  const snap = await getDocs(
    query(
      collection(db, 'patients', patientId, 'symptomNotes'),
      where('itemNumber', '==', itemNumber),
    ),
  );
  return snap.docs
    .map(d => ({ id: d.id, ...d.data() } as VitalInvestigationNote))
    .filter(n => n.noteCategory === 'VITAL_INVESTIGATION')
    .sort((a, b) => (a.visitNumber || 0) - (b.visitNumber || 0));
}

/** List all vital/investigation notes recorded for a specific visit */
export async function listVitalInvestigationNotesByVisit(
  patientId: string,
  visitId: string,
): Promise<{ itemNumber: number; itemLabel: string; notes: string }[]> {
  const snap = await getDocs(
    query(
      collection(db, 'patients', patientId, 'symptomNotes'),
      where('visitId', '==', visitId),
    ),
  );
  return snap.docs
    .map(d => d.data() as any)
    .filter(d => d.noteCategory === 'VITAL_INVESTIGATION')
    .sort((a, b) => (a.itemNumber || 0) - (b.itemNumber || 0))
    .map(d => ({
      itemNumber: d.itemNumber,
      itemLabel: d.itemLabel,
      notes: d.notes,
    }));
}

/** Add or update a vital/investigation note for the current visit (upsert by itemNumber + visitId) */
export async function saveVitalInvestigationNote(
  patientId: string,
  data: Omit<VitalInvestigationNote, 'id' | 'createdAt' | 'updatedAt' | 'noteCategory'>,
): Promise<VitalInvestigationNote> {
  const existingSnap = await getDocs(
    query(
      collection(db, 'patients', patientId, 'symptomNotes'),
      where('visitId', '==', data.visitId),
    ),
  );
  const existingDoc = existingSnap.docs.find(d => {
    const docData = d.data();
    return docData.noteCategory === 'VITAL_INVESTIGATION' && docData.itemNumber === data.itemNumber;
  });

  if (existingDoc) {
    const docRef = existingDoc.ref;
    await updateDoc(docRef, {
      itemLabel: data.itemLabel,
      notes: data.notes,
      updatedAt: serverTimestamp(),
    });
    return {
      id: docRef.id,
      noteCategory: 'VITAL_INVESTIGATION',
      ...data,
      createdAt: new Date() as any,
      updatedAt: new Date() as any,
    };
  }

  const payload = {
    noteCategory: 'VITAL_INVESTIGATION' as const,
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const docRef = await addDoc(
    collection(db, 'patients', patientId, 'symptomNotes'),
    payload,
  );
  return {
    id: docRef.id,
    ...payload,
    createdAt: new Date() as any,
    updatedAt: new Date() as any,
  };
}
