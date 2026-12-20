import React, { useEffect, useMemo, useState } from 'react';
import { CalendarRange, Map as MapIcon, Settings, UserRound } from 'lucide-react';
import Onboarding from './components/Onboarding';
import Dashboard from './components/Dashboard';
import ActivitiesTab from './components/ActivitiesTab';
import ProfileTab from './components/ProfileTab';
import SettingsTab from './components/SettingsTab';
import GeneratingScreen from './components/GeneratingScreen';
import { Logo, cx } from './components/ui';
import { currentWeekNumber, generatePlan } from './lib/plan';
import { compareToSession } from './lib/gpx';
import { fetchActivities, fingerprint, icuAuth, pushSessions, readOAuthReturn } from './lib/intervals';
import { toISODate } from './lib/format';
import { computeLoadMods, fatigueSignal } from './lib/adapt';
import { archiveEntry } from './lib/recap';
import { cloudConfigured, startCloud } from './lib/cloud';
import { CloudBadge, ConflictDialog, LoginDialog, RecoveryDialog, RedirectErrorDialog } from './components/AccountCard';
import { addDays, mondayOf } from './lib/format';
import GlassTabBar from './components/GlassTabBar';
import { buildWidgetSnapshot } from './lib/widget';
import { defaultProfile, migrateLegacyProfile, usePersistentState } from './lib/storage';

const TABS = [
  { id: 'dashboard', label: 'Mon Programme', short: 'Programme', icon: CalendarRange },
  { id: 'sessions', label: 'Mes Séances & GPX', short: 'Séances & GPX', icon: MapIcon },
  { id: 'profile', label: 'Profil', icon: UserRound },
  { id: 'settings', label: 'Réglages', icon: Settings, iconOnly: true },
];

function useTheme() {
  const [theme, setTheme] = usePersistentState('theme', 'system');
  const [systemDark, setSystemDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return undefined;
    const fn = (e) => setSystemDark(e.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  const dark = theme === 'dark' || (theme === 'system' && systemDark);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f1210' : '#f3efe6');
  }, [dark]);
  return { theme, setTheme, dark };
}

