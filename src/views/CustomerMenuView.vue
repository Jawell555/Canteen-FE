<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import MenuCatalog from '../components/menu/MenuCatalog.vue'
import ItemCustomizerModal from '../components/menu/ItemCustomizerModal.vue'
import { useCart } from '../composables/useCart'
import { useAuth } from '../composables/useAuth'
import { api } from '../services/api'

const router = useRouter()
const { addItem, itemCount, formattedSubtotal, lastCartError, clearCartError } = useCart()
const { user, isCustomer, isAuthenticated } = useAuth()
const canFavorite = computed(() => isAuthenticated.value && isCustomer.value)
const favoriteIds = ref(new Set())

const activeCategory = ref('all')
const searchQuery = ref('')
const availabilityFilter = ref('all')
const selectedItemForModal = ref(null)
const isCustomizerOpen = ref(false)
const isLoading = ref(true)

// Categories initialized dynamically from database
const categories = ref([
  { id: 'all', name: 'All Items' },
  { id: 'meals', name: 'Meals' },
  { id: 'snacks', name: 'Snacks' },
  { id: 'drinks', name: 'Drinks' },
])

// Zero hardcoded items — dynamically populated exclusively from Neon database
const menuItems = ref([])

// Public customer reviews & ratings summary
const selectedRatingFilter = ref('')
const isLoadingFeedback = ref(false)
const feedbackCache = new Map()
let activeFeedbackController = null

const feedbackSummary = ref({
  average_rating: 0,
  total_reviews: 0,
  rating_breakdown: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  comments: [],
})

async function fetchPublicFeedback(rating = selectedRatingFilter.value) {
  const cacheKey = rating || 'all'
  const cached = feedbackCache.get(cacheKey)
  if (cached) {
    feedbackSummary.value = cached
  }

  if (activeFeedbackController) {
    activeFeedbackController.abort()
  }
  const controller = new AbortController()
  activeFeedbackController = controller
  isLoadingFeedback.value = !cached

  try {
    const params = new URLSearchParams({ per_page: '6' })
    if (rating) {
      params.set('rating', String(rating))
      params.set('per_page', '12')
    }

    const res = await api.get(`/feedback/summary?${params.toString()}`, {
      skipDedup: true,
      signal: controller.signal,
    })
    if (controller.signal.aborted) return
    if (res?.data) {
      const nextSummary = {
        average_rating: Number(res.data.average_rating ?? 0),
        total_reviews: Number(res.data.total_reviews ?? res.data.total_feedback ?? 0),
        rating_breakdown: res.data.rating_breakdown || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
        comments: Array.isArray(res.data.comments) ? res.data.comments : [],
      }
      feedbackCache.set(cacheKey, nextSummary)
      feedbackSummary.value = nextSummary
    }
  } catch {
    if (controller.signal.aborted) return
    // Keep existing reviews if unavailable
  } finally {
    if (activeFeedbackController === controller) {
      activeFeedbackController = null
      isLoadingFeedback.value = false
    }
  }
}

function selectRatingFilter(star) {
  const next = selectedRatingFilter.value === star ? '' : star
  selectedRatingFilter.value = next
  fetchPublicFeedback(next)
}

function getItemEmoji(item) {
  if (item.emoji && item.emoji !== '🍽️') return item.emoji
  const name = (item.name || '').toLowerCase()
  if (name.includes('adobo')) return '🍛'
  if (name.includes('sinigang')) return '🍲'
  if (name.includes('inasal')) return '🍗'
  if (name.includes('tapsilog')) return '🍳'
  if (name.includes('shanghai') || name.includes('lumpia')) return '🥢'
  if (name.includes('turon')) return '🍌'
  if (name.includes('ham') || name.includes('cheese') || name.includes('sandwich')) return '🥪'
  if (name.includes('calamansi') || name.includes('juice')) return '🧃'
  if (name.includes('gulaman') || name.includes('sago')) return '🥤'
  return '🍽️'
}

