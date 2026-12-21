// TrailCoach — widget iPhone pour l'app Scriptable.
// À copier depuis TrailCoach › Réglages › Widget iPhone, dans un script nommé « TrailCoach ».
//
// Le programme arrive par le bouton « Mettre à jour le widget » de l'app : le raccourci « TrailCoach »
// l'enregistre dans iCloud Drive › Scriptable › trailcoach.json (ou l'app l'envoie directement ici).
// Le widget choisit lui-même la séance du jour : il reste juste plusieurs semaines sans nouvel envoi.
//
// Paramètre du widget (appui long › Modifier le widget › Parameter), facultatif :
//   course   → petit widget ou rond de l'écran verrouillé : compte à rebours de la course
//   semaine  → rond de l'écran verrouillé : séances faites cette semaine

const SCRIPT_VERSION = 3;
const FILE_NAMES = ['trailcoach.json', 'trailcoach.json.txt', 'trailcoach.txt'];

const DAY_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const DAY_SHORT = ['LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM', 'DIM'];
const DAY_LOWER = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const TYPE_LABELS = { EF: 'Endurance', VMA: 'Fractionné', COTES: 'Côtes', LONG: 'Sortie longue', RECUP: 'Récupération', RENFO: 'Renforcement', PREPA: 'Course de préparation', COURSE: 'Jour J' };

const hex = (h) => new Color(h);
const dyn = (light, dark) => (typeof Color.dynamic === 'function' ? Color.dynamic(hex(light), hex(dark)) : hex(light));
const C = {
  bg: dyn('#F3EFE6', '#1E221E'),
  ink: dyn('#1B1F1A', '#F3EFE6'),
  muted: dyn('#5E665F', '#A3ABA4'),
  track: dyn('#DED8CB', '#343A35'),
  today: dyn('#F7DED3', '#3A2A22'),
  accent: dyn('#E2552B', '#F06E42'),
  white: hex('#FFFFFF'),
};

/* ------------------------------ données ------------------------------ */

function managers() {
  const list = [];
  try { list.push(FileManager.iCloud()); } catch (e) { /* iCloud désactivé */ }
  list.push(FileManager.local());
  return list;
}

async function readSnapshot() {
  for (const fm of managers()) {
    for (const name of FILE_NAMES) {
      const path = fm.joinPath(fm.documentsDirectory(), name);
      if (!fm.fileExists(path)) continue;
      try {
        if (typeof fm.isFileDownloaded === 'function' && !fm.isFileDownloaded(path)) await fm.downloadFileFromiCloud(path);
        const data = JSON.parse(fm.readString(path));
        if (data && data.v === 1 && Array.isArray(data.sessions)) return data;
      } catch (e) { /* fichier illisible : on essaie le suivant */ }
    }
  }
  return null;
}

/** Résumé reçu directement de l'app (lien scriptable:///run/TrailCoach?data=…). */
function saveIncoming(text) {
  const data = JSON.parse(text);
  if (!data || data.v !== 1 || !Array.isArray(data.sessions)) throw new Error('Données TrailCoach illisibles.');
  const fm = managers()[0];
  fm.writeString(fm.joinPath(fm.documentsDirectory(), FILE_NAMES[0]), JSON.stringify(data));
  return data;
}

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const dayIndex = (s) => (parse(s).getDay() + 6) % 7;
const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
const fmtNum = (v) => String(Math.round(v * 10) / 10).replace('.', ',');
const fmtKm = (km) => `${fmtNum(km)} km`;
const fmtDuration = (min) => {
  if (!min) return '';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${pad(m)}` : `${h} h`;
};
const detail = (s, withDuration) => {
  const parts = [];
  if (s.km > 0) parts.push(fmtKm(s.km));
  if (s.dp > 0) parts.push(`${s.dp} m D+`);
  if (withDuration && s.min) parts.push(fmtDuration(s.min));
  if (!parts.length && s.min) parts.push(fmtDuration(s.min));
  return parts.join(' · ');
};
const titleOf = (s) => s.n || TYPE_LABELS[s.t] || 'Séance';
const longDate = (s) => { const d = parse(s); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const weekRange = (w) => {
  const a = parse(w.s);
  const b = parse(w.e);
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} – ${b.getDate()} ${MONTHS[b.getMonth()]}`
    : `${a.getDate()} ${MONTHS_SHORT[a.getMonth()]} – ${b.getDate()} ${MONTHS_SHORT[b.getMonth()]}`;
};

