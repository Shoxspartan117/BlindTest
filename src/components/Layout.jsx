import { Disc3 } from 'lucide-react'
import { ConnectionStatus } from './DesignSystem'
import { routePath } from '../lib/routes'

export function Brand({ subtitle = 'Musique · Ensemble · En direct' }) {
  return <a href={routePath()} className="inline-flex items-center gap-3 text-white no-underline">
    <span className="grid h-10 w-10 place-items-center rounded-full border border-white"><Disc3 size={20} strokeWidth={1.3} /></span>
    <span><span className="block text-xs font-semibold tracking-[0.2em]">BLIND TEST</span><span className="mt-1 block text-[9px] uppercase tracking-[0.14em] text-muted">{subtitle}</span></span>
  </a>
}

export function Header({ connected, label }) {
  return <header className="flex min-h-20 items-center justify-between gap-4 border-b border-line px-5 sm:px-8 lg:px-12">
    <Brand /><div className="flex items-center gap-4 sm:gap-8"><span className="hidden text-[10px] uppercase tracking-label text-muted sm:block">{label}</span><ConnectionStatus connected={connected} /></div>
  </header>
}

export function SectionHeading({ eyebrow, title, action }) {
  return <div className="flex items-end justify-between gap-4"><div><p className="eyebrow">{eyebrow}</p><h2 className="mt-2 text-xl font-medium tracking-tight sm:text-2xl">{title}</h2></div>{action}</div>
}
