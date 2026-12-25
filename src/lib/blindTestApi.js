import { supabase } from './supabase'

const messages = {
  already_answered: 'Votre réponse est déjà enregistrée.',
  already_played: 'Cette question a déjà été jouée. Réinitialisez la partie pour la rejouer.',
  admin_required: 'Accès réservé à un administrateur autorisé.',
  authentication_required: 'La connexion au service de jeu a expiré. Rechargez la page.',
  game_finished: 'La partie est terminée. Réinitialisez-la pour recommencer.',
  invalid_answer: 'Réponse invalide.',
  invalid_name: 'Choisissez un pseudo valide.',
  name_taken: 'Ce pseudo est déjà utilisé.',
  not_joined: 'Rejoignez la partie avant de répondre.',
  not_playing: 'La question est terminée.',
  question_in_progress: 'Une question est déjà en cours. Attendez la fin des 30 secondes.',
  question_not_found: 'Cette question est introuvable.',
  rate_limited: 'Trop d’actions rapprochées. Attendez quelques secondes.',
  reset_required: 'Réinitialisez la partie avant de modifier les questions.',
  room_full: 'La partie est complète.',
}

function check(result) {
  if (result.error) {
    const code = result.error.message?.match(/(?:^|: )([a-z_]+)$/)?.[1]
    throw new Error(messages[code] || `Erreur Supabase : ${result.error.message}`)
  }
  if (result.data && typeof result.data === 'object' && result.data.ok === false) {
    throw new Error(messages[result.data.error] || 'Action refusée par le serveur.')
  }
  return result.data
}

export async function refreshGame() {
  return check(await supabase.rpc('blind_test_get_state'))
}

export async function joinGame(name) {
  return check(await supabase.rpc('blind_test_join', { p_name: name }))
}

export async function submitAnswer(index) {
  return check(await supabase.rpc('blind_test_submit_answer', { p_answer_index: index }))
}

export async function isAdmin() {
  return check(await supabase.rpc('blind_test_is_admin'))
}

export async function loadRounds() {
  const rounds = check(await supabase
    .from('blind_test_rounds')
    .select('id, title, sort_order, blind_test_questions(id, round_id, prompt, choices, correct_index, sort_order)')
    .order('sort_order'))

  return rounds.map(round => ({
    id: round.id,
    name: round.title,
    sortOrder: round.sort_order,
    questions: (round.blind_test_questions || [])
      .sort((a, b) => a.sort_order - b.sort_order)
      .map(question => ({
        id: question.id,
        text: question.prompt,
        answers: question.choices,
        correctIndex: question.correct_index,
        sortOrder: question.sort_order,
        audio: '',
      })),
  }))
}

export async function createRound(title, sortOrder) {
  check(await supabase.from('blind_test_rounds').insert({ title, sort_order: sortOrder }))
}

export async function removeRound(id) {
  check(await supabase.from('blind_test_rounds').delete().eq('id', id))
}

export async function saveQuestion(roundId, question) {
  const { audioFile, audio, ...savedQuestion } = question
  check(await supabase.from('blind_test_questions').upsert({
    id: savedQuestion.id,
    round_id: roundId,
    prompt: savedQuestion.text,
    choices: savedQuestion.answers,
    correct_index: savedQuestion.correctIndex,
    sort_order: savedQuestion.sortOrder,
  }))
  return audioFile || null
}

export async function removeQuestion(id) {
  check(await supabase.from('blind_test_questions').delete().eq('id', id))
}

export async function adminAction(action, questionId) {
  const functions = {
    start: () => supabase.rpc('blind_test_admin_start', { p_question_id: questionId }),
    reveal: () => supabase.rpc('blind_test_admin_reveal'),
    leaderboard: () => supabase.rpc('blind_test_admin_leaderboard'),
    finish: () => supabase.rpc('blind_test_admin_finish'),
    reset: () => supabase.rpc('blind_test_admin_reset'),
  }
  if (!functions[action]) throw new Error('Commande administrateur inconnue.')
  return check(await functions[action]())
}
