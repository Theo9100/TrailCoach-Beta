import React, { useMemo, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Copy, Flag, Loader2, Mountain, MoveRight, Play, Route, Send, Share2, Sparkles, Timer, Watch } from 'lucide-react';
import { AnimatedNumber, Button, Card, Collapse, ProgressBar, SectionTitle, Segmented, Stat, TypeChip, cx } from './ui';
import { ADJUSTMENTS, PHASES, SESSION_TYPES } from '../lib/plan';
import { fingerprint, sendableSessions } from '../lib/intervals';
import { workoutToIntervalsText } from '../lib/workout';
import { planAdherence, scoreColor, scoreLabel } from '../lib/score';
import { CourseProfile, courseSummary } from './RaceGpxField';
import ExerciseFigure from './ExerciseFigure';
import RaceDay from './RaceDay';
import VmaTest from './VmaTest';
import StrengthPlayer from './StrengthPlayer';
import BonusLibrary, { BonusStrip } from './BonusLibrary';
import Recap, { PastPreparations } from './Recap';
import ShareModal from './ShareModal';
import { recapCard, sessionCard, weekCard } from '../lib/sharecard';
import { EXERCISES } from '../lib/exercises';
import { estimateVma } from '../lib/adapt';
import { addDays } from '../lib/format';
import { DAYS_SHORT, daysBetween, formatDuration, formatKm, formatLongDate, formatShortDate, toDate, toISODate } from '../lib/format';

