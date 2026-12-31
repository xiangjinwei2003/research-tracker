import { t } from '@/i18n'
import { uid } from '@/lib/id'
import { getDesktop } from './desktop'
import { runCommand } from './run'
import { SPEECH_TOOL_SOURCE } from './speechTool'

/** 首次使用时系统可能要下载中文识别模型，留出时间。 */
const TRANSCRIBE_TIMEOUT_MS = 5 * 60_000

/** 子进程的错误输出，没有时写退出码。 */
const outputOf = (res: { stderr: string; code: number | null }, command: string) =>
  res.stderr.trim().slice(0, 300) || t('system.exitCode', { command, code: res.code })

/**
 * 编译好的识别程序的路径，没有时编译一次。文件名带源码的哈希，源码改动后自动重新编译。
 * 放在「资源库/Caches」：子进程没有「文稿」的权限（见 workspace.ts 开头）。
 */
async function speechTool(desktop: ClaudeDesktop, signal?: AbortSignal): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(SPEECH_TOOL_SOURCE))
  const hash = [...new Uint8Array(digest).slice(0, 6)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
  const dir = `${await desktop.os.homedir()}/Library/Caches/research-tracker`
  const bin = `${dir}/transcribe-${hash}`
  if (await desktop.fs.exists(bin)) return bin
  await desktop.fs.mkdir(dir, { recursive: true })
  await desktop.fs.writeFile(`${bin}.swift`, SPEECH_TOOL_SOURCE, 'utf8')
  const built = `${bin}.${uid()}`
  const res = await runCommand(
    '/usr/bin/swiftc',
    ['-O', '-parse-as-library', `${bin}.swift`, '-o', built],
    { timeoutMs: 120_000, maxBytes: 1024 * 1024, signal },
  )
  if (res.code !== 0) throw new Error(t('capture.buildFailed', { reason: outputOf(res, 'swiftc') }))
  // 编译完整后才改成正式的名字，中断的编译不会留下不能运行的程序。
  await desktop.fs.rename(built, bin)
  return bin
}

/** 识别结果在中文与数字、标点之间带空格，去掉；英文单词之间的保留。 */
export function tidyTranscript(text: string): string {
  const cjk = '[\\u3000-\\u303f\\u4e00-\\u9fff\\uff00-\\uffef]'
  return text
    .replace(new RegExp(`(?<=${cjk})\\s+|\\s+(?=${cjk})`, 'g'), '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 把 WAV 录音转成文字，只在本机处理。没有听到说话时返回空字符串。 */
export async function transcribe(wav: Uint8Array, signal?: AbortSignal): Promise<string> {
  const desktop = getDesktop()
  if (!desktop) throw new Error(t('capture.desktopOnly'))
  const tool = await speechTool(desktop, signal)
  const dir = `${await desktop.os.tmpdir()}/research-tracker-voice/${uid()}`
  await desktop.fs.mkdir(dir, { recursive: true })
  try {
    await desktop.fs.writeFile(`${dir}/voice.wav`, wav)
    const res = await runCommand(tool, [`${dir}/voice.wav`], {
      timeoutMs: TRANSCRIBE_TIMEOUT_MS,
      maxBytes: 1024 * 1024,
      signal,
    })
    if (res.code !== 0)
      throw new Error(t('capture.failed', { reason: outputOf(res, 'transcribe') }))
    return tidyTranscript(res.stdout)
  } finally {
    await desktop.fs.rm(dir, { recursive: true, force: true })
  }
}