/** Tout ce que les widgets affichent, calculé pour aujourd'hui. */
function model(snap, now) {
  const today = iso(now);
  const race = snap.race || {};
  const daysToRace = race.d ? daysBetween(today, race.d) : null;
  const weeks = snap.weeks || [];
  const week = weeks.find((w) => w.s <= today && today <= w.e) || (weeks[0] && today < weeks[0].s ? weeks[0] : null);
  const main = (list) => list.find((s) => s.t !== 'RENFO') || list[0] || null;
  const todays = snap.sessions.filter((s) => s.d === today);
  const next = snap.sessions.find((s) => s.d > today) || null;
  let days = [];
  let progress = null;
  if (week) {
    const inWeek = snap.sessions.filter((s) => s.d >= week.s && s.d <= week.e);
    days = [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const d = new Date(parse(week.s));
      d.setDate(d.getDate() + i);
      const date = iso(d);
      const list = inWeek.filter((s) => s.d === date);
      const m = main(list);
      const others = list.filter((s) => s !== m);
      let state = 'rest';
      if (list.length) {
        if (list.every((s) => s.ok)) state = 'done';
        else if (date === today) state = 'today';
        else if (date < today) state = 'missed';
        else state = 'planned';
      } else if (date === today) state = 'today-rest';
      return { date, num: d.getDate(), index: i, main: m, others, state, isToday: date === today };
    });
    const done = inWeek.filter((s) => s.ok);
    progress = {
      km: done.reduce((t, s) => t + (s.rk != null ? s.rk : s.km), 0),
      dp: done.reduce((t, s) => t + (s.rd != null ? s.rd : s.dp), 0),
      targetKm: week.km,
      targetDp: week.dp,
      sessionsDone: done.length,
      sessions: inWeek.length,
    };
  }
  return {
    today,
    race,
    daysToRace,
    raceOver: daysToRace != null && daysToRace < 0,
    stale: !week && !(daysToRace != null && daysToRace < 0),
    week,
    total: snap.total,
    todayMain: main(todays),
    todayOthers: todays.filter((s) => s !== main(todays)),
    next,
    days,
    progress,
    outdatedScript: (snap.sv || 0) > SCRIPT_VERSION,
  };
}

const countdown = (m) => (m.daysToRace === 0 ? 'Jour J' : `J-${m.daysToRace}`);
const nextLabel = (s) => (s ? `${DAY_LOWER[dayIndex(s.d)]} ${parse(s.d).getDate()} · ${titleOf(s)}${s.min ? `, ${fmtDuration(s.min)}` : ''}` : '');

/* ------------------------------ dessin ------------------------------ */

function logoImage() {
  const ctx = new DrawContext();
  ctx.size = new Size(48, 48);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const box = new Path();
  box.addRoundedRect(new Rect(0, 0, 48, 48), 11, 11);
  ctx.addPath(box);
  ctx.setFillColor(hex('#E2552B'));
  ctx.fillPath();
  const mountain = new Path();
  mountain.addLines([new Point(4.5, 37.5), new Point(18, 15), new Point(25.5, 27), new Point(30.75, 19.5), new Point(43.5, 37.5)]);
  mountain.closeSubpath();
  ctx.addPath(mountain);
  ctx.setFillColor(C.white);
  ctx.fillPath();
  return ctx.getImage();
}

