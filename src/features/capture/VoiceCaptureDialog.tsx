import { useEffect, useRef } from 'react'
import { Mic } from 'lucide-react'
import { Dialog } from '@/shared/ui/dialog'
import { Button } from '@/shared/ui/button'
import { Textarea } from '@/shared/ui/input'
import { cn } from '@/shared/lib/cn'
import { CapturedList } from './CapturedList'
import { LevelMeter } from './LevelMeter'
import type { VoiceCapture } from './useVoiceCapture'

const BUSY_LABEL = {
  starting: '正在打开麦克风',
  transcribing: '正在转成文字',
  organizing: '正在整理',
} as const

/** 语音添加任务的弹窗：录音、整理、显示添加的任务。出错时停在文字上，可以修改、重试或接着说。 */
export function VoiceCaptureDialog({ capture }: { capture: VoiceCapture }) {
  const { phase, text, error } = capture
  const busy = phase === 'starting' || phase === 'transcribing' || phase === 'organizing'
  // 录音开始后焦点在主按钮上，说完按回车即可；添加完成后同样，按回车关闭。
  const primaryRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (phase === 'recording' || phase === 'done') primaryRef.current?.focus()
  }, [phase])
  const showText = phase === 'editing' || (busy && !!text)

  return (
    <Dialog
      open={phase !== 'closed'}
      onOpenChange={(o) => !o && capture.close()}
      title={phase === 'done' ? `已添加 ${capture.createdIds.length} 项任务` : '语音添加任务'}
      size="md"
      footer={
        phase === 'done'
          ? {
              start: (
                <Button variant="ghost" onClick={capture.undo}>
                  撤销
                </Button>
              ),
              end: (
                <>
                  <Button variant="ghost" onClick={capture.record}>
                    <Mic /> 继续说
                  </Button>
                  <Button ref={primaryRef} variant="primary" onClick={capture.close}>
                    完成
                  </Button>
                </>
              ),
            }
          : phase === 'editing'
            ? {
                end: (
                  <>
                    <Button variant="ghost" onClick={capture.record}>
                      <Mic /> {text.trim() ? '接着说' : '重新录音'}
                    </Button>
                    <Button variant="primary" disabled={!text.trim()} onClick={capture.organize}>
                      整理成任务
                    </Button>
                  </>
                ),
              }
            : {
                end: (
                  <>
                    <Button variant="ghost" onClick={capture.close}>
                      取消
                    </Button>
                    <Button
                      ref={primaryRef}
                      variant="primary"
                      disabled={phase !== 'recording'}
                      onClick={capture.finish}
                    >
                      说完了
                    </Button>
                  </>
                ),
              }
      }
    >
      {phase === 'recording' ? <LevelMeter level={capture.level} /> : null}
      {phase === 'done' ? <CapturedList todoIds={capture.createdIds} /> : null}
      {showText ? (
        <Textarea
          aria-label="说的内容"
          value={text}
          readOnly={busy}
          onChange={(e) => capture.setText(e.target.value)}
          className={cn('block max-h-[40dvh] min-h-28 leading-6', busy && 'text-muted-foreground')}
        />
      ) : null}
      {busy ? (
        <p role="status" className="py-2 text-sm text-muted-foreground">
          {BUSY_LABEL[phase]}
        </p>
      ) : null}
      {phase === 'editing' && error ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </Dialog>
  )
}
