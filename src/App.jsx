import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Admin from './pages/Admin'
import Player from './pages/Player'
import PublicScreen from './pages/PublicScreen'
import {
  adminAction, createRound, isAdmin, joinGame, loadRounds, refreshGame,
  removeQuestion, removeRound, saveQuestion, submitAnswer,
} from './lib/blindTestApi'
import { currentRoute, routePath } from './lib/routes'
import { deleteLocalTrack, folderTrackReference, indexMusicFolder, listLocalTracks, readLocalTrack, saveLocalTrack, selectLocalTrack, validateLocalTrack } from './lib/localTracks'
import { supabase, supabaseConfigured } from './lib/supabase'
import { Header } from './components/Layout'

const initialState = { phase: 'lobby', leaderboard: [], durationMs: 30000, player: null }
const page = currentRoute()
const newId = () => crypto.randomUUID()

function friendlyAuthError(error) {
  if (error?.message?.includes('Invalid login credentials')) return 'Adresse e-mail ou mot de passe incorrect.'
  if (error?.message?.includes('Anonymous sign-ins are disabled')) return 'Activez la connexion anonyme dans Supabase Authentication → Providers.'
  return error?.message || 'Connexion impossible. Vérifiez la configuration Supabase.'
}

function ErrorPage() {
  return <div className="min-h-screen"><Header connected={false} label="Configuration requise" /><main className="mx-auto max-w-xl px-6 py-20"><p className="eyebrow">Configuration requise</p><h1 className="mt-4 text-4xl font-light">Connectez Supabase.</h1><p className="mt-5 text-sm leading-7 text-muted">Ajoutez les variables VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY au workflow GitHub Pages, puis relancez la publication.</p><p className="mt-5 text-sm leading-7 text-muted">Les migrations SQL et les étapes de création de l’administrateur sont décrites dans README.md.</p></main></div>
}

