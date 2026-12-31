import type { ComponentProps } from 'react'
import { cn } from '@/shared/lib/cn'
import { Hint } from './Hint'

interface Props extends Omit<ComponentProps<'button'>, 'title'> {
  /** 悬停提示的文字，也是读屏名称。 */
  label: string
  shortcut?: string
  /** 用强调色的玻璃，一组里只给最主要的一个。 */
  accent?: boolean
}

/** 与按钮的 size-16 一致，折射贴图按这个尺寸画。 */
const SIZE = 64

/**
 * 折射贴图：红色通道是横向位移，绿色通道是纵向位移，中间是不位移的灰色。
 * 只有靠近边缘的一圈会偏移，看起来像透镜的边缘。
 */
const REFRACTION_MAP = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">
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

/**
 * backdrop-filter 里引用 SVG 滤镜只有 Chromium 会画出来，其他浏览器的 CSS.supports 也返回支持，
 * 所以按 Chromium 独有的 userAgentData 判断。其他浏览器显示不带折射的磨砂玻璃。
 */
const CAN_REFRACT = 'userAgentData' in navigator

/** 浮在内容上的圆形大按钮，液态玻璃材质，只有图标。 */
export function GlassButton({
  label,
  shortcut,
  accent = false,
  className,
  children,
  ...props
}: Props) {
  return (
    <>
      {CAN_REFRACT ? <RefractionFilter /> : null}
      <Hint label={label} shortcut={shortcut} side="top">
        <button
          type="button"
          aria-label={label}
          className={cn(
            'glass inline-flex size-16 shrink-0 items-center justify-center rounded-full text-foreground transition-[scale,filter] hover:brightness-125 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&_svg]:size-6',
            CAN_REFRACT && 'glass-refract',
            accent && 'glass-accent text-primary-foreground',
            className,
          )}
          {...props}
        >
          {children}
        </button>
      </Hint>
    </>
  )
}

/** 每个按钮各放一份，内容相同，引用时取到哪一份都一样。 */
function RefractionFilter() {
  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      <filter
        id="glass-refraction"
        x="0"
        y="0"
        width={SIZE}
        height={SIZE}
        filterUnits="userSpaceOnUse"
        colorInterpolationFilters="sRGB"
      >
        <feImage href={REFRACTION_MAP} width={SIZE} height={SIZE} result="map" />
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
