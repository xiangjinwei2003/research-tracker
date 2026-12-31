/** 拼接类名，跳过空值。组件样式在 components 层，Tailwind 工具类在后面的层，不需要去重。 */
export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ')
}
