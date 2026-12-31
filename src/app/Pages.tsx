import { lazy, Suspense, type ComponentType } from 'react'
import type { Tab } from '@/data/ui'
import { Home } from '@/features/home/Home'
import { CrashGuard } from './CrashGuard'
import { PAGE } from './loaders'

const PAGES: Record<Tab, ComponentType> = {
  dashboard: Home,
  notes: lazy(PAGE.notes),
  timeline: lazy(PAGE.timeline),
  review: lazy(PAGE.review),
  phd: lazy(PAGE.phd),
  archived: lazy(PAGE.archived),
}

/** 当前分区的页面。 */
export function Pages({ tab }: { tab: Tab }) {
  const Current = PAGES[tab]
  return (
    <CrashGuard key={tab}>
      <Suspense fallback={<main className="page" />}>
        <Current />
      </Suspense>
    </CrashGuard>
  )
}
