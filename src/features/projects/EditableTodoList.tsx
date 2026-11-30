import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Trash2, ChevronRight, GripVertical } from 'lucide-react'
import { todoPriority, type Todo, type Priority } from '@/data/types'
import { today } from '@/shared/lib/date'
import { completeTodo } from '@/features/tasks/todoActions'
import { Button } from '@/shared/ui/button'
import { Input } from '@/shared/ui/input'
import { PriorityButton } from './PriorityButton'
import { Checkbox } from '@/shared/components/Checkbox'
import { IconButton } from '@/shared/components/IconButton'
import { DateButton } from '@/shared/components/DatePicker'
import { cn } from '@/shared/lib/cn'

/** 项目详情里的任务列表：行内修改标题、优先级与截止日期，勾选完成，拖动手柄排序，删除；已完成的收在末尾。 */
export function EditableTodoList({
  todos,
  onChange,
  onRemove,
  onReorder,
}: {
  todos: Todo[]
  onChange: (id: string, patch: Partial<Todo>) => void
  onRemove: (id: string) => void
  onReorder: (ids: string[]) => void
}) {
  const dragIdRef = useRef<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)

  // 已完成的任务排到底部；已完成与未完成两组内部的相对顺序保持不变
  // （Array.prototype.sort 是稳定排序）。
  const ordered = useMemo(
    () => todos.slice().sort((a, b) => Number(a.done) - Number(b.done)),
    [todos],
  )
  // 使用实时的 ref，使稳定的放下处理函数总是按用户当前看到的顺序重排，
  // 而不必把 `ordered` 放进依赖列表。
  const orderedRef = useRef(ordered)
  useEffect(() => {
    orderedRef.current = ordered
  }, [ordered])

  const handleDragStart = useCallback((e: React.DragEvent, id: string) => {
    dragIdRef.current = id
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', id)
  }, [])

  const handleDragOver = useCallback((e: React.DragEvent, id: string) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    setOverId((cur) => (cur === id ? cur : id))
  }, [])

  const handleDragLeave = useCallback((id: string) => {
    setOverId((cur) => (cur === id ? null : cur))
  }, [])

  const handleDragEnd = useCallback(() => {
    setOverId(null)
    dragIdRef.current = null
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent, targetId: string) => {
      e.preventDefault()
      const draggedId = dragIdRef.current
      setOverId(null)
      dragIdRef.current = null
      if (!draggedId || draggedId === targetId) return
      const dragged = orderedRef.current.find((todo) => todo.id === draggedId)
      const target = orderedRef.current.find((todo) => todo.id === targetId)
      if (!dragged || !target || dragged.done !== target.done) return
      const ids = orderedRef.current.map((t) => t.id)
      const from = ids.indexOf(draggedId)
      const to = ids.indexOf(targetId)
      if (from < 0 || to < 0) return
      const next = [...ids]
      next.splice(from, 1)
      next.splice(to, 0, draggedId)
      onReorder(next)
    },
    [onReorder],
  )

  // 已完成的任务折叠起来，使过去的工作不再占用每日列表。
  const [doneOpen, setDoneOpen] = useState(false)
  const active = ordered.filter((t) => !t.done)
  const done = ordered.filter((t) => t.done)

  if (todos.length === 0) {
    return <p className="mt-2 text-sm text-muted-foreground">还没有任务</p>
  }

  const renderRow = (todo: Todo) => (
    <EditableTodoRow
      key={todo.id}
      id={todo.id}
      value={todo}
      isDropTarget={overId === todo.id}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDragEnd={handleDragEnd}
      onDrop={handleDrop}
      onChange={onChange}
      onRemove={onRemove}
    />
  )

  return (
    <div className="mt-2 space-y-1.5">
      {active.map(renderRow)}
      {active.length === 0 ? (
        <p className="px-1 py-1.5 text-sm text-muted-foreground">没有未完成的任务</p>
      ) : null}
      {done.length > 0 ? (
        <div className="pt-0.5">
          <button
            type="button"
            onClick={() => setDoneOpen((v) => !v)}
            aria-expanded={doneOpen}
            className="flex items-center gap-1 rounded-md px-1 py-1 text-sm text-muted-foreground transition-colors hover:text-foreground focus-ring"
          >
            <ChevronRight
              size={13}
              className={cn('transition-transform', doneOpen && 'rotate-90')}
            />
            已完成 <span className="tabular-nums">{done.length}</span>
          </button>
          {doneOpen ? <div className="mt-1 space-y-1.5">{done.map(renderRow)}</div> : null}
        </div>
      ) : null}
    </div>
  )
}

interface EditableTodoRowProps {
  id: string
  value: Todo
  isDropTarget: boolean
  onChange: (id: string, patch: Partial<Todo>) => void
  onRemove: (id: string) => void
  onDragStart: (e: React.DragEvent, id: string) => void
  onDragOver: (e: React.DragEvent, id: string) => void
  onDragLeave: (id: string) => void
  onDragEnd: () => void
  onDrop: (e: React.DragEvent, id: string) => void
}

const EditableTodoRow = memo(function EditableTodoRow({
  id,
  value,
  isDropTarget,
  onChange,
  onRemove,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDragEnd,
  onDrop,
}: EditableTodoRowProps) {
  return (
    <div
      onDragOver={(e) => onDragOver(e, id)}
      onDragLeave={() => onDragLeave(id)}
      onDrop={(e) => onDrop(e, id)}
      onDragEnd={onDragEnd}
      className={cn(
        'reveal-scope flex flex-col gap-1 rounded-md px-1 py-0.5 transition-colors hover:bg-hover sm:flex-row sm:items-center',
        isDropTarget && 'drop-target',
        value.done && 'opacity-55',
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <IconButton
          label="拖动排序"
          size="sm"
          draggable
          onDragStart={(e) => onDragStart(e, id)}
          className="reveal cursor-grab rounded-sm hover:bg-transparent active:cursor-grabbing"
        >
          <GripVertical size={16} />
        </IconButton>
        <Checkbox
          checked={value.done}
          // 勾选完成与其他列表一致：提示里可以撤销；取消完成直接写回。
          onChange={() => (value.done ? onChange(id, { done: false }) : completeTodo(id))}
          label={
            value.done
              ? `取消完成「${value.title || '未命名任务'}」`
              : `完成「${value.title || '未命名任务'}」`
          }
          className="mx-1"
        />
        <Input
          className={cn(
            'min-w-0 flex-1 bg-transparent hover:bg-transparent focus-visible:bg-secondary',
            value.done && 'text-muted-foreground line-through',
          )}
          placeholder="任务内容"
          value={value.title}
          onChange={(e) => onChange(id, { title: e.target.value })}
        />
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <PriorityButton
          priority={todoPriority(value)}
          pending={value.pending}
          onChange={(p: Priority) => onChange(id, { priority: p })}
        />
        <DateButton
          value={value.endDate}
          todayIso={today()}
          onChange={(d) => onChange(id, { endDate: d })}
          className="sm:w-[5.5rem] sm:justify-end"
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label="删除任务"
          onClick={() => onRemove(id)}
          className="reveal hover:text-destructive"
        >
          <Trash2 />
        </Button>
      </div>
    </div>
  )
})
