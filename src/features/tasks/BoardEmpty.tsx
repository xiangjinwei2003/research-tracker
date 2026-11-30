import { Plus } from 'lucide-react'
import { Button } from '@/shared/ui/button'

export function BoardEmpty({
  filtered,
  onClear,
  onNew,
}: {
  filtered: boolean
  onClear: () => void
  onNew: () => void
}) {
  return (
    <div className="mt-12 flex flex-col items-center py-6 text-center">
      <p className="text-base font-medium">
        {filtered ? '没有符合筛选的任务' : '所有任务都完成了'}
      </p>
      <div className="mt-5 flex justify-center gap-2">
        {filtered ? <Button onClick={onClear}>清除筛选</Button> : null}
        <Button variant="primary" onClick={onNew}>
          <Plus />
          新建任务
        </Button>
      </div>
    </div>
  )
}
