import { test } from 'node:test'
import assert from 'node:assert/strict'
import { encodeWav } from './recorder'
import { tidyTranscript } from './transcribe'

test('tidyTranscript：去掉中文旁边的空格，保留英文单词之间的', () => {
  assert.equal(
    tidyTranscript('CHI这个等到 1月 15号等一下 ，然后写 related work 部分\n'),
    'CHI这个等到1月15号等一下，然后写related work部分',
  )
})

test('encodeWav：文件头写明单声道 16 位与数据长度，超出范围的采样截到最大值', () => {
  const wav = encodeWav(new Float32Array([0, 1, -2]), 16_000)
  const view = new DataView(wav.buffer)
  assert.equal(new TextDecoder().decode(wav.slice(0, 4)), 'RIFF')
  assert.equal(new TextDecoder().decode(wav.slice(8, 16)), 'WAVEfmt ')
  assert.equal(view.getUint32(24, true), 16_000)
  assert.equal(view.getUint32(40, true), 6)
  assert.deepEqual(
    [0, 1, 2].map((i) => view.getInt16(44 + i * 2, true)),
    [0, 32767, -32767],
  )
})