/** Anneau de progression (écran verrouillé), dessiné en blanc : iOS le teinte. */
function ringImage(fraction, size = 120, line = 11) {
  const ctx = new DrawContext();
  ctx.size = new Size(size, size);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const r = (size - line) / 2;
  const c = size / 2;
  ctx.setStrokeColor(new Color('#FFFFFF', 0.28));
  ctx.setLineWidth(line);
  ctx.strokeEllipse(new Rect(line / 2, line / 2, size - line, size - line));
  const f = Math.max(0, Math.min(1, fraction));
  if (f > 0) {
    ctx.setFillColor(C.white);
    const steps = Math.max(2, Math.round(f * 180));
    for (let i = 0; i <= steps; i += 1) {
      const a = -Math.PI / 2 + (i / steps) * f * Math.PI * 2;
      ctx.fillEllipse(new Rect(c + r * Math.cos(a) - line / 2, c + r * Math.sin(a) - line / 2, line, line));
    }
  }
  return ctx.getImage();
}

function text(stack, value, font, color, opts = {}) {
  const t = stack.addText(value);
  t.font = font;
  t.textColor = color;
  if (opts.lines) t.lineLimit = opts.lines;
  if (opts.scale) t.minimumScaleFactor = opts.scale;
  if (opts.opacity != null) t.textOpacity = opts.opacity;
  return t;
}

function bar(stack, width, fraction, color) {
  const track = stack.addStack();
  track.size = new Size(width, 6);
  track.backgroundColor = C.track;
  track.cornerRadius = 3;
  const f = Math.max(0, Math.min(1, fraction || 0));
  if (f > 0) {
    const fill = track.addStack();
    fill.size = new Size(Math.max(6, Math.round(width * f)), 6);
    fill.backgroundColor = color;
    fill.cornerRadius = 3;
  }
  track.addSpacer();
}

function metric(stack, width, label, done, target, color) {
  const col = stack.addStack();
  col.layoutVertically();
  col.spacing = 4;
  const row = col.addStack();
  row.size = new Size(width, 0);
  text(row, label, Font.boldSystemFont(11), C.ink, { lines: 1, scale: 0.8 });
  row.addSpacer();
  text(row, target ? `${Math.round((done / target) * 100)} %` : '', Font.systemFont(11), C.muted);
  bar(col, width, target ? done / target : 0, color);
}

function header(stack, label, size = 16) {
  const row = stack.addStack();
  row.centerAlignContent();
  row.spacing = 6;
  const img = row.addImage(logoImage());
  img.imageSize = new Size(size, size);
  text(row, label, Font.heavySystemFont(11), C.accent, { lines: 1, scale: 0.8 });
  return row;
}

function symbol(stack, name, color, size) {
  const sym = SFSymbol.named(name);
  if (!sym) return null;
  const img = stack.addImage(sym.image);
  img.imageSize = new Size(size, size);
  img.tintColor = color;
  return img;
}

function baseWidget(bg = true) {
  const w = new ListWidget();
  if (bg) w.backgroundColor = C.bg;
  // Redessin au plus tôt dans 15 min (nouvelles données reçues), et au plus tard juste après minuit
  // pour changer de jour. iOS reste maître du moment exact.
  const soon = new Date(Date.now() + 15 * 60000);
  const midnight = new Date();
  midnight.setHours(24, 1, 0, 0);
  w.refreshAfterDate = soon < midnight ? soon : midnight;
  return w;
}

