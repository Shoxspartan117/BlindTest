import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { io } from 'socket.io-client'
import Player from './pages/Player'
import Admin from './pages/Admin'
import PublicScreen from './pages/PublicScreen'

const initialState = { phase: 'lobby', leaderboard: [], durationMs: 30000 }
const messages = {
  unauthorized: 'Mot de passe incorrect ou session expirée.',
  rate_limited: 'Trop de tentatives. Veuillez réessayer plus tard.',
  too_many_sessions: 'Trop de sessions administrateur sont ouvertes.',
  invalid_name: 'Choisissez un pseudo valide.',
  name_taken: 'Ce pseudo est déjà utilisé.',
  room_full: 'La partie est complète.',
  invalid_resume_token: 'Votre session a expiré. Rejoignez à nouveau la partie.',
  not_playing: 'La question est terminée.',
  already_answered: 'Votre réponse est déjà enregistrée.',
  already_played: 'Cette question a déjà été jouée. Réinitialisez la partie pour la rejouer.',
  question_in_progress: 'Une question est déjà en cours.',
  reset_required: 'Réinitialisez la partie avant de modifier les questions.',
  game_finished: 'La partie est terminée. Réinitialisez-la pour recommencer.',
  invalid_rounds: 'Vérifiez la question, ses quatre réponses et son fichier MP3.',
  invalid_mp3: 'Le fichier sélectionné ne semble pas être un MP3 valide.',
  invalid_upload: 'Fichier invalide ou trop volumineux (15 Mio maximum).',
}
const messageFor = code => messages[code] || `Une erreur est survenue (${code || 'connexion'}).`
const newId = () => `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`

async function request(path, { token, method = 'GET', body } = {}) {
  const headers = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json'
  const response = await fetch(path, { method, headers, body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body) })
  const result = await response.json()
  if (response.status === 401 && token) {
    sessionStorage.removeItem('btl-admin')
    window.dispatchEvent(new Event('btl-admin-expired'))
  }
  if (!response.ok) throw new Error(messageFor(result.error))
  return result
}

function toUiRounds(rounds) {
  return rounds.map(round => ({ id: round.id, name: round.title, questions: round.questions.map(question => ({
    id: question.id, text: question.prompt, answers: question.choices, correctIndex: question.correctIndex, audio: question.trackId,
  })) }))
}

function toServerRounds(rounds) {
  return rounds.map(round => ({ id: round.id, title: round.name, questions: round.questions.map(question => ({
    id: question.id, prompt: question.text, choices: question.answers, correctIndex: question.correctIndex, trackId: question.audio,
  })) }))
}

