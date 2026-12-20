import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export function cx(...parts) {
  return parts.filter(Boolean).join(' ');
}

export function Card({ className, children, ...rest }) {
  return (
    <div className={cx('bg-surface border border-line rounded-xl2 card-shadow', className)} {...rest}>
      {children}
    </div>
  );
}

export function SectionTitle({ eyebrow, title, action, className }) {
  return (
    <div className={cx('flex items-end justify-between gap-4', className)}>
      <div>
        {eyebrow && <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted">{eyebrow}</div>}
        <h2 className="font-display text-xl sm:text-2xl font-extrabold leading-tight">{title}</h2>
      </div>
      {action}
    </div>
  );
}

const BUTTON_VARIANTS = {
  primary: 'bg-accent text-white hover:brightness-110 shadow-sm shadow-accent/30',
  ink: 'bg-ink text-bg hover:opacity-90',
  ghost: 'bg-transparent text-ink hover:bg-sunken border border-line',
  subtle: 'bg-sunken text-ink hover:bg-line/60',
  danger: 'bg-transparent text-[color:var(--type-vma)] border border-[color:var(--type-vma)]/40 hover:bg-[color:var(--type-vma)]/10',
};

const BUTTON_SIZES = { sm: 'h-9 px-3 text-xs', md: 'h-11 px-4 text-sm', lg: 'h-12 px-5 text-sm' };
/** Classes d'un bouton, pour donner le même aspect à un lien (<a>). */
export const buttonClass = (variant = 'primary', size = 'md') => cx(
  'press inline-flex items-center justify-center gap-2 rounded-xl font-bold disabled:opacity-40 disabled:pointer-events-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
  BUTTON_VARIANTS[variant],
  BUTTON_SIZES[size],
);

export function Button({ variant = 'primary', size = 'md', className, children, ...rest }) {
  return (
    <button
      type="button"
      className={cx(
        buttonClass(variant, size),
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function TypeChip({ type, info, className }) {
  return (
    <span
      className={cx('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider', className)}
      style={{ color: info.color, background: `color-mix(in srgb, ${info.color} 14%, transparent)` }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: info.color }} />
      {info.short || type}
    </span>
  );
}

export function Stat({ label, value, unit, accent, className }) {
  return (
    <div className={className}>
      <div className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted">{label}</div>
      <div className={cx('font-display text-2xl font-extrabold tabular leading-tight', accent && 'text-accent')}>
        {value}
        {unit && <span className="ml-1 text-sm font-bold text-muted">{unit}</span>}
      </div>
    </div>
  );
}

export function Field({ label, hint, children, htmlFor }) {
  return (
    <label className="block" htmlFor={htmlFor}>
      <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const inputClass =
  'w-full h-11 rounded-xl border border-line bg-sunken/60 px-3.5 text-sm font-semibold text-ink placeholder:text-muted/70 focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 transition';

/**
 * Curseur avec valeur modifiable au clavier : un appui sur le chiffre ouvre un champ de saisie
 * (plus précis que le curseur pour un dénivelé ou une distance à la décimale près).
 */
export function RangeField({ label, value, unit, min, max, step, onChange, hint, inputStep }) {
  const [draft, setDraft] = useState(null);
  const precision = inputStep ?? step;
  const commit = () => {
    if (draft == null) return;
    const n = Number(String(draft).replace(',', '.').replace(/\s/g, ''));
    if (draft !== '' && Number.isFinite(n)) {
      const clamped = Math.min(max, Math.max(min, n));
      const rounded = Math.round(clamped / precision) * precision;
      onChange(Number(rounded.toFixed(4)));
    }
    setDraft(null);
  };
  return (
    <div className="rounded-xl border border-line bg-sunken/40 p-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="text-xs font-bold uppercase tracking-wider text-muted">{label}</span>
        {draft != null ? (
          <span className="flex items-baseline">
            <input
              autoFocus
              inputMode="decimal"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setDraft(null); }}
              onFocus={(e) => e.currentTarget.select()}
              className="font-display h-9 w-24 rounded-lg border border-accent bg-surface px-2 text-right text-xl font-extrabold tabular focus:outline-none focus:ring-2 focus:ring-accent/20"
              aria-label={`${label} (${unit || 'valeur'})`}
            />
            {unit && <span className="ml-1 text-xs font-bold text-muted">{unit}</span>}
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setDraft(String(value).replace('.', ','))}
            className="font-display -mr-1 rounded-lg px-1 text-xl font-extrabold tabular underline decoration-muted/40 decoration-dotted underline-offset-4 transition hover:bg-sunken"
            aria-label={`${label} : ${String(value).replace('.', ',')} ${unit || ''}. Toucher pour saisir une valeur`}
            title="Toucher pour saisir une valeur précise"
          >
            {String(value).replace('.', ',')}
            {unit && <span className="ml-1 text-xs font-bold text-muted no-underline">{unit}</span>}
          </button>
        )}
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full cursor-pointer"
        aria-label={label}
      />
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </div>
  );
}

/** Contrôle segmenté façon iOS : la pastille blanche glisse sur un ressort jusqu'à l'option choisie. */
export function Segmented({ options, value, onChange, className }) {
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const n = options.length;
  return (
    <div className={cx('relative grid gap-1 rounded-xl bg-sunken p-1', className)} style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-1 left-1 top-1 rounded-lg bg-surface shadow-sm"
        style={{
          width: `calc((100% - 0.5rem - ${(n - 1) * 0.25}rem) / ${n})`,
          transform: `translateX(calc(${index * 100}% + ${index * 0.25}rem))`,
          transition: 'transform var(--spring-duration) var(--spring)',
          opacity: options.some((o) => o.value === value) ? 1 : 0,
        }}
      />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx(
            'press relative rounded-lg px-2 py-2 text-xs font-bold',
            value === o.value ? 'text-ink' : 'text-muted hover:text-ink',
          )}
          aria-pressed={value === o.value}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Bloc qui se déplie et se replie en douceur (hauteur animée sur la courbe iOS).
 * Le contenu reste affiché le temps de la fermeture, puis est retiré.
 */
export function Collapse({ open, children, className, id }) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) { setMounted(true); return undefined; }
    const t = setTimeout(() => setMounted(false), 420);
    return () => clearTimeout(t);
  }, [open]);
  return (
    <div
      id={id}
      className="grid"
      style={{ gridTemplateRows: open ? '1fr' : '0fr', opacity: open ? 1 : 0, transition: 'grid-template-rows 0.42s var(--ease-ios), opacity 0.3s ease' }}
      aria-hidden={!open}
    >
      <div className="min-h-0 overflow-hidden">
        {(open || mounted) && <div className={className}>{children}</div>}
      </div>
    </div>
  );
}