export default function Dashboard({ profile, plan, viewWeek, setViewWeek, todayWeek, completions, toggleCompletion, adjustments, setAdjustment, activitiesById, intervals, syncInfo, onSendWeek, onConnectWatch, activities = [], moves = {}, onMove, onFeedback, raceSettings, setRaceSettings, gear, setGear, onApplyVma, fatigue, onDismissRecal, vmaTests = [], onVmaTest, raceResult, setRaceResult, history = [], onNewGoal, bonusLog = [], onBonusDone, onBonusRemove, view: savedView, setView: setSavedView }) {
  const week = plan[viewWeek - 1];
  const daysLeft = daysBetween(new Date(), profile.raceDate);
  const courseSession = plan[plan.length - 1]?.sessions.find((x) => x.type === 'COURSE');
  const raceDone = daysLeft < 0 || !!completions[courseSession?.id]?.done;
  const [localView, setLocalView] = useState(null);
  // La vue choisie (Bonus, Jour J, Suivi…) est gardée quand on passe sur un autre onglet puis revient
  const view = (setSavedView ? savedView : localView) ?? (raceDone ? 'recap' : 'plan');
  const setView = setSavedView || setLocalView;
  const [share, setShare] = useState(null);
  const shownView = (view === 'recap' && !raceDone) || (view === 'bonus' && raceDone) ? 'plan' : view;
  const today = toISODate(new Date());

  // Changement de semaine : la nouvelle semaine arrive du côté où l'on va, comme une page iOS
  const prevWeek = useRef(viewWeek);
  const slide = useRef('rise');
  if (prevWeek.current !== viewWeek) {
    slide.current = viewWeek > prevWeek.current ? 'slide-from-right' : 'slide-from-left';
    prevWeek.current = viewWeek;
  }
  // Balayer l'écran vers la gauche ou la droite pour passer d'une semaine à l'autre (téléphone)
  const swipe = useRef(null);
  const onTouchStart = (e) => {
    if (e.target.closest('input, [data-noswipe]')) return;
    const t = e.touches[0];
    swipe.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e) => {
    if (!swipe.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - swipe.current.x;
    const dy = t.clientY - swipe.current.y;
    swipe.current = null;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2) return;
    if (dx < 0 && viewWeek < plan.length) setViewWeek(viewWeek + 1);
    if (dx > 0 && viewWeek > 1) setViewWeek(viewWeek - 1);
  };

  const since = profile.createdAt || '';
  // Séances tombées avant la création du programme (plan créé en milieu de semaine) : hors suivi
  const beforeStart = (s) => !!since && s.date < since && !completions[s.id]?.done;
  const activeSessions = week.sessions.filter((s) => !beforeStart(s));
  const done = week.sessions.filter((s) => completions[s.id]?.done);
  const actual = done.reduce(
    (acc, s) => {
      const act = activitiesById[completions[s.id]?.activityId];
      acc.km += act ? act.distanceKm : s.km;
      acc.dplus += act ? act.dplus : s.dplus;
      return acc;
    },
    { km: 0, dplus: 0 },
  );
  const completion = activeSessions.length ? Math.round((done.length / activeSessions.length) * 100) : 0;
  const maxKm = Math.max(...plan.map((w) => w.targetKm), 1);
  const lastDay = toISODate(new Date(toDate(week.startDate).getTime() + 6 * 864e5));

  return (
    <div className="space-y-8">
      {/* En-tête objectif */}
      <Card className="relative overflow-hidden">
        <div className="topo topo-layer" />
        <div className="relative grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 p-5 sm:gap-6 sm:p-8 md:items-end">
          <div className="min-w-0">
            <div className="flex items-start gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
              <Flag className="mt-px h-3.5 w-3.5 shrink-0 text-accent" />
              <span>{profile.name ? `Objectif de ${profile.name}` : 'Objectif'} · {formatLongDate(profile.raceDate)}</span>
            </div>
            <h1 className="font-display mt-2 text-3xl sm:text-5xl font-black leading-[0.95] break-words">{profile.raceName}</h1>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold sm:gap-x-5">
              <span className="inline-flex items-center gap-1.5"><Route className="h-4 w-4 text-muted" />{String(profile.distance).replace('.', ',')} km</span>
              <span className="inline-flex items-center gap-1.5 text-accent"><Mountain className="h-4 w-4" />{profile.elevation} m D+</span>
              <span className="text-muted">{profile.level} · VMA {String(profile.vma).replace('.', ',')} km/h</span>
            </div>
          </div>
          <div className="flex items-end gap-6">
            <div className="text-right">
              <div className="font-display text-5xl sm:text-7xl font-black leading-none tabular text-accent">
                {daysLeft > 0 ? daysLeft : daysLeft === 0 ? 'J' : '✓'}
              </div>
              <div className="mt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted sm:text-xs">
                {daysLeft > 0 ? (daysLeft > 1 ? 'jours restants' : 'jour restant') : daysLeft === 0 ? "C'est aujourd'hui !" : 'Course terminée'}
              </div>
            </div>
          </div>
        </div>

        {profile.raceTrack && (
          <div className="relative border-t border-line">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 pt-4 sm:px-8">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Profil du parcours</span>
              <span className="text-xs font-semibold text-muted">{courseSummary(profile.raceTrack)}</span>
            </div>
            <CourseProfile track={profile.raceTrack} height={110} className="mt-2 max-sm:!h-[72px]" />
          </div>
        )}

        {/* Vue d'ensemble de la saison */}
        <div className="relative border-t border-line px-5 pb-5 pt-4 sm:px-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Plan complet · {plan.length} semaines</span>
            <div className="hidden flex-wrap gap-x-3 gap-y-1 text-[11px] font-bold text-muted sm:flex">
              {Object.values(PHASES).map((ph) => (
                <span key={ph.key} className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: ph.color }} />{ph.label}</span>
              ))}
            </div>
          </div>
          <div className="-mx-0.5 flex h-16 items-end sm:h-20" role="tablist" aria-label="Semaines du programme">
            {plan.map((w) => {
              const selected = w.number === viewWeek;
              return (
                <button
                  key={w.number}
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setViewWeek(w.number)}
                  title={`Semaine ${w.number} · ${PHASES[w.phase].label} · ${w.targetKm} km · ${w.targetDPlus} m D+`}
                  aria-label={`Semaine ${w.number}`}
                  className="group relative flex h-full min-w-0 flex-1 flex-col justify-end px-0.5"
                >
                  <span
                    className={cx('block w-full rounded-t-[3px] transition-all group-hover:opacity-100', selected ? 'opacity-100' : 'opacity-70')}
                    style={{
                      height: `${Math.max(10, (w.targetKm / maxKm) * 100)}%`,
                      background: w.isRaceWeek ? 'var(--accent)' : PHASES[w.phase].color,
                      opacity: w.isRecovery && !selected ? 0.4 : undefined,
                      outline: selected ? '2px solid rgb(var(--ink))' : 'none',
                      outlineOffset: '2px',
                    }}
                  />
                  {w.number === todayWeek && <span className="absolute -bottom-2 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-ink" />}
                </button>
              );
            })}
          </div>
          <WeekAxis count={plan.length} todayWeek={todayWeek} />
        </div>
      </Card>

      <Segmented
        className="mx-auto max-w-md"
        options={raceDone
          ? [{ value: 'recap', label: 'Bilan' }, { value: 'plan', label: 'Plan' }, { value: 'race', label: 'Jour J' }, { value: 'stats', label: 'Suivi' }]
          : [{ value: 'plan', label: 'Entraînement' }, { value: 'bonus', label: 'Bonus' }, { value: 'race', label: 'Jour J' }, { value: 'stats', label: 'Suivi' }]}
        value={shownView}
        onChange={setView}
      />

      {shownView === 'recap' && (
        <Recap
          profile={profile}
          plan={plan}
          completions={completions}
          activities={activities}
          raceSettings={raceSettings}
          raceResult={raceResult}
          setRaceResult={setRaceResult}
          history={history}
          onNewGoal={onNewGoal}
          onShare={(recap, finish) => setShare(recapCard(recap, finish))}
          bonusLog={bonusLog}
        />
      )}

      {share && <ShareModal data={share} onClose={() => setShare(null)} />}

      {shownView === 'bonus' && (
        <BonusLibrary
          profile={profile}
          plan={plan}
          week={week}
          todayWeek={todayWeek}
          setViewWeek={setViewWeek}
          adjustment={adjustments[week.number] || 'normal'}
          bonusLog={bonusLog}
          onDone={onBonusDone}
          onRemove={onBonusRemove}
        />
      )}

      {shownView === 'race' && <RaceDay profile={profile} settings={raceSettings} setSettings={setRaceSettings} gear={gear} setGear={setGear} activities={activities} />}

      {shownView === 'stats' && (
        <div className="stagger space-y-6">
          <AdherenceCard
            plan={plan}
            completions={completions}
            activities={activities}
            viewWeek={viewWeek}
            todayWeek={todayWeek}
            onSelectWeek={(n) => { setViewWeek(n); setView('plan'); }}
            since={profile.createdAt || ''}
          />
          <LoadChart plan={plan} completions={completions} activities={activities} activitiesById={activitiesById} todayWeek={todayWeek} />
          <VmaCard profile={profile} activities={activities} onApply={onApplyVma} tests={vmaTests} onRecord={onVmaTest} />
          {!raceDone && <PastPreparations history={history} />}
        </div>
      )}

      {/* Semaine sélectionnée */}
      {shownView === 'plan' && (
      <section key={viewWeek} className={cx(slide.current, 'space-y-5')} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {week.notes?.map((n) => (
          <div key={n.text} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/30 bg-accent/5 px-4 py-3 text-sm font-semibold">
            <span className="flex items-start gap-2"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" />{n.text}</span>
            {n.kind === 'recal' && <Button variant="ghost" size="sm" onClick={() => onDismissRecal(week.number)}>Garder la charge prévue</Button>}
          </div>
        ))}
        {fatigue && viewWeek === todayWeek && (adjustments[week.number] || 'normal') === 'normal' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold" style={{ borderColor: 'var(--type-cotes)', background: 'color-mix(in srgb, var(--type-cotes) 8%, transparent)' }}>
            <span>Vos dernières séances ont été éprouvantes{fatigue.avg ? ` (effort moyen ${String(fatigue.avg).replace('.', ',')} / 10)` : ''}. Alléger cette semaine ?</span>
            <Button variant="ghost" size="sm" onClick={() => setAdjustment(week.number, 'fatigued')}>Passer en mode Fatigué</Button>
          </div>
        )}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionTitle
            eyebrow={`${formatShortDate(week.startDate)} – ${formatShortDate(lastDay)}${viewWeek === todayWeek ? ' · semaine en cours' : ''}`}
            title={
              <span className="flex flex-wrap items-center gap-3">
                Semaine {week.number}
                <span className="rounded-md px-2 py-0.5 text-xs font-bold uppercase tracking-wider" style={{ color: week.phaseInfo.color, background: `color-mix(in srgb, ${week.phaseInfo.color} 14%, transparent)` }}>
                  {week.phaseInfo.label}
                </span>
                {week.isRecovery && <span className="rounded-md bg-sunken px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-muted">Assimilation</span>}
                {week.isRaceWeek && <span className="rounded-md bg-accent px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-white">Semaine de course</span>}
              </span>
            }
          />
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setShare(weekCard(week, { profile, completions, activitiesById }))} aria-label="Partager la semaine">
              <Share2 className="h-4 w-4" /> <span className="max-sm:hidden">Partager</span>
            </Button>
            <Button variant="ghost" size="sm" disabled={viewWeek <= 1} onClick={() => setViewWeek(viewWeek - 1)} aria-label="Semaine précédente">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            {viewWeek !== todayWeek && (
              <Button variant="subtle" size="sm" onClick={() => setViewWeek(todayWeek)}>Aujourd'hui</Button>
            )}
            <Button variant="ghost" size="sm" disabled={viewWeek >= plan.length} onClick={() => setViewWeek(viewWeek + 1)} aria-label="Semaine suivante">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <Card className="grid grid-cols-2 gap-5 p-5 sm:grid-cols-4">
          <Stat label="Volume" value={<AnimatedNumber value={actual.km} format={(v) => formatKm(v, 0)} />} unit={`/ ${week.targetKm} km`} />
          <Stat label="Dénivelé" value={<AnimatedNumber value={actual.dplus} />} unit={`/ ${week.targetDPlus} m`} accent />
          <Stat label="Temps estimé" value={formatDuration(week.targetMinutes)} />
          <div>
            <div className="flex items-baseline justify-between">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">Réalisé</span>
              <span className="font-display text-2xl font-extrabold tabular"><AnimatedNumber value={completion} /><span className="text-sm text-muted"> %</span></span>
            </div>
            <ProgressBar value={completion} className="mt-2" />
            <div className="mt-1.5 text-xs text-muted">{done.length} / {activeSessions.length} séances</div>
          </div>
        </Card>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 lg:hidden">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Ma forme cette semaine</span>
          <Segmented
            className="min-w-0 flex-1 basis-60"
            options={Object.entries(ADJUSTMENTS).map(([value, a]) => ({ value, label: a.label }))}
            value={adjustments[week.number] || 'normal'}
            onChange={(v) => setAdjustment(week.number, v)}
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="stagger space-y-3">
            {week.sessions.map((s) => (
              <SessionCard
                key={s.id}
                session={s}
                isToday={s.date === today}
                isPast={s.date < today}
                beforeStart={beforeStart(s)}
                completion={completions[s.id]}
                activity={activitiesById[completions[s.id]?.activityId]}
                onToggle={() => toggleCompletion(s.id)}
                vma={profile.vma}
                weekStart={week.startDate}
                onMove={(d) => onMove(s.id, d === (s.plannedDay ?? s.dayIndex) ? null : d)}
                onFeedback={(patch) => onFeedback(s.id, patch)}
                onShare={() => setShare(sessionCard(s, { profile, activity: activitiesById[completions[s.id]?.activityId], completion: completions[s.id] }))}
              />
            ))}
            <BonusStrip profile={profile} plan={plan} week={week} adjustment={adjustments[week.number] || 'normal'} bonusLog={bonusLog} onOpen={() => { setView('bonus'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
          </div>

          <aside className="space-y-4">
            <WatchSync
              key={week.number}
              week={week}
              profile={profile}
              intervals={intervals}
              sync={syncInfo?.[week.number]}
              onSend={onSendWeek}
              onConnect={onConnectWatch}
            />

            <Card className="p-5">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
                <Sparkles className="h-3.5 w-3.5" style={{ color: week.phaseInfo.color }} /> Objectif de la phase
              </div>
              <p className="mt-2 text-sm font-semibold leading-relaxed">{week.phaseInfo.goal}</p>
              {week.isRecovery && <p className="mt-2 text-sm text-muted">Semaine allégée pour assimiler la charge des semaines précédentes.</p>}
            </Card>

            <Card className="p-5 max-lg:hidden">
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Ajustement de la charge</div>
              <p className="mt-1 text-sm text-muted">Comment vous sentez-vous cette semaine ?</p>
              <Segmented
                className="mt-3"
                options={Object.entries(ADJUSTMENTS).map(([value, a]) => ({ value, label: a.label }))}
                value={adjustments[week.number] || 'normal'}
                onChange={(v) => setAdjustment(week.number, v)}
              />
              <p className="mt-2 text-xs font-semibold text-muted">{ADJUSTMENTS[adjustments[week.number] || 'normal'].hint}</p>
            </Card>

            <Card className="p-5">
              <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Répartition</div>
              <div className="mt-3 space-y-2.5">
                {week.sessions.map((s) => (
                  <div key={s.id} className="flex items-center gap-3 text-xs font-bold">
                    <span className="w-8 text-muted">{DAYS_SHORT[s.dayIndex]}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-sunken">
                      <div className="h-full rounded-full" style={{ width: `${Math.min(100, (s.km / Math.max(...week.sessions.map((x) => x.km))) * 100)}%`, background: SESSION_TYPES[s.type].color }} />
                    </div>
                    <span className="w-14 text-right tabular">{formatKm(s.km)} km</span>
                  </div>
                ))}
              </div>
            </Card>
          </aside>
        </div>
      </section>
      )}
    </div>
  );
}

