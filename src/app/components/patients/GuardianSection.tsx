import React, { useState, useEffect } from 'react';
import { P } from '../../utils/palette';
import { Search, Link2, X } from 'lucide-react';
import { Card, Inp, Sel } from '../common/SharedUI';
import { listPatients, getPatient } from '../../../lib/services/patients.service';
import type { Patient } from '../../../types';

interface GuardianSectionProps {
  guardianName: string;
  guardianRelation: string;
  guardianPatientId: string;
  guardianPatientRefId: string;
  onChange: (
    field: 'guardianName' | 'guardianRelation' | 'guardianPatientId' | 'guardianPatientRefId',
    value: string,
  ) => void;
  excludePatientId?: string;
}

export function GuardianSection({
  guardianName,
  guardianRelation,
  guardianPatientId,
  guardianPatientRefId,
  onChange,
  excludePatientId,
}: GuardianSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState<Patient[]>([]);
  const [searching, setSearching] = useState(false);
  const [linkedPatient, setLinkedPatient] = useState<Patient | null>(null);
  const [showDropdown, setShowDropdown] = useState(false);

  useEffect(() => {
    if (!guardianPatientId) {
      setLinkedPatient(null);
      return;
    }
    if (linkedPatient?.id === guardianPatientId) return;
    getPatient(guardianPatientId)
      .then(setLinkedPatient)
      .catch(() => setLinkedPatient(null));
  }, [guardianPatientId]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const { patients } = await listPatients({ search: q, pageSize: 200 });
        if (!cancelled) {
          setResults(
            patients
              .filter(p => p.id !== excludePatientId)
              .slice(0, 6),
          );
          setShowDropdown(true);
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [searchQuery, excludePatientId]);

  const handleSelect = (p: Patient) => {
    onChange('guardianPatientId', p.id);
    onChange('guardianPatientRefId', p.patientRefId || '');
    if (!guardianName.trim()) {
      onChange('guardianName', p.name);
    }
    setLinkedPatient(p);
    setSearchQuery('');
    setResults([]);
    setShowDropdown(false);
  };

  const handleUnlink = () => {
    onChange('guardianPatientId', '');
    onChange('guardianPatientRefId', '');
    setLinkedPatient(null);
  };

  return (
    <Card>
      <div style={{ padding: '14px 20px', borderBottom: `1px solid ${P.border}` }}>
        <span style={{ fontSize: 14, fontWeight: 500, color: P.textPrimary }}>Guardian</span>
      </div>
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <Inp
            label="Guardian name"
            value={guardianName}
            onChange={v => onChange('guardianName', v)}
            placeholder="Full name"
          />
          <Sel
            label="Relationship"
            value={guardianRelation}
            onChange={v => onChange('guardianRelation', v)}
            placeholder="Select..."
            options={['Father', 'Mother', 'Spouse', 'Guardian', 'Self'].map(r => ({ value: r, label: r }))}
          />
        </div>

        <div>
          <div style={{ fontSize: 11, fontWeight: 500, color: P.textSecondary, marginBottom: 6, letterSpacing: '0.04em' }}>
            Link guardian profile (optional)
          </div>

          {guardianPatientId ? (
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '8px 12px', borderRadius: 8,
              background: P.violetLight, border: `1px solid ${P.violet}`,
              fontSize: 12, color: P.violetDark,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Link2 size={14} />
                <span style={{ fontWeight: 600 }}>{linkedPatient?.name || guardianName || 'Linked profile'}</span>
                {(linkedPatient?.patientRefId || guardianPatientRefId) && (
                  <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: 11 }}>
                    ({linkedPatient?.patientRefId || guardianPatientRefId})
                  </span>
                )}
                {linkedPatient?.mobile && (
                  <span style={{ color: P.textSecondary }}>· {linkedPatient.mobile}</span>
                )}
              </div>
              <button
                type="button"
                onClick={handleUnlink}
                title="Unlink guardian profile"
                style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: P.violetDark, display: 'flex', padding: 2,
                }}
              >
                <X size={14} />
              </button>
            </div>
          ) : (
            <div style={{ position: 'relative' }}>
              <div style={{
                height: 36, display: 'flex', alignItems: 'center',
                background: P.bgSunken, border: `1.5px solid ${P.border}`,
                borderRadius: 8, padding: '0 10px', gap: 8,
              }}>
                <Search size={14} color={P.textMuted} />
                <input
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  onFocus={() => { if (results.length > 0) setShowDropdown(true); }}
                  onBlur={() => setTimeout(() => setShowDropdown(false), 200)}
                  placeholder="Search existing patient by name or phone number..."
                  style={{
                    flex: 1, height: '100%', background: 'transparent',
                    border: 'none', outline: 'none', fontSize: 13,
                    color: P.textPrimary, fontFamily: 'inherit',
                  }}
                />
                {searching && <span style={{ fontSize: 11, color: P.textMuted }}>Searching...</span>}
              </div>

              {showDropdown && searchQuery.trim().length >= 2 && (
                <div style={{
                  position: 'absolute', left: 0, right: 0, top: 40, zIndex: 20,
                  background: P.bgSurface, border: `1px solid ${P.border}`,
                  borderRadius: 8, boxShadow: '0 8px 24px rgba(28,26,23,0.12)',
                  maxHeight: 200, overflowY: 'auto',
                }}>
                  {results.length === 0 ? (
                    <div style={{ padding: '10px 12px', fontSize: 12, color: P.textMuted }}>
                      {searching ? 'Searching...' : 'No matching patients found'}
                    </div>
                  ) : (
                    results.map(p => (
                      <div
                        key={p.id}
                        onMouseDown={() => handleSelect(p)}
                        style={{
                          padding: '9px 12px', cursor: 'pointer', fontSize: 13,
                          borderBottom: `1px solid ${P.bgSunken}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        }}
                        onMouseEnter={e => (e.currentTarget.style.background = P.bgSunken)}
                        onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                      >
                        <div>
                          <span style={{ fontWeight: 500, color: P.textPrimary }}>{p.name}</span>
                          {p.mobile && (
                            <span style={{ fontSize: 12, color: P.textSecondary, marginLeft: 8 }}>
                              {p.mobile}
                            </span>
                          )}
                        </div>
                        <span style={{ fontSize: 11, fontFamily: 'JetBrains Mono, monospace', color: P.textMuted }}>
                          {p.patientRefId}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