/** Nombre qui défile jusqu'à sa nouvelle valeur (comme les compteurs d'iOS) au lieu de changer d'un coup. */
export function AnimatedNumber({ value, format = (v) => Math.round(v), duration = 650 }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const target = Number(value);
    const start = Number(from.current);
    if (!Number.isFinite(target) || !Number.isFinite(start) || start === target
      || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      from.current = value; setShown(value); return undefined;
    }
    let raf;
    const t0 = performance.now();
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / duration);
      const e = 1 - (1 - k) ** 4; // freinage progressif
      const v = start + (target - start) * e;
      from.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{typeof shown === 'number' ? format(shown) : shown}</>;
}

export function ProgressBar({ value, className, color = 'var(--accent)' }) {
  return (
    <div className={cx('h-2 w-full overflow-hidden rounded-full bg-sunken', className)}>
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color, transition: 'width 0.7s var(--spring), background-color 0.3s' }} />
    </div>
  );
}

export function Logo({ compact }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid h-9 w-9 place-items-center rounded-lg bg-accent text-white shadow-sm shadow-accent/30">
        <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden="true">
          <path d="M3 25 L12 10 L17 18 L20.5 13 L29 25 Z" fill="currentColor" />
          <path d="M12 10 L14.5 14 L12.7 13.2 L10.6 14.6 Z" fill="rgb(var(--accent-rgb))" opacity="0.5" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-none">
          <div className="font-display text-lg font-black tracking-tight">
            TRAIL<span className="text-accent">COACH</span>
          </div>
        </div>
      )}
    </div>
  );
}

