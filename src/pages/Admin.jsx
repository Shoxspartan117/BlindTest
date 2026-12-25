import { useState } from 'react'
import { BarChart3, Disc3, ListMusic, Plus, Radio, Trash2, Users } from 'lucide-react'
import { AudioPlayer, CircularTimer, Leaderboard, MinimalButton, MinimalModal } from '../components/DesignSystem'
import { Header, SectionHeading } from '../components/Layout'
import { routePath } from '../lib/routes'

const blankQuestion = () => ({ id: crypto.randomUUID(), text: '', answers: ['', '', '', ''], correctIndex: 0, audio: '' })

function QuestionEditor({ question, onClose, onSave, onSelectAudio }) {
  const [form, setForm] = useState(question || blankQuestion())
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  async function selectAudio() {
    setUploading(true)
    setError('')
    try { const handle = await onSelectAudio(); if (handle) setForm(current => ({ ...current, audio: handle.name, audioHandle: handle })) }
    catch (err) { setError(err.message) }
    finally { setUploading(false) }
  }
  return <MinimalModal title={question ? 'Modifier la question' : 'Nouvelle question'} onClose={onClose}>
    <form className="max-h-[70vh] space-y-4 overflow-y-auto pr-1" onSubmit={async event => { event.preventDefault(); setError(''); try { await onSave(form); onClose() } catch (err) { setError(err.message) } }}>
      <div><label className="field-label" htmlFor="question-text">Question</label><input id="question-text" className="field" value={form.text} onChange={event => setForm({ ...form, text: event.target.value })} maxLength={200} required /></div>
      {form.answers.map((answer, index) => <div key={index}><label className="field-label" htmlFor={`answer-${index}`}>Réponse {String.fromCharCode(65 + index)}</label><div className="flex items-center gap-3"><input id={`answer-${index}`} className="field" value={answer} maxLength={120} onChange={event => setForm({ ...form, answers: form.answers.map((item, i) => i === index ? event.target.value : item) })} required /><label className="flex min-h-11 shrink-0 items-center gap-2 text-xs"><input type="radio" name="correct" aria-label={`Réponse ${String.fromCharCode(65 + index)} correcte`} checked={form.correctIndex === index} onChange={() => setForm({ ...form, correctIndex: index })} /> Correcte</label></div></div>)}
      <div><p className="field-label">Fichier MP3 ou FLAC sur ce PC</p><button type="button" onClick={selectAudio} disabled={uploading} className="min-h-11 border border-line px-4 text-xs uppercase tracking-label hover:border-white disabled:opacity-50">Choisir un fichier</button>{form.audio && <p className="mt-2 break-all text-xs text-muted">Fichier sélectionné : {form.audio}</p>}<p className="mt-2 text-xs leading-5 text-muted">Le fichier reste sur le PC et n’est pas envoyé à Supabase. Chrome ou Edge peut vous demander d’autoriser à nouveau son accès.</p></div>
      {error && <p role="alert" className="text-sm">{error}</p>}
      <MinimalButton selected className="w-full" disabled={uploading}>{uploading ? 'Sélection en cours…' : 'Enregistrer la question'}</MinimalButton>
    </form>
  </MinimalModal>
}