/** Message à la place du widget : pas encore de données, programme à renvoyer, course passée. */
function messageWidget(family, title, body) {
  const accessory = family.startsWith('accessory');
  const w = baseWidget(!accessory);
  if (family === 'accessoryInline') { w.addText(title); return w; }
  if (family === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true;
    const s = w.addStack();
    s.layoutVertically();
    s.centerAlignContent();
    symbol(s, 'figure.run', C.white, 26);
    return w;
  }
  if (accessory) {
    text(w, title, Font.boldSystemFont(14), C.white, { lines: 1, scale: 0.8 });
    text(w, body, Font.systemFont(12), C.white, { lines: 2, scale: 0.8, opacity: 0.8 });
    return w;
  }
  w.setPadding(14, 14, 14, 14);
  header(w, 'TRAILCOACH');
  w.addSpacer(8);
  text(w, title, Font.boldSystemFont(family === 'small' ? 15 : 17), C.ink, { lines: 2, scale: 0.8 });
  w.addSpacer(4);
  text(w, body, Font.systemFont(12), C.muted, { lines: family === 'small' ? 4 : 3, scale: 0.8 });
  w.addSpacer();
  return w;
}

/** Bloc « aujourd'hui » (petit widget et moitié gauche du moyen). */
function todayBlock(stack, m, compact) {
  const s = m.todayMain;
  const isRace = s && s.t === 'COURSE';
  const label = isRace ? 'JOUR J' : s && s.ok && m.todayOthers.every((o) => o.ok) ? "AUJOURD'HUI · FAITE" : "AUJOURD'HUI";
  header(stack, label);
  stack.addSpacer(compact ? 6 : 8);
  if (!s) {
    text(stack, 'Repos', Font.heavySystemFont(compact ? 20 : 22), C.ink, { lines: 1 });
    stack.addSpacer(2);
    text(stack, 'Récupération', Font.systemFont(13), C.muted, { lines: 1 });
    return;
  }
  text(stack, titleOf(s), Font.heavySystemFont(compact ? 17 : 19), C.ink, { lines: 2, scale: 0.75 });
  stack.addSpacer(2);
  const d = detail(s, false);
  if (d) text(stack, d, Font.semiboldSystemFont(13), C.ink, { lines: 1, scale: 0.8 });
  const extra = [s.km > 0 && s.min ? fmtDuration(s.min) : '', ...m.todayOthers.map((o) => `+ ${o.t === 'RENFO' ? 'renfo' : titleOf(o).toLowerCase()}`)].filter(Boolean).join(' · ');
  if (extra) text(stack, extra, Font.systemFont(12), C.muted, { lines: 1, scale: 0.8 });
}

function smallToday(m) {
  const w = baseWidget();
  w.setPadding(14, 14, 14, 14);
  todayBlock(w, m, true);
  w.addSpacer();
  const done = m.todayMain && m.todayMain.ok;
  const footer = !m.todayMain || done ? (m.next ? `Ensuite : ${DAY_LOWER[dayIndex(m.next.d)]} ${titleOf(m.next)}` : '') : `${m.race.n} · ${countdown(m)}`;
  if (footer) text(w, footer, Font.semiboldSystemFont(11), C.muted, { lines: 1, scale: 0.75 });
  return w;
}

function smallCountdown(m) {
  const w = baseWidget();
  w.setPadding(14, 14, 14, 14);
  text(w, (m.race.n || 'Ma course').toUpperCase(), Font.heavySystemFont(11), C.muted, { lines: 1, scale: 0.7 });
  w.addSpacer(4);
  text(w, countdown(m), Font.heavySystemFont(42), C.accent, { lines: 1, scale: 0.5 });
  text(w, longDate(m.race.d), Font.semiboldSystemFont(13), C.ink, { lines: 1, scale: 0.8 });
  w.addSpacer();
  if (m.week) {
    text(w, `Semaine ${m.week.n} sur ${m.total} · ${m.week.p}`, Font.systemFont(11), C.muted, { lines: 1, scale: 0.7 });
    w.addSpacer(5);
    bar(w, 128, m.week.n / m.total, C.accent);
  }
  return w;
}

