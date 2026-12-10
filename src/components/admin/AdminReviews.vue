<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { api } from '../../services/api'
import BaseButton from '../common/BaseButton.vue'
import BaseAlert from '../common/BaseAlert.vue'

const isLoading = ref(true)
const isRefreshing = ref(false)
const hasLoadedOnce = ref(false)
const errorMessage = ref('')
const reviews = ref([])
const ratingFilter = ref('')
const searchQuery = ref('')
const reviewsCache = new Map()
let searchTimer = null
const summary = ref({
  average_rating: 0,
  total_reviews: 0,
  rating_breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
})
const pagination = ref({
  current_page: 1,
  per_page: 20,
  total: 0,
  last_page: 1,
})

let activeController = null

function formatFallbackDate(isoString) {
  if (!isoString) return 'Date unavailable'
  return new Date(isoString).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

async function fetchReviews(page = 1) {
  const params = new URLSearchParams({
    per_page: '20',
    page: String(page),
  })
  if (ratingFilter.value) params.set('rating', ratingFilter.value)
  if (searchQuery.value.trim()) params.set('search', searchQuery.value.trim())
  const cacheKey = params.toString()

  const cached = reviewsCache.get(cacheKey)
  if (cached) {
    summary.value = cached.summary
    reviews.value = cached.reviews
    pagination.value = cached.pagination
    hasLoadedOnce.value = true
    isLoading.value = false
  }

  if (activeController) {
    activeController.abort()
  }
  const controller = new AbortController()
  activeController = controller

  if (!hasLoadedOnce.value) {
    isLoading.value = true
  } else {
    isRefreshing.value = true
  }
  errorMessage.value = ''

  try {
    const res = await api.get(`/admin/feedback?${cacheKey}`, {
      skipDedup: true,
      signal: controller.signal,
    })
    if (controller.signal.aborted) return

    const d = res?.data || {}
    const nextSummary = {
      average_rating: Number(d.average_rating ?? 0),
      total_reviews: Number(d.total_reviews ?? d.total_feedback ?? 0),
      rating_breakdown: d.rating_breakdown || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
    }
    const nextReviews = Array.isArray(d.comments)
      ? d.comments
      : Array.isArray(d.feedbacks)
        ? d.feedbacks
        : []
    const nextPagination = {
      current_page: Number(d.pagination?.current_page ?? page),
      per_page: Number(d.pagination?.per_page ?? 20),
      total: Number(d.pagination?.total ?? nextReviews.length),
      last_page: Number(d.pagination?.last_page ?? 1),
    }

    summary.value = nextSummary
    reviews.value = nextReviews
    pagination.value = nextPagination
    hasLoadedOnce.value = true
    reviewsCache.set(cacheKey, {
      summary: nextSummary,
      reviews: nextReviews,
      pagination: nextPagination,
    })
  } catch (err) {
    if (controller.signal.aborted) return
    if (!hasLoadedOnce.value) {
      reviews.value = []
    }
    errorMessage.value = err?.message || 'Unable to load customer reviews right now.'
  } finally {
    if (activeController === controller) {
      activeController = null
      isLoading.value = false
      isRefreshing.value = false
    }
  }
}

onMounted(() => {
  fetchReviews(1)
})

function scheduleReviewSearch() {
  if (searchTimer) clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    fetchReviews(1)
  }, 300)
}

function resetReviewFilters() {
  ratingFilter.value = ''
  searchQuery.value = ''
  fetchReviews(1)
}

function selectStarPill(star) {
  ratingFilter.value = ratingFilter.value === star ? '' : star
  fetchReviews(1)
}

onUnmounted(() => {
  if (searchTimer) clearTimeout(searchTimer)
  if (activeController) {
    activeController.abort()
    activeController = null
  }
})
</script>

