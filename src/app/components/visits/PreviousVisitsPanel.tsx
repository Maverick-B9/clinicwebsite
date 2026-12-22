import React, { useState, useEffect } from 'react';
import { P } from '../../utils/palette';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { listVisits } from '../../../lib/services/visits.service';
import { listDiagnoses } from '../../../lib/services/diagnoses.service';
import { listPrescriptionItems } from '../../../lib/services/prescriptions.service';
import { getDocs, collection, query, orderBy } from 'firebase/firestore';
import { db } from '../../../lib/firebase';
import { listVitalInvestigationNotesByVisit, toRoman } from '../../../lib/services/vitalsInvestigations.service';
import type { Visit, Diagnosis, PrescriptionItem } from '../../../types';
import { useIsMobile } from '../ui/use-mobile';

// Strip leading "Dr." / "Dr " prefix to avoid "Dr. Dr. Foo"
function displayDoctor(name: string): string {
  return name.replace(/^Dr\.?\s+/i, '').trim();
}

interface SymptomNoteRow {
  symptomNumber: number;
  symptomLabel: string;
  notes: string;
}

interface VitalInvestigationRow {
  itemNumber: number;
  itemLabel: string;
  notes: string;
}

interface VisitSummary {
  visit: Visit;
  diagnoses: Diagnosis[];
  prescriptions: PrescriptionItem[];
  clinicalNotes: SymptomNoteRow[];
  vitalsInvestigations: VitalInvestigationRow[];
  expanded: boolean;
}

interface Props {
  patientId: string;
  currentVisitId?: string;
}

async function listSymptomNotesByVisit(patientId: string, visitId: string): Promise<SymptomNoteRow[]> {
  const snap = await getDocs(
    query(
      collection(db, 'patients', patientId, 'symptomNotes'),
      orderBy('symptomNumber', 'asc'),
    ),
  );
  return snap.docs
    .map(d => d.data() as any)
    .filter(d => d.visitId === visitId && d.noteCategory !== 'VITAL_INVESTIGATION')
    .map(d => ({
      symptomNumber: d.symptomNumber,
      symptomLabel: d.symptomLabel,
      notes: d.notes,
    }));
}

async function loadVisitDetail(patientId: string, visit: Visit): Promise<{ diagnoses: Diagnosis[]; prescriptions: PrescriptionItem[]; clinicalNotes: SymptomNoteRow[]; vitalsInvestigations: VitalInvestigationRow[] }> {
  const [dx, rx, cn, vi] = await Promise.all([
    listDiagnoses(patientId, visit.id),
    listPrescriptionItems(patientId, visit.id),
    listSymptomNotesByVisit(patientId, visit.id),
    listVitalInvestigationNotesByVisit(patientId, visit.id),
  ]);
  return { diagnoses: dx, prescriptions: rx, clinicalNotes: cn, vitalsInvestigations: vi };
}

