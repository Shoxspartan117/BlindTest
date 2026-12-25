const DATABASE = 'blind-test-local-audio'
const STORE = 'tracks'

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'questionId' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function runTransaction(mode, operation) {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, mode)
    const request = operation(transaction.objectStore(STORE))
    let result
    request.onsuccess = () => { result = request.result }
    request.onerror = () => reject(request.error)
    transaction.oncomplete = () => { database.close(); resolve(result) }
    transaction.onerror = () => { database.close(); reject(transaction.error) }
    transaction.onabort = () => { database.close(); reject(transaction.error) }
  })
}

export function saveLocalTrack(questionId, handle) {
  return runTransaction('readwrite', store => store.put({ questionId, handle, name: handle.name }))
}

export function listLocalTracks() {
  return runTransaction('readonly', store => store.getAll())
}

export function deleteLocalTrack(questionId) {
  return runTransaction('readwrite', store => store.delete(questionId))
}

export async function validateLocalTrack(file) {
  if (!file || file.size < 4) {
    throw new Error('Choisissez un fichier MP3 ou FLAC valide.')
  }
  const bytes = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  const hasId3Tag = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33
  const hasMpegFrame = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0 &&
    (bytes[1] & 0x18) !== 0x08 && (bytes[1] & 0x06) !== 0
  const hasFlacHeader = bytes[0] === 0x66 && bytes[1] === 0x4c && bytes[2] === 0x61 && bytes[3] === 0x43
  if (!hasId3Tag && !hasMpegFrame && !hasFlacHeader) {
    throw new Error('Le fichier sélectionné ne semble pas être un MP3 ou FLAC valide.')
  }
  return file
}

export async function selectLocalTrack() {
  if (typeof window.showOpenFilePicker !== 'function') {
    throw new Error('La lecture directe des fichiers nécessite Chrome ou Edge sur ordinateur.')
  }
  let handles
  try {
    handles = await window.showOpenFilePicker({
      multiple: false,
      types: [{ description: 'Fichiers audio MP3 et FLAC', accept: { 'audio/mpeg': ['.mp3'], 'audio/flac': ['.flac'] } }],
    })
  } catch (error) {
    if (error.name === 'AbortError') return null
    throw error
  }
  const handle = handles[0]
  await validateLocalTrack(await handle.getFile())
  return handle
}

export async function readLocalTrack(track) {
  if (track?.file) return track.file
  if (!track?.handle) {
    throw new Error('Ce fichier audio est absent de cet appareil. Sélectionnez-le depuis la console administrateur.')
  }
  try {
    const options = { mode: 'read' }
    let permission = await track.handle.queryPermission(options)
    if (permission !== 'granted') permission = await track.handle.requestPermission(options)
    if (permission !== 'granted') throw new Error('Autorisez l’accès au fichier audio pour le lire.')
    return await validateLocalTrack(await track.handle.getFile())
  } catch (error) {
    if (error.name === 'NotFoundError') {
      throw new Error('Le fichier audio est introuvable. Sélectionnez-le à nouveau dans la question.')
    }
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
      throw new Error('L’accès au fichier audio est refusé. Autorisez-le ou sélectionnez à nouveau le fichier.')
    }
    throw error
  }
}
