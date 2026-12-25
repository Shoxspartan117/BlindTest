import test from 'node:test'
import assert from 'node:assert/strict'
import { folderTrackReference, indexMusicFolder, readLocalTrack, selectLocalTrack, validateLocalTrack } from '../src/lib/localTracks.js'

function fileWith(bytes, size = bytes.length) {
  return {
    name: 'track.mp3',
    size,
    slice: () => ({ arrayBuffer: async () => Uint8Array.from(bytes).buffer }),
  }
}

test('accepts MP3 and FLAC signatures without a file-size limit', async () => {
  const tagged = fileWith([0x49, 0x44, 0x33, 0x04])
  assert.equal(await validateLocalTrack(tagged), tagged)
  const frame = fileWith([0xff, 0xfb, 0x90, 0x64])
  assert.equal(await validateLocalTrack(frame), frame)
  const flac = fileWith([0x66, 0x4c, 0x61, 0x43], 100 * 1024 * 1024)
  assert.equal(await validateLocalTrack(flac), flac)
})

test('rejects invalid or incomplete audio headers', async () => {
  await assert.rejects(validateLocalTrack(fileWith([0x66, 0x4c, 0x61, 0x00])), /MP3 ou FLAC/)
  await assert.rejects(validateLocalTrack(fileWith([0x66, 0x4c, 0x61])), /MP3 ou FLAC/)
})

test('reads existing stored audio and requests permission for file references', async () => {
  const file = fileWith([0x66, 0x4c, 0x61, 0x43])
  assert.equal(await readLocalTrack({ file }), file)
  let requests = 0
  const handle = {
    queryPermission: async () => 'prompt',
    requestPermission: async () => { requests++; return 'granted' },
    getFile: async () => file,
  }
  assert.equal(await readLocalTrack({ handle }), file)
  assert.equal(requests, 1)
  await assert.rejects(readLocalTrack({ handle: { ...handle, requestPermission: async () => 'denied' } }), /Autorisez/)
  await assert.rejects(readLocalTrack(null), /absent/)
})

test('reports a moved file and validates its current content', async () => {
  const handle = {
    queryPermission: async () => 'granted',
    getFile: async () => { throw Object.assign(new Error('missing'), { name: 'NotFoundError' }) },
  }
  await assert.rejects(readLocalTrack({ handle }), /introuvable/)
  handle.getFile = async () => fileWith([0x00, 0x01, 0x02, 0x03])
  await assert.rejects(readLocalTrack({ handle }), /MP3 ou FLAC/)
})

test('indexes audio files by their full relative path and restores a saved reference', async () => {
  const first = { ...fileWith([0x66, 0x4c, 0x61, 0x43]), name: 'track.flac', webkitRelativePath: 'Musique/A/track.flac', lastModified: 123 }
  const second = { ...first, webkitRelativePath: 'Musique/B/track.flac' }
  const folder = indexMusicFolder([first, second, { name: 'notes.txt' }])
  assert.equal(folder.size, 2)
  const reference = folderTrackReference(second)
  assert.equal('file' in reference, false)
  const reopened = indexMusicFolder([{ ...first }, { ...second }])
  assert.equal((await readLocalTrack(reference, reopened)).webkitRelativePath, 'Musique/B/track.flac')
})

test('reports missing, changed and invalid folder selections', async () => {
  const file = { ...fileWith([0x49, 0x44, 0x33, 0x04]), webkitRelativePath: 'Musique/track.mp3', lastModified: 123 }
  const reference = folderTrackReference(file)
  await assert.rejects(readLocalTrack(reference, null), /Sélectionnez à nouveau le dossier/)
  await assert.rejects(readLocalTrack(reference, new Map()), /introuvable/)
  await assert.rejects(readLocalTrack(reference, indexMusicFolder([{ ...file, lastModified: 124 }])), /modifié/)
  assert.throws(() => indexMusicFolder([{ name: 'notes.txt' }]), /aucun fichier MP3 ou FLAC/)
  assert.throws(() => indexMusicFolder([{ ...file, webkitRelativePath: '' }]), /chemins/)
  assert.throws(() => indexMusicFolder([file, file]), /même chemin/)
})

test('selects a validated reference and treats picker cancellation as cancellation', async () => {
  const originalWindow = globalThis.window
  const handle = { name: 'track.flac', getFile: async () => fileWith([0x66, 0x4c, 0x61, 0x43]) }
  try {
    globalThis.window = { showOpenFilePicker: async () => [handle] }
    assert.equal(await selectLocalTrack(), handle)
    globalThis.window.showOpenFilePicker = async () => { throw Object.assign(new Error('cancelled'), { name: 'AbortError' }) }
    assert.equal(await selectLocalTrack(), null)
    globalThis.window = {}
    await assert.rejects(selectLocalTrack(), /Chrome ou Edge/)
  } finally {
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  }
})
