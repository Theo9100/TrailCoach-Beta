import React, { useEffect, useState } from 'react';
import { Plus, RotateCcw, Save, Timer, Trash2 } from 'lucide-react';
import { Button, Card, Field, RangeField, SectionTitle, Segmented, cx, inputClass } from './ui';
import { LEVELS, planSummary, totalWeeksFor, trainingZones } from '../lib/plan';
import { AgeField, CurrentVolumeFields, HealthAdvice } from './FitnessFields';
import { addDays, daysBetween, pace, toISODate } from '../lib/format';
import RaceGpxField, { trackToProfilePatch } from './RaceGpxField';
import VmaTest from './VmaTest';

const ZONE_COLORS = ['var(--type-recup)', 'var(--type-ef)', 'var(--type-cotes)', 'var(--phase-spe)', 'var(--type-vma)'];

export default function ProfileTab({ profile, onSave, onRestartWizard, onVmaTest }) {
  const [draft, setDraft] = useState(profile);
  const [testing, setTesting] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => { setDraft(profile); }, [profile]);

  const set = (patch) => { setDraft((d) => ({ ...d, ...patch })); setSaved(false); };
  const dirty = JSON.stringify(draft) !== JSON.stringify(profile);
  const dateDays = daysBetween(new Date(), draft.raceDate);
  const dateError = !draft.raceDate || daysBetween(draft.planStart, draft.raceDate) < 7 ? 'La course doit être après le début du programme.' : dateDays > 7 * 40 ? 'Date trop lointaine.' : null;
  const zones = trainingZones(draft);
  const peaks = dateError ? { peakKm: '–', peakDPlus: '–' } : planSummary(draft);
  const vma = Number(draft.vma);

  return (
    <div className="space-y-6">
      <SectionTitle
        title="Profil"
        action={<Button variant="ghost" size="sm" onClick={onRestartWizard}><RotateCcw className="h-4 w-4" /> Questionnaire</Button>}
      />

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 pt-5 sm:px-6">
          <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Vos zones</h3>
          <span className="text-xs font-bold text-muted tabular">VMA {String(draft.vma).replace('.', ',')} km/h · FC max {draft.fcMax} bpm</span>
        </div>
        <ul className="mt-3 grid grid-cols-1 border-t border-line md:grid-cols-5">
          {zones.map((z, i) => (
            <li key={z.id} className="flex items-center gap-3 border-b border-line px-5 py-2.5 last:border-b-0 md:block md:border-b-0 md:border-r md:px-4 md:py-4 md:last:border-r-0">
              <span
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg font-display text-xs font-black text-white md:mb-2"
                style={{ background: ZONE_COLORS[i] }}
              >
                {z.id}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-extrabold leading-tight">{z.name}</div>
                <div className="text-xs text-muted">{z.feel}</div>
              </div>
              <div className="shrink-0 text-right text-xs font-bold tabular md:mt-2 md:text-left">
                <div>{z.pace}</div>
                <div className="text-muted">{z.hr}</div>
              </div>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line bg-sunken/40 px-5 py-3 text-xs sm:px-6">
          <span className="font-bold uppercase tracking-wider text-muted">Route</span>
          {[['10 km', 0.9], ['Semi', 0.85], ['Marathon', 0.8]].map(([label, pct]) => (
            <span key={label} className="font-bold tabular"><span className="text-muted">{label}</span> {pace(vma * pct)}/km</span>
          ))}
        </div>
      </Card>

      <div>
        <form
          onSubmit={(e) => { e.preventDefault(); if (!dateError) { onSave(draft); setSaved(true); } }}
          className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-start"
        >
          <Card className="space-y-5 p-5 sm:p-6">
            <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Coureur</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Prénom ou pseudo">
                <input className={inputClass} value={draft.name} onChange={(e) => set({ name: e.target.value })} />
              </Field>
              <div>
                <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">Niveau</span>
                <Segmented options={LEVELS.map((l) => ({ value: l, label: l }))} value={draft.level} onChange={(level) => set({ level })} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <RangeField label="VMA" unit="km/h" min={9} max={22} step={0.5} value={draft.vma} onChange={(v) => set({ vma: v })} />
              <RangeField label="FC max" unit="bpm" min={150} max={215} step={1} value={draft.fcMax} onChange={(v) => set({ fcMax: v })} />
            </div>
            <AgeField data={draft} set={set} />
            <button type="button" onClick={() => setTesting(true)} className="inline-flex items-center gap-1.5 text-xs font-bold text-accent hover:underline">
              <Timer className="h-3.5 w-3.5" /> Mesurer ma VMA (test de 6 min)
            </button>
            {testing && <VmaTest currentVma={draft.vma} onApply={(v) => set({ vma: v })} onRecord={onVmaTest} onClose={() => setTesting(false)} />}
          </Card>

          <Card className="space-y-5 p-5 sm:p-6">
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Forme au départ</h3>
              <p className="mt-1 text-sm text-muted">
                {draft.currentKm == null || draft.currentKm === ''
                  ? 'Non renseignée : volume standard pour votre niveau.'
                  : 'Le point de départ du plan.'}
              </p>
            </div>
            <CurrentVolumeFields data={draft} set={set} before />
            {draft.currentKm != null && draft.currentKm !== '' && (
              <button type="button" onClick={() => set({ currentKm: null, currentRuns: null })} className="text-xs font-bold text-muted underline-offset-2 hover:text-ink hover:underline">Utiliser le volume standard</button>
            )}
          </Card>

          <Card className="space-y-5 p-5 sm:p-6">
            <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Objectif</h3>
            <RaceGpxField
              track={draft.raceTrack}
              onLoad={(track) => set(trackToProfilePatch(track, draft.raceName))}
              onClear={() => set({ raceTrack: null })}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Course">
                <input className={inputClass} value={draft.raceName} onChange={(e) => set({ raceName: e.target.value })} />
              </Field>
              <Field label="Date" hint={dateError}>
                <input type="date" className={cx(inputClass, dateError && 'border-[color:var(--type-vma)]')} min={toISODate(addDays(draft.planStart, 7))} value={draft.raceDate} onChange={(e) => set({ raceDate: e.target.value })} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <RangeField label="Distance" unit="km" min={10} max={170} step={1} inputStep={0.1} value={draft.distance} onChange={(v) => set({ distance: v })} />
              <RangeField label="D+" unit="m" min={100} max={10000} step={50} inputStep={10} value={draft.elevation} onChange={(v) => set({ elevation: v })} />
            </div>
          </Card>

          <Card className="space-y-5 p-5 sm:p-6">
            <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Disponibilités</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <RangeField label="Séances / semaine" min={2} max={6} step={1} value={draft.sessionsPerWeek} onChange={(v) => set({ sessionsPerWeek: v })} />
              <div>
                <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">Sortie longue</span>
                <Segmented options={[{ value: 5, label: 'Samedi' }, { value: 6, label: 'Dimanche' }]} value={Number(draft.longRunDay)} onChange={(v) => set({ longRunDay: v })} />
              </div>
            </div>
            <div>
              <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">Renforcement chaque semaine</span>
              <Segmented options={[{ value: true, label: 'Oui' }, { value: false, label: 'Non' }]} value={draft.strength !== false} onChange={(v) => set({ strength: v })} />
            </div>
            {draft.strength !== false && (
              <div>
                <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">Difficulté</span>
                <Segmented
                  options={[{ value: 'auto', label: 'Progressive' }, { value: 'base', label: 'Bases' }, { value: 'avance', label: 'Avancée' }]}
                  value={draft.strengthLevel || 'auto'}
                  onChange={(v) => set({ strengthLevel: v })}
                />
                <p className="mt-1.5 text-xs text-muted">
                  {{ auto: 'Bases, puis travail sur une jambe, puis sauts.', base: 'Squats, fentes, planche tout du long.', avance: 'Fentes bulgares et sauts dès la semaine 1.' }[draft.strengthLevel || 'auto']}
                </p>
              </div>
            )}
          </Card>

          <Card className="space-y-4 p-5 sm:p-6 lg:col-span-2">
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Courses de préparation</h3>
              <p className="mt-1 text-sm text-muted">Elle remplace la sortie longue de sa semaine.</p>
            </div>
            {(draft.prepRaces || []).map((r, i) => {
              const upd = (patch) => set({ prepRaces: draft.prepRaces.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
              return (
                <div key={r.id} className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-sunken/40 p-3 sm:grid-cols-[1.4fr_1fr_0.7fr_0.7fr_auto] sm:items-end">
                  <Field label="Nom"><input className={inputClass} value={r.name} onChange={(e) => upd({ name: e.target.value })} /></Field>
                  <Field label="Date"><input type="date" className={inputClass} min={toISODate(addDays(draft.planStart, 0))} max={toISODate(addDays(draft.raceDate, -8))} value={r.date} onChange={(e) => upd({ date: e.target.value })} /></Field>
                  <Field label="Km"><input type="number" min="5" max="120" className={inputClass} value={r.distance} onChange={(e) => upd({ distance: Number(e.target.value) })} /></Field>
                  <Field label="D+ (m)"><input type="number" min="0" max="8000" step="50" className={inputClass} value={r.elevation} onChange={(e) => upd({ elevation: Number(e.target.value) })} /></Field>
                  <Button variant="ghost" size="sm" className="h-11" onClick={() => set({ prepRaces: draft.prepRaces.filter((_, k) => k !== i) })} aria-label="Supprimer cette course"><Trash2 className="h-4 w-4" /></Button>
                </div>
              );
            })}
            <Button
              variant="subtle"
              size="sm"
              onClick={() => set({ prepRaces: [...(draft.prepRaces || []), { id: `p${Date.now()}`, name: 'Course de préparation', date: toISODate(addDays(draft.raceDate, -35)), distance: Math.max(10, Math.round(draft.distance / 2)), elevation: Math.round(draft.elevation / 2 / 50) * 50 }] })}
            >
              <Plus className="h-4 w-4" /> Ajouter une course
            </Button>
          </Card>

          {/* Barre d'enregistrement : n'apparaît qu'en cas de modification (sinon elle masquait les champs) */}
          {(dirty || saved) && (
            <div className="glass rise sticky bottom-28 z-10 flex items-center gap-3 rounded-2xl p-3 md:bottom-4 lg:col-span-2">
              <div className="flex-1 text-xs font-semibold text-muted">
                {!dirty ? 'Profil enregistré, programme mis à jour.' : dateError || `Nouveau plan : ${totalWeeksFor(draft)} semaines, pic à ${peaks.peakKm} km / ${peaks.peakDPlus} m D+`}
              </div>
              {dirty && <Button variant="ghost" size="sm" onClick={() => setDraft(profile)}>Annuler</Button>}
              {dirty && <Button type="submit" size="sm" disabled={!!dateError}><Save className="h-4 w-4" /> Enregistrer</Button>}
            </div>
          )}
        </form>

        {!dateError && (
          <Card className="mt-6 p-5">
            <h3 className="mb-3 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Conseils</h3>
            <HealthAdvice profile={draft} />
          </Card>
        )}
      </div>
    </div>
  );
}