<template>
  <div class="admin-reviews">
    <header class="reviews-header">
      <div>
        <h2 class="section-title">Customer Reviews</h2>
        <p class="section-sub">Ratings and feedback submitted by customers for completed orders</p>
      </div>

      <form class="reviews-filters" @submit.prevent="fetchReviews(1)">
        <input
          v-model="searchQuery"
          type="search"
          class="reviews-filter-input"
          placeholder="Search customer, comment, or queue #..."
          aria-label="Search customer reviews"
          @input="scheduleReviewSearch"
        />
        <select
          v-model="ratingFilter"
          class="reviews-filter-select"
          aria-label="Filter by star rating"
          @change="fetchReviews(1)"
        >
          <option value="">All Ratings</option>
          <option value="5">★★★★★ 5 Stars</option>
          <option value="4">★★★★☆ 4 Stars</option>
          <option value="3">★★★☆☆ 3 Stars</option>
          <option value="2">★★☆☆☆ 2 Stars</option>
          <option value="1">★☆☆☆☆ 1 Star</option>
        </select>
        <BaseButton type="button" variant="ghost" size="sm" @click="resetReviewFilters">
          Reset
        </BaseButton>
      </form>
    </header>

    <!-- Clickable Star Rate Breakdown Filter Pills -->
    <div class="rating-filter-pills" role="tablist" aria-label="Filter reviews by star rate">
      <button
        type="button"
        role="tab"
        class="rating-pill"
        :class="{ active: ratingFilter === '' }"
        :aria-selected="ratingFilter === ''"
        @click="selectStarPill('')"
      >
        All <span class="rating-pill-count tabular-nums">{{ summary.total_reviews }}</span>
      </button>
      <button
        v-for="star in [5, 4, 3, 2, 1]"
        :key="star"
        type="button"
        role="tab"
        class="rating-pill"
        :class="{ active: ratingFilter === String(star) }"
        :aria-selected="ratingFilter === String(star)"
        @click="selectStarPill(String(star))"
      >
        <span class="pill-stars" aria-hidden="true">{{ '★'.repeat(star) }}</span>
        <span>{{ star }} Star{{ star === 1 ? '' : 's' }}</span>
        <span class="rating-pill-count tabular-nums">{{
          summary.rating_breakdown?.[String(star)] || 0
        }}</span>
      </button>
    </div>

    <!-- Summary Metrics -->
    <div
      v-if="isLoading && !hasLoadedOnce"
      class="metrics-grid"
      aria-busy="true"
      aria-label="Loading review summary"
    >
      <div v-for="n in 3" :key="'rev-metric-' + n" class="metric-card">
        <div class="skel-line skel-label shimmer"></div>
        <div class="skel-line skel-val shimmer"></div>
        <div class="skel-line skel-foot shimmer"></div>
      </div>
    </div>

    <div v-else class="metrics-grid">
      <div class="metric-card">
        <span class="metric-label">Average Rating</span>
        <span class="metric-value rating-accent tabular-nums">
          {{ summary.average_rating.toFixed(1) }} <span class="metric-unit">/ 5.0</span>
        </span>
        <span class="metric-foot">Across all submitted reviews</span>
      </div>

      <div class="metric-card">
        <span class="metric-label">Total Reviews</span>
        <span class="metric-value tabular-nums">{{ summary.total_reviews }}</span>
        <span class="metric-foot">Completed order ratings</span>
      </div>

      <div class="metric-card">
        <span class="metric-label">5-Star Reviews</span>
        <span class="metric-value tabular-nums">{{ summary.rating_breakdown?.['5'] || 0 }}</span>
        <span class="metric-foot">Highest customer satisfaction</span>
      </div>
    </div>

    <!-- Error State -->
    <BaseAlert v-if="errorMessage" variant="danger" title="Failed to load reviews">
      <div class="error-row">
        <span>{{ errorMessage }}</span>
        <BaseButton variant="outline" size="sm" @click="fetchReviews(pagination.current_page)">
          Retry
        </BaseButton>
      </div>
    </BaseAlert>

    <!-- Loading Skeleton List -->
    <div
      v-if="isLoading && !hasLoadedOnce"
      class="reviews-list"
      aria-busy="true"
      aria-label="Loading customer reviews"
    >
      <div v-for="n in 4" :key="'rev-card-' + n" class="review-card">
        <div class="review-top">
          <div class="skel-line skel-name shimmer"></div>
          <div class="skel-line skel-date shimmer"></div>
        </div>
        <div class="skel-line skel-stars shimmer"></div>
        <div class="skel-line skel-comment shimmer"></div>
      </div>
    </div>

    <!-- Empty State -->
    <div v-else-if="!errorMessage && reviews.length === 0" class="empty-reviews-card">
      <span class="empty-icon" aria-hidden="true">⭐</span>
      <h3 class="empty-title">No Customer Reviews Yet</h3>
      <p class="empty-sub">
        Customer ratings and comments submitted for completed orders will appear here.
      </p>
    </div>

    <!-- Reviews List -->
    <div
      v-else-if="reviews.length > 0"
      class="reviews-list"
      :class="{ 'is-refreshing': isRefreshing }"
    >
      <article v-for="review in reviews" :key="review.id" class="review-card">
        <div class="review-top">
          <div class="reviewer-meta">
            <strong class="reviewer-name">{{ review.user_name || 'Guest Customer' }}</strong>
            <span v-if="review.order_id" class="order-ref tabular-nums">
              Order #{{ review.order_id }}
            </span>
          </div>
          <time class="review-date tabular-nums">
            {{ review.formatted_date || formatFallbackDate(review.created_at) }}
          </time>
        </div>

        <div class="review-rating-row" :aria-label="`Rated ${review.rating} out of 5 stars`">
          <span class="stars-display" aria-hidden="true">
            <span
              v-for="star in 5"
              :key="star"
              class="star-glyph"
              :class="{ filled: star <= review.rating }"
            >
              ★
            </span>
          </span>
          <span class="rating-score tabular-nums">{{ review.rating }} / 5</span>
        </div>

        <p v-if="review.comments" class="review-comment">{{ review.comments }}</p>
        <p v-else class="review-comment empty-comment">No written comment provided.</p>
      </article>
    </div>

    <!-- Pagination -->
    <div v-if="!isLoading && pagination.last_page > 1" class="pagination-bar">
      <BaseButton
        variant="outline"
        size="sm"
        :disabled="pagination.current_page <= 1"
        @click="fetchReviews(pagination.current_page - 1)"
      >
        ← Previous
      </BaseButton>
      <span class="pagination-info tabular-nums">
        Page {{ pagination.current_page }} of {{ pagination.last_page }}
      </span>
      <BaseButton
        variant="outline"
        size="sm"
        :disabled="pagination.current_page >= pagination.last_page"
        @click="fetchReviews(pagination.current_page + 1)"
      >
        Next →
      </BaseButton>
    </div>
  </div>
