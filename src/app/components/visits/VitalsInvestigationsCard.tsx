import React, { useState, useEffect } from 'react';
import { P } from '../../utils/palette';
import { Plus, ChevronDown, ChevronUp, History, X } from 'lucide-react';
import {
  toRoman,
  listPatientVitalsInvestigations,
  getVitalInvestigationHistory,
  listVitalInvestigationNotesByVisit,
  saveVitalInvestigationNote,
} from '../../../lib/services/vitalsInvestigations.service';
import { toast } from 'sonner';

interface Props {
  patientId: string;
  visitId: string | null;
  ensureVisitId?: () => Promise<string>;
  visitNumber: number;
  visitDate: string;
  readOnly?: boolean;
}

interface VitalInvestigationEntry {
  itemNumber: number;
  itemLabel: string;
  notes: string;
  isNew: boolean;
  showHistory: boolean;
  history: { visitNumber: number; visitDate: string; notes: string }[];
}

export function VitalsInvestigationsCard({
  patientId,
  visitId,
  ensureVisitId,
  visitNumber,
  visitDate,
  readOnly = false,
}: Props) {
  const [existingItems, setExistingItems] = useState<{ number: number; label: string }[]>([]);
  const [entries, setEntries] = useState<VitalInvestigationEntry[]>([]);
  const [nextNumber, setNextNumber] = useState(1);
  const [loading, setLoading] = useState(true);
  const [savingIndices, setSavingIndices] = useState<number[]>([]);
  const [savedIndices, setSavedIndices] = useState<number[]>([]);

  useEffect(() => {
    async function init() {
      try {
        const itemsPromise = listPatientVitalsInvestigations(patientId);
        const notesPromise = visitId
          ? listVitalInvestigationNotesByVisit(patientId, visitId)
          : Promise.resolve([]);
        const [items, existingNotes] = await Promise.all([itemsPromise, notesPromise]);

        setExistingItems(items);
        const maxNum = items.length > 0 ? Math.max(...items.map(i => i.number)) : 0;
        setNextNumber(maxNum + 1);

        if (existingNotes.length > 0) {
          setEntries(
            existingNotes.map(n => ({
              itemNumber: n.itemNumber,
              itemLabel: n.itemLabel,
              notes: n.notes,
              isNew: false,
              showHistory: false,
              history: [],
            })),
          );
        }
      } catch (err) {
        console.error('[VitalsInvestigationsCard] init error:', err);
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [patientId, visitId]);

  const addNewItem = () => {
    setEntries(prev => [
      ...prev,
      {
        itemNumber: nextNumber,
        itemLabel: '',
        notes: '',
        isNew: true,
        showHistory: false,
        history: [],
      },
    ]);
    setNextNumber(n => n + 1);
  };

  const addExistingItem = (item: { number: number; label: string }) => {
    if (entries.find(e => e.itemNumber === item.number)) return;
    setEntries(prev => [
      ...prev,
      {
        itemNumber: item.number,
        itemLabel: item.label,
        notes: '',
        isNew: false,
        showHistory: false,
        history: [],
      },
    ]);
  };

  const toggleHistory = async (index: number) => {
    const entry = entries[index];
    if (!entry.showHistory && entry.history.length === 0) {
      const history = await getVitalInvestigationHistory(patientId, entry.itemNumber);
      setEntries(prev =>
        prev.map((e, i) =>
          i === index
            ? {
                ...e,
                showHistory: true,
                history: history
                  .filter(h => h.visitId !== visitId)
                  .map(h => ({
                    visitNumber: h.visitNumber,
                    visitDate: h.visitDate,
                    notes: h.notes,
                  })),
              }
            : e,
        ),
      );
    } else {
      setEntries(prev =>
        prev.map((e, i) => (i === index ? { ...e, showHistory: !e.showHistory } : e)),
      );
    }
  };

  const updateEntry = (index: number, field: 'itemLabel' | 'notes', value: string) => {
    setEntries(prev => prev.map((e, i) => (i === index ? { ...e, [field]: value } : e)));
  };

  const saveEntry = async (index: number) => {
    const entry = entries[index];
    if (!entry.itemLabel.trim() || !entry.notes.trim()) {
      toast.error('Please enter both the vital/investigation name and value.');
      return;
    }

    setSavingIndices(prev => [...prev, index]);
    try {
      const vid = visitId ?? (ensureVisitId ? await ensureVisitId() : null);
      if (!vid) throw new Error('No visit ID');

      await saveVitalInvestigationNote(patientId, {
        itemNumber: entry.itemNumber,
        itemLabel: entry.itemLabel.trim(),
        patientId,
        visitId: vid,
        visitDate,
        visitNumber,
        notes: entry.notes,
      });

      setExistingItems(prev => {
        if (prev.some(i => i.number === entry.itemNumber)) return prev;
        return [...prev, { number: entry.itemNumber, label: entry.itemLabel.trim() }].sort(
          (a, b) => a.number - b.number,
        );
      });

      setSavedIndices(prev => [...prev, index]);
      setTimeout(() => setSavedIndices(prev => prev.filter(i => i !== index)), 2000);
    } catch (err: any) {
      console.error('[VitalsInvestigationsCard] saveEntry error:', err);
      toast.error(err?.code || err?.message || 'Failed to save vital/investigation');
    } finally {
      setSavingIndices(prev => prev.filter(i => i !== index));
    }
  };

  const removeEntry = (index: number) => {
    setEntries(prev => prev.filter((_, i) => i !== index));
  };

  if (loading) return null;

  return (
    <div
      style={{
        background: P.bgSurface,
        border: `1px solid ${P.border}`,
        borderRadius: 12,
        marginBottom: 20,
        boxShadow: '0 1px 3px rgba(28,26,23,0.04)',
      }}
    >
      <div
        style={{
          padding: '16px 20px',
          borderBottom: `1px solid ${P.border}`,
          borderTopLeftRadius: 12,
          borderTopRightRadius: 12,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div>
          <span style={{ fontSize: 14, fontWeight: 500, color: P.textPrimary }}>
            Vitals and Investigations
          </span>
          <span style={{ fontSize: 11, color: P.textMuted, marginLeft: 8 }}>
            Assign Roman numbers to compare vitals (BP, Pulse, Weight, Height) &amp; lab values (HB, RBS, Cholesterol) across visits
          </span>
        </div>
        {!readOnly && (
          <button
            type="button"
            onClick={addNewItem}
            style={{
              background: 'transparent',
              border: `1.5px solid ${P.border}`,
              color: P.textSecondary,
              padding: '4px 10px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 500,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              flexShrink: 0,
            }}
          >
            <Plus size={13} /> New vital / investigation
          </button>
        )}
      </div>

      {existingItems.length > 0 && !readOnly && (
        <div
          style={{
            padding: '10px 20px',
            borderBottom: `1px solid ${P.border}`,
            background: P.bgSunken,
          }}
        >
          <div style={{ fontSize: 11, color: P.textMuted, marginBottom: 6 }}>
            Vitals &amp; investigations from previous visits — click to record for this visit:
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {existingItems.map(item => {
              const added = !!entries.find(e => e.itemNumber === item.number);
              return (
                <button
                  key={item.number}
                  type="button"
                  onClick={() => addExistingItem(item)}
                  disabled={added}
                  style={{
                    padding: '3px 10px',
                    borderRadius: 999,
                    fontSize: 11,
                    fontWeight: 500,
                    border: `1.5px solid ${added ? P.violet : P.border}`,
                    background: added ? P.violetLight : 'transparent',
                    color: added ? P.violetDark : P.textSecondary,
                    cursor: added ? 'default' : 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  {toRoman(item.number)} — {item.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
        {entries.length === 0 && (
          <div style={{ textAlign: 'center', color: P.textMuted, fontSize: 13, padding: '20px 0' }}>
            {readOnly
              ? 'No vitals or investigations recorded for this visit.'
              : 'No vitals or investigations yet. Click "New vital / investigation" to add one, or select from previous visits above.'}
          </div>
        )}
        {entries.map((entry, index) => {
          const roman = toRoman(entry.itemNumber);
          return (
            <div
              key={index}
              style={{ border: `1px solid ${P.border}`, borderRadius: 8, overflow: 'hidden' }}
            >
              <div
                style={{
                  padding: '10px 14px',
                  background: P.bgSunken,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div
                  style={{
                    minWidth: 28,
                    height: 28,
                    padding: '0 6px',
                    borderRadius: 999,
                    background: P.violet,
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 12,
                    fontWeight: 600,
                    flexShrink: 0,
                  }}
                >
                  {roman}
                </div>
                {entry.isNew && !readOnly ? (
                  <input
                    value={entry.itemLabel}
                    onChange={e => updateEntry(index, 'itemLabel', e.target.value)}
                    placeholder="Name (e.g. BP, Pulse, Weight, Height, HB, RBS, Cholesterol)"
                    style={{
                      flex: 1,
                      height: 30,
                      padding: '0 8px',
                      background: P.bgSurface,
                      border: `1px solid ${P.border}`,
                      borderRadius: 6,
                      fontSize: 13,
                      color: P.textPrimary,
                      fontFamily: 'inherit',
                      outline: 'none',
                    }}
                  />
                ) : (
                  <span style={{ flex: 1, fontSize: 13, fontWeight: 500, color: P.textPrimary }}>
                    {entry.itemLabel}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => toggleHistory(index)}
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: P.textMuted,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 11,
                    fontFamily: 'inherit',
                  }}
                >
                  <History size={13} />
                  {entry.showHistory ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                  History
                </button>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => removeEntry(index)}
                    title="Remove from this view"
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: P.textMuted,
                      display: 'flex',
                      padding: 2,
                    }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {entry.showHistory && entry.history.length > 0 && (
                <div
                  style={{
                    padding: '10px 14px',
                    borderBottom: `1px solid ${P.border}`,
                    background: P.bgBase,
                  }}
                >
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 500,
                      color: P.textMuted,
                      marginBottom: 8,
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                    }}
                  >
                    Previous readings for {roman} ({entry.itemLabel})
                  </div>
                  {entry.history.map((h, hi) => (
                    <div
                      key={hi}
                      style={{
                        padding: '6px 0',
                        borderBottom: hi < entry.history.length - 1 ? `1px solid ${P.border}` : 'none',
                      }}
                    >
                      <div style={{ fontSize: 11, color: P.textMuted, marginBottom: 2 }}>
                        Visit #{h.visitNumber} — {h.visitDate}
                      </div>
                      <div style={{ fontSize: 13, color: P.textPrimary }}>{h.notes}</div>
                    </div>
                  ))}
                </div>
              )}
              {entry.showHistory && entry.history.length === 0 && (
                <div
                  style={{
                    padding: '8px 14px',
                    background: P.bgBase,
                    fontSize: 12,
                    color: P.textMuted,
                    borderBottom: `1px solid ${P.border}`,
                  }}
                >
                  No previous readings recorded for {roman}.
                </div>
              )}

              <div style={{ padding: '10px 14px' }}>
                <textarea
                  value={entry.notes}
                  onChange={e => updateEntry(index, 'notes', e.target.value)}
                  placeholder={`Reading / notes for ${roman} in this visit (e.g. 120/80 mmHg, 12.4 g/dL)...`}
                  rows={2}
                  readOnly={readOnly}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    background: P.bgSunken,
                    border: `1px solid ${P.border}`,
                    borderRadius: 6,
                    fontSize: 13,
                    color: P.textPrimary,
                    fontFamily: 'inherit',
                    outline: 'none',
                    resize: readOnly ? 'none' : 'vertical',
                    boxSizing: 'border-box',
                  }}
                />
                {!readOnly && (
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
                    <button
                      type="button"
                      onClick={() => saveEntry(index)}
                      disabled={savingIndices.includes(index)}
                      style={{
                        background: savedIndices.includes(index) ? '#10b981' : P.violet,
                        border: 'none',
                        color: '#fff',
                        padding: '6px 12px',
                        borderRadius: 6,
                        fontSize: 12,
                        fontWeight: 500,
                        cursor: savingIndices.includes(index) ? 'default' : 'pointer',
                        opacity: savingIndices.includes(index) ? 0.7 : 1,
                      }}
                    >
                      {savingIndices.includes(index)
                        ? 'Saving...'
                        : savedIndices.includes(index)
                        ? 'Saved ✓'
                        : 'Save'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
