import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Check, Headphones } from 'lucide-react'
import { AnswerCard, CircularTimer, Leaderboard, MinimalButton, ScoreDisplay } from '../components/DesignSystem'
import { Header } from '../components/Layout'

export default function Player({ connected, game, player, remaining, onJoin, onAnswer, onEnableAudio, audioEnabled, error }) {
  const reduced = useReducedMotion()
  const question = game.question
  const isLive = game.status === 'playing'
  const revealed = game.status === 'revealed'
  return <div className="min-h-screen"><Header connected={connected} label="Espace joueur" />
    {!player ? <main className="mx-auto flex min-h-[calc(100vh-81px)] max-w-xl flex-col justify-center px-6 py-16">
      <p className="eyebrow">Une expérience musicale en direct</p>
      <h1 className="mt-5 text-5xl font-light leading-[1.05] tracking-tight sm:text-7xl">À vous<br /><span className="text-muted">de jouer.</span></h1>
      <p className="mt-6 max-w-sm text-sm leading-7 text-muted">Écoutez. Reconnaissez. Répondez avant la fin du compte à rebours.</p>
      <form className="mt-12" onSubmit={event => { event.preventDefault(); const data = new FormData(event.currentTarget); onJoin(String(data.get('name') || '').trim()) }}>
        <label className="field-label" htmlFor="player-name">Votre pseudo</label><input id="player-name" name="name" className="field" placeholder="Comment vous appelez-vous ?" maxLength={24} required />
        <MinimalButton selected className="mt-4 w-full" disabled={!connected}>Rejoindre la partie <ArrowRight size={16} /></MinimalButton>
      </form>
      {error && <p role="alert" className="mt-4 text-sm text-white">{error}</p>}
      <p className="mt-12 text-xs text-muted">En attendant, montez le son.</p>
    </main> : <main className="mx-auto max-w-3xl px-5 pb-12 pt-8 sm:px-8">
      <div className="flex items-start justify-between gap-4"><div><p className="eyebrow">{game.name || 'Blind Test Live'}</p><p className="mt-2 text-sm text-muted">{question ? `Question ${game.questionNumber || 1}${game.totalQuestions ? ` / ${game.totalQuestions}` : ''}` : 'En attente de la prochaine question'}</p></div><span className="max-w-[40%] truncate text-sm">{player.name}</span></div>
      <AnimatePresence mode="wait"><motion.section key={question?.id || game.status} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduced ? undefined : { opacity: 0 }} transition={{ duration: reduced ? 0 : 0.25 }} className="mt-6 sm:mt-12">
        {game.status === 'leaderboard' || game.status === 'finished' ? <div><p className="eyebrow">{game.status === 'finished' ? 'Résultats finaux' : 'En direct'}</p><h1 className="mt-4 text-4xl font-light">Classement.</h1><div className="mt-8"><Leaderboard entries={game.leaderboard} /></div></div> : question ? <>
          <div className="flex justify-center"><CircularTimer remaining={remaining} size={200} /></div>
          <div className="mt-5 text-center sm:mt-10"><p className="eyebrow">{revealed ? 'Réponse révélée' : isLive ? 'À vous de répondre' : 'Question terminée'}</p><h1 className="mt-3 text-2xl font-medium leading-tight tracking-tight sm:text-3xl">{question.text}</h1></div>
          <div className="mt-5 grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:mt-8">{question.answers.map((answer, index) => <AnswerCard key={index} letter={String.fromCharCode(65 + index)} selected={player.answer === index} correct={revealed && game.correctIndex === index} revealed={revealed} disabled={!isLive || player.answer != null || remaining <= 0} onClick={() => onAnswer(index)}>{answer}</AnswerCard>)}</div>
          {player.answer != null && isLive && <p className="mt-4 flex items-center justify-center gap-2 text-xs text-muted"><Check size={14} /> Réponse enregistrée et verrouillée</p>}
          {revealed && <p className="mt-4 text-center text-sm">{player.answer === game.correctIndex ? 'Bonne réponse.' : player.answer == null ? 'Aucune réponse enregistrée.' : 'Réponse incorrecte.'}</p>}
        </> : <div className="py-16 text-center"><div className="mx-auto grid h-32 w-32 place-items-center rounded-full border border-line"><Headphones size={35} strokeWidth={1} /></div><h1 className="mt-8 text-3xl font-light">Vous êtes dans la partie.</h1><p className="mt-4 text-sm text-muted">La prochaine question apparaîtra ici.</p></div>}
      </motion.section></AnimatePresence>
      {error && <p role="alert" className="mt-5 text-center text-sm">{error}</p>}
      <div className="mt-12 flex flex-wrap items-end justify-between gap-5 border-t border-line pt-6"><ScoreDisplay score={player.score} /><button onClick={onEnableAudio} className="min-h-11 border border-line px-4 text-xs text-white hover:border-white">{audioEnabled ? 'Son activé' : 'Activer le son'}</button></div>
    </main>}
  </div>
}