export default function App() {
  const [connected, setConnected] = useState(false)
  const [realtimeReady, setRealtimeReady] = useState(false)
  const [userId, setUserId] = useState(null)
  const [adminUserId, setAdminUserId] = useState(null)
  const [raw, setRaw] = useState(initialState)
  const [clockOffset, setClockOffset] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [answer, setAnswer] = useState(null)
  const [rounds, setRounds] = useState([])
  const [onlineIds, setOnlineIds] = useState(() => new Set())
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [audioPlaying, setAudioPlaying] = useState(false)
  const [audioProgress, setAudioProgress] = useState(0)
  const [folderTracks, setFolderTracks] = useState(null)
  const channelRef = useRef(null)
  const audioRef = useRef(null)
  const audioUrlRef = useRef(null)
  const audioStartedForQuestion = useRef(false)
  const sessionUserId = useRef(null)
  const authorized = Boolean(userId && adminUserId === userId)

  const updateSessionUser = useCallback(id => {
    if (sessionUserId.current !== id) {
      sessionUserId.current = id
      setAdminUserId(null)
    }
    setUserId(id)
  }, [])

  const receiveState = useCallback((state, startTime = Date.now(), endTime = Date.now()) => {
    if (typeof state.serverNow === 'number') setClockOffset((startTime + endTime) / 2 - state.serverNow)
    setRaw(state)
    setAnswer(state.myAnswerIndex ?? null)
  }, [])

  const refresh = useCallback(async () => {
    const startTime = Date.now()
    const state = await refreshGame()
    const endTime = Date.now()
    receiveState(state, startTime, endTime)
    return state
  }, [receiveState])

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!supabaseConfigured) return undefined
    let active = true
    const { data: authSubscription } = supabase.auth.onAuthStateChange((_event, session) => {
      updateSessionUser(session?.user?.id || null)
    })

    async function initializeAuth() {
      const { data, error: sessionError } = await supabase.auth.getSession()
      if (!active) return
      if (sessionError) throw sessionError
      if (data.session) {
        updateSessionUser(data.session.user.id)
        return
      }
      const { data: anonymous, error: anonymousError } = await supabase.auth.signInAnonymously()
      if (anonymousError) throw anonymousError
      if (active) updateSessionUser(anonymous.user.id)
    }

    initializeAuth().catch(err => setError(friendlyAuthError(err)))
    return () => {
      active = false
      authSubscription.subscription.unsubscribe()
    }
  }, [updateSessionUser])

  useEffect(() => {
    if (!userId) return undefined
    let active = true
    const channel = supabase.channel('blind-test-live', {
      config: { presence: { key: userId } },
    })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'blind_test_control' }, () => {
        refresh().catch(err => setError(err.message))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'blind_test_players' }, () => {
        refresh().catch(err => setError(err.message))
      })
      .on('presence', { event: 'sync' }, () => {
        const states = channel.presenceState()
        const players = Object.values(states).flat().map(presence => presence.playerId).filter(Boolean)
        setOnlineIds(new Set(players))
      })

    channelRef.current = channel
    channel.subscribe(status => {
      if (!active) return
      const ready = status === 'SUBSCRIBED'
      setConnected(ready)
      setRealtimeReady(ready)
      if (ready) refresh().catch(err => setError(err.message))
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        setError('Connexion temps réel Supabase interrompue. Vérifiez Realtime et réessayez.')
      }
    })

    return () => {
      active = false
      setConnected(false)
      setRealtimeReady(false)
      channelRef.current = null
      supabase.removeChannel(channel)
    }
  }, [userId, refresh])

  useEffect(() => {
    if (!realtimeReady || page !== '') return
    const channel = channelRef.current
    if (!channel) return
    const presence = raw.player?.id
      ? channel.track({ playerId: raw.player.id })
      : channel.untrack()
    presence
      .then(status => { if (status !== 'ok') throw new Error(status) })
      .catch(err => setError(`Présence temps réel indisponible : ${err.message}`))
  }, [realtimeReady, raw.player?.id])

  useEffect(() => {
    if (!userId) return
    let active = true
    isAdmin()
      .then(value => { if (active && sessionUserId.current === userId) setAdminUserId(value ? userId : null) })
      .catch(err => { if (active && sessionUserId.current === userId) setError(err.message) })
    return () => { active = false }
  }, [userId])

  const loadAdminRounds = useCallback(async () => {
    const [savedRounds, localTracks] = await Promise.all([loadRounds(), listLocalTracks()])
    const tracks = new Map(localTracks.map(track => [track.questionId, track]))
    const hydrated = savedRounds.map(round => ({
      ...round,
      questions: round.questions.map(question => ({
        ...question,
        audio: tracks.get(question.id)?.name || '',
        localTrack: tracks.get(question.id) || null,
      })),
    }))
    setRounds(hydrated)
    return hydrated
  }, [])

  useEffect(() => {
    if (!authorized || page !== 'admin') return
    loadAdminRounds().catch(err => setError(err.message))
  }, [authorized, page, loadAdminRounds])

  useEffect(() => {
    if (!userId || (page !== 'admin' && page !== 'public') || raw.phase !== 'playing') return
    const timer = setInterval(() => {
      refresh().catch(err => setError(err.message))
    }, 1000)
    return () => clearInterval(timer)
  }, [userId, raw.phase, page, refresh])

  const game = useMemo(() => ({
    name: raw.question?.roundTitle || 'Blind Test Live',
    status: raw.phase === 'reveal' ? 'revealed' : raw.phase,
    question: raw.question ? {
      id: raw.question.id,
      text: raw.question.prompt,
      answers: raw.question.choices,
    } : null,
    correctIndex: raw.question?.correctIndex,
    questionNumber: raw.questionNumber,
    totalQuestions: raw.totalQuestions,
    playerCount: onlineIds.size,
    answerCount: raw.answerCount || 0,
    leaderboard: (raw.leaderboard || []).map(player => ({
      ...player,
      connected: onlineIds.has(player.id),
    })),
    audioPlaying,
  }), [raw, onlineIds, audioPlaying])

  const remaining = raw.phase === 'playing' && raw.question
    ? Math.min(raw.durationMs / 1000, Math.max(0, (raw.question.endsAt - (now - clockOffset)) / 1000))
    : 0
  const player = raw.player ? { ...raw.player, answer } : null

  const stopLocalAudio = useCallback(() => {
    const audio = audioRef.current
    if (audio) {
      audio.pause()
      audio.currentTime = 0
      audio.removeAttribute('src')
      audio.load()
    }
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current)
    audioUrlRef.current = null
    audioStartedForQuestion.current = false
    setAudioPlaying(false)
    setAudioProgress(0)
  }, [])

  const playLocalTrack = useCallback(async question => {
    const file = await readLocalTrack(question?.localTrack, folderTracks)
    stopLocalAudio()
    const url = URL.createObjectURL(file)
    audioUrlRef.current = url
    audioRef.current.src = url
    await audioRef.current.play()
    setAudioPlaying(true)
  }, [folderTracks, stopLocalAudio])

  useEffect(() => {
    if (raw.phase !== 'playing' && audioStartedForQuestion.current) stopLocalAudio()
    if (raw.phase === 'playing' && remaining <= 0 && audioStartedForQuestion.current) stopLocalAudio()
  }, [raw.phase, remaining, stopLocalAudio])

  async function join(name) {
    setError('')
    try {
      await joinGame(name)
      await refresh()
    } catch (err) {
      setError(err.message)
    }
  }

  async function answerQuestion(index) {
    if (answer != null) return
    setAnswer(index)
    setError('')
    try {
      await submitAnswer(index)
      await refresh()
    } catch (err) {
      setAnswer(null)
      setError(err.message)
    }
  }

  async function login(email, password) {
    setError('')
    const { data, error: loginError } = await supabase.auth.signInWithPassword({ email, password })
    if (loginError) {
      setError(friendlyAuthError(loginError))
      return
    }
    updateSessionUser(data.user.id)
    try {
      const allowed = await isAdmin()
      if (sessionUserId.current !== data.user.id) return
      if (!allowed) {
        await supabase.auth.signOut()
        setError('Ce compte Supabase ne figure pas dans la liste des administrateurs.')
        return
      }
      setAdminUserId(data.user.id)
    } catch (err) {
      setError(err.message)
    }
  }

  async function logout() {
    stopLocalAudio()
    const { error: logoutError } = await supabase.auth.signOut()
    if (logoutError) {
      setError(friendlyAuthError(logoutError))
      return
    }
    setAdminUserId(null)
    setFolderTracks(null)
    const { data, error: anonymousError } = await supabase.auth.signInAnonymously()
    if (anonymousError) setError(friendlyAuthError(anonymousError))
    else updateSessionUser(data.user.id)
  }

  async function saveRound(title) {
    setError('')
    try {
      await createRound(title.trim(), rounds.length)
      await loadAdminRounds()
    } catch (err) {
      setError(err.message)
      throw err
    }
  }

  async function deleteRound(id) {
    const round = rounds.find(item => item.id === id)
    try {
      await removeRound(id)
      await Promise.all((round?.questions || []).map(question => deleteLocalTrack(question.id)))
      await loadAdminRounds()
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }

  async function saveQuestionForRound(roundId, form) {
    setError('')
    const round = rounds.find(item => item.id === roundId)
    const existing = round?.questions.find(question => question.id === form.id)
    if (!form.audioHandle && !form.audioPath && !form.audio) {
      throw new Error('Sélectionnez un fichier MP3 ou FLAC avant d’enregistrer la question.')
    }
    const questionId = form.id || newId()
    const sortOrder = existing?.sortOrder ?? round?.questions.length ?? 0
    try {
      let track
      if (form.audioPath) {
        const file = folderTracks?.get(form.audioPath)
        if (!file || file !== form.selectedFile) {
          throw new Error('Le dossier a changé. Sélectionnez à nouveau le fichier dans la question.')
        }
        await validateLocalTrack(file)
        track = folderTrackReference(file)
      } else if (form.audioHandle) {
        track = { handle: form.audioHandle, name: form.audioHandle.name }
      }
      await saveQuestion(roundId, {
        ...form,
        id: questionId,
        sortOrder,
      })
      if (track) await saveLocalTrack(questionId, track)
      await loadAdminRounds()
    } catch (err) {
      setError(err.message)
      throw err
    }
  }

  async function deleteQuestion(roundId, questionId) {
    try {
      await removeQuestion(questionId)
      await deleteLocalTrack(questionId)
      await loadAdminRounds()
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }

  async function action(kind, question) {
    setError('')
    setNotice('')
    try {
      if (kind === 'play') {
        await playLocalTrack(question)
        return
      }
      if (kind === 'pause') {
        audioRef.current?.pause()
        setAudioPlaying(false)
        return
      }
      if (kind === 'stopAudio') {
        stopLocalAudio()
        return
      }
      if (kind === 'start') {
        await playLocalTrack(question)
        audioStartedForQuestion.current = true
      }
      await adminAction(kind, question?.id)
      if (kind === 'reset') setNotice('Partie réinitialisée. Les joueurs peuvent rejoindre à nouveau.')
      await refresh()
    } catch (err) {
      if (kind === 'start') stopLocalAudio()
      setError(err.message)
    }
  }

  const joinUrl = `${window.location.origin}${routePath()}`

  if (!supabaseConfigured) return <ErrorPage />

  return <>
    <audio
      ref={audioRef}
      preload="none"
      onTimeUpdate={event => {
        const audio = event.currentTarget
        setAudioProgress(audio.duration ? audio.currentTime / audio.duration : 0)
      }}
      onEnded={() => { setAudioPlaying(false); setAudioProgress(0) }}
    />
    {page === 'admin'
      ? <Admin
          connected={connected}
          authorized={authorized}
          onLogin={login}
          onLogout={logout}
          game={game}
          rounds={rounds}
          remaining={remaining}
          onAction={action}
          onSaveRound={saveRound}
          onDeleteRound={deleteRound}
          onSaveQuestion={saveQuestionForRound}
          onDeleteQuestion={deleteQuestion}
          onSelectAudio={selectLocalTrack}
          folderTracks={folderTracks}
          onSelectFolder={files => setFolderTracks(indexMusicFolder(files))}
          audioEnabled={audioPlaying}
          audioProgress={audioProgress}
          error={error}
          notice={notice}
        />
      : page === 'public'
        ? <PublicScreen game={game} remaining={remaining} joinUrl={joinUrl} />
        : <Player
            connected={connected}
            game={game}
            player={player}
            remaining={remaining}
            onJoin={join}
            onAnswer={answerQuestion}
            error={error}
          />}
  </>
}
