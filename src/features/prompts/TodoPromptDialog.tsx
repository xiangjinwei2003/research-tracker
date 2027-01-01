import { useEffect, useRef } from 'react'
import { ArrowCounterClockwise, Copy, Stop } from '@/ui/icons'
import { findTodo } from '@/data/selectors'
import { useStore } from '@/data/store'
import { t } from '@/i18n'
import { Button, Modal } from '@/ui'
import { copyPrompt } from './copyPrompt'
import { todoWords, type PromptContext } from './promptDraft'
import { PromptField } from './PromptField'
import { usePromptWriter } from './usePromptWriter'

/** 生成时用的材料：任务名、截止日、项目名、任务备注与关联到它的笔记。 */
function contextOf(todoId: string): PromptContext | null {
  const state = useStore.getState()
  const found = findTodo(state, todoId)
  if (!found) return null
  const { project, todo } = found
  return {
    words: todoWords(todo, state.notes),
    projectTitle: project?.title || undefined,
    todoTitle: todo.title || undefined,
    todoDue: todo.endDate || undefined,
  }
}

/** 从任务生成一段交给 Claude 的提示词，打开即生成，由用户复制后自己使用。 */
export default function TodoPromptDialog({
  todoId,
  onClose,
}: {
  todoId: string
  onClose: () => void
}) {
  const title = useStore((s) => findTodo(s, todoId)?.todo.title)
  const writer = usePromptWriter('', { startRunning: true })
  const area = useRef<HTMLTextAreaElement>(null)
  const { write, stop, text, running } = writer

  // sample 的请求在下一个微任务才发出，同一段同步代码里被停止的请求不发送、不计用量
  // （开发模式的二次挂载即如此）。
  useEffect(() => {
    const context = contextOf(todoId)
    if (context) void write(context, '')
  }, [todoId, write])

  const missing = title === undefined
  useEffect(() => {
    if (missing) onClose()
  }, [missing, onClose])
  if (missing) return null

  const again = () => {
    const context = contextOf(todoId)
    if (context) void write(context, text)
  }

  return (
    <Modal
      size="lg"
      title={title || t('prompt.title')}
      onClose={onClose}
      footer={(close) => (
        <>
          {!writer.available ? null : running ? (
            <Button variant="plain" onClick={stop}>
              <Stop aria-hidden />
              {t('prompt.stop')}
            </Button>
          ) : (
            <Button variant="plain" onClick={again}>
              <ArrowCounterClockwise aria-hidden />
              {t('prompt.again')}
            </Button>
          )}
          <Button
            variant="primary"
            className="ml-auto"
            disabled={running || !text.trim()}
            onClick={async () => {
              if (await copyPrompt(text, area.current)) close()
            }}
          >
            <Copy aria-hidden />
            {t('prompt.copy')}
          </Button>
        </>
      )}
    >
      <PromptField ref={area} writer={writer} />
    </Modal>
  )
}
