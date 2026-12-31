import { Component, type ReactNode } from 'react'
import { t } from '@/i18n'
import { reasonOf } from '@/lib/error'
import { Button, Empty } from '@/ui'

/** 渲染出错或分区的代码取不到（断网、刚发布新版本）时，显示原因与刷新按钮，不留空白页。 */
export class CrashGuard extends Component<{ children: ReactNode }, { reason: string | null }> {
  state = { reason: null }

  static getDerivedStateFromError(err: unknown) {
    return { reason: reasonOf(err) }
  }

  render() {
    const { reason } = this.state
    if (reason === null) return this.props.children
    return (
      <main className="grid min-h-dvh place-items-center px-6">
        <Empty title={t('app.crashed')}>
          <p className="w-full text-center text-sm wrap-anywhere text-muted-foreground select-text">
            {reason}
          </p>
          <Button variant="primary" onClick={() => location.reload()}>
            {t('data.refresh')}
          </Button>
        </Empty>
      </main>
    )
  }
}
