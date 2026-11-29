import { ANALYSIS_KEEP } from '@/data/types'
import type { AnalysesSlice, SliceCreator } from './types'

export const createAnalysesSlice: SliceCreator<AnalysesSlice> = (set) => ({
  analyses: [],

  addAnalysis: (record) => {
    set((s) => ({ analyses: [record, ...s.analyses].slice(0, ANALYSIS_KEEP) }))
  },
})