async function fetchMenuData() {
  isLoading.value = true
  try {
    const promises = [
      api.get('/menu/categories', { cacheTtlMs: 30000 }).catch(() => null),
      api.get('/menu/items', { cacheTtlMs: 15000 }).catch(() => null),
    ]

    if (canFavorite.value) {
      promises.push(api.get('/customer/favorites').catch(() => null))
    }

    const [catRes, itemRes, favRes] = await Promise.all(promises)

    if (favRes?.data?.favorites) {
      const ids = favRes.data.favorites.map((f) => f.id || f.menu_item_id)
      favoriteIds.value = new Set(ids)
    } else if (!canFavorite.value) {
      favoriteIds.value = new Set()
    }

    if (catRes?.data?.categories && catRes.data.categories.length > 0) {
      categories.value = [
        { id: 'all', name: 'All Items' },
        ...catRes.data.categories.map((c) => ({
          id: c.slug,
          name: c.name,
        })),
      ]
    }

    if (itemRes?.data?.items) {
      menuItems.value = itemRes.data.items.map((item) => ({
        id: item.id,
        name: item.name,
        desc: item.desc || item.description || '',
        price: Number(item.price),
        image_url: item.image_url || '',
        emoji: getItemEmoji(item),
        stock: item.stock ?? item.current_stock ?? 0,
        category: item.category || 'meals',
        isSoldOut: Boolean(item.is_sold_out || item.isSoldOut),
        isFavorite: favoriteIds.value.has(item.id),
      }))
    }
  } catch (err) {
    console.error('Failed to load menu data from database:', err)
  } finally {
    isLoading.value = false
  }
}

async function syncFavoritesForUser() {
  if (!canFavorite.value) {
    favoriteIds.value = new Set()
    menuItems.value.forEach((item) => {
      item.isFavorite = false
    })
    return
  }

  try {
    const favRes = await api.get('/customer/favorites')
    const ids = (favRes?.data?.favorites || []).map((f) => f.id || f.menu_item_id)
    favoriteIds.value = new Set(ids)
    menuItems.value.forEach((item) => {
      item.isFavorite = favoriteIds.value.has(item.id)
    })
  } catch {
    // Keep current state if offline
  }
}

watch(
  () => user.value?.id,
  () => {
    if (menuItems.value.length > 0) {
      syncFavoritesForUser()
    }
  },
)

async function handleToggleFavorite(item) {
  if (!canFavorite.value) return

  const willBeFavorite = !item.isFavorite
  item.isFavorite = willBeFavorite

  if (willBeFavorite) {
    favoriteIds.value.add(item.id)
  } else {
    favoriteIds.value.delete(item.id)
  }

  try {
    const res = await api.post('/customer/favorites/toggle', { menu_item_id: item.id })
    if (res?.data?.is_favorited !== undefined) {
      item.isFavorite = res.data.is_favorited
      if (res.data.is_favorited) {
        favoriteIds.value.add(item.id)
      } else {
        favoriteIds.value.delete(item.id)
      }
    }
  } catch (err) {
    // Revert on error
    item.isFavorite = !willBeFavorite
    if (!willBeFavorite) {
      favoriteIds.value.add(item.id)
    } else {
      favoriteIds.value.delete(item.id)
    }
    console.error('Failed to toggle favorite:', err)
  }
}

onMounted(() => {
  fetchMenuData()
  fetchPublicFeedback()
})

const filteredItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return menuItems.value.filter((item) => {
    if (activeCategory.value !== 'all' && item.category !== activeCategory.value) {
      return false
    }
    if (availabilityFilter.value === 'available' && item.isSoldOut) {
      return false
    }
    if (availabilityFilter.value === 'sold_out' && !item.isSoldOut) {
      return false
    }
    if (q) {
      const hay = `${item.name || ''} ${item.desc || ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
})

function handleOpenCustomizer(item) {
  selectedItemForModal.value = item
  isCustomizerOpen.value = true
}

function handleCloseCustomizer() {
  isCustomizerOpen.value = false
  selectedItemForModal.value = null
}

async function handleAddToCartFromModal({ item, quantity, customNotes }) {
  try {
    await addItem(item, quantity, customNotes)
  } catch (err) {
    console.error('Failed to add item to cart:', err)
  }
}

function goToCheckout() {
  router.push('/checkout')
}
</script>

<template>
  <div class="menu-view">
    <div class="menu-container">
      <header class="menu-header">
        <h1 class="page-title">Today's Menu</h1>
        <p class="page-subtitle">Select fresh canteen meals, snacks, and drinks</p>
      </header>

      <!-- Menu Catalog Component with Skeleton Loader -->
      <MenuCatalog
        :categories="categories"
        :items="filteredItems"
        :active-category="activeCategory"
        :search-query="searchQuery"
        :availability-filter="availabilityFilter"
        :loading="isLoading"
        :is-logged-in="canFavorite"
        @select-category="activeCategory = $event"
        @update:search-query="searchQuery = $event"
        @update:availability-filter="availabilityFilter = $event"
        @customize-item="handleOpenCustomizer"
        @toggle-favorite="handleToggleFavorite"
      />

      <!-- Item Customizer Modal -->
      <ItemCustomizerModal
        :is-open="isCustomizerOpen"
        :item="selectedItemForModal"
        @close="handleCloseCustomizer"
        @add-to-cart="handleAddToCartFromModal"
      />

      <!-- Public Customer Reviews & Transparency Section -->
      <section
        v-if="feedbackSummary.total_reviews > 0"
        class="public-reviews-section"
        aria-label="Customer Reviews"
      >
        <header class="reviews-header">
          <div>
            <h2 class="reviews-title">Customer Feedback</h2>
            <p class="reviews-sub">Verified ratings from recent campus canteen orders</p>
          </div>
          <div class="reviews-score-pill">
            <span class="score-star" aria-hidden="true">★</span>
            <span class="score-avg tabular-nums">{{
              feedbackSummary.average_rating.toFixed(1)
            }}</span>
            <span class="score-count tabular-nums"
              >({{ feedbackSummary.total_reviews }}
              {{ feedbackSummary.total_reviews === 1 ? 'review' : 'reviews' }})</span
            >
          </div>
        </header>

        <div class="rating-filter-pills" role="tablist" aria-label="Filter reviews by star rating">
          <button
            type="button"
            role="tab"
            class="rating-pill"
            :class="{ active: selectedRatingFilter === '' }"
            :aria-selected="selectedRatingFilter === ''"
            @click="selectRatingFilter('')"
          >
            All
            <span class="rating-pill-count tabular-nums">{{ feedbackSummary.total_reviews }}</span>
          </button>
          <button
            v-for="star in [5, 4, 3, 2, 1]"
            :key="star"
            type="button"
            role="tab"
            class="rating-pill"
            :class="{ active: selectedRatingFilter === String(star) }"
            :aria-selected="selectedRatingFilter === String(star)"
            @click="selectRatingFilter(String(star))"
          >
            <span class="pill-stars" aria-hidden="true">{{ '★'.repeat(star) }}</span>
            <span>{{ star }}</span>
            <span class="rating-pill-count tabular-nums">{{
              feedbackSummary.rating_breakdown?.[String(star)] || 0
            }}</span>
          </button>
        </div>

        <div v-if="feedbackSummary.comments.length === 0" class="reviews-empty-filter">
          {{
            isLoadingFeedback
              ? 'Loading reviews...'
              : `No ${selectedRatingFilter}-star reviews yet.`
          }}
        </div>

        <div v-else class="reviews-grid">
          <article v-for="rev in feedbackSummary.comments" :key="rev.id" class="public-review-card">
            <div class="review-card-top">
              <span class="reviewer-name">{{ rev.user_name || 'Guest Customer' }}</span>
              <span class="review-stars tabular-nums" :aria-label="`${rev.rating} out of 5 stars`">
                {{ '★'.repeat(rev.rating) }}{{ '☆'.repeat(Math.max(0, 5 - rev.rating)) }}
              </span>
            </div>
            <p class="review-comment">
              {{ rev.comments || 'Rated this order without additional comments.' }}
            </p>
            <time class="review-date">{{ rev.formatted_date }}</time>
          </article>
        </div>
      </section>
    </div>

    <!-- Cart Warning Toast -->
    <Transition name="fade">
      <div v-if="lastCartError" class="cart-error-toast" role="alert" @click="clearCartError">
        <span>⚠️ {{ lastCartError }}</span>
        <button
          type="button"
          class="toast-dismiss"
          aria-label="Dismiss alert"
          @click.stop="clearCartError"
        >
          &times;
        </button>
      </div>
    </Transition>

    <!-- Sticky Bottom Cart Summary Bar with ample clear space -->
    <Transition name="slide-up">
      <aside v-if="itemCount > 0" class="floating-cart-bar" aria-label="Order summary bar">
        <div class="cart-bar-content">
          <div class="cart-bar-info">
            <span class="cart-bar-count"
              >{{ itemCount }} {{ itemCount === 1 ? 'ITEM' : 'ITEMS' }}</span
            >
            <span class="cart-bar-total">{{ formattedSubtotal }}</span>
          </div>
          <button type="button" class="checkout-btn" @click="goToCheckout">Checkout →</button>
        </div>
      </aside>
    </Transition>
  </div>
</template>

<style scoped>
.menu-view {
  min-height: calc(100vh - 120px);
  min-height: calc(100dvh - 120px);
  padding-bottom: calc(140px + env(safe-area-inset-bottom, 0px));
}

.menu-container {
  max-width: 1200px;
  margin: 0 auto;
  padding: var(--space-6) var(--space-4) 0 var(--space-4);
}

.menu-header {
  margin-bottom: var(--space-6);
}

.page-title {
  font-size: 28px;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--color-text-primary);
  margin-bottom: var(--space-1);
}

.page-subtitle {
  font-size: 15px;
  color: var(--color-text-secondary);
}

/* Floating Bottom Cart Bar */
.floating-cart-bar {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  background-color: var(--color-bg-surface);
  border-top: 1px solid var(--color-border-subtle);
  box-shadow: 0 -6px 24px rgba(0, 0, 0, 0.1);
  padding: var(--space-3) var(--space-4) calc(var(--space-3) + env(safe-area-inset-bottom, 0px));
  z-index: 50;
  backdrop-filter: blur(8px);
}

.cart-bar-content {
  max-width: 1200px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.cart-bar-info {
  display: flex;
  flex-direction: column;
}

.cart-bar-count {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  color: var(--color-text-secondary);
  letter-spacing: 0.06em;
}

.cart-bar-total {
  font-size: 22px;
  font-weight: 900;
  color: var(--color-primary-base);
  line-height: 1.2;
}

.checkout-btn {
  background-color: var(--color-primary-base);
  color: var(--color-primary-contrast);
  padding: 12px 28px;
  border-radius: var(--radius-full);
  font-weight: 700;
  font-size: 15px;
  border: none;
  cursor: pointer;
  box-shadow: var(--shadow-sm);
  transition:
    transform 0.15s ease,
    background-color 0.15s ease;
  min-height: 44px;
}

.checkout-btn:hover {
  background-color: var(--color-primary-hover);
  transform: translateY(-1px);
}

/* Public Reviews Section */
.public-reviews-section {
  margin-top: var(--space-8);
  padding-top: var(--space-6);
  border-top: 1px solid var(--color-border-subtle);
}

.reviews-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
}

.reviews-title {
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text-primary);
  margin: 0;
}

.reviews-sub {
  font-size: 13px;
  color: var(--color-text-secondary);
  margin: 2px 0 0 0;
}

.reviews-score-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background-color: var(--color-bg-surface);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-full);
  padding: 6px 14px;
}

.score-star {
  color: #f59e0b;
  font-size: 16px;
}

.score-avg {
  font-size: 16px;
  font-weight: 800;
  color: var(--color-text-primary);
}

.score-count {
  font-size: 13px;
  color: var(--color-text-secondary);
}

.reviews-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
  gap: var(--space-4);
}

.public-review-card {
  min-width: 0;
  background-color: var(--color-bg-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-lg);
  padding: var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.review-card-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-2);
}

.reviewer-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text-primary);
  min-width: 0;
  overflow-wrap: anywhere;
}

.review-stars {
  color: #f59e0b;
  font-size: 14px;
  letter-spacing: 1px;
}

.review-comment {
  font-size: 13px;
  color: var(--color-text-secondary);
  margin: 0;
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.review-date {
  font-size: 11px;
  color: var(--color-text-muted);
  margin-top: auto;
}

.rating-filter-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: var(--space-4);
}

.rating-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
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

.reviews-empty-filter {
  padding: var(--space-6);
  text-align: center;
  border-radius: var(--radius-md);
  background-color: var(--color-bg-surface);
  border: 1px solid var(--color-border-subtle);
  color: var(--color-text-muted);
  font-size: 13.5px;
}

/* Cart Error Toast */
.cart-error-toast {
  position: fixed;
  bottom: calc(84px + env(safe-area-inset-bottom, 0px));
  left: 50%;
  transform: translateX(-50%);
  z-index: 60;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  background-color: #fef3c7;
  color: #92400e;
  border: 1px solid #f59e0b;
  border-radius: var(--radius-full);
  padding: 10px 18px;
  font-size: 13px;
  font-weight: 700;
  box-shadow: var(--shadow-elevated);
  cursor: pointer;
  max-width: calc(100vw - 24px);
}

.toast-dismiss {
  background: transparent;
  border: none;
  color: #92400e;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  min-width: 36px;
  min-height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 2px;
}

.fade-enter-active,
.fade-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translate(-50%, 8px);
}

/* Transition */
.slide-up-enter-active,
.slide-up-leave-active {
  transition:
    transform 0.25s ease-out,
    opacity 0.25s ease-out;
}

.slide-up-enter-from,
.slide-up-leave-to {
  transform: translateY(100%);
  opacity: 0;
}
</style>