export function PreviousVisitsPanel({ patientId, currentVisitId }: Props) {
  const isMobile = useIsMobile();
  const [summaries, setSummaries] = useState<VisitSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const visits = await listVisits(patientId);
      const previous = visits.filter(v => v.id !== currentVisitId && !v.isDraft);
      const loaded: VisitSummary[] = await Promise.all(
        previous.map(async (visit, i) => {
          if (i === 0) {
            const detail = await loadVisitDetail(patientId, visit);
            return { visit, ...detail, expanded: true };
          }
          return { visit, diagnoses: [], prescriptions: [], clinicalNotes: [], vitalsInvestigations: [], expanded: false };
        })
      );
      setSummaries(loaded);
      setLoading(false);
    }
    load();
  }, [patientId, currentVisitId]);

  const toggleExpand = async (index: number) => {
    const summary = summaries[index];
    if (!summary.expanded && summary.diagnoses.length === 0 && summary.clinicalNotes.length === 0 && summary.vitalsInvestigations.length === 0) {
      const detail = await loadVisitDetail(patientId, summary.visit);
      setSummaries(prev => prev.map((s, i) =>
        i === index ? { ...s, ...detail, expanded: true } : s
      ));
    } else {
      setSummaries(prev => prev.map((s, i) =>
        i === index ? { ...s, expanded: !s.expanded } : s
      ));
    }
  };

  if (loading || summaries.length === 0) return null;

  return (
    <div style={{
      background: P.bgSurface, border: `1px solid ${P.border}`,
      borderRadius: 12, marginBottom: 20,
      boxShadow: '0 1px 3px rgba(28,26,23,0.04)',
    }}>
      <div style={{
        padding: '14px 20px', borderBottom: `1px solid ${P.border}`,
        fontSize: 14, fontWeight: 500, color: P.textPrimary,
      }}>
        Previous Visits
        <span style={{ fontSize: 11, color: P.textMuted, marginLeft: 8, fontWeight: 400 }}>
          Latest first
        </span>
      </div>

      <div style={{ maxHeight: 560, overflowY: 'auto' }}>
        {summaries.map((s, index) => (
          <div key={s.visit.id} style={{
            borderBottom: index < summaries.length - 1 ? `1px solid ${P.border}` : 'none',
          }}>
            <div
              onClick={() => toggleExpand(index)}
              style={{
                padding: '12px 20px', display: 'flex', alignItems: 'center',
                gap: 12, cursor: 'pointer',
                background: s.expanded ? P.bgSunken : 'transparent',
                transition: 'background 0.15s',
              }}
              onMouseEnter={e => { if (!s.expanded) e.currentTarget.style.background = P.bgSunken; }}
              onMouseLeave={e => { if (!s.expanded) e.currentTarget.style.background = 'transparent'; }}
            >
              <div style={{
                width: 36, height: 36, borderRadius: 8, background: P.bgSunken,
                border: `1px solid ${P.border}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 11, fontWeight: 600, color: P.textSecondary, flexShrink: 0,
              }}>
                #{s.visit.visitNumber}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: P.textPrimary }}>
                  {s.visit.visitDate || (s.visit.createdAt?.toDate
                    ? s.visit.createdAt.toDate().toLocaleDateString('en-IN')
                    : '-')}
                </div>
                <div style={{ fontSize: 11, color: P.textMuted, marginTop: 1, flexWrap: 'wrap', display: 'flex', gap: 4 }}>
                  <span>Dr. {displayDoctor(s.visit.doctorName)}</span>
                  {s.visit.totalFee ? (
                    <>
                      <span style={{ color: P.border }}>·</span>
                      <span>
                        {s.visit.paidAmount != null && s.visit.paidAmount > 0 && s.visit.paidAmount < s.visit.totalFee
                          ? `Paid ₹${s.visit.paidAmount} / ₹${s.visit.totalFee}`
                          : `₹${s.visit.totalFee}`}
                      </span>
                    </>
                  ) : null}
                  {s.visit.paymentStatus ? (
                    <>
                      <span style={{ color: P.border }}>·</span>
                      <span style={{
                        color: s.visit.paymentStatus === 'PAID' ? P.sage
                          : s.visit.paymentStatus === 'PARTIAL' ? P.ochre
                          : P.sienna
                      }}>
                        {s.visit.paymentStatus}
                      </span>
                    </>
                  ) : null}
                </div>
              </div>
              {s.expanded ? <ChevronUp size={16} color={P.textMuted} /> : <ChevronDown size={16} color={P.textMuted} />}
            </div>

            {s.expanded && (
              <div style={{ padding: '0 20px 16px' }}>
                {/* Diagnoses + Prescription row */}
                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 16, marginBottom: 14 }}>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 500, color: P.textMuted, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
                      Diagnoses
                    </div>
                    {s.diagnoses.length === 0 ? (
                      <div style={{ fontSize: 12, color: P.textMuted }}>None recorded</div>
                    ) : (
                      s.diagnoses.map(d => (
                        <div key={d.id} style={{ fontSize: 13, color: P.textPrimary, marginBottom: 3 }}>
                          <span style={{ fontSize: 10, color: P.textMuted, marginRight: 4 }}>{d.type}</span>
                          {d.text}
                        </div>
                      ))
                    )}
                  </div>

                  <div>
                    <div style={{ fontSize: 11, fontWeight: 500, color: P.textMuted, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>
                      Prescription
                    </div>
                    {s.prescriptions.length === 0 ? (
                      <div style={{ fontSize: 12, color: P.textMuted }}>None recorded</div>
                    ) : (
                      s.prescriptions.map(rx => (
                        <div key={rx.id} style={{ fontSize: 13, color: P.textPrimary, marginBottom: 3, flexWrap: 'wrap', display: 'flex', gap: 4, alignItems: 'center' }}>
                          <span style={{ fontWeight: 500 }}>{rx.medicineName}</span>
                          {rx.potency && <span style={{ color: P.textMuted }}>{rx.potency}</span>}
                          {(rx as any).quantity && <span style={{ color: P.textMuted }}>· {(rx as any).quantity}</span>}
                          {rx.dosage && <span style={{ color: P.textMuted }}>· {rx.dosage}</span>}
                          {rx.repetition && <span style={{ color: P.textMuted }}>· {rx.repetition}</span>}
                          {rx.durationDays && <span style={{ color: P.textMuted }}>· {rx.durationDays}d</span>}
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Clinical Notes */}
                <div>
                  <div style={{ fontSize: 11, fontWeight: 500, color: P.textMuted, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>
                    Clinical Notes
                  </div>
                  {s.clinicalNotes.length === 0 ? (
                    <div style={{ fontSize: 12, color: P.textMuted }}>No clinical notes recorded for this visit.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {s.clinicalNotes.map((cn, ni) => (
                        <div key={ni} style={{ background: P.bgSunken, border: `1px solid ${P.border}`, borderRadius: 8, padding: '8px 12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                            <div style={{ width: 22, height: 22, borderRadius: '50%', background: P.sage, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 600, flexShrink: 0 }}>
                              {cn.symptomNumber}
                            </div>
                            <span style={{ fontSize: 12, fontWeight: 500, color: P.textPrimary }}>{cn.symptomLabel}</span>
                          </div>
                          <div style={{ fontSize: 12, color: P.textSecondary, paddingLeft: 30 }}>{cn.notes}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Vitals and Investigations */}
                {s.vitalsInvestigations.length > 0 && (
                  <div style={{ marginTop: 12 }}>
                    <div style={{ fontSize: 11, fontWeight: 500, color: P.textMuted, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>
                      Vitals &amp; Investigations
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {s.vitalsInvestigations.map((vi, vii) => (
                        <div key={vii} style={{ background: P.bgSunken, border: `1px solid ${P.border}`, borderRadius: 8, padding: '8px 12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                            <div style={{ minWidth: 22, height: 22, padding: '0 5px', borderRadius: 999, background: P.violet, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 600, flexShrink: 0 }}>
                              {toRoman(vi.itemNumber)}
                            </div>
                            <span style={{ fontSize: 12, fontWeight: 500, color: P.textPrimary }}>{vi.itemLabel}</span>
                          </div>
                          <div style={{ fontSize: 12, color: P.textSecondary, paddingLeft: 30 }}>{vi.notes}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Visit notes if any */}
                {s.visit.visitNotes && (
                  <div style={{ marginTop: 12 }}>
                    <div style={{ fontSize: 11, fontWeight: 500, color: P.textMuted, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Visit Notes</div>
                    <div style={{ fontSize: 12, color: P.textSecondary }}>{s.visit.visitNotes}</div>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
