import { REVIEW_KEEP } from '@/data/types'
import type { ReviewsSlice, SliceCreator } from './types'

export const createReviewsSlice: SliceCreator<ReviewsSlice> = (set) => ({
  reviews: [],

  addReview: (review) => {
    set((s) => ({ reviews: [review, ...s.reviews].slice(0, REVIEW_KEEP) }))
  },

  appendReviewTurn: (reviewId, turn) => {
    set((s) => ({
      reviews: s.reviews.map((r) =>
        r.id === reviewId ? { ...r, thread: [...r.thread, turn] } : r,
      ),
    }))
  },
})
