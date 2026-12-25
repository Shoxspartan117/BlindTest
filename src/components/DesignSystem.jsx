import { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Check, LockKeyhole, Pause, Play, Square, Wifi, WifiOff, X } from 'lucide-react'

export function MinimalButton({ children, selected = false, className = '', ...props }) {
  const reduced = useReducedMotion()
  return (
    <motion.button
      whileHover={reduced || props.disabled ? undefined : { scale: 1.015 }}
      whileTap={reduced || props.disabled ? undefined : { scale: 0.985 }}
      className={`inline-flex min-h-11 items-center justify-center gap-2 border px-5 py-3 text-xs font-semibold uppercase tracking-label transition-colors disabled:cursor-not-allowed disabled:border-line disabled:text-muted disabled:opacity-50 ${selected ? 'border-white bg-white text-canvas' : 'border-white bg-transparent text-white hover:bg-white hover:text-canvas'} ${className}`}
      {...props}
    >{children}</motion.button>
  )
}

export function ProgressRing({ progress = 0, size = 220, stroke = 3, children, label }) {
  const reduced = useReducedMotion()
  const value = Math.max(0, Math.min(1, progress))
  const radius = 46
  const circumference = 2 * Math.PI * radius
  return (
    <div className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }} role={label ? 'img' : undefined} aria-label={label}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={radius} fill="none" stroke="#444444" strokeWidth={stroke} />
        <motion.circle cx="50" cy="50" r={radius} fill="none" stroke="#FFFFFF" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={circumference} initial={false} animate={{ strokeDashoffset: circumference * (1 - value) }} transition={{ duration: reduced ? 0 : 0.25, ease: 'linear' }} />
      </svg>
      {children}
    </div>
  )
}

export function CircularTimer({ remaining = 0, duration = 30, size = 240 }) {
  return <ProgressRing size={size} progress={duration > 0 ? remaining / duration : 0} label={`${Math.ceil(remaining)} secondes restantes`}>
    <div className="text-center"><span className="block text-6xl font-light tabular-nums tracking-tight sm:text-7xl">{String(Math.ceil(Math.max(0, remaining))).padStart(2, '0')}</span><span className="mt-2 block text-[10px] uppercase tracking-label text-muted">secondes</span></div>
  </ProgressRing>
}

export function AnswerCard({ letter, children, selected, correct, revealed, disabled, ...props }) {
  return (
    <button disabled={disabled} aria-pressed={selected} className={`group flex min-h-16 w-full items-center gap-4 border p-4 text-left transition-colors motion-safe:enabled:hover:scale-[1.01] ${selected || correct ? 'border-white bg-white text-canvas disabled:opacity-100' : 'border-white bg-transparent text-white disabled:opacity-70'} disabled:cursor-not-allowed`} {...props}>
      <span className={`grid h-9 w-9 shrink-0 place-items-center border text-xs font-semibold ${selected || correct ? 'border-canvas' : 'border-line'}`}>{letter}</span>
      <span className="min-w-0 flex-1 break-words text-sm font-medium leading-snug sm:text-base">{children}</span>
      {correct && <span className="flex items-center gap-1 text-xs"><Check size={16} /><span className="sr-only">Bonne réponse</span></span>}
      {revealed && selected && !correct && <span className="flex items-center gap-1 text-xs"><X size={16} /><span className="sr-only">Réponse incorrecte</span></span>}
      {disabled && !revealed && selected && <LockKeyhole size={15} aria-label="Réponse verrouillée" />}
    </button>
  )
}

export function ScoreDisplay({ score = 0, label = 'Votre score' }) {
  return <div><p className="eyebrow">{label}</p><p className="mt-2 text-4xl font-light tabular-nums tracking-tight sm:text-5xl">{Number(score).toLocaleString('fr-FR')} <span className="text-xs font-medium uppercase tracking-label text-muted">pts</span></p></div>
}

export function Leaderboard({ entries = [], compact = false }) {
  const reduced = useReducedMotion()
  if (!entries.length) return <p className="py-6 text-sm text-muted">Le classement apparaîtra ici.</p>
  return <ol>{entries.map((entry, index) => <motion.li layout={!reduced} key={entry.id ?? entry.name ?? index} transition={{ duration: reduced ? 0 : 0.3 }} className={`flex items-center gap-4 border-b border-line ${compact ? 'py-3' : 'py-4'}`}>
    <span className="w-7 text-xs tabular-nums text-muted">{String(index + 1).padStart(2, '0')}</span>
    <span className="min-w-0 flex-1 truncate text-sm font-medium sm:text-base">{entry.name}</span>
    <span className="text-sm tabular-nums">{Number(entry.score || 0).toLocaleString('fr-FR')} <span className="text-xs text-muted">pts</span></span>
  </motion.li>)}</ol>
}

export function MinimalModal({ title, children, onClose }) {
  const modal = useRef(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const previous = document.activeElement
    const element = modal.current
    element.querySelector('input, button, select, textarea, [tabindex]:not([tabindex="-1"])')?.focus()
    function onKeyDown(event) {
      if (event.key === 'Escape') closeRef.current()
      if (event.key !== 'Tab') return
      const focusable = [...element.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')]
      if (!focusable.length) { event.preventDefault(); return }
      if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable[focusable.length - 1].focus() }
      else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) { event.preventDefault(); focusable[0].focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => { document.removeEventListener('keydown', onKeyDown); previous?.focus() }
  }, [])
  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-5" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <div ref={modal} role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-lg border border-line bg-panel p-6 sm:p-8">
      <div className="mb-6 flex items-start justify-between gap-4"><h2 className="text-xl">{title}</h2><button className="grid h-11 w-11 place-items-center border border-line" onClick={onClose} aria-label="Fermer"><X size={18} /></button></div>{children}
    </div>
  </div>
}

export function ConnectionStatus({ connected }) {
  return <span role="status" className="inline-flex items-center gap-2 text-xs text-muted">{connected ? <Wifi size={14} /> : <WifiOff size={14} />} {connected ? 'Connecté' : 'Connexion en cours'}</span>
}

export function AudioPlayer({ title, playing, onPlay, onPause, onStop, progress = 0, disabled = false }) {
  return <div>
    <p className="eyebrow">Lecture audio</p><p className="mt-3 truncate text-sm">{title || 'Aucun titre sélectionné'}</p>
    <div className="mt-5 h-px bg-line"><div className="h-px bg-white transition-[width]" style={{ width: `${Math.max(0, Math.min(100, progress * 100))}%` }} /></div>
    <div className="mt-5 flex gap-3">
      {[[Play, 'Lecture', onPlay], [Pause, 'Pause', onPause], [Square, 'Stop', onStop]].map(([Icon, text, action]) => <button key={text} onClick={action} disabled={disabled || (text === 'Lecture' && playing) || (text === 'Pause' && !playing)} className="grid h-11 w-11 place-items-center rounded-full border border-line text-white transition-colors hover:border-white disabled:opacity-40" aria-label={text}><Icon size={16} /></button>)}
    </div>
  </div>
}
