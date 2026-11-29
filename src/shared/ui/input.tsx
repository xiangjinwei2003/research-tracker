import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/shared/lib/cn'

/** shadcn/ui 的输入框样式（token 和焦点环），由类似输入框的控件共用。 */
const fieldCls =
  'flex w-full min-w-0 rounded-md border-[0.5px] border-transparent bg-secondary px-2.5 py-1 text-sm outline-none transition-[background-color,box-shadow] hover:bg-input ' +
  'placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground ' +
  'focus-visible:bg-secondary focus-visible:ring-2 focus-visible:ring-ring ' +
  'disabled:cursor-not-allowed disabled:opacity-50 ' +
  'aria-invalid:border-destructive aria-invalid:ring-destructive/20'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...rest }, ref) {
    return (
      <input ref={ref} data-slot="input" className={cn(fieldCls, 'h-8', className)} {...rest} />
    )
  },
)

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      data-slot="textarea"
      className={cn(fieldCls, 'min-h-16 py-2 field-sizing-content resize-y', className)}
      {...rest}
    />
  )
})

/** 原生 <select>，作为保留的轻量替代，供少数仍在使用的简单选择器使用；主要的选择器使用 ui/select.tsx 中的 Radix `Select`。 */
export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...rest }, ref) {
    return (
      <select
        ref={ref}
        data-slot="native-select"
        className={cn(fieldCls, 'h-8 pr-8', className)}
        {...rest}
      >
        {children}
      </select>
    )
  },
)

export function Label({ className, ...rest }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      data-slot="label"
      className={cn(
        'mb-1.5 flex items-center gap-2 text-xs font-medium text-muted-foreground select-none',
        className,
      )}
      {...rest}
    />
  )
}