function SessionCard({ session, isToday, isPast, beforeStart, completion, activity, onToggle, vma, weekStart, onMove, onFeedback, onShare }) {
  const [open, setOpen] = useState(isToday);
  const [moving, setMoving] = useState(false);
  const [player, setPlayer] = useState(null); // index de l'exercice de départ de la séance guidée
  const [justDone, setJustDone] = useState(false); // animation de la coche seulement au moment où l'on valide
  const movable = !['COURSE', 'PREPA'].includes(session.type) && !completion?.done;
  const info = SESSION_TYPES[session.type];
  const isDone = !!completion?.done;
  const d = toDate(session.date);

  return (
    <Card className={cx('relative overflow-hidden transition', isToday && 'ring-2 ring-accent/60', isDone && 'bg-sunken/40', beforeStart && 'opacity-60')}>
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: info.color }} />
      <div className="flex gap-4 p-4 pl-5 sm:p-5 sm:pl-6">
        <div className="w-11 shrink-0 text-center">
          <div className="text-[11px] font-bold uppercase text-muted">{DAYS_SHORT[session.dayIndex]}</div>
          <div className={cx('font-display text-2xl font-black leading-tight tabular', isPast && !isDone && 'text-muted')}>{d.getDate()}</div>
          {isToday && <div className="text-[9px] font-black uppercase tracking-wider text-accent">Auj.</div>}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <TypeChip type={session.type} info={info} />
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted">{session.zone}</span>
            {beforeStart && <span className="rounded bg-sunken px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted" title="Cette séance tombait avant la création de votre programme : elle ne compte pas dans le suivi.">Avant le début du programme</span>}
          </div>
          <h3 className={cx('mt-1.5 text-base font-extrabold leading-snug', isDone && 'line-through decoration-2 decoration-muted/50')}>{session.title}</h3>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-bold text-muted tabular">
            <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" />{formatDuration(session.durationMin)}</span>
            {session.km > 0 && <span className="inline-flex items-center gap-1"><Route className="h-3.5 w-3.5" />{formatKm(session.km)} km</span>}
            {session.moved && <span className="rounded bg-sunken px-1.5 py-0.5 text-[10px] uppercase tracking-wider">Déplacée</span>}
            {session.dplus > 0 && <span className="inline-flex items-center gap-1" style={{ color: 'var(--accent)' }}><Mountain className="h-3.5 w-3.5" />{session.dplus} m</span>}
          </div>

          {activity && (
            <div className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-lg bg-sunken px-2.5 py-1.5 text-xs font-bold">
              <span className="text-muted">GPX</span>
              <span className="tabular">{formatKm(activity.distanceKm)} km · {activity.dplus} m</span>
              {completion?.score != null && <><MoveRight className="h-3 w-3 text-muted" /><span style={{ color: 'var(--type-ef)' }}>{completion.score} % conforme</span></>}
            </div>
          )}

          {isDone && (
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-sunken/70 p-2.5">
              <div className="flex w-full items-center gap-1.5 sm:w-auto">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted">Effort</span>
                <div className="grid flex-1 grid-cols-10 gap-0.5 sm:flex sm:flex-none" role="group" aria-label="Effort ressenti de 1 à 10">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                    <button
                      key={n}
                      onClick={() => onFeedback({ rpe: completion?.rpe === n ? null : n })}
                      aria-pressed={completion?.rpe === n}
                      className={cx('h-7 min-w-0 rounded-md text-[11px] font-bold tabular transition sm:h-6 sm:w-6', completion?.rpe >= n ? 'text-white' : 'bg-surface text-muted hover:text-ink')}
                      style={completion?.rpe >= n ? { background: n >= 8 ? 'var(--type-vma)' : n >= 5 ? 'var(--type-cotes)' : 'var(--type-ef)' } : undefined}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-1">
                {[['fresh', 'En forme'], ['ok', 'Correct'], ['tired', 'Fatigué']].map(([k, label]) => (
                  <button
                    key={k}
                    onClick={() => onFeedback({ feel: completion?.feel === k ? null : k })}
                    aria-pressed={completion?.feel === k}
                    className={cx('rounded-md px-2 py-1 text-[11px] font-bold transition', completion?.feel === k ? 'bg-ink text-bg' : 'bg-surface text-muted hover:text-ink')}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {session.exercises && (
            <div className="mt-3">
              <Button size="sm" style={{ background: 'var(--type-renfo)', color: 'rgb(var(--bg))', boxShadow: 'none' }} onClick={() => setPlayer(0)}>
                <Play className="h-4 w-4" /> {isDone ? 'Refaire la séance guidée' : 'Lancer la séance guidée'}
              </Button>
            </div>
          )}
          {player != null && (
            <StrengthPlayer session={session} startAt={player} alreadyDone={isDone} onComplete={onToggle} onClose={() => setPlayer(null)} />
          )}

          <Collapse open={open}>
          {session.exercises && (
            <ul className="mt-4 space-y-2 border-t border-line pt-3">
              {session.exercises.map((e, i) => (
                <li key={e.id}>
                  <button onClick={() => setPlayer(i)} className="press-soft -mx-1.5 flex w-[calc(100%+0.75rem)] items-center gap-3 rounded-xl p-1.5 text-left hover:bg-sunken/60" title="Démarrer la séance guidée à cet exercice">
                    <ExerciseFigure id={e.id} size={104} className="max-sm:!h-[60px] max-sm:!w-[72px]" />
                    <span className="min-w-0">
                      <span className="block text-sm font-extrabold">{EXERCISES[e.id].name} <span className="ml-1 font-bold tabular" style={{ color: 'var(--type-renfo)' }}>{e.dose}</span></span>
                      <span className="block text-xs leading-relaxed text-muted">{EXERCISES[e.id].cue}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {(
            <ol className="mt-4 space-y-2 border-t border-line pt-3">
              {session.steps.map((st, i) => (
                <li key={i} className="grid grid-cols-[7rem_1fr] gap-3 text-sm max-sm:grid-cols-1 max-sm:gap-0.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted pt-0.5">{st.label}</span>
                  <span className="leading-relaxed">{st.detail}</span>
                </li>
              ))}
              {session.workout?.length > 0 && <WatchText text={workoutToIntervalsText(session.workout, Number(vma) || 14)} />}
            </ol>
          )}
          </Collapse>

          <button onClick={() => setOpen(!open)} className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-muted hover:text-ink" aria-expanded={open}>
            {open ? 'Masquer le détail' : 'Voir le détail'}
            <ChevronDown className={cx('h-3.5 w-3.5 transition', open && 'rotate-180')} />
          </button>
          {isDone && (
            <button onClick={onShare} className="ml-4 mt-3 inline-flex items-center gap-1 text-xs font-bold text-muted hover:text-ink">
              <Share2 className="h-3.5 w-3.5" /> Partager
            </button>
          )}
          {movable && (
            <button onClick={() => setMoving(!moving)} className="ml-4 mt-3 inline-flex items-center gap-1 text-xs font-bold text-muted hover:text-ink" aria-expanded={moving}>
              <CalendarDays className="h-3.5 w-3.5" /> Déplacer
            </button>
          )}
          {moving && movable && (
            <div className="rise mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Choisir un autre jour">
              {DAYS_SHORT.map((d, i) => (
                <button
                  key={d}
                  onClick={() => { onMove(i); setMoving(false); }}
                  className={cx('rounded-lg px-2.5 py-1.5 text-xs font-bold transition', i === session.dayIndex ? 'bg-ink text-bg' : 'bg-sunken text-muted hover:text-ink')}
                >
                  {d} {toDate(addDays(weekStart, i)).getDate()}
                </button>
              ))}
            </div>
          )}
        </div>

        {session.type !== 'COURSE' || isPast || isToday ? (
          <button
            onClick={() => { setJustDone(!isDone); onToggle(); }}
            aria-pressed={isDone}
            aria-label={isDone ? 'Marquer comme non réalisée' : 'Marquer comme réalisée'}
            className={cx(
              'press grid h-10 w-10 shrink-0 place-items-center rounded-full border-2',
              isDone ? 'border-transparent text-white' : 'border-line text-transparent hover:border-muted hover:text-muted',
              isDone && justDone && 'check-pop check-draw',
            )}
            style={isDone ? { background: 'var(--type-ef)' } : undefined}
          >
            <Check key={isDone && justDone ? 'drawn' : 'still'} className="h-5 w-5" strokeWidth={3} />
          </button>
        ) : null}
      </div>
    </Card>
  );
}

/** Repères sous le graphique des semaines : S1, la semaine en cours placée sous sa barre, la dernière. */
function WeekAxis({ count, todayWeek }) {
  const pos = ((todayWeek - 0.5) / count) * 100;
  const align = pos < 28 ? 'left' : pos > 72 ? 'right' : 'center';
  const style = align === 'left' ? { left: 0 } : align === 'right' ? { right: 0 } : { left: `${pos}%`, transform: 'translateX(-50%)' };
  return (
    <div className="relative mt-3 h-4 text-[10px] font-bold text-muted tabular">
      {align !== 'left' && <span className="absolute left-0">S1</span>}
      <span className="absolute whitespace-nowrap text-ink" style={style}>{align === 'left' ? '▲ ' : ''}Aujourd'hui : S{todayWeek}{align === 'right' ? ' ▲' : ''}</span>
      {align !== 'right' && <span className="absolute right-0">S{count}</span>}
    </div>
  );
}

function WatchText({ text }) {
  const [copied, setCopied] = useState(false);
  const [show, setShow] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { setShow(true); }
  };
  return (
    <li className="pt-2">
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => setShow(!show)} className="inline-flex items-center gap-1.5 rounded-lg bg-sunken px-2.5 py-1.5 text-xs font-bold text-muted hover:text-ink">
          <Watch className="h-3.5 w-3.5" /> {show ? 'Masquer la version montre' : 'Version montre'}
        </button>
        <button onClick={copy} className="inline-flex items-center gap-1.5 rounded-lg bg-sunken px-2.5 py-1.5 text-xs font-bold text-muted hover:text-ink">
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? 'Copié' : 'Copier (format Intervals.icu)'}
        </button>
      </div>
      {show && <pre className="mt-2 overflow-x-auto whitespace-pre-wrap rounded-lg bg-sunken p-3 font-mono text-[11px] leading-relaxed">{text}</pre>}
    </li>
  );
}

function WatchSync({ week, profile, intervals, sync, onSend, onConnect }) {
  const [state, setState] = useState({ status: 'idle' });
  const count = sendableSessions(week.sessions).length;
  const changed = sync && sync.fp !== fingerprint(profile, week.sessions);

  const send = async () => {
    setState({ status: 'loading', message: 'Connexion à Intervals.icu…' });
    try {
      const r = await onSend(week, (message) => setState({ status: 'loading', message }));
      setState({ status: 'success', message: `${r.sent} séance${r.sent > 1 ? 's' : ''} envoyée${r.sent > 1 ? 's' : ''}. Synchronisez votre montre pour les récupérer.` });
    } catch (e) {
      setState({ status: 'error', message: e.message });
    }
  };

  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
        <Watch className="h-3.5 w-3.5 text-accent" /> Ma montre
      </div>
      {!intervals ? (
        <>
          <p className="mt-2 text-sm text-muted">Envoyez vos séances sur votre Suunto, Garmin ou Coros grâce à Intervals.icu.</p>
          <Button variant="ghost" size="sm" className="mt-3" onClick={onConnect}>Connecter ma montre</Button>
        </>
      ) : count === 0 ? (
        <p className="mt-2 text-sm text-muted">Aucune séance à venir à envoyer pour cette semaine.</p>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted">
            {sync && !changed
              ? `Semaine envoyée le ${new Date(sync.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}.`
              : changed
                ? 'La semaine a changé depuis le dernier envoi (ajustement ou profil). Renvoyez-la pour mettre la montre à jour.'
                : `${count} séance${count > 1 ? 's' : ''} à venir prête${count > 1 ? 's' : ''} à envoyer.`}
          </p>
          <Button size="sm" className="mt-3 w-full" variant={sync && !changed ? 'ghost' : 'primary'} onClick={send} disabled={state.status === 'loading'}>
            {state.status === 'loading' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {sync ? 'Renvoyer la semaine' : 'Envoyer la semaine'}
          </Button>
          {state.status !== 'idle' && (
            <p className={cx('mt-2 text-xs font-semibold', state.status === 'loading' && 'text-muted')} style={state.status === 'error' ? { color: 'var(--type-vma)' } : state.status === 'success' ? { color: 'var(--type-ef)' } : undefined}>
              {state.message}
            </p>
          )}
        </>
      )}
    </Card>
  );
}

function Ring({ score, size = 96 }) {
  const r = 38;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 92 92" className="h-full w-full -rotate-90">
        <circle cx="46" cy="46" r={r} fill="none" stroke="rgb(var(--sunken))" strokeWidth="9" />
        {score != null && <circle cx="46" cy="46" r={r} fill="none" stroke={scoreColor(score)} strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - score / 100)} style={{ transition: 'stroke-dashoffset .6s ease' }} />}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div className="font-display text-3xl font-black leading-none tabular">{score ?? '–'}</div>
      </div>
    </div>
  );
}

function AdherenceCard({ plan, completions, activities, viewWeek, todayWeek, onSelectWeek, since }) {
  const { global, weeks } = useMemo(() => planAdherence(plan, completions, activities, since), [plan, completions, activities, since]);
  // Avant quelques séances, le score n'a pas de sens (100 après une seule séance cochée)
  const MIN_SESSIONS = 4;
  const early = !!global && global.past < MIN_SESSIONS;
  const parts = [
    { key: 'regularity', label: 'Régularité', hint: global ? `${global.done} / ${global.past} séances réalisées` : '', weight: '50 %' },
    { key: 'conformity', label: 'Conformité', hint: global?.conformity != null ? 'Écart moyen séance ↔ sortie' : 'Aucune sortie rattachée', weight: '30 %' },
    { key: 'volume', label: 'Volume', hint: global ? `${Math.round(global.actualKm)} km courus / ${Math.round(global.plannedKm)} km prévus` : '', weight: '20 %' },
  ];
  // Tant que le score global est en construction, les scores par semaine ne sont pas affichés non plus
  const shown = weeks.filter((w) => w.number <= todayWeek).map((w) => (early ? { ...w, score: null } : w));

  return (
    <Card className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] lg:items-center">
      <div className="flex items-center gap-4">
        <Ring score={early ? null : global?.score ?? null} />
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Suivi du plan</div>
          <div className="font-display text-xl font-extrabold leading-tight">{early ? 'Score en construction' : scoreLabel(global?.score ?? null)}</div>
          {early && <div className="mt-0.5 text-xs text-muted">Encore {MIN_SESSIONS - global.past} séance{MIN_SESSIONS - global.past > 1 ? 's' : ''} avant un premier score fiable.</div>}
          {global?.extra > 0 && <div className="mt-0.5 text-xs text-muted">{global.extra} sortie{global.extra > 1 ? 's' : ''} hors programme</div>}
          {!global && <div className="mt-0.5 text-xs text-muted">Le score apparaît après vos premières séances.</div>}
        </div>
      </div>

      <div className="space-y-3">
        {parts.map((p) => {
          const v = global?.[p.key];
          return (
            <div key={p.key}>
              <div className="flex items-baseline justify-between text-xs font-bold">
                <span>{p.label} <span className="font-semibold text-muted">· {p.weight}</span></span>
                <span className="tabular">{v != null ? `${Math.round(v * 100)} %` : '–'}</span>
              </div>
              <ProgressBar value={v != null ? v * 100 : 0} className="mt-1" color={scoreColor(v != null ? v * 100 : null)} />
              {p.hint && <div className="mt-0.5 text-[11px] text-muted">{p.hint}</div>}
            </div>
          );
        })}
      </div>

      <div>
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Score par semaine</div>
        <div className="mt-3 flex h-20 items-end gap-1.5">
          {shown.map((w) => (
            <button
              key={w.number}
              onClick={() => onSelectWeek(w.number)}
              title={`Semaine ${w.number} : ${w.score ?? '–'}${w.score != null ? ' / 100' : ''}`}
              className="flex h-full flex-1 flex-col items-center justify-end gap-1"
            >
              <span className="text-[10px] font-bold tabular text-muted">{w.score ?? '–'}</span>
              <span
                className="block w-full max-w-8 rounded-t-[3px]"
                style={{
                  height: `${Math.max(6, (w.score ?? 0) * 0.55)}%`,
                  background: w.score != null ? scoreColor(w.score) : 'rgb(var(--line))',
                  outline: w.number === viewWeek ? '2px solid rgb(var(--ink))' : 'none',
                  outlineOffset: '2px',
                }}
              />
              <span className="text-[10px] font-bold text-muted">S{w.number}</span>
            </button>
          ))}
        </div>
      </div>
    </Card>
  );
}

function LoadChart({ plan, completions, activities, activitiesById, todayWeek }) {
  const [metric, setMetric] = useState('km');
  const today = toISODate(new Date());
  const rows = useMemo(() => plan.map((w) => {
    const end = toISODate(addDays(w.startDate, 6));
    const acts = activities.filter((a) => a.date >= w.startDate && a.date <= end);
    const manual = w.sessions.filter((s) => completions[s.id]?.done && !activitiesById[completions[s.id]?.activityId]);
    const pick = (s) => (metric === 'km' ? s.km : s.dplus);
    return {
      number: w.number,
      phase: w.phase,
      // Prévu jusqu'à aujourd'hui (la semaine en cours n'est pas encore due en entier)
      due: w.number < todayWeek ? (metric === 'km' ? w.targetKm : w.targetDPlus) : Math.round(w.sessions.filter((s) => s.date <= today && s.type !== 'COURSE').reduce((t, s) => t + pick(s), 0)),
      planned: metric === 'km' ? w.targetKm : w.targetDPlus,
      actual: Math.round(acts.reduce((t, a) => t + (metric === 'km' ? a.distanceKm : a.dplus), 0) + manual.reduce((t, s) => t + (metric === 'km' ? s.km : s.dplus), 0)),
    };
  }), [plan, completions, activities, activitiesById, metric, todayWeek, today]);
  const max = Math.max(...rows.map((r) => Math.max(r.planned, r.actual)), 1);
  const past = rows.filter((r) => r.number <= todayWeek);
  const sumP = past.reduce((t, r) => t + r.due, 0);
  const sumA = past.reduce((t, r) => t + r.actual, 0);
  const unit = metric === 'km' ? 'km' : 'm';

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Courbe de charge</div>
          <div className="font-display text-xl font-extrabold">Réalisé / prévu</div>
          <div className="text-xs text-muted tabular">Jusqu’à aujourd’hui : {sumA} {unit} réalisés pour {sumP} {unit} prévus</div>
        </div>
        <Segmented className="w-40" options={[{ value: 'km', label: 'Volume' }, { value: 'dplus', label: 'D+' }]} value={metric} onChange={setMetric} />
      </div>
      <div className="mt-5 flex h-40 items-end gap-1.5">
        {rows.map((r) => (
          <div key={r.number} className="relative flex h-full flex-1 flex-col justify-end" title={`Semaine ${r.number} : ${r.actual} / ${r.planned} ${unit}`}>
            <div className="absolute inset-x-0 bottom-0 rounded-t-[3px] border border-b-0 border-dashed" style={{ height: `${(r.planned / max) * 100}%`, borderColor: PHASES[r.phase].color, opacity: 0.7 }} />
            <div className="relative rounded-t-[3px]" style={{ height: `${(r.actual / max) * 100}%`, background: PHASES[r.phase].color, opacity: r.number > todayWeek ? 0 : 1 }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5 text-center text-[10px] font-bold text-muted tabular">
        {rows.map((r) => <span key={r.number} className={cx('flex-1', r.number === todayWeek && 'text-ink')}>{rows.length > 16 && r.number % 2 === 0 ? '' : `S${r.number}`}</span>)}
      </div>
      <div className="mt-3 flex gap-4 text-[11px] font-bold text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: `linear-gradient(90deg, ${Object.values(PHASES).map((ph) => ph.color).join(', ')})` }} />Réalisé (couleur de la phase)</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border border-dashed border-muted" />Prévu</span>
      </div>
    </Card>
  );
}

function VmaCard({ profile, activities, onApply, tests = [], onRecord }) {
  const est = useMemo(() => estimateVma(activities), [activities]);
  const [testing, setTesting] = useState(false);
  const current = Number(profile.vma);
  const fmt = (v) => String(v).replace('.', ',');
  const last = tests[0];
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">VMA</div>
          <div className="font-display text-xl font-extrabold">Vos allures reposent sur elle</div>
          <p className="mt-1 max-w-xl text-sm text-muted">
            {last
              ? `Dernier test le ${new Date(last.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} : ${last.distance} m en 6 minutes, soit ${fmt(last.vma)} km/h. Refaites-le toutes les 6 à 8 semaines pour suivre vos progrès.`
              : 'Un test de terrain de 6 minutes, guidé pas à pas, mesure votre VMA réelle et recale toutes les allures du programme.'}
          </p>
        </div>
        <Button onClick={() => setTesting(true)}><Timer className="h-4 w-4" /> {last ? 'Refaire le test' : 'Faire le test de VMA'}</Button>
      </div>

      {tests.length > 1 && (
        <div className="mt-4 flex items-end gap-2" aria-label="Historique des tests">
          {[...tests].reverse().slice(-8).map((t) => (
            <div key={t.at} className="flex flex-col items-center gap-1">
              <span className="text-[10px] font-bold tabular">{fmt(t.vma)}</span>
              <span className="block w-7 rounded-t-[3px] bg-accent" style={{ height: `${Math.max(8, (t.vma - 8) * 4)}px`, opacity: t === last ? 1 : 0.45 }} />
              <span className="text-[10px] font-bold text-muted">{new Date(t.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'numeric' })}</span>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 border-t border-line pt-4">
        <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Estimation d’après vos sorties</div>
        {!est ? (
          <p className="mt-2 text-sm text-muted">Pas encore assez de données : il faut au moins une sortie plutôt plate de 12 à 75 minutes. Votre VMA actuelle : {fmt(current)} km/h.</p>
        ) : (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-end gap-6">
              <Stat label="D’après vos sorties" value={`≥ ${fmt(est.vma)}`} unit="km/h" accent />
              <Stat label="Dans votre profil" value={fmt(current)} unit="km/h" />
            </div>
            <div className="max-w-md text-sm text-muted">
              Calculée sur « {est.activity.name} » ({formatKm(est.activity.distanceKm)} km en {formatDuration(est.activity.movingMin)}). C’est un minimum : la sortie n’était peut-être pas courue à fond.
              {est.vma > current
                ? <div className="mt-2"><Button size="sm" variant="ghost" onClick={() => onApply(Math.min(22, est.vma))}>Mettre ma VMA à {fmt(Math.min(22, est.vma))} km/h</Button></div>
                : <div className="mt-1 font-semibold text-ink">Votre VMA de profil est cohérente.</div>}
            </div>
          </div>
        )}
      </div>

      {testing && <VmaTest currentVma={current} onApply={onApply} onRecord={onRecord} onClose={() => setTesting(false)} />}
    </Card>
  );
}
