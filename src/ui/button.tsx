import type { ComponentProps, ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'
import { cn } from '@/lib/cn'

/** 按钮上的提示：全局的 HintHost 按这些属性显示。 */
export interface HintProps {
  /** 提示里显示的快捷键。 */
  shortcut?: string
  /** 提示出现的方向，默认在下方，放不下时翻到对面。 */
  hintSide?: 'top' | 'bottom' | 'right'
}

export function hintAttrs(label: string, { shortcut, hintSide }: HintProps) {
  return {
    'data-hint': label,
    'data-hint-key': shortcut,
    'data-hint-side': hintSide,
    'aria-keyshortcuts': shortcut,
  }
}

type Variant = 'default' | 'primary' | 'plain' | 'danger' | 'destroy'

interface ButtonProps extends Omit<ComponentProps<'button'>, 'title'> {
  /** primary 每个区域最多一个；plain 是文字按钮；danger 可撤销的删除；destroy 不可撤销的确认。 */
  variant?: Variant
  /** 正在处理：显示转圈并禁用。 */
  pending?: boolean
}

export function Button({
  variant = 'default',
  pending = false,
  className,
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={cn('btn', variant !== 'default' && `btn-${variant}`, className)}
      {...props}
    >
      {pending ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
      {children}
    </button>
  )
}

interface IconButtonProps extends Omit<ComponentProps<'button'>, 'title'>, HintProps {
  /** 读屏名称，也是提示文字。 */
  label: string
  /** 开关状态：打开时用强调色。 */
  active?: boolean
}

/** 只有图标的按钮。 */
export function IconButton({
  label,
  shortcut,
  hintSide,
  active,
  className,
  ...props
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      {...hintAttrs(label, { shortcut, hintSide })}
      className={cn('btn btn-icon', className)}
      {...props}
    />
  )
}

interface GlassButtonProps extends Omit<ComponentProps<'button'>, 'title'>, HintProps {
  label: string
  /** 强调色玻璃，一组里只给最主要的一个。 */
  accent?: boolean
}

/** 浮在内容上的圆形大按钮。 */
export function GlassButton({
  label,
  shortcut,
  hintSide = 'top',
  accent = false,
  className,
  ...props
}: GlassButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      {...hintAttrs(label, { shortcut, hintSide })}
      className={cn(
        'glass-btn glass',
        CAN_REFRACT && 'glass-refract',
        accent && 'glass-accent',
        className,
      )}
      {...props}
    />
  )
}

/**
 * backdrop-filter 引用 SVG 滤镜只有 Chromium 会画出来，其他浏览器的 CSS.supports 也返回支持，
 * 所以按 Chromium 独有的 userAgentData 判断。其他浏览器显示不带折射的磨砂玻璃。
 */
const CAN_REFRACT = typeof navigator !== 'undefined' && 'userAgentData' in navigator
const GLASS = 64

/** 折射贴图：红色为横向位移，绿色为纵向位移，中间的灰色不位移，只有边缘一圈偏移。 */
const REFRACTION_MAP = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${GLASS}" height="${GLASS}">
<defs>
<linearGradient id="x" x1="1" x2="0"><stop stop-color="#f00"/><stop offset="1" stop-color="#000"/></linearGradient>
<linearGradient id="y" x2="0" y1="1" y2="0"><stop stop-color="#0f0"/><stop offset="1" stop-color="#000"/></linearGradient>
<filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
</defs>
<rect width="100%" height="100%" fill="url(#x)"/>
<rect width="100%" height="100%" fill="url(#y)" style="mix-blend-mode:screen"/>
<circle cx="50%" cy="50%" r="22" fill="#808080" filter="url(#b)"/>
</svg>`,
)}`

/** 玻璃按钮共用的折射滤镜，在 UiHosts 里放一次。 */
export function GlassFilter(): ReactNode {
  if (!CAN_REFRACT) return null
  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      <filter
        id="glass-refraction"
        x="0"
        y="0"
        width={GLASS}
        height={GLASS}
        filterUnits="userSpaceOnUse"
        colorInterpolationFilters="sRGB"
      >
        <feImage href={REFRACTION_MAP} width={GLASS} height={GLASS} result="map" />
        <feDisplacementMap
          in="SourceGraphic"
          in2="map"
          scale={36}
          xChannelSelector="R"
          yChannelSelector="G"
        />
      </filter>
    </svg>
  )
}