const SheetContext = createContext(null);

/**
 * Ferme la feuille modale en cours avec son animation de sortie.
 * À utiliser par les boutons « Fermer » placés dans la feuille ; hors feuille, appelle simplement `fallback`.
 */
export function useSheetClose(fallback) {
  const close = useContext(SheetContext);
  return close || fallback;
}

/** Bouton « Fermer » d'une feuille : déclenche l'animation de sortie avant de fermer. */
export function SheetCloseButton({ onClose, className, children, ...rest }) {
  const close = useSheetClose(onClose);
  return <button type="button" onClick={close} className={cx('press', className)} {...rest}>{children}</button>;
}

/**
 * Feuille modale façon iOS, rendue directement dans <body> pour passer au-dessus
 * de l'en-tête et de la barre d'onglets.
 *  - téléphone : monte depuis le bas avec la courbe des feuilles iOS ; une poignée permet de la tirer vers le bas pour la fermer
 *  - ordinateur : apparaît au centre sur un ressort
 * Échap, le fond ou la poignée la ferment avec une animation de sortie ; la page ne défile plus derrière.
 */
export function Overlay({ label, onClose, closeOnBackdrop = true, children }) {
  const [closing, setClosing] = useState(false);
  const [drag, setDrag] = useState(0);
  const dragRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const close = useCallback(() => {
    setClosing(true);
    setTimeout(() => closeRef.current(), 300);
  }, []);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && closeOnBackdrop) close(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [close, closeOnBackdrop]);

  // Tirer la feuille vers le bas (téléphone) : au-delà de 110 px ou d'un geste rapide, elle se ferme
  const onPointerDown = (e) => {
    if (!closeOnBackdrop) return;
    dragRef.current = { y: e.clientY, t: performance.now() };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    if (!dragRef.current) return;
    const dy = e.clientY - dragRef.current.y;
    setDrag(dy > 0 ? dy : dy / 6); // résistance vers le haut, comme sur iOS
  };
  const onPointerUp = (e) => {
    if (!dragRef.current) return;
    const dy = e.clientY - dragRef.current.y;
    const speed = dy / Math.max(1, performance.now() - dragRef.current.t);
    dragRef.current = null;
    if (dy > 110 || speed > 0.6) close();
    else setDrag(0);
  };

  return createPortal(
    <SheetContext.Provider value={close}>
      <div
        className={cx('sheet-backdrop fixed inset-0 z-[60] flex items-end justify-center bg-night/55 backdrop-blur-[6px] sm:items-center sm:p-6', closing && 'is-closing')}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        onMouseDown={(e) => { if (closeOnBackdrop && e.target === e.currentTarget) close(); }}
      >
        <div
          className={cx('sheet-panel relative flex w-full justify-center', closing && 'is-closing', dragRef.current && 'is-dragging')}
          style={!closing && drag ? { transform: `translateY(${drag}px)` } : undefined}
          onMouseDown={(e) => { if (closeOnBackdrop && e.target === e.currentTarget) close(); }}
        >
          {closeOnBackdrop && (
            <div
              className="absolute inset-x-0 top-0 z-10 flex h-6 cursor-grab touch-none justify-center pt-2 sm:hidden"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              aria-hidden="true"
            >
              <span className="h-[5px] w-9 rounded-full bg-muted/40" />
            </div>
          )}
          {children}
        </div>
      </div>
    </SheetContext.Provider>,
    document.body,
  );
}
