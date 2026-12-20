import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, Copy, ExternalLink, RefreshCw, Smartphone } from 'lucide-react';
import { Button, Collapse, buttonClass, cx } from './ui';
import { WIDGET_NAME, isAppleMobile, widgetLinks } from '../lib/widget';

const SCRIPTABLE_URL = 'https://apps.apple.com/app/scriptable/id1405459188';

/** « il y a 3 h », « il y a 2 j » */
export function sentAgo(at) {
  const min = Math.round((Date.now() - at) / 60000);
  if (min < 1) return 'à l’instant';
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  return `il y a ${Math.round(h / 24)} j`;
}

const Code = ({ children }) => <span className="rounded bg-sunken px-1 py-0.5 font-mono text-[12px] font-bold text-ink">{children}</span>;
const Strong = ({ children }) => <span className="font-bold text-ink">{children}</span>;

const STEPS = [
  <>Installez l’app gratuite <a href={SCRIPTABLE_URL} target="_blank" rel="noreferrer" className="font-bold text-accent underline-offset-2 hover:underline">Scriptable</a>, puis ouvrez-la une fois.</>,
  <>Touchez <Strong>Copier le script</Strong> ci-dessus. Dans Scriptable : <Strong>+</Strong>, collez, puis touchez le titre pour renommer le script <Code>{WIDGET_NAME}</Code>.</>,
  <>Dans l’app Raccourcis : <Strong>+</Strong>, nommez le raccourci <Code>{WIDGET_NAME}</Code> et ajoutez l’action <Strong>Enregistrer le fichier</Strong> : Fichier = <Strong>Entrée du raccourci</Strong>, « Demander où enregistrer » désactivé, dossier <Strong>iCloud Drive › Scriptable</Strong>, sous-chemin <Code>trailcoach.json</Code>, « Écraser si le fichier existe » activé.</>,
  <>Touchez <Strong>Mettre à jour le widget</Strong> ci-dessus et acceptez d’ouvrir Raccourcis (puis <Strong>Toujours autoriser</Strong> l’accès au dossier).</>,
  <>Écran d’accueil : appui long › <Strong>Modifier</Strong> › <Strong>Ajouter un widget</Strong> › Scriptable › choisissez la taille. Puis appui long sur le widget › <Strong>Modifier le widget</Strong> › Script : <Code>{WIDGET_NAME}</Code>.</>,
  <>Écran verrouillé : appui long › <Strong>Personnaliser</Strong> › touchez la zone des widgets › Scriptable, puis choisissez le script <Code>{WIDGET_NAME}</Code>.</>,
];

/**
 * Widget iPhone : l'app envoie le résumé des semaines à venir au raccourci « TrailCoach »,
 * qui le range dans le dossier de Scriptable. Rien ne passe par un serveur.
 */
export default function WidgetCard({ snapshot, fingerprint, sync, onSent }) {
  const [source, setSource] = useState(null);
  const [copy, setCopy] = useState('idle'); // idle | done | manual
  const [guideOpen, setGuideOpen] = useState(!sync);
  const links = useMemo(() => widgetLinks(snapshot), [snapshot]);
  const apple = useMemo(isAppleMobile, []);

  // Le script est chargé à l'ouverture du bandeau : la copie doit se faire d'un seul geste (exigence d'iOS)
  useEffect(() => {
    let alive = true;
    import('../../scriptable/TrailCoach.js?raw').then((m) => { if (alive) setSource(m.default); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const copyScript = () => {
    if (!source) return;
    if (!navigator.clipboard?.writeText) { setCopy('manual'); return; }
    navigator.clipboard.writeText(source).then(() => setCopy('done'), () => setCopy('manual'));
  };

  const upToDate = sync && sync.fp === fingerprint;
  const sent = () => onSent({ at: Date.now(), fp: fingerprint });

  return (
    <div>
      <p className="text-sm text-muted">
        Votre séance du jour, la semaine et le compte à rebours sur l’écran d’accueil et l’écran verrouillé, avec l’app gratuite Scriptable.
        Le widget garde les {snapshot?.weeks?.length || 4} prochaines semaines : renvoyez-les après avoir validé des séances.
      </p>

      {!apple && (
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-sunken px-3 py-2.5 text-sm font-semibold">
          <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
          À faire depuis votre iPhone, dans TrailCoach ajouté à l’écran d’accueil.
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {apple && links.shortcut ? (
          <a href={links.shortcut} onClick={sent} className={buttonClass('primary')}>
            <RefreshCw className="h-4 w-4" /> Mettre à jour le widget
          </a>
        ) : (
          <Button disabled><RefreshCw className="h-4 w-4" /> Mettre à jour le widget</Button>
        )}
        <Button variant="ghost" onClick={copyScript} disabled={!source}>
          {copy === 'done' ? <><Check className="h-4 w-4 text-accent" /> Script copié</> : <><Copy className="h-4 w-4" /> Copier le script</>}
        </Button>
      </div>

      <p className="mt-3 text-xs font-semibold text-muted" aria-live="polite">
        {!sync ? 'Rien n’a encore été envoyé au widget.' : upToDate ? `À jour · envoyé ${sentAgo(sync.at)}.` : `Le programme a changé depuis le dernier envoi (${sentAgo(sync.at)}).`}
      </p>
      {apple && links.scriptable && (
        <p className="mt-1 text-xs text-muted">
          Le raccourci ne s’ouvre pas ?{' '}
          <a href={links.scriptable} onClick={sent} className="font-bold text-accent underline-offset-2 hover:underline">Envoyer directement à Scriptable</a>
        </p>
      )}

      {copy === 'manual' && source && (
        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold text-muted">La copie automatique a échoué : sélectionnez tout le texte ci-dessous et copiez-le.</p>
          <textarea
            readOnly
            value={source}
            onFocus={(e) => e.target.select()}
            className="h-40 w-full rounded-xl border border-line bg-sunken p-3 font-mono text-[11px] leading-snug"
            aria-label="Script du widget"
          />
        </div>
      )}

      <div className="mt-5 rounded-2xl border border-line">
        <button
          type="button"
          onClick={() => setGuideOpen((v) => !v)}
          aria-expanded={guideOpen}
          aria-controls="widget-guide"
          className="press-soft flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-extrabold"
        >
          <span className="flex-1">Installer le widget (une seule fois)</span>
          <ChevronDown className={cx('h-4 w-4 text-muted', guideOpen && 'rotate-180')} style={{ transition: 'transform var(--spring-duration) var(--spring)' }} />
        </button>
        <Collapse open={guideOpen} id="widget-guide" className="border-t border-line px-4 pb-4 pt-3">
          <ol className="space-y-2.5">
            {STEPS.map((step, i) => (
              <li key={i} className="flex gap-3 text-sm leading-snug text-muted">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent/10 text-[11px] font-black text-accent">{i + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-xs leading-relaxed text-muted">
            Variantes : écrivez <Code>course</Code> dans « Parameter » du petit widget pour le compte à rebours, ou <Code>semaine</Code> sur le rond de l’écran verrouillé pour les séances de la semaine.
            iOS rafraîchit le widget de lui-même, en général en quelques minutes.{' '}
            <a href={SCRIPTABLE_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-bold text-accent">Scriptable sur l’App Store <ExternalLink className="h-3 w-3" /></a>
          </p>
        </Collapse>
      </div>
    </div>
  );
}