export default function Admin({ connected, authorized, onLogin, onLogout, game, rounds, remaining, onAction, onSaveRound, onDeleteRound, onSaveQuestion, onDeleteQuestion, onSelectAudio, audioEnabled, audioProgress, error, notice }) {
  const [editing, setEditing] = useState(null)
  const [roundName, setRoundName] = useState('')
  const [roundError, setRoundError] = useState('')
  const [selectedRound, setSelectedRound] = useState(null)
  const [selectedQuestion, setSelectedQuestion] = useState(null)
  const currentRound = rounds.find(round => round.id === selectedRound) || rounds[0]
  const currentQuestion = currentRound?.questions?.find(question => question.id === selectedQuestion) || currentRound?.questions?.[0]
  if (!authorized) return <div className="min-h-screen"><Header connected={connected} label="Administration" /><main className="mx-auto flex min-h-[calc(100vh-81px)] max-w-md flex-col justify-center px-6 py-16"><p className="eyebrow">Accès organisateur</p><h1 className="mt-4 text-4xl font-light">Administration.</h1><p className="mt-4 text-sm leading-6 text-muted">Connectez-vous avec le compte organisateur autorisé dans Supabase.</p><form className="mt-10" onSubmit={event => { event.preventDefault(); const data = new FormData(event.currentTarget); onLogin(data.get('email'), data.get('password')) }}><label className="field-label" htmlFor="admin-email">Adresse e-mail</label><input id="admin-email" className="field" type="email" name="email" autoComplete="username" required /><label className="field-label mt-4" htmlFor="admin-password">Mot de passe</label><input id="admin-password" className="field" type="password" name="password" autoComplete="current-password" required /><MinimalButton selected className="mt-4 w-full">Se connecter</MinimalButton></form>{error && <p role="alert" className="mt-4 text-sm">{error}</p>}</main></div>
  return <div className="min-h-screen"><Header connected={connected} label="Console administrateur" /><main className="mx-auto max-w-[1500px] px-5 py-9 sm:px-8 lg:px-12">
    <div className="flex flex-wrap items-end justify-between gap-5"><div><p className="eyebrow">Centre de contrôle / En direct</p><h1 className="mt-3 text-4xl font-light tracking-tight sm:text-5xl">Votre session.</h1></div><div className="flex flex-wrap gap-3"><a href={routePath('public')} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center border border-line px-4 text-xs uppercase tracking-label hover:border-white">Écran public ↗</a><button onClick={() => { if (window.confirm('Réinitialiser la partie et retirer tous les joueurs et leurs scores ?')) onAction('reset') }} className="min-h-11 border border-line px-4 text-xs uppercase tracking-label hover:border-white">Réinitialiser</button><button onClick={onLogout} className="min-h-11 border border-line px-4 text-xs uppercase tracking-label hover:border-white">Déconnexion</button></div></div>
    {error && <p role="alert" className="mt-6 border border-white p-3 text-sm">{error}</p>}
    {notice && <p role="status" className="mt-6 border border-line p-3 text-sm">{notice}</p>}
    <div className="mt-9 grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(330px,0.65fr)]">
      <section className="panel"><SectionHeading eyebrow="01 / Bibliothèque" title="Manches & questions" action={<ListMusic size={19} className="text-muted" />} />
        <form className="mt-6 flex gap-2" onSubmit={async event => { event.preventDefault(); if (!roundName.trim()) return; setRoundError(''); try { await onSaveRound(roundName.trim()); setRoundName('') } catch (err) { setRoundError(err.message) } }}><label className="sr-only" htmlFor="round-name">Nom de la manche</label><input id="round-name" className="field" placeholder="Nom d’une nouvelle manche" value={roundName} onChange={event => setRoundName(event.target.value)} maxLength={80} required /><MinimalButton aria-label="Ajouter la manche"><Plus size={16} /></MinimalButton></form>
        {roundError && <p role="alert" className="mt-3 text-sm">{roundError}</p>}
        <div className="mt-5 flex flex-wrap gap-2">{rounds.map(round => <div className="flex" key={round.id}><button onClick={() => { setSelectedRound(round.id); setSelectedQuestion(null) }} className={`min-h-11 border px-4 text-xs ${round.id === currentRound?.id ? 'border-white bg-white text-black' : 'border-line text-white'}`}>{round.name}</button><button onClick={() => onDeleteRound(round.id)} className="min-h-11 border border-l-0 border-line px-3" aria-label={`Supprimer la manche ${round.name}`}><Trash2 size={14} /></button></div>)}</div>
        {currentRound ? <><div className="mt-6 flex items-center justify-between"><p className="eyebrow">{currentRound.questions?.length || 0} question(s)</p><button onClick={() => setEditing({ roundId: currentRound.id })} className="flex min-h-11 items-center gap-2 text-xs uppercase tracking-label"><Plus size={16} /> Ajouter</button></div>
          <div className="divide-y divide-line border-y border-line">{currentRound.questions?.map((question, index) => <div className={`flex items-center gap-3 py-3 ${question.id === currentQuestion?.id ? 'text-white' : 'text-muted'}`} key={question.id}><button className="flex min-h-11 min-w-0 flex-1 items-center gap-4 text-left" onClick={() => setSelectedQuestion(question.id)}><span className="text-xs tabular-nums">{String(index + 1).padStart(2, '0')}</span><span className="truncate text-sm">{question.text}</span>{question.audio && <Disc3 size={15} />}</button><button className="min-h-11 px-2 text-xs underline" onClick={() => setEditing({ roundId: currentRound.id, question })}>Modifier</button><button className="grid h-11 w-11 place-items-center" aria-label={`Supprimer ${question.text}`} onClick={() => onDeleteQuestion(currentRound.id, question.id)}><Trash2 size={15} /></button></div>)}</div>
          {!currentRound.questions?.length && <p className="py-6 text-sm text-muted">Ajoutez votre première question à cette manche.</p>}
        </> : <p className="py-8 text-sm text-muted">Créez une manche pour commencer.</p>}
      </section>
      <section className="panel"><SectionHeading eyebrow="02 / Lecture locale" title="En régie" action={<Radio size={19} className="text-muted" />} /><div className="mt-7"><AudioPlayer title={currentQuestion?.text} playing={game.audioPlaying} progress={audioProgress} disabled={!currentQuestion?.audio} onPlay={() => onAction('play', currentQuestion)} onPause={() => onAction('pause')} onStop={() => onAction('stopAudio')} /><p className="mt-3 text-xs leading-5 text-muted">Le son sort de cette console. Reliez l’ordinateur aux haut-parleurs de la salle ; les téléphones écoutent dans la pièce.</p></div><div className="my-7 border-t border-line" /><div className="flex flex-wrap items-center justify-around gap-6"><CircularTimer remaining={remaining} size={160} /><div className="space-y-4"><div><p className="eyebrow">Joueurs connectés</p><p className="mt-2 flex items-center gap-2 text-2xl font-light"><Users size={17} /> {game.playerCount || 0}</p></div><div><p className="eyebrow">Réponses reçues</p><p className="mt-2 flex items-center gap-2 text-2xl font-light"><BarChart3 size={17} /> {game.answerCount || 0}</p></div></div></div>
        <div className="mt-8 grid grid-cols-2 gap-2"><MinimalButton selected disabled={!currentQuestion || game.status === 'playing' || game.status === 'finished'} onClick={() => onAction('start', currentQuestion)}>Lancer</MinimalButton><MinimalButton disabled={!game.question || game.status === 'playing'} onClick={() => onAction('reveal')}>Révéler</MinimalButton><MinimalButton disabled={game.status === 'playing' || game.status === 'finished'} onClick={() => onAction('leaderboard')}>Classement</MinimalButton><MinimalButton disabled={game.status === 'playing'} onClick={() => onAction('finish')}>Podium final</MinimalButton></div><p className="mt-4 text-xs leading-5 text-muted">La réponse est révélée automatiquement après 30 secondes.</p>
      </section>
      <section className="panel xl:col-span-2"><SectionHeading eyebrow="03 / Résultats" title="Classement en direct" /><Leaderboard entries={game.leaderboard} compact /></section>
    </div>
    {editing && <QuestionEditor question={editing.question} onClose={() => setEditing(null)} onSave={form => onSaveQuestion(editing.roundId, form)} onSelectAudio={onSelectAudio} />}
  </main></div>
}
