import { useEffect, useRef, useState } from 'react'
import { ArrowUUpLeft, Copy, PaperPlaneRight, Sparkle, Stop } from '@/ui/icons'
import { subtree } from '@/data/notes'
import { useStore } from '@/data/store'
import type { NoteEntry } from '@/data/types'
import { FolderField } from '@/features/projects/FolderField'
import { copyPrompt } from '@/features/prompts/copyPrompt'
import {
  outlineText,
  taskFileContent,
  taskFilePrompt,
  taskFileTitle,
} from '@/features/prompts/promptDraft'
import { PromptField } from '@/features/prompts/PromptField'
import { usePromptWriter } from '@/features/prompts/usePromptWriter'
import { t } from '@/i18n'
import { today } from '@/lib/date'
import { reasonOf } from '@/lib/error'
import { openClaudeLink } from '@/platform/claudeCode'
import { CLAUDE_PROMPT_MAX, claudeCodeNewUrl, isAbsoluteFolder } from '@/platform/claudeLink'
import { getDesktop } from '@/platform/desktop'
import { expandHome, folderExists, writeTaskFile } from '@/platform/folders'
import { Button, Field, Modal, SettingRow, Switch, toast } from '@/ui'

/**
 * 把一条笔记（连同子条目）转成提示词，发送到 Claude 桌面应用的新会话。
 * 桌面版可以用内置的 Claude 整理，也可以存成项目里的任务文件，只把路径发过去。
 */
export default function ComposeDialog({
  noteId,
  onClose,
}: {
  noteId: string
  onClose: () => void
}) {
  const note = useStore((s) => s.notes.find((n) => n.id === noteId))
  const project = useStore((s) => s.projects.find((p) => p.id === note?.projectId))
  const todo = project?.todos.find((x) => x.id === note?.todoId)
  const writer = usePromptWriter(outlineText(subtree(useStore.getState().notes, noteId)))
  const [folder, setFolder] = useState(project?.folder ?? '')
  const [asFile, setAsFile] = useState(false)
  const [sending, setSending] = useState(false)
  const area = useRef<HTMLTextAreaElement>(null)

  const missing = !note
  useEffect(() => {
    if (missing) onClose()
  }, [missing, onClose])
  if (!note) return null

  const { text, running, original } = writer
  const desktop = getDesktop()
  const tooLong = text.length > CLAUDE_PROMPT_MAX
  // 超过深链接能带的长度时只能存成文件。
  const fileMode = !!desktop && (asFile || tooLong)
  const blocked = sending || running || !text.trim() || (tooLong && !desktop)

  const polish = () =>
    writer.write(
      {
        words: text,
        projectTitle: project?.title,
        todoTitle: todo?.title,
        todoDue: todo?.endDate,
      },
      text,
    )

  const send = async (close: () => void) => {
    if (blocked) return
    setSending(true)
    writer.setError(null)
    try {
      const dir = await checkFolder(folder)
      const prompt = fileMode ? await saveTaskFile(note, text, dir) : text.trim()
      const how = await openClaudeLink(claudeCodeNewUrl({ prompt, folder: dir || undefined }))
      const { markNoteSent, updateProject } = useStore.getState()
      markNoteSent(note.id, { folder: dir, prompt })
      if (project && dir && dir !== project.folder) updateProject(project.id, { folder: dir })
      toast(how === 'opened' ? t('prompt.sent') : t('prompt.requested'))
      close()
    } catch (err) {
      writer.setError(reasonOf(err))
    } finally {
      setSending(false)
    }
  }

  return (
    <Modal
      size="lg"
      title={t('note.compose')}
      onClose={onClose}
      footer={(close) => (
        <>
          <Button variant="plain" onClick={() => void copyPrompt(text, area.current)}>
            <Copy aria-hidden />
            {t('prompt.copy')}
          </Button>
          <Button
            variant="primary"
            className="ml-auto"
            disabled={blocked}
            pending={sending}
            onClick={() => void send(close)}
          >
            <PaperPlaneRight aria-hidden />
            {t('prompt.send')}
          </Button>
        </>
      )}
    >
      {(close) => (
        <div className="grid gap-4">
          <PromptField
            ref={area}
            writer={writer}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || e.nativeEvent.isComposing)
                return
              e.preventDefault()
              void send(close)
            }}
          >
            {!writer.available ? null : running ? (
              <Button variant="plain" onClick={writer.stop}>
                <Stop aria-hidden />
                {t('prompt.stop')}
              </Button>
            ) : (
              <Button
                variant="plain"
                disabled={!text.trim() || sending}
                onClick={() => void polish()}
              >
                <Sparkle aria-hidden />
                {t('prompt.polish')}
              </Button>
            )}
            {original !== null && !running ? (
              <Button variant="plain" onClick={writer.restore}>
                <ArrowUUpLeft aria-hidden />
                {t('prompt.restore')}
              </Button>
            ) : null}
          </PromptField>
          <Field label={t('prompt.folder')}>
            <FolderField value={folder} onChange={setFolder} />
          </Field>
          {desktop ? (
            <SettingRow label={t('prompt.asFile')}>
              <Switch
                label={t('prompt.asFile')}
                checked={fileMode}
                disabled={tooLong}
                onChange={setAsFile}
              />
            </SettingRow>
          ) : tooLong ? (
            <p role="alert" className="text-sm text-destructive">
              {t('prompt.tooLong', { max: CLAUDE_PROMPT_MAX })}
            </p>
          ) : null}
        </div>
      )}
    </Modal>
  )
}

/** 工作目录可以不填；填了就要是存在的绝对路径（网页版查不到是否存在）。 */
async function checkFolder(input: string): Promise<string> {
  const desktop = getDesktop() !== null
  const dir = input.trim() && desktop ? await expandHome(input) : input.trim()
  if (!dir) return ''
  if (!isAbsoluteFolder(dir)) throw new Error(t('prompt.badFolder'))
  if (desktop && !(await folderExists(dir))) throw new Error(t('prompt.noFolder'))
  return dir
}

/** 写成任务文件，返回只含文件路径的提示词。 */
async function saveTaskFile(note: NoteEntry, prompt: string, folder: string): Promise<string> {
  if (!folder) throw new Error(t('prompt.needFolder'))
  const title = taskFileTitle(prompt)
  const path = await writeTaskFile({
    folder,
    date: today(),
    title,
    content: taskFileContent({ title, prompt, noteDate: note.date, createdOn: new Date() }),
  })
  return taskFilePrompt(path)
}
