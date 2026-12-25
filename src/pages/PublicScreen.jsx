import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { QRCodeSVG } from 'qrcode.react'
import { CircularTimer, Leaderboard } from '../components/DesignSystem'
import { Brand } from '../components/Layout'

export default function PublicScreen({ game, remaining, joinUrl, onEnableAudio, audioEnabled }) {
  const reduced = useReducedMotion()
  const question = game.question
  const revealed = game.status === 'revealed'
  const ranking = game.status === 'leaderboard' || game.status === 'finished'
  const podium = game.status === 'finished'
  return <main className="flex min-h-screen flex-col bg-canvas px-[5vw] py-7 text-white lg:py-10">
    <header className="flex items-center justify-between gap-6"><Brand subtitle="Écran public" /><div className="flex items-center gap-6"><span className="hidden text-xs uppercase tracking-label text-muted sm:block">{game.name || 'Blind Test Live'}</span><button onClick={onEnableAudio} className="min-h-11 border border-line px-4 text-xs">{audioEnabled ? 'Son activé' : 'Activer le son'}</button></div></header>
    <AnimatePresence mode="wait"><motion.div key={`${game.status}-${question?.id || ''}`} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduced ? undefined : { opacity: 0 }} transition={{ duration: reduced ? 0 : 0.3 }} className="flex flex-1 flex-col justify-center py-10">
      {ranking ? <div className="mx-auto w-full max-w-4xl"><p className="eyebrow">{podium ? 'Résultats finaux' : 'En direct'}</p><h1 className="mt-4 text-5xl font-light tracking-tight sm:text-7xl">{podium ? 'Le podium.' : 'Classement.'}</h1>
        {podium && game.leaderboard?.length > 0 && <div className="mt-12 grid grid-cols-3 items-end gap-3 text-center">{[game.leaderboard[1], game.leaderboard[0], game.leaderboard[2]].map((entry, index) => <div key={index} className={`flex flex-col justify-end border border-line p-4 ${index === 1 ? 'min-h-48 bg-white text-canvas' : 'min-h-36 bg-panel'}`}><span className="text-4xl font-light">{[2, 1, 3][index]}</span><span className="mt-4 truncate text-sm font-medium">{entry?.name || '—'}</span><span className="mt-1 text-xs">{entry ? `${Number(entry.score).toLocaleString('fr-FR')} pts` : ''}</span></div>)}</div>}
        {!podium && <div className="mt-10"><Leaderboard entries={game.leaderboard} /></div>}
      </div> : question ? <div className="mx-auto w-full max-w-6xl">
        <div className="text-center"><p className="eyebrow">{game.name || 'Blind Test Live'} / Question {game.questionNumber || 1}{game.totalQuestions ? ` sur ${game.totalQuestions}` : ''}</p><h1 className="mt-4 break-words text-4xl font-light leading-tight tracking-tight sm:text-6xl">{question.text.replace(/ ([?!;:])/g, '\u00a0$1')}</h1></div>
        <div className="my-8 flex justify-center"><CircularTimer remaining={remaining} size={230} /></div>
        <div className="grid gap-3 sm:grid-cols-2">{question.answers.map((answer, index) => <div key={index} className={`flex min-h-20 items-center gap-4 border p-5 text-xl lg:text-3xl ${revealed && game.correctIndex === index ? 'border-white bg-white text-canvas' : 'border-line text-white'}`}><span className="text-sm opacity-70">{String.fromCharCode(65 + index)}</span><span className="min-w-0 break-words">{answer}</span>{revealed && game.correctIndex === index && <span className="ml-auto text-sm">✓ <span className="sr-only">Bonne réponse</span></span>}</div>)}</div>
      </div> : <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-12 md:flex-row"><div><p className="eyebrow">Une expérience musicale collective</p><h1 className="mt-5 text-6xl font-light tracking-tight sm:text-8xl">À l’écoute.</h1><p className="mt-6 text-lg text-muted">Scannez. Rejoignez. Jouez.</p><p className="mt-8 text-sm text-muted">{game.playerCount || 0} joueur{game.playerCount === 1 ? '' : 's'} connecté{game.playerCount === 1 ? '' : 's'}</p></div><div className="bg-white p-5"><QRCodeSVG value={joinUrl} size={200} bgColor="#ffffff" fgColor="#000000" title="QR code pour rejoindre la partie" /></div></div>}
    </motion.div></AnimatePresence>
    <footer className="flex justify-between border-t border-line pt-5 text-[10px] uppercase tracking-label text-muted"><span>Blind Test Live</span><span>{joinUrl}</span></footer>
  </main>
}
