import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Cloud, Database, Download, Laptop, Moon, Palette, Smartphone, Sun, Trash2, Upload, Watch } from 'lucide-react';
import { Button, Card, Collapse, SectionTitle, cx } from './ui';
import { clearAll, exportAll, importAll } from '../lib/storage';
import { cloudConfigured } from '../lib/cloud';
import WatchCard from './WatchCard';
import WidgetCard, { sentAgo } from './WidgetCard';
import { snapshotFingerprint } from '../lib/widget';
import { usePersistentState } from '../lib/storage';
import AccountCard, { useCloud } from './AccountCard';

/**
 * Bandeau des Réglages : une ligne (icône, titre, état en un coup d'œil) qui se déplie au toucher.
 * Un seul bandeau ouvert à la fois pour garder la page légère.
 */
function Section({ id, icon: Icon, title, summary, open, onToggle, tone, children }) {
  const color = tone === 'danger' ? 'var(--type-vma)' : undefined;
  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        onClick={() => onToggle(open ? null : id)}
        aria-expanded={open}
        aria-controls={`reglage-${id}`}
        className="press-soft flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-sunken/40 sm:px-5"
      >
        <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', !color && 'bg-accent/10 text-accent')} style={color ? { color, background: `color-mix(in srgb, ${color} 10%, transparent)` } : undefined}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-extrabold" style={color ? { color } : undefined}>{title}</span>
          {summary && <span className="block truncate text-xs font-semibold text-muted">{summary}</span>}
        </span>
        <ChevronDown className={cx('h-4 w-4 shrink-0 text-muted', open && 'rotate-180')} style={{ transition: 'transform var(--spring-duration) var(--spring)' }} />
      </button>
      <Collapse open={open} id={`reglage-${id}`} className="border-t border-line px-4 pb-5 pt-4 sm:px-5">{children}</Collapse>
    </Card>
  );
}

export default function SettingsTab({ theme, setTheme, stats, intervals, setIntervals, onSendPlan, openSection = null, icuNotice = null, onDismissIcuNotice, widgetSnapshot = null }) {
  const fileRef = useRef(null);
  const [message, setMessage] = useState(null);
  const [open, setOpen] = useState(openSection);
  useEffect(() => { if (openSection) setOpen(openSection); }, [openSection]); // demande d'ouverture alors que les Réglages sont déjà affichés
  const cloud = useCloud();
  // Dernier envoi au widget : propre à cet iPhone, donc non synchronisé
  const [widgetSync, setWidgetSync] = usePersistentState('widgetSync', null);
  const widgetFp = snapshotFingerprint(widgetSnapshot);

  const download = () => {
    const blob = new Blob([JSON.stringify(exportAll(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trailcoach-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const restore = async (file) => {
    if (!file) return;
    try {
      importAll(JSON.parse(await file.text()));
      window.location.reload();
    } catch (e) {
      setMessage(e.message || 'Fichier illisible.');
    }
  };

  const themes = [
    { value: 'light', label: 'Clair', icon: Sun },
    { value: 'dark', label: 'Sombre', icon: Moon },
    { value: 'system', label: 'Auto', icon: Laptop },
  ];

  const accountSummary = !cloudConfigured
    ? 'Bientôt disponible'
    : cloud.user
      ? `${cloud.user.email} · ${cloud.status === 'offline' ? 'hors connexion' : cloud.status === 'error' ? 'erreur de synchronisation' : 'sauvegardé'}`
      : 'Non connecté · données sur cet appareil';
  const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <SectionTitle title="Réglages" className="mb-5" />

      <Section id="account" icon={Cloud} title="Compte" summary={accountSummary} open={open === 'account'} onToggle={setOpen}>
        <AccountCard bare />
      </Section>

      <Section id="watch" icon={Watch} title="Montre" summary={intervals ? `Connectée${intervals.athleteName ? ` · ${intervals.athleteName}` : ''}` : 'Non connectée · Suunto, Garmin, Coros…'} open={open === 'watch'} onToggle={setOpen}>
        <WatchCard bare intervals={intervals} setIntervals={setIntervals} onSendPlan={onSendPlan} notice={icuNotice} onDismissNotice={onDismissIcuNotice} />
      </Section>

      {widgetSnapshot && (
        <Section
          id="widget"
          icon={Smartphone}
          title="Widget iPhone"
          summary={!widgetSync ? 'Séance du jour sur l’écran d’accueil' : widgetSync.fp === widgetFp ? `À jour · envoyé ${sentAgo(widgetSync.at)}` : 'Changements à envoyer'}
          open={open === 'widget'}
          onToggle={setOpen}
        >
          <WidgetCard snapshot={widgetSnapshot} fingerprint={widgetFp} sync={widgetSync} onSent={setWidgetSync} />
        </Section>
      )}

      {/* L'apparence n'a pas besoin de se déplier : le choix tient sur la ligne */}
      <Card className="flex items-center gap-3 px-4 py-3 sm:px-5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><Palette className="h-[18px] w-[18px]" /></span>
        <span className="min-w-0 flex-1 text-sm font-extrabold">Thème</span>
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-sunken p-1" role="group" aria-label="Thème">
          {themes.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              onClick={() => setTheme(value)}
              aria-pressed={theme === value}
              className={cx('press inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold', theme === value ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}
            >
              <Icon className={cx('h-3.5 w-3.5 max-sm:hidden', theme === value && 'text-accent')} /> {label}
            </button>
          ))}
        </div>
      </Card>

      <Section id="data" icon={Database} title="Sauvegarde" summary={`${plural(stats.activities, 'sortie')} · ${stats.completed} séance${stats.completed > 1 ? 's' : ''} validée${stats.completed > 1 ? 's' : ''}`} open={open === 'data'} onToggle={setOpen}>
        <p className="text-sm text-muted">
          {cloud.user ? 'Déjà sauvegardé sur votre compte.' : 'Enregistré dans ce navigateur uniquement.'} Un fichier de sauvegarde permet de changer d’appareil.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button variant="ghost" onClick={download}><Download className="h-4 w-4" /> Exporter</Button>
          <Button variant="ghost" onClick={() => fileRef.current?.click()}><Upload className="h-4 w-4" /> Restaurer</Button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => restore(e.target.files?.[0])} />
        </div>
        {message && <p className="mt-3 text-sm font-semibold" style={{ color: 'var(--type-vma)' }}>{message}</p>}
      </Section>

      <Section id="reset" icon={Trash2} title="Réinitialiser l’app" tone="danger" open={open === 'reset'} onToggle={setOpen}>
        <p className="text-sm text-muted">Efface le profil, le programme, les séances et les sorties de ce navigateur{cloud.user ? ' et vous déconnecte. La copie en ligne est conservée' : ''}.</p>
        <Button
          variant="danger"
          className="mt-4"
          onClick={() => {
            if (window.confirm('Effacer toutes les données TrailCoach de ce navigateur ?')) {
              clearAll();
              window.location.reload();
            }
          }}
        >
          <Trash2 className="h-4 w-4" /> Tout effacer
        </Button>
      </Section>

      <p className="pt-3 text-center text-xs text-muted">TrailCoach · calculé sur votre appareil, sans IA.</p>
      <p className="text-center text-xs font-semibold text-muted">
        <a href="/confidentialite.html" className="hover:text-ink">Confidentialité</a> · <a href="/conditions.html" className="hover:text-ink">Conditions d’utilisation</a>
      </p>
    </div>
  );
}
