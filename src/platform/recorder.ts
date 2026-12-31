import { t } from '@/i18n'
import { reasonOf } from '@/lib/error'

/**
 * 用浏览器的麦克风接口录音，结束后给出 16 kHz 单声道的 WAV，供本机语音识别读取。
 * Artifact 需要声明 microphone 能力；第一次允许后平台会重新加载页面。
 */
export interface Recording {
  /** 当前音量，0 到 1。 */
  level: () => number
  /** 结束录音，返回 WAV。 */
  stop: () => Promise<Uint8Array>
  /** 放弃录音。 */
  cancel: () => void
}

const SAMPLE_RATE = 16_000

/** 麦克风打不开时给用户看的说明。 */
export function micErrorMessage(err: unknown): string {
  const name = err instanceof Error ? err.name : ''
  if (name === 'NotAllowedError') return t('capture.micDenied')
  if (name === 'NotFoundError') return t('capture.micMissing')
  return t('capture.micFailed', { reason: reasonOf(err) })
}

export async function startRecording(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const release = () => stream.getTracks().forEach((t) => t.stop())
  let context: AudioContext | null = null
  try {
    context = new AudioContext()
    const ctx = context
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 1024
    ctx.createMediaStreamSource(stream).connect(analyser)
    const frame = new Float32Array(analyser.fftSize)

    const recorder = new MediaRecorder(stream)
    const chunks: Blob[] = []
    recorder.ondataavailable = (e) => chunks.push(e.data)
    // 麦克风中途断开时录音器自己停止，所以从一开始就等它的 stop 事件。
    const stopped = new Promise<void>((resolve) => {
      recorder.onstop = () => resolve()
    })
    recorder.start()

    const end = () => {
      if (recorder.state !== 'inactive') recorder.stop()
      release()
    }
    return {
      level: () => {
        analyser.getFloatTimeDomainData(frame)
        const rms = Math.sqrt(frame.reduce((n, x) => n + x * x, 0) / frame.length)
        return Math.min(1, rms * 5)
      },
      stop: async () => {
        end()
        try {
          await stopped
          const raw = await new Blob(chunks, { type: recorder.mimeType }).arrayBuffer()
          return encodeWav(await toMono(await ctx.decodeAudioData(raw)), SAMPLE_RATE)
        } finally {
          await ctx.close()
        }
      },
      cancel: () => {
        end()
        void ctx.close()
      },
    }
  } catch (err) {
    release()
    void context?.close()
    throw err
  }
}

/** 混成单声道并重采样到 SAMPLE_RATE。 */
async function toMono(audio: AudioBuffer): Promise<Float32Array> {
  const offline = new OfflineAudioContext(1, Math.ceil(audio.duration * SAMPLE_RATE), SAMPLE_RATE)
  const source = offline.createBufferSource()
  source.buffer = audio
  source.connect(offline.destination)
  source.start()
  return (await offline.startRendering()).getChannelData(0)
}

/** 16 位单声道 PCM 的 WAV 文件。 */
export function encodeWav(samples: Float32Array, sampleRate: number): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const view = new DataView(bytes.buffer)
  const ascii = (at: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(at + i, text.charCodeAt(i))
  }
  ascii(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  ascii(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  ascii(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((x, i) =>
    view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, x)) * 32767), true),
  )
  return bytes
}