export default function App() {
  const { theme, setTheme, dark } = useTheme();
  const [profile, setProfile] = usePersistentState('profile', migrateLegacyProfile);
  const [tab, setTab] = usePersistentState('tab', 'dashboard');
  const [completions, setCompletions] = usePersistentState('completions', {});
  const [adjustments, setAdjustments] = usePersistentState('adjustments', {});
  const [activities, setActivities] = usePersistentState('activities', []);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [generating, setGenerating] = useState(null); // { profile, kind: 'create' | 'update' }
  const [intervals, setIntervals] = usePersistentState('intervals', null); // { apiKey, athleteName }
  const [intervalsSync, setIntervalsSync] = usePersistentState('intervalsSync', {}); // { [semaine]: { at, fp, count } }
  const [activitySync, setActivitySync] = usePersistentState('activitySync', null); // { at, added }
  const [icuIgnored, setIcuIgnored] = usePersistentState('icuIgnored', []); // sorties Intervals.icu supprimées par l'utilisateur
  const [syncState, setSyncState] = useState({ status: 'idle' });

  const [moves, setMoves] = usePersistentState('moves', {}); // { [séance]: jour }
  const [recalOff, setRecalOff] = usePersistentState('recalOff', {}); // semaines où le recalage est refusé
  const [raceSettings, setRaceSettings] = usePersistentState('raceSettings', {});
  const [gear, setGear] = usePersistentState('gear', { checked: {}, custom: [] });
  const [vmaTests, setVmaTests] = usePersistentState('vmaTests', []); // [{ at, distance, vma }], du plus récent au plus ancien
  const [raceResult, setRaceResult] = usePersistentState('raceResult', null); // { minutes }
  const [history, setHistory] = usePersistentState('history', []); // préparations terminées
  const [bonusLog, setBonusLog] = usePersistentState('bonusLog', []); // séances bonus faites : [{ id, bonusId, date, minutes, at }]
  const [newGoal, setNewGoal] = useState(null);
  const [settingsSection, setSettingsSection] = useState(null); // bandeau des Réglages à ouvrir (« Connecter ma montre »)
  const [icuNotice, setIcuNotice] = useState(null); // résultat du retour d'Intervals.icu : { kind: 'success' | 'error', message }
  const [dashView, setDashView] = useState(null); // vue du programme (Bonus, Jour J…) gardée entre les onglets
  const [loginOpen, setLoginOpen] = useState(false); // connexion depuis le questionnaire (nouvel appareil) // { initial, archive } pendant le questionnaire « nouvel objectif »

  const todayWeek = profile ? currentWeekNumber(profile) : 1;
  const plan = useMemo(() => {
    if (!profile) return [];
    const base = generatePlan(profile, adjustments, { moves });
    const loadMods = computeLoadMods(base, completions, todayWeek, profile.createdAt || '', recalOff);
    return Object.keys(loadMods).length ? generatePlan(profile, adjustments, { moves, loadMods }) : base;
  }, [profile, adjustments, moves, completions, todayWeek, recalOff]);
  const fatigue = useMemo(() => fatigueSignal(plan, completions), [plan, completions]);
  const [viewWeek, setViewWeek] = useState(todayWeek);
  useEffect(() => { if (viewWeek > plan.length && plan.length) setViewWeek(plan.length); }, [plan.length, viewWeek]);

  const activitiesById = useMemo(() => Object.fromEntries(activities.map((a) => [a.id, a])), [activities]);
  // Résumé pour le widget iPhone : recalculé à chaque passage dans les Réglages (l'heure d'envoi reste fraîche)
  const widgetSnapshot = useMemo(
    () => (tab === 'settings' ? buildWidgetSnapshot({ profile, plan, completions, activitiesById, todayWeek }) : null),
    [tab, profile, plan, completions, activitiesById, todayWeek],
  );

  useEffect(() => { window.scrollTo({ top: 0 }); }, [tab]);
  useEffect(() => { startCloud(); }, []);

  // Retour de « Connecter avec Intervals.icu » : on garde le jeton sur cet appareil et on ouvre Réglages › Montre
  useEffect(() => {
    const r = readOAuthReturn();
    if (!r) return;
    if (r.token) {
      setIntervals({ token: r.token, athleteId: r.athleteId, athleteName: r.athleteName, connectedAt: Date.now() });
      setIcuNotice({ kind: 'success', message: 'Intervals.icu est connecté. Vos sorties vont arriver dans l’app.' });
    } else {
      setIcuNotice({ kind: 'error', message: r.error });
    }
    if (profile) { setSettingsSection('watch'); setTab('settings'); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ------------------------------ actions ------------------------------ */

  const goTab = (t) => { setSettingsSection(null); setIcuNotice(null); setTab(t); };
  const openSettings = (section) => { setSettingsSection(section); setTab('settings'); };

  const startProgram = (p) => setGenerating({ profile: p, kind: 'create' });
  const updateProfile = (p) => setGenerating({ profile: p, kind: 'update' });

  const finishGenerating = () => {
    const { profile: p, kind } = generating;
    setGenerating(null);
    if (kind === 'update') { setProfile(p); return; }
    applyProgram(p);
  };

  const sendWeek = async (week, onProgress) => {
    const result = await pushSessions(icuAuth(intervals), profile, week.sessions, onProgress);
    setIntervalsSync((prev) => ({ ...prev, [week.number]: { at: Date.now(), fp: fingerprint(profile, week.sessions), count: result.sent } }));
    return result;
  };

  const sendWholePlan = async (onProgress) => {
    let total = 0;
    const upcoming = plan.filter((w) => w.number >= todayWeek);
    for (const w of upcoming) {
      onProgress?.(`Semaine ${w.number} / ${plan.length}…`);
      const r = await sendWeek(w);
      total += r.sent;
    }
    return { sent: total };
  };

  /** Après la course : archive le bilan et rouvre le questionnaire pour un nouvel objectif. */
  const startNewGoal = (recap, finishMinutes, predictedMinutes) => {
    const monday = mondayOf(new Date());
    // Volume actuel : moyenne des 4 dernières semaines de sorties, si l'app les connaît
    const since = toISODate(addDays(new Date(), -28));
    const recent = activities.filter((a) => a.date >= since);
    const volume = recent.length ? { currentKm: Math.round(recent.reduce((t, a) => t + a.distanceKm, 0) / 4), currentRuns: Math.round(recent.length / 4) } : {};
    setNewGoal({
      archive: archiveEntry(recap, finishMinutes, predictedMinutes),
      initial: { ...profile, ...volume, recentInjury: false, raceName: 'Mon prochain objectif', raceDate: toISODate(addDays(monday, 7 * 11 + 6)), raceTrack: null, prepRaces: [], planStart: toISODate(monday), createdAt: undefined },
    });
    setWizardOpen(true);
  };

  const applyProgram = (p) => {
    const restarted = profile && (p.planStart !== profile.planStart || !!newGoal);
    setProfile(p);
    if (restarted) { setCompletions({}); setAdjustments({}); setIntervalsSync({}); setMoves({}); setRecalOff({}); }
    if (newGoal) {
      setHistory((prev) => [newGoal.archive, ...prev]);
      setRaceResult(null);
      setRaceSettings({});
      setGear((g) => ({ ...g, checked: {} }));
      setNewGoal(null);
    }
    setViewWeek(currentWeekNumber(p));
    setDashView(null);
    setWizardOpen(false);
    setTab('dashboard');
  };

  const recordVmaTest = (test) => setVmaTests((prev) => [test, ...prev].slice(0, 20));

  const toggleCompletion = (id) => {
    setCompletions((prev) => {
      const next = { ...prev };
      if (next[id]?.done) delete next[id];
      else next[id] = { done: true, at: Date.now() };
      return next;
    });
  };

  /** Même sortie déjà présente (import GPX et Intervals.icu de la même course, par exemple). */
  const isDuplicate = (a, list) => list.some((b) => b.id === a.id
    || (b.startTime && a.startTime && b.startTime === a.startTime && b.distanceKm === a.distanceKm)
    || (b.date === a.date && Math.abs(b.distanceKm - a.distanceKm) <= Math.max(0.3, a.distanceKm * 0.03)
      && (!a.startTime || !b.startTime || Math.abs(a.startTime - b.startTime) < 3 * 3600e3)));

  const addActivities = (parsed, sessions) => {
    const fresh = [];
    parsed.forEach((a) => { if (!isDuplicate(a, [...activities, ...fresh])) fresh.push(a); });
    if (!fresh.length) return [];
    setActivities((prev) => [...fresh, ...prev].sort((a, b) => (b.startTime || 0) - (a.startTime || 0)));
    setCompletions((prev) => {
      const next = { ...prev };
      fresh.forEach((a) => {
        const sameDay = sessions
          .filter((s) => s.date === a.date && s.type !== 'RENFO' && !next[s.id]?.activityId)
          .sort((x, y) => Math.abs(x.km - a.distanceKm) - Math.abs(y.km - a.distanceKm));
        const s = sameDay[0];
        if (s) next[s.id] = { done: true, activityId: a.id, score: compareToSession(a, s, profile)?.score, at: Date.now() };
      });
      return next;
    });
    return fresh;
  };

  const allSessions = useMemo(() => plan.flatMap((w) => w.sessions), [plan]);

  const syncActivities = async () => {
    if (!intervals || !profile || syncState.status === 'loading') return;
    setSyncState({ status: 'loading', message: 'Connexion à Intervals.icu…' });
    try {
      const skipIds = new Set([...icuIgnored.map(String), ...activities.filter((a) => a.icuId != null).map((a) => String(a.icuId))]);
      const { activities: fetched, ignoredStrava } = await fetchActivities(icuAuth(intervals), profile.planStart, toISODate(new Date()), {
        skipIds,
        onProgress: (message) => setSyncState({ status: 'loading', message }),
      });
      const addedList = addActivities(fetched, allSessions);
      const added = addedList.length;
      // Sorties déjà présentes (ex. importées en GPX) : on ne les retélécharge plus
      const addedIds = new Set(addedList.map((a) => a.id));
      const dupes = fetched.filter((a) => !addedIds.has(a.id)).map((a) => String(a.icuId));
      if (dupes.length) setIcuIgnored((prev) => [...new Set([...prev, ...dupes])]);
      setActivitySync({ at: Date.now(), added });
      setSyncState({
        status: 'success',
        message: (added ? `${added} nouvelle${added > 1 ? 's' : ''} sortie${added > 1 ? 's' : ''} récupérée${added > 1 ? 's' : ''}.` : 'Tout est à jour.')
          + (ignoredStrava ? ` ${ignoredStrava} sortie(s) venant de Strava ne sont pas accessibles par l'API d'Intervals.icu.` : ''),
      });
    } catch (e) {
      setSyncState({ status: 'error', message: e.message });
    }
  };

  // Synchronisation automatique à l'ouverture (au plus toutes les 15 minutes)
  useEffect(() => {
    if (intervals && profile && !generating && (!activitySync || Date.now() - activitySync.at > 15 * 60e3)) syncActivities();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervals?.apiKey, intervals?.token, profile?.planStart]);

  const linkActivity = (activity, session, previousId) => {
    setCompletions((prev) => {
      const next = { ...prev };
      if (previousId) delete next[previousId];
      if (session) next[session.id] = { done: true, activityId: activity.id, score: compareToSession(activity, session, profile)?.score, at: Date.now() };
      return next;
    });
  };

  const removeActivity = (id) => {
    const act = activities.find((a) => a.id === id);
    if (act?.icuId != null) setIcuIgnored((prev) => [...new Set([...prev, String(act.icuId)])]);
    setActivities((prev) => prev.filter((a) => a.id !== id));
    setCompletions((prev) => Object.fromEntries(Object.entries(prev).filter(([, c]) => c.activityId !== id)));
  };

  /* ------------------------------- rendu ------------------------------- */

  if (generating) {
    return (
      <GeneratingScreen
        profile={generating.profile}
        title={generating.kind === 'update' ? 'Mise à jour du programme' : 'Création de votre programme'}
        quick={generating.kind === 'update'}
        onDone={finishGenerating}
      />
    );
  }

  if (!profile || wizardOpen) {
    return (
      <>
      <Onboarding
        key={newGoal ? 'new-goal' : 'wizard'}
        initial={newGoal?.initial || profile || defaultProfile()}
        onComplete={startProgram}
        onSkip={() => startProgram({ ...defaultProfile(), name: 'Coureur', createdAt: toISODate(new Date()) })}
        canCancel={!!profile}
        onCancel={() => { setWizardOpen(false); setNewGoal(null); }}
        dark={dark}
        onToggleTheme={() => setTheme(dark ? 'light' : 'dark')}
        onLogin={!profile && cloudConfigured ? () => setLoginOpen(true) : null}
      />
      {loginOpen && <LoginDialog onClose={() => setLoginOpen(false)} />}
      <ConflictDialog />
      <RecoveryDialog />
      <RedirectErrorDialog />
      </>
    );
  }

  return (
    <div className="min-h-screen pb-32 md:pb-12">
      <header className="sticky top-0 z-40 px-3 pt-3 sm:px-4">
        <div className="glass mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 rounded-2xl pl-3 pr-3 md:h-16 md:pl-4 md:pr-2.5">
          <div className="flex items-center gap-2">
            <Logo />
            <span className="rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-accent">Beta</span>
            <CloudBadge />
          </div>
          <nav className="hidden items-center gap-1 rounded-xl bg-ink/[0.06] p-1 md:flex" aria-label="Navigation principale">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => goTab(t.id)}
                aria-current={tab === t.id ? 'page' : undefined}
                aria-label={t.label}
                title={t.label}
                className={cx(
                  'inline-flex h-10 items-center gap-2 rounded-lg px-4 text-[13px] font-bold transition-all duration-200',
                  tab === t.id ? 'glass-pill text-ink' : 'text-muted hover:bg-ink/[0.05] hover:text-ink',
                )}
              >
                <t.icon className={cx('h-4 w-4', tab === t.id && 'text-accent')} />
                {!t.iconOnly && t.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main key={tab} className="page-in mx-auto max-w-6xl px-4 py-6 sm:py-8">
        {tab === 'dashboard' && (
          <Dashboard
            profile={profile}
            plan={plan}
            viewWeek={Math.min(viewWeek, plan.length)}
            setViewWeek={setViewWeek}
            todayWeek={todayWeek}
            completions={completions}
            toggleCompletion={toggleCompletion}
            adjustments={adjustments}
            setAdjustment={(w, v) => setAdjustments((prev) => ({ ...prev, [w]: v }))}
            activitiesById={activitiesById}
            intervals={intervals}
            syncInfo={intervalsSync}
            onSendWeek={sendWeek}
            activities={activities}
            onConnectWatch={() => openSettings('watch')}
            moves={moves}
            onMove={(id, day) => setMoves((prev) => { const next = { ...prev }; if (day == null) delete next[id]; else next[id] = day; return next; })}
            onFeedback={(id, patch) => setCompletions((prev) => (prev[id] ? { ...prev, [id]: { ...prev[id], ...patch } } : prev))}
            raceSettings={raceSettings}
            setRaceSettings={setRaceSettings}
            gear={gear}
            setGear={setGear}
            onApplyVma={(vma) => updateProfile({ ...profile, vma })}
            fatigue={fatigue}
            onDismissRecal={(w) => setRecalOff((prev) => ({ ...prev, [w]: true, [w + 1]: true }))}
            vmaTests={vmaTests}
            onVmaTest={recordVmaTest}
            raceResult={raceResult}
            setRaceResult={setRaceResult}
            history={history}
            onNewGoal={startNewGoal}
            bonusLog={bonusLog}
            onBonusDone={(bonusId, minutes) => setBonusLog((prev) => [{ id: `b${Date.now()}`, bonusId, minutes, date: toISODate(new Date()), at: Date.now() }, ...prev].slice(0, 300))}
            onBonusRemove={(id) => setBonusLog((prev) => prev.filter((e) => e.id !== id))}
            view={dashView}
            setView={setDashView}
          />
        )}
        {tab === 'sessions' && (
          <ActivitiesTab
            profile={profile}
            plan={plan}
            activities={activities}
            onAddActivities={addActivities}
            intervals={intervals}
            syncState={syncState}
            lastSync={activitySync}
            onSync={syncActivities}
            onConnectWatch={() => openSettings('watch')}
            onRemoveActivity={removeActivity}
            completions={completions}
            onLink={linkActivity}
          />
        )}
        {tab === 'profile' && <ProfileTab profile={profile} onSave={updateProfile} onRestartWizard={() => setWizardOpen(true)} onVmaTest={recordVmaTest} />}
        {tab === 'settings' && (
          <SettingsTab
            theme={theme}
            setTheme={setTheme}
            intervals={intervals}
            setIntervals={setIntervals}
            onSendPlan={sendWholePlan}
            openSection={settingsSection}
            icuNotice={icuNotice}
            onDismissIcuNotice={() => setIcuNotice(null)}
            widgetSnapshot={widgetSnapshot}
            stats={{ activities: activities.length, completed: Object.values(completions).filter((c) => c.done).length }}
          />
        )}
      </main>

      <GlassTabBar tabs={TABS} active={tab} onChange={goTab} />
      <ConflictDialog />
      <RecoveryDialog />
      <RedirectErrorDialog />
    </div>
  );
}