</template>

<style scoped>
.admin-reviews {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
}

.reviews-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-4);
}

.reviews-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.reviews-filter-input,
.reviews-filter-select {
  min-height: 44px;
  padding: 8px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: 14px;
}

.reviews-filter-input {
  min-width: 0;
  flex: 1 1 200px;
}

.rating-filter-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.rating-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 6px 12px;
  border-radius: var(--radius-full);
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
}

@media (hover: hover) and (pointer: fine) {
  .rating-pill:hover {
    border-color: var(--color-primary-base);
  }
}

.rating-pill.active {
  background-color: var(--color-primary-base);
  border-color: var(--color-primary-base);
  color: #ffffff;
}

.rating-pill .pill-stars {
  color: #f59e0b;
  letter-spacing: 0.5px;
}

.rating-pill.active .pill-stars {
  color: #fde68a;
}

.rating-pill-count {
  font-size: 11px;
  opacity: 0.8;
}

.is-refreshing {
  opacity: 0.65;
  transition: opacity 140ms ease;
}

.section-title {
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text-primary);
}

.section-sub {
  font-size: 13px;
  color: var(--color-text-secondary);
}

.metrics-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));
  gap: var(--space-6);
}

.metric-card {
  min-width: 0;
  background-color: var(--color-bg-surface);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border-subtle);
  padding: var(--space-6);
  box-shadow: var(--shadow-subtle);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.metric-label {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--color-text-secondary);
}