function weekDots(stack, m, width) {
  // Écarts fixes : un espace flexible de WidgetKit garde une largeur minimale et ferait déborder la ligne
  const DOT = 12;
  const gap = Math.max(2, Math.floor((width - 7 * DOT) / 6));
  const row = stack.addStack();
  row.layoutHorizontally();
  m.days.forEach((d, i) => {
    if (i) row.addSpacer(gap);
    const col = row.addStack();
    col.layoutVertically();
    col.centerAlignContent();
    col.size = new Size(DOT, 0);
    const letter = text(col, DAY_LETTERS[i], Font.boldSystemFont(9), d.isToday ? C.accent : C.muted);
    letter.centerAlignText();
    col.addSpacer(4);
    const dot = col.addStack();
    dot.size = new Size(DOT, DOT);
    dot.cornerRadius = DOT / 2;
    if (d.state === 'done') dot.backgroundColor = C.accent;
    else {
      dot.borderWidth = 2;
      dot.borderColor = d.isToday ? C.accent : C.track;
    }
  });
}

function medium(m) {
  const w = baseWidget();
  w.setPadding(14, 16, 14, 16);
  const row = w.addStack();
  const left = row.addStack();
  left.layoutVertically();
  todayBlock(left, m, false);
  left.addSpacer();
  if (m.next) text(left, `Ensuite : ${nextLabel(m.next)}`, Font.systemFont(11), C.muted, { lines: 1, scale: 0.75 });
  row.addSpacer(12);
  const line = row.addStack();
  line.size = new Size(1, 116);
  line.backgroundColor = C.track;
  row.addSpacer(12);
  const right = row.addStack();
  right.layoutVertically();
  right.size = new Size(128, 0);
  text(right, 'CETTE SEMAINE', Font.heavySystemFont(11), C.muted, { lines: 1 });
  right.addSpacer(8);
  weekDots(right, m, 128);
  right.addSpacer(10);
  const p = m.progress;
  metric(right, 128, `${fmtNum(p.km)} / ${p.targetKm} km`, p.km, p.targetKm, C.accent);
  right.addSpacer(8);
  metric(right, 128, `${Math.round(p.dp)} / ${p.targetDp} m D+`, p.dp, p.targetDp, C.ink);
  right.addSpacer();
  return w;
}

function dayRow(stack, d) {
  const row = stack.addStack();
  row.centerAlignContent();
  row.setPadding(2, 6, 2, 6);
  row.cornerRadius = 8;
  if (d.isToday) row.backgroundColor = C.today;
  const day = row.addStack();
  day.layoutVertically();
  day.size = new Size(28, 0);
  text(day, DAY_SHORT[d.index], Font.boldSystemFont(8), C.muted);
  text(day, String(d.num), Font.heavySystemFont(13), C.ink);
  row.addSpacer(8);
  const body = row.addStack();
  body.layoutVertically();
  if (d.main) {
    text(body, titleOf(d.main), Font.boldSystemFont(13), C.ink, { lines: 1, scale: 0.8 });
    const extra = [detail(d.main, true), ...d.others.map((o) => `+ ${o.t === 'RENFO' ? 'renfo' : titleOf(o).toLowerCase()}`)].filter(Boolean).join(' · ');
    if (extra) text(body, extra, Font.systemFont(10), C.muted, { lines: 1, scale: 0.8 });
  } else {
    text(body, 'Repos', Font.boldSystemFont(13), C.muted, { lines: 1 });
  }
  row.addSpacer();
  if (d.state === 'done') symbol(row, 'checkmark.circle.fill', C.accent, 18);
  else if (d.state === 'missed') symbol(row, 'xmark.circle', C.muted, 18);
  else if (d.state === 'today') {
    const chip = row.addStack();
    chip.setPadding(2, 6, 2, 6);
    chip.cornerRadius = 6;
    chip.backgroundColor = C.accent;
    text(chip, 'AUJ.', Font.heavySystemFont(9), C.white);
  } else if (d.state === 'planned') symbol(row, 'circle', C.track, 18);
  else text(row, '–', Font.systemFont(13), C.muted);
}

