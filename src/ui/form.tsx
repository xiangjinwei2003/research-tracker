import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { cn } from '@/lib/cn'

export function Input({ bare, className, ...props }: ComponentProps<'input'> & { bare?: boolean }) {
  return (
    <input autoComplete="off" className={cn('field', bare && 'field-bare', className)} {...props} />
  )
}

/** 高度随内容变化由 CSS 的 field-sizing 完成，不支持的浏览器用脚本量高度。 */
const GROWS = typeof CSS !== 'undefined' && CSS.supports('field-sizing', 'content')

/** 高度随内容增长的多行输入，rows 是最少行数。 */
export function Textarea({
  bare,
  rows = 2,
  className,
  style,
  ref,
  ...props
}: ComponentProps<'textarea'> & { bare?: boolean }) {
  const own = useRef<HTMLTextAreaElement>(null)
  useImperativeHandle(ref, () => own.current!)
  useLayoutEffect(() => {
    const el = own.current
    if (GROWS || !el) return
    el.style.height = '0px'
    el.style.height = `${el.scrollHeight}px`
  }, [props.value])
  return (
    <textarea
      ref={own}
      rows={rows}
      className={cn('field', bare && 'field-bare', className)}
      style={{ '--rows': rows, ...style } as CSSProperties}
      {...props}
    />
  )
}

/** 标签加控件。控件是按钮时用 as="div"，避免点标签触发按钮。 */
export function Field({
  label,
  as: Root = 'label',
  className,
  children,
}: {
  label: string
  as?: 'label' | 'div'
  className?: string
  children: ReactNode
}) {
  return (
    <Root className={cn('block min-w-0', className)}>
      <span className="label">{label}</span>
      {children}
    </Root>
  )
}

/** 一行设置：左侧名称，右侧控件。 */
export function SettingRow({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <span className="min-w-0">{label}</span>
      {children}
    </div>
  )
}

export function Checkbox({
  checked,
  onChange,
  label,
  className,
}: {
  checked: boolean
  onChange: () => void
  label: string
  className?: string
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      className={cn('checkbox', className)}
      onClick={(e) => {
        e.stopPropagation()
        onChange()
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="m4 12 5 5L20 6" pathLength={1} />
      </svg>
    </button>
  )
}