.metric-value {
  font-size: 28px;
  font-weight: 900;
  color: var(--color-text-primary);
}

.metric-unit {
  font-size: 16px;
  font-weight: 700;
  color: var(--color-text-secondary);
}

.rating-accent {
  color: var(--color-primary-base);
}

.metric-foot {
  font-size: 12px;
  color: var(--color-text-muted);
}

.error-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-3);
}

.reviews-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.review-card {
  background-color: var(--color-bg-surface);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border-subtle);
  padding: var(--space-5);
  box-shadow: var(--shadow-subtle);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.review-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.reviewer-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.reviewer-name {
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.order-ref {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary);
  background-color: var(--color-bg-subtle);
  padding: 2px 8px;
  border-radius: var(--radius-full);
}

.review-date {
  font-size: 12px;
  color: var(--color-text-muted);
}

.review-rating-row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.stars-display {
  display: inline-flex;
  gap: 2px;
  font-size: 16px;
  line-height: 1;
}

.star-glyph {
  color: var(--color-border-strong);
}

.star-glyph.filled {
  color: #f59e0b;
}

.rating-score {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-secondary);
}

.review-comment {
  font-size: 14px;
  line-height: 1.5;
  color: var(--color-text-primary);
  margin: 0;
  overflow-wrap: anywhere;
}

.review-comment.empty-comment {
  color: var(--color-text-muted);
  font-style: italic;
}

.empty-reviews-card {
  background-color: var(--color-bg-surface);
  border: 1px dashed var(--color-border-default);
  border-radius: var(--radius-lg);
  padding: var(--space-12) var(--space-6);
  text-align: center;
}

.empty-icon {
  font-size: 40px;
  display: block;
  margin-bottom: var(--space-3);
}

.empty-title {
  font-size: 18px;
  font-weight: 700;
  color: var(--color-text-primary);
  margin: 0 0 6px;
}

.empty-sub {
  font-size: 14px;
  color: var(--color-text-secondary);
  max-width: 420px;
  margin: 0 auto;
}

.pagination-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--space-4);
}

@media (max-width: 640px) {
  .reviews-filters,
  .reviews-filter-input,
  .reviews-filter-select {
    width: 100%;
  }

  .metric-card,
  .review-card {
    padding: var(--space-4);
  }
}

.pagination-info {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

/* Shimmer skeletons */
.shimmer {
  background: linear-gradient(
    90deg,
    #e2e8f0 0%,
    #f1f5f9 40%,
    #f8fafc 50%,
    #f1f5f9 60%,
    #e2e8f0 100%
  );
  background-size: 200% 100%;
  animation: rev-shimmer 1.6s linear infinite;
}

@keyframes rev-shimmer {
  0% {
    background-position: 200% 0;
  }
  100% {
    background-position: -200% 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .shimmer {
    animation: none;
  }
}

.skel-line {
  border-radius: var(--radius-sm, 4px);
}

.skel-label {
  width: 46%;
  height: 12px;
  margin-bottom: 8px;
}

.skel-val {
  width: 60%;
  height: 28px;
  margin-bottom: 6px;
}

.skel-foot {
  width: 68%;
  height: 11px;
}

.skel-name {
  width: 160px;
  height: 16px;
}

.skel-date {
  width: 120px;
  height: 12px;
}

.skel-stars {
  width: 110px;
  height: 16px;
}

.skel-comment {
  width: 82%;
  height: 14px;
}
</style>
