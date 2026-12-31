/** 错误的原因文字，用于通知与错误说明。 */
export function reasonOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}