export default function App() {
  const page = window.location.pathname.replace(/\/+$/, '') || '/'
  const [connected, setConnected] = useState(false)
  const [raw, setRaw] = useState(initialState)
  const [clockOffset, setClockOffset] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [playerId, setPlayerId] = useState(null)
  const [answer, setAnswer] = useState(null)
  const [token, setToken] = useState(() => sessionStorage.getItem('btl-admin') || '')
  const [rounds, setRounds] = useState([])
  const [error, setError] = useState('')
  const [audioEnabled, setAudioEnabled] = useState(false)
  const [audioProgress, setAudioProgress] = useState(0)
  const socketRef = useRef(null)
  const audioRef = useRef(null)
  const audioStateRef = useRef(null)
  const gameStateRef = useRef(initialState)
  const offsetRef = useRef(0)
  const tokenRef = useRef(token)
  const previousQuestion = useRef('')
  const clockCalibrated = useRef(false)
  tokenRef.current = token
  offsetRef.current = clockOffset

  const receiveState = useCallback(state => {
    if (!clockCalibrated.current && typeof state.serverNow === 'number') setClockOffset(Date.now() - state.serverNow)
    const key = state.question ? `${state.question.roundId}:${state.question.id}` : ''
    if (key !== previousQuestion.current) { previousQuestion.current = key; setAnswer(null) }
    setRaw(state)
  }, [])

  useEffect(() => {
    const socket = io()
    socketRef.current = socket
    socket.on('state', receiveState)
    socket.on('connect', () => {
      setConnected(true)
      const saved = sessionStorage.getItem('btl-player')
      if (!saved || page !== '/') return
      socket.timeout(8000).emit('join', { resumeToken: saved }, (err, result) => {
        if (err) { setError('Impossible de reprendre la partie.'); return }
        if (!result.ok) { sessionStorage.removeItem('btl-player'); setPlayerId(null); setError(messageFor(result.error)); return }
        setPlayerId(result.playerId)
        receiveState(result.state)
        if (result.answered) setAnswer(result.answerIndex ?? -1)
        setError('')
      })
    })
    socket.on('disconnect', () => { clockCalibrated.current = false; setConnected(false) })
    socket.on('session_replaced', () => { sessionStorage.removeItem('btl-player'); setPlayerId(null); setAnswer(null); setError('Votre session a été ouverte ailleurs.') })
    return () => { socket.disconnect(); socketRef.current = null }
  }, [page, receiveState])

  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 200); return () => clearInterval(timer) }, [])

  useEffect(() => {
    if (!connected) return
    let active = true
    async function calibrate() {
      const start = Date.now()
      try {
        const state = await request('/api/state')
        const end = Date.now()
        if (active && typeof state.serverNow === 'number') {
          clockCalibrated.current = true
          setClockOffset((start + end) / 2 - state.serverNow)
        }
      } catch (err) { console.warn('Synchronisation de l’horloge impossible :', err.message) }
    }
    calibrate()
    const timer = setInterval(calibrate, 15000)
    return () => { active = false; clearInterval(timer) }
  }, [connected])

  useEffect(() => {
    const expire = () => { setToken(''); setRounds([]); setError('Session administrateur expirée. Reconnectez-vous.') }
    window.addEventListener('btl-admin-expired', expire)
    return () => window.removeEventListener('btl-admin-expired', expire)
  }, [])

  useEffect(() => {
    if (!token || page !== '/admin') return
    request('/api/admin/rounds', { token }).then(result => setRounds(toUiRounds(result.rounds))).catch(err => { setError(err.message); setToken(''); sessionStorage.removeItem('btl-admin') })
  }, [token, page])

  const game = useMemo(() => ({
    name: raw.question?.roundTitle || 'Blind Test Live',
    status: raw.phase === 'reveal' ? 'revealed' : raw.phase,
    question: raw.question ? { id: raw.question.id, text: raw.question.prompt, answers: raw.question.choices } : null,
    correctIndex: raw.question?.correctIndex,
    questionNumber: raw.questionNumber,
    totalQuestions: raw.totalQuestions,
    playerCount: raw.leaderboard.filter(item => item.connected).length,
    answerCount: raw.answerCount || 0,
    leaderboard: raw.leaderboard,
    audioPlaying: raw.audio?.status === 'playing',
  }), [raw])
  const remaining = raw.phase === 'playing' && raw.question ? Math.min(raw.durationMs / 1000, Math.max(0, (raw.question.endsAt - (now - clockOffset)) / 1000)) : 0
  const entry = raw.leaderboard.find(item => item.id === playerId)
  const player = playerId && entry ? { ...entry, answer } : null

  audioStateRef.current = raw.audio
  gameStateRef.current = raw
  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !audioEnabled) return
    function syncAudio() {
      const state = audioStateRef.current
      const currentGame = gameStateRef.current
      if (!state?.trackId || state.status !== 'playing' || (currentGame.phase === 'playing' && Date.now() - offsetRef.current >= currentGame.question.endsAt)) { audio.pause(); return }
      const url = `/api/tracks/${encodeURIComponent(state.trackId)}`
      if (audio.getAttribute('src') !== url) audio.src = url
      const target = Math.max(0, (state.positionMs + Math.max(0, Date.now() - offsetRef.current - state.updatedAt)) / 1000)
      if (Number.isFinite(audio.duration) && target >= audio.duration) { audio.pause(); return }
      if (Number.isFinite(audio.duration) && Math.abs(audio.currentTime - target) > 0.8) audio.currentTime = target
      if (audio.paused) audio.play().catch(() => { setAudioEnabled(false); setError('La lecture audio a été bloquée. Activez le son pour réessayer.') })
      if (Number.isFinite(audio.duration) && audio.duration > 0) setAudioProgress(target / audio.duration)
    }
    syncAudio()
    audio.addEventListener('loadedmetadata', syncAudio)
    const interval = setInterval(syncAudio, 1000)
    return () => { clearInterval(interval); audio.removeEventListener('loadedmetadata', syncAudio); audio.pause() }
  }, [audioEnabled, raw.audio?.trackId, raw.audio?.status, raw.audio?.positionMs, raw.audio?.updatedAt])

  function enableAudio() {
    setError('')
    const audio = audioRef.current
    const state = audioStateRef.current
    if (state?.trackId && state.status === 'playing') {
      audio.src = `/api/tracks/${encodeURIComponent(state.trackId)}`
      audio.play().then(() => setAudioEnabled(true)).catch(() => setError('La lecture audio a été bloquée. Vérifiez le son de votre appareil.'))
    } else setAudioEnabled(true)
  }
  function join(name) {
    setError('')
    socketRef.current.timeout(8000).emit('join', { name }, (err, result) => {
      if (err) { setError('Connexion interrompue. Réessayez.'); return }
      if (!result.ok) { setError(messageFor(result.error)); return }
      sessionStorage.setItem('btl-player', result.resumeToken)
      setPlayerId(result.playerId)
      receiveState(result.state)
      setAnswer(result.answered ? result.answerIndex ?? -1 : null)
      enableAudio()
    })
  }
  function submitAnswer(index) {
    if (!raw.question || answer != null) return
    setError('')
    setAnswer(index)
    socketRef.current.timeout(8000).emit('answer', { roundId: raw.question.roundId, questionId: raw.question.id, index }, (err, result) => {
      if (err) { setError('Réponse non confirmée. Vérifiez votre connexion.'); return }
      if (!result.ok) { setError(messageFor(result.error)); if (result.error !== 'already_answered') setAnswer(null); return }
    })
  }
  async function login(password) {
    setError('')
    try { const result = await request('/api/admin/login', { method: 'POST', body: { password } }); sessionStorage.setItem('btl-admin', result.token); setToken(result.token) }
    catch (err) { setError(err.message) }
  }
  async function logout() {
    try { await request('/api/admin/logout', { method: 'POST', token }); sessionStorage.removeItem('btl-admin'); setToken(''); setRounds([]); setError('') }
    catch (err) { setError(err.message) }
  }
  async function saveRounds(next) {
    await request('/api/admin/rounds', { method: 'PUT', token: tokenRef.current, body: { rounds: toServerRounds(next) } })
    setRounds(next)
    setError('')
  }
  async function run(task) { try { await task(); setError('') } catch (err) { setError(err.message) } }
  function saveRound(name) { return run(() => saveRounds([...rounds, { id: newId(), name, questions: [] }])) }
  function deleteRound(id) { if (window.confirm('Supprimer cette manche et toutes ses questions ?')) return run(() => saveRounds(rounds.filter(round => round.id !== id))) }
  function saveQuestion(roundId, form) {
    if (!form.audio) return Promise.reject(new Error('Ajoutez un fichier MP3 avant d’enregistrer.'))
    const question = { ...form, id: form.id || newId() }
    const next = rounds.map(round => round.id !== roundId ? round : { ...round, questions: form.id ? round.questions.map(item => item.id === form.id ? question : item) : [...round.questions, question] })
    return saveRounds(next)
  }
  function deleteQuestion(roundId, questionId) {
    if (window.confirm('Supprimer cette question ?')) return run(() => saveRounds(rounds.map(round => round.id !== roundId ? round : { ...round, questions: round.questions.filter(question => question.id !== questionId) })))
  }
  async function upload(file) {
    const body = new FormData()
    body.append('file', file)
    return (await request('/api/admin/tracks', { method: 'POST', token, body })).trackId
  }
  function action(kind, question) {
    return run(async () => {
      if (kind === 'start') {
        const round = rounds.find(item => item.questions.some(candidate => candidate.id === question.id))
        await request('/api/admin/start', { method: 'POST', token, body: { roundId: round.id, questionId: question.id } })
      } else {
        const routes = { reveal: 'reveal', leaderboard: 'leaderboard', finish: 'finish', reset: 'reset', play: 'audio/play', pause: 'audio/pause', stopAudio: 'audio/stop' }
        await request(`/api/admin/${routes[kind]}`, { method: 'POST', token, body: kind === 'play' ? { trackId: question.audio } : {} })
      }
    })
  }
  const joinUrl = `${window.location.origin}/`
  return <><audio ref={audioRef} preload="auto" />{page === '/admin' ? <Admin connected={connected} authorized={!!token} onLogin={login} onLogout={logout} game={game} rounds={rounds} remaining={remaining} onAction={action} onSaveRound={saveRound} onDeleteRound={deleteRound} onSaveQuestion={saveQuestion} onDeleteQuestion={deleteQuestion} onUpload={upload} onEnableAudio={enableAudio} audioEnabled={audioEnabled} audioProgress={audioProgress} error={error} /> : page === '/public' ? <><PublicScreen game={game} remaining={remaining} joinUrl={joinUrl} onEnableAudio={enableAudio} audioEnabled={audioEnabled} />{error && <p role="alert" className="fixed bottom-12 right-5 border border-line bg-panel p-3 text-sm">{error}</p>}</> : <Player connected={connected} game={game} player={player} remaining={remaining} onJoin={join} onAnswer={submitAnswer} onEnableAudio={enableAudio} audioEnabled={audioEnabled} error={error} />}</>
}