function large(m) {
  const w = baseWidget();
  w.setPadding(14, 14, 12, 14);
  const top = w.addStack();
  top.centerAlignContent();
  const img = top.addImage(logoImage());
  img.imageSize = new Size(22, 22);
  top.addSpacer(8);
  const titles = top.addStack();
  titles.layoutVertically();
  text(titles, `Semaine ${m.week.n} · ${m.week.p}${m.week.r ? ' · allégée' : ''}`, Font.heavySystemFont(14), C.ink, { lines: 1, scale: 0.8 });
  text(titles, weekRange(m.week), Font.systemFont(11), C.muted, { lines: 1 });
  top.addSpacer();
  text(top, countdown(m), Font.heavySystemFont(20), C.accent, { lines: 1 });
  w.addSpacer(8);
  const metrics = w.addStack();
  const p = m.progress;
  metric(metrics, 140, `${fmtNum(p.km)} / ${p.targetKm} km`, p.km, p.targetKm, C.accent);
  metrics.addSpacer();
  metric(metrics, 140, `${Math.round(p.dp)} / ${p.targetDp} m D+`, p.dp, p.targetDp, C.ink);
  w.addSpacer(6);
  const list = w.addStack();
  list.layoutVertically();
  m.days.forEach((d) => dayRow(list, d));
  w.addSpacer();
  const foot = m.outdatedScript ? 'Nouvelle version du script dans TrailCoach › Réglages' : m.next ? `Ensuite : ${nextLabel(m.next)}` : '';
  if (foot) text(w, foot, Font.systemFont(11), C.muted, { lines: 1, scale: 0.75 });
  return w;
}

function accessoryInline(m) {
  const w = baseWidget(false);
  const s = m.todayMain;
  w.addText(s ? `${titleOf(s)}${s.km > 0 ? ` ${fmtKm(s.km)}` : ''}${s.ok ? ' ✓' : ''}` : `Repos · ${countdown(m)}`);
  return w;
}

function accessoryCircular(m, param) {
  const w = baseWidget(false);
  w.addAccessoryWidgetBackground = true;
  const week = param === 'semaine' || param === 'seances' || param === 'séances';
  const p = m.progress;
  const fraction = week ? (p && p.sessions ? p.sessionsDone / p.sessions : 0) : (m.week ? m.week.n / m.total : 0);
  w.backgroundImage = ringImage(fraction);
  const col = w.addStack();
  col.layoutVertically();
  col.centerAlignContent();
  const center = (value, font, opacity) => {
    const r = col.addStack();
    r.addSpacer();
    text(r, value, font, C.white, { lines: 1, scale: 0.6, opacity });
    r.addSpacer();
  };
  if (week) {
    center(`${p ? p.sessionsDone : 0}/${p ? p.sessions : 0}`, Font.heavySystemFont(17), 1);
    center('séances', Font.boldSystemFont(8), 0.75);
  } else if (m.daysToRace === 0) {
    center('Jour J', Font.heavySystemFont(14), 1);
  } else {
    center('J-', Font.boldSystemFont(9), 0.75);
    center(String(m.daysToRace), Font.heavySystemFont(m.daysToRace > 99 ? 17 : 20), 1);
  }
  return w;
}

function accessoryRectangular(m) {
  const w = baseWidget(false);
  w.addAccessoryWidgetBackground = true;
  w.setPadding(4, 8, 4, 8);
  const s = m.todayMain;
  text(w, s && s.t === 'COURSE' ? 'JOUR J' : s && s.ok ? "AUJOURD'HUI · FAITE" : "AUJOURD'HUI", Font.heavySystemFont(11), C.white, { lines: 1, opacity: 0.75 });
  text(w, s ? titleOf(s) : 'Repos', Font.heavySystemFont(15), C.white, { lines: 1, scale: 0.7 });
  const d = s ? detail(s, true) : m.next ? `Ensuite : ${DAY_LOWER[dayIndex(m.next.d)]} ${titleOf(m.next)}` : countdown(m);
  if (d) text(w, d, Font.semiboldSystemFont(12), C.white, { lines: 1, scale: 0.7, opacity: 0.85 });
  return w;
}

