import { useEffect, useState } from 'react'
import { DATA_DIR, DATA_FILE } from '@/data/fileStore'
import { importJSON } from '@/data/normalize'
import { t } from '@/i18n'
import { reasonOf } from '@/lib/error'
import { LOGO_URL } from '@/lib/logo'
import { pickFile } from '@/lib/pickFile'
import { Button } from '@/ui'
import App from './App'
import {
  checkFileAccess,
  createData,
  openData,
  requestFileAccess,
  setAsideUnreadable,
  startBoot,
  type BootPhase,
} from './boot'

const boot = (): Promise<BootPhase> =>
  startBoot().catch((err) => ({ kind: 'failed', reason: reasonOf(err) }))

/** StrictMode 下 effect 会跑两次，启动流程只跑一次。 */
let firstBoot: Promise<BootPhase> | null = null

/** 桌面版入口：数据文件打开并水合之后才渲染应用。 */
export function ArtifactBoot() {
  const [phase, setPhase] = useState<BootPhase>({ kind: 'loading' })

  useEffect(() => {
    let alive = true
    firstBoot ??= boot()
    void firstBoot.then((next) => {
      if (alive) setPhase(next)
    })
    return () => {
      alive = false
    }
  }, [])

  if (phase.kind === 'ready') return <App />
  if (phase.kind === 'loading') return <main className="min-h-dvh" />
  // 换到另一页时重新挂载，上一页的错误与进行中的状态不带过去。
  return <BootScreen key={phase.kind} phase={phase} onPhase={setPhase} />
}

type ScreenPhase = Exclude<BootPhase, { kind: 'ready' | 'loading' }>

interface Step {
  label: string
  run: () => Promise<BootPhase | void>
}

interface Screen {
  message: string
  /** 系统给出的原因或文件路径，可以选中复制。 */
  detail?: string
  /** 第一个是主要操作。 */
  steps?: Step[]
}

function BootScreen({ phase, onPhase }: { phase: ScreenPhase; onPhase: (p: BootPhase) => void }) {
  const [running, setRunning] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  /** 依次执行，失败时停在当前页并显示原因。 */
  const run = async ({ label, run: action }: Step) => {
    setRunning(label)
    setError(null)
    try {
      const next = await action()
      if (next) onPhase(next)
    } catch (err) {
      setError(reasonOf(err))
    } finally {
      setRunning(null)
    }
  }

  const screen = describe(phase, note, setNote)
  return (
    <main className="grid min-h-dvh place-items-center px-6 py-10">
      <div className="grid w-full max-w-sm gap-6">
        <h1 className="flex items-center gap-3 text-base font-semibold">
          <img src={LOGO_URL} alt="" className="size-8" />
          {t('app.name')}
        </h1>
        <div className="grid gap-1">
          <p>{screen.message}</p>
          {screen.detail ? (
            <p className="text-sm wrap-anywhere text-muted-foreground select-text">
              {screen.detail}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm wrap-anywhere text-destructive select-text">
              {error}
            </p>
          ) : null}
        </div>
        {screen.steps ? (
          <div className="grid gap-2">
            {screen.steps.map((step, i) => (
              <Button
                key={step.label}
                variant={i === 0 ? 'primary' : 'default'}
                disabled={running !== null}
                pending={running === step.label}
                onClick={() => void run(step)}
              >
                <span className="truncate">{step.label}</span>
              </Button>
            ))}
          </div>
        ) : null}
      </div>
    </main>
  )
}

/** 每个启动状态的说明与操作。 */
function describe(
  phase: ScreenPhase,
  note: string | null,
  setNote: (text: string) => void,
): Screen {
  switch (phase.kind) {
    case 'install': {
      const { desktop, state } = phase
      if (state === 'installed') return { message: t('boot.installed') }
      if (state === 'unavailable' || !desktop) return { message: t('boot.notArtifact') }
      return {
        message: note ?? t('app.description'),
        steps: [
          {
            label: t('boot.install'),
            // install.request() 必须在点击里直接调用，前面不能有 await。
            run: () =>
              desktop.install.request().then((result) => {
                if (result === 'installed') setNote(t('boot.installing'))
                else if (result === 'unavailable' || result === 'failed')
                  setNote(t('boot.installManual'))
              }),
          },
        ],
      }
    }

    case 'permission': {
      const { desktop, state, reason } = phase
      const recheck: Step = {
        label: t('boot.recheck'),
        run: () => checkFileAccess(desktop),
      }
      if (state === 'denied')
        return {
          message: t('boot.denied'),
          steps: [
            {
              label: t('desktop.manage'),
              run: () => desktop.permissions.manage().then(() => checkFileAccess(desktop)),
            },
          ],
        }
      const allow: Step = { label: t('boot.allow'), run: () => requestFileAccess(desktop) }
      return state === 'unavailable'
        ? { message: t('boot.blocked'), detail: reason, steps: [allow, recheck] }
        : { message: t('boot.access', { dir: DATA_DIR }), steps: [allow] }
    }

    case 'first-run': {
      const { desktop, backups } = phase
      return {
        message: t('boot.location', { dir: DATA_DIR }),
        steps: [
          ...backups.map(({ name, path }) => ({
            label: t('boot.importFile', { name }),
            run: async () =>
              createData(desktop, importJSON(await desktop.fs.readFile(path, 'utf8'))),
          })),
          {
            label: t('boot.chooseBackup'),
            run: async () => {
              const file = await pickFile('application/json')
              if (file) return createData(desktop, importJSON(await file.text()))
            },
          },
          { label: t('boot.blank'), run: () => createData(desktop, null) },
        ],
      }
    }

    case 'unreadable': {
      const { desktop, reason } = phase
      return {
        message: t('boot.unreadable', { reason }),
        detail: DATA_FILE,
        steps: [
          { label: t('boot.reread'), run: () => openData(desktop) },
          {
            label: t('desktop.showFile'),
            run: () => desktop.shell.showItemInFolder(DATA_FILE),
          },
          { label: t('boot.setAside'), run: () => setAsideUnreadable(desktop) },
        ],
      }
    }

    case 'failed':
      return { message: phase.reason, steps: [{ label: t('boot.retry'), run: boot }] }
  }
}
