/**
 * Widget iPhone (app Scriptable).
 *
 * Une PWA ne peut ni créer de widget ni être lue par une autre app : c'est donc TrailCoach qui envoie
 * un petit résumé du programme (les semaines à venir) au raccourci « TrailCoach », qui l'enregistre
 * dans le dossier iCloud de Scriptable. Le script Scriptable (scriptable/TrailCoach.js) le lit et
 * choisit lui-même la séance du jour : le widget reste juste plusieurs semaines sans nouvel envoi.
 * Rien ne passe par un serveur.
 */
import { PHASES } from './plan';
import { addDays, toISODate } from './format';

/** Nom du raccourci et du script : ils sont appelés par leur nom, il doit être identique sur l'iPhone. */
export const WIDGET_NAME = 'TrailCoach';
/** Version du script Scriptable fourni par l'app : le widget signale quand une version plus récente existe. */
export const WIDGET_SCRIPT_VERSION = 2;
/** Semaines envoyées : la semaine en cours et les suivantes. */
const WEEKS_AHEAD = 4;

const short = (text, max = 44) => (text && text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text || '');

/**
 * Résumé envoyé au widget : la course, les semaines à venir et leurs séances (faites ou non).
 * Les champs sont courts pour que le lien reste léger (quelques kilo-octets).
 */
export function buildWidgetSnapshot({ profile, plan, completions = {}, activitiesById = {}, todayWeek = 1, now = new Date() }) {
  if (!profile || !plan?.length) return null;
  const since = profile.createdAt || '';
  const first = Math.max(1, todayWeek);
  const weeks = plan.filter((w) => w.number >= first && w.number < first + WEEKS_AHEAD);
  if (!weeks.length) return null;

  const sessions = [];
  weeks.forEach((w) => {
    w.sessions.forEach((s) => {
      const c = completions[s.id];
      // Séances tombées avant la création du programme : hors suivi, comme dans l'app
      if (since && s.date < since && !c?.done) return;
      const act = activitiesById[c?.activityId];
      const row = { d: s.date, t: s.type, n: short(s.title), km: Math.round(s.km * 10) / 10, dp: Math.round(s.dplus || 0), min: Math.round(s.durationMin || 0) };
      if (c?.done) {
        row.ok = 1;
        // Volume réellement couru quand une sortie est liée, sinon celui prévu (même calcul que l'app)
        row.rk = Math.round((act ? act.distanceKm : s.km) * 10) / 10;
        row.rd = Math.round(act ? act.dplus || 0 : s.dplus || 0);
      }
      sessions.push(row);
    });
  });

  return {
    v: 1,
    sv: WIDGET_SCRIPT_VERSION,
    at: now.getTime(),
    race: { n: short(profile.raceName || 'Ma course', 32), d: toISODate(profile.raceDate), km: Number(profile.distance) || 0, dp: Number(profile.elevation) || 0 },
    total: plan.length,
    weeks: weeks.map((w) => ({ n: w.number, p: PHASES[w.phase]?.label || '', s: w.startDate, e: toISODate(addDays(w.startDate, 6)), km: w.targetKm, dp: w.targetDPlus, r: w.isRecovery ? 1 : 0 })),
    sessions,
  };
}

/** Empreinte du contenu (sans l'horodatage) : sert à savoir si le widget est à jour. */
export function snapshotFingerprint(snapshot) {
  if (!snapshot) return '';
  const { at, ...rest } = snapshot; // eslint-disable-line no-unused-vars
  const text = JSON.stringify(rest);
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  return `${text.length}-${(h >>> 0).toString(36)}`;
}

/** Liens qui ouvrent le raccourci (ou directement Scriptable) avec le résumé. */
export function widgetLinks(snapshot) {
  if (!snapshot) return { shortcut: null, scriptable: null };
  const data = encodeURIComponent(JSON.stringify(snapshot));
  const name = encodeURIComponent(WIDGET_NAME);
  return {
    shortcut: `shortcuts://run-shortcut?name=${name}&input=text&text=${data}`,
    scriptable: `scriptable:///run/${name}?data=${data}`,
  };
}

/** iPhone ou iPad (les iPad récents se présentent comme un Mac tactile). */
export function isAppleMobile() {
  if (typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}