function buildWidget(family, snap, param, now) {
  if (!snap) return messageWidget(family, 'Widget à relier', 'Dans TrailCoach › Réglages › Widget iPhone, touchez « Mettre à jour le widget ».');
  const m = model(snap, now);
  if (m.raceOver) return messageWidget(family, 'Course terminée', `Bravo ! Créez votre prochain objectif dans TrailCoach, puis mettez à jour le widget.`);
  if (m.stale) return messageWidget(family, 'À mettre à jour', 'Ouvrez TrailCoach › Réglages › Widget iPhone et touchez « Mettre à jour le widget ».');
  switch (family) {
    case 'small': return param === 'course' || param === 'compte' ? smallCountdown(m) : smallToday(m);
    case 'large':
    case 'extraLarge': return large(m);
    case 'accessoryInline': return accessoryInline(m);
    case 'accessoryCircular': return accessoryCircular(m, param);
    case 'accessoryRectangular': return accessoryRectangular(m);
    default: return medium(m);
  }
}

/* ------------------------------ lancement ------------------------------ */

const PREVIEWS = [
  ['Petit · séance du jour', 'small', ''],
  ['Petit · compte à rebours', 'small', 'course'],
  ['Moyen', 'medium', ''],
  ['Grand', 'large', ''],
  ['Écran verrouillé · rond J-', 'accessoryCircular', ''],
  ['Écran verrouillé · rond séances', 'accessoryCircular', 'semaine'],
  ['Écran verrouillé · rectangle', 'accessoryRectangular', ''],
  ['Écran verrouillé · ligne', 'accessoryInline', ''],
];

async function present(w, family) {
  const fn = {
    small: 'presentSmall', medium: 'presentMedium', large: 'presentLarge',
    accessoryCircular: 'presentAccessoryCircular', accessoryRectangular: 'presentAccessoryRectangular', accessoryInline: 'presentAccessoryInline',
  }[family] || 'presentMedium';
  await (typeof w[fn] === 'function' ? w[fn]() : w.presentMedium());
}

async function run() {
  const now = new Date();
  const incoming = args.queryParameters && args.queryParameters.data;
  if (incoming) {
    const alert = new Alert();
    try {
      const data = saveIncoming(incoming);
      const until = data.weeks && data.weeks.length ? data.weeks[data.weeks.length - 1].e : null;
      alert.title = 'Widget mis à jour';
      alert.message = `${data.sessions.length} séances reçues${until ? ` jusqu'au ${longDate(until)}` : ''}. Le widget se rafraîchit dans les minutes qui suivent.`;
    } catch (e) {
      alert.title = 'Échec de la mise à jour';
      alert.message = e.message;
    }
    alert.addAction('OK');
    await alert.present();
    return;
  }

  const snap = await readSnapshot();
  const param = String(args.widgetParameter || '').trim().toLowerCase();
  if (config.runsInWidget) {
    Script.setWidget(buildWidget(config.widgetFamily || 'medium', snap, param, now));
    return;
  }
  // Lancé depuis l'app Scriptable : aperçu au choix
  const pick = new Alert();
  pick.title = 'TrailCoach';
  pick.message = snap
    ? `Programme reçu le ${new Date(snap.at).toLocaleDateString('fr-FR')}${(snap.sv || 0) > SCRIPT_VERSION ? '. Une nouvelle version du script est disponible dans TrailCoach › Réglages.' : '.'}`
    : 'Aucun programme reçu pour l’instant : touchez « Mettre à jour le widget » dans TrailCoach › Réglages.';
  PREVIEWS.forEach(([label]) => pick.addAction(label));
  pick.addCancelAction('Fermer');
  const i = await pick.presentSheet();
  if (i < 0) return;
  const [, family, p] = PREVIEWS[i];
  await present(buildWidget(family, snap, p, now), family);
}

await run();
Script.complete();
