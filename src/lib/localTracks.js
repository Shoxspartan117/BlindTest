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
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => { database.close(); reject(transaction.error) }
    transaction.onabort = () => { database.close(); reject(transaction.error) }
  })
}

export function saveLocalTrack(questionId, file) {
  return runTransaction('readwrite', store => store.put({ questionId, file, name: file.name }))
}

export function getLocalTrack(questionId) {
  return runTransaction('readonly', store => store.get(questionId))
}

export function listLocalTracks() {
  return runTransaction('readonly', store => store.getAll())
}

export function deleteLocalTrack(questionId) {
  return runTransaction('readwrite', store => store.delete(questionId))
}

export async function validateLocalTrack(file) {
  if (!file || file.size < 4 || file.size > 15 * 1024 * 1024) {
    throw new Error('Choisissez un fichier audio de 15 Mio maximum.')
  }
  const bytes = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  const hasId3Tag = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33
  const hasMpegFrame = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0 &&
    (bytes[1] & 0x18) !== 0x08 && (bytes[1] & 0x06) !== 0
  if (!hasId3Tag && !hasMpegFrame) throw new Error('Le fichier sélectionné ne semble pas être un MP3 valide.')
  return file
}
