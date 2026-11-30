import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { cn } from '@/shared/lib/cn'

/** shadcn/ui 的输入框样式（token 和焦点环），由类似输入框的控件共用。 */
const fieldCls =
  'flex w-full min-w-0 rounded-md border-[0.5px] border-transparent bg-secondary px-2.5 py-1 text-sm outline-none transition-[background-color,box-shadow] hover:bg-input ' +
  'placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground ' +
  'focus-visible:bg-secondary focus-visible:ring-2 focus-visible:ring-ring ' +
  'disabled:cursor-not-allowed disabled:opacity-50 ' +
  'aria-invalid:border-destructive aria-invalid:ring-destructive/20'

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  /** field：表单里的输入框。quiet：放在工具栏里，平时没有底色，悬停或聚焦时才有（首页的搜索）。 */
  variant?: 'field' | 'quiet'
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, variant = 'field', ...rest },
  ref,
) {
  return (
    <input
      ref={ref}
      data-slot="input"
      className={cn(
        fieldCls,
        'h-8',
        variant === 'quiet' &&
          'bg-transparent hover:bg-hover focus:bg-muted focus-visible:bg-muted',
        className,
      )}
      {...rest}
    />
  )
})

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
