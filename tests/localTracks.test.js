import test from 'node:test'
import assert from 'node:assert/strict'
import { validateLocalTrack } from '../src/lib/localTracks.js'

function fileWith(bytes, size = bytes.length) {
  return {
    name: 'track.mp3',
    size,
    slice: () => ({ arrayBuffer: async () => Uint8Array.from(bytes).buffer }),
  }
}

test('accepts ID3-tagged and MPEG-frame audio files', async () => {
  const tagged = fileWith([0x49, 0x44, 0x33, 0x04])
  assert.equal(await validateLocalTrack(tagged), tagged)
  const frame = fileWith([0xff, 0xfb, 0x90, 0x64])
  assert.equal(await validateLocalTrack(frame), frame)
})

test('rejects invalid files and files larger than 15 MiB', async () => {
  await assert.rejects(validateLocalTrack(fileWith([0x00, 0x01, 0x02, 0x03])), /MP3/)
  await assert.rejects(validateLocalTrack(fileWith([0x49, 0x44, 0x33, 0x04], 15 * 1024 * 1024 + 1)), /15 Mio/)
})
