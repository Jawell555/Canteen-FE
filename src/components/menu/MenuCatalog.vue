<script setup>
import { computed } from 'vue'
import BaseBadge from '../common/BaseBadge.vue'
import { isImageUrl, resolveMediaUrl } from '../../services/media'

const props = defineProps({
  categories: {
    type: Array,
    required: true,
  },
  items: {
    type: Array,
    required: true,
  },
  activeCategory: {
    type: String,
    default: 'all',
  },
  searchQuery: {
    type: String,
    default: '',
  },
  availabilityFilter: {
    type: String,
    default: 'all',
  },
  loading: {
    type: Boolean,
    default: false,
  },
  isLoggedIn: {
    type: Boolean,
    default: false,
  },
})

defineEmits([
  'select-category',
  'update:search-query',
  'update:availability-filter',
  'customize-item',
  'quick-add',
  'toggle-favorite',
])

const hasActiveFilters = computed(
  () => Boolean(props.searchQuery.trim()) || props.availabilityFilter !== 'all',
)

const emptyStateDescription = computed(() => {
  const trimmed = props.searchQuery.trim()
  if (trimmed && props.availabilityFilter === 'available') {
    return `No available items matched "${trimmed}". Try a different keyword or filter.`
  }
  if (trimmed && props.availabilityFilter === 'sold_out') {
    return `No sold-out items matched "${trimmed}". Try a different keyword or filter.`
  }
  if (trimmed) {
    return `No items matched "${trimmed}". Try a different keyword or clear your search.`
  }
  if (props.availabilityFilter === 'available') {
    return 'There are no available dishes in this category right now.'
  }
  if (props.availabilityFilter === 'sold_out') {
    return 'There are no sold-out dishes in this category right now.'
  }
  return 'There are no dishes in this category right now. Please choose another tab.'
})

const displaySections = computed(() => {
  if (props.items.length === 0) return []

  if (props.activeCategory !== 'all') {
    const activeCatObj = props.categories.find((cat) => cat.id === props.activeCategory)
    return [
      {
        id: props.activeCategory,
        name: activeCatObj?.name || props.activeCategory,
        items: props.items,
      },
    ]
  }

  const grouped = new Map()
  for (const item of props.items) {
    const key = item.category || 'others'
    if (!grouped.has(key)) {
      grouped.set(key, [])
    }
    grouped.get(key).push(item)
  }

  const sections = props.categories
    .filter((cat) => cat.id !== 'all' && grouped.has(cat.id))
    .map((cat) => ({
      id: cat.id,
      name: cat.name,
      items: grouped.get(cat.id),
    }))

  const knownIds = new Set(props.categories.map((c) => c.id))
  for (const [key, sectionItems] of grouped.entries()) {
    if (!knownIds.has(key)) {
      sections.push({
        id: key,
        name: key.charAt(0).toUpperCase() + key.slice(1),
        items: sectionItems,
      })
    }
  }

  return sections
})
</script>

<template>
  <div class="menu-catalog">
    <!-- Category Tabs & Search -->
    <div class="catalog-controls">
      <div class="category-tabs" role="tablist" aria-label="Menu categories">
        <button
          v-for="cat in categories"
          :key="cat.id"
          type="button"
          role="tab"
          :aria-selected="activeCategory === cat.id"
          class="tab-pill"
          :class="{ active: activeCategory === cat.id }"
          @click="$emit('select-category', cat.id)"
        >
          {{ cat.name }}
        </button>
      </div>

      <div class="search-controls">
        <div class="search-box">
          <svg
            class="search-svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            :value="searchQuery"
            type="search"
            class="search-input"
            placeholder="Search menu..."
            aria-label="Search menu items"
            @input="$emit('update:search-query', $event.target.value)"
          />
          <button
            v-if="searchQuery"
            type="button"
            class="search-clear"
            aria-label="Clear search"
            @click="$emit('update:search-query', '')"
          >
            &times;
          </button>
        </div>

        <div class="select-wrap">
          <svg
            class="select-svg"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
          </svg>
          <select
            :value="availabilityFilter"
            class="filter-select"
            aria-label="Filter by availability"
            @change="$emit('update:availability-filter', $event.target.value)"
          >
            <option value="all">All Items</option>
            <option value="available">Available</option>
            <option value="sold_out">Sold Out</option>
          </select>
        </div>
      </div>
    </div>

    <!-- Skeleton Loading Grid (Matches Picture 1) -->
    <div v-if="loading" class="items-grid" aria-busy="true" aria-label="Loading menu items">
      <div v-for="n in 6" :key="'skeleton-' + n" class="item-card skeleton-card">
        <div class="skeleton-img-box shimmer"></div>
        <div class="item-details">
          <div class="skeleton-line skeleton-title shimmer"></div>
          <div class="skeleton-line skeleton-desc-1 shimmer"></div>
          <div class="skeleton-line skeleton-desc-2 shimmer"></div>
          <div class="item-footer">
            <div class="skeleton-line skeleton-price shimmer"></div>
            <div class="skeleton-line skeleton-btn shimmer"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- Empty State -->
    <div v-else-if="items.length === 0" class="empty-menu-card">
      <span class="empty-icon" aria-hidden="true">{{ hasActiveFilters ? '🔍' : '🍽️' }}</span>
      <h3 class="empty-title">
        {{ hasActiveFilters ? 'No matching menu items' : 'No items found' }}
      </h3>
      <p class="empty-sub">{{ emptyStateDescription }}</p>
      <div v-if="hasActiveFilters" class="empty-filter-actions">
        <button
          v-if="searchQuery.trim()"
          type="button"
          class="clear-search-btn"
          @click="$emit('update:search-query', '')"
        >
          Clear Search
        </button>
        <button
          v-if="availabilityFilter !== 'all'"
          type="button"
          class="clear-search-btn"
          @click="$emit('update:availability-filter', 'all')"
        >
          Show All Items
        </button>
      </div>
    </div>

    <!-- Live Items Grid (Grouped by Category in All Items, Flat Grid in Specific Category) -->
    <div v-else class="sections-stack">
      <section v-for="section in displaySections" :key="section.id" class="category-section">
        <div class="category-section-header">
          <h2 class="category-section-title">{{ section.name }}</h2>
          <span class="category-section-count tabular-nums">{{ section.items.length }}</span>
        </div>

        <div class="items-grid">
          <article
            v-for="item in section.items"
            :key="item.id"
            class="item-card"
            :class="{ 'sold-out': item.isSoldOut }"
            @click="!item.isSoldOut && $emit('customize-item', item)"
          >
            <div class="item-img-placeholder">
              <button
                v-if="isLoggedIn"
                type="button"
                class="favorite-heart-btn"
                :class="{ active: item.isFavorite }"
                :aria-label="item.isFavorite ? 'Remove from favorites' : 'Add to favorites'"
                @click.stop="$emit('toggle-favorite', item)"
              >
                {{ item.isFavorite ? '❤️' : '🤍' }}
              </button>
              <img
                v-if="isImageUrl(item.image_url)"
                :src="resolveMediaUrl(item.image_url)"
                :alt="item.name"
                class="food-photo"
                loading="lazy"
              />
              <span v-else class="food-emoji" aria-hidden="true">{{ item.emoji || '🍽️' }}</span>
              <BaseBadge v-if="item.isSoldOut" variant="danger" class="stock-badge">
                Sold Out
              </BaseBadge>
              <BaseBadge v-else variant="ready" class="stock-badge">
                In Stock ({{ item.stock }})
              </BaseBadge>
            </div>

            <div class="item-details">
              <h3 class="item-name">{{ item.name }}</h3>
              <p class="item-desc">{{ item.desc }}</p>
              <div class="item-footer">
                <span class="item-price tabular-nums">₱{{ item.price.toFixed(2) }}</span>
                <button
                  type="button"
                  class="add-btn touch-target-mobile"
                  :disabled="item.isSoldOut"
                  @click.stop="$emit('customize-item', item)"
                >
                  {{ item.isSoldOut ? 'Unavailable' : '+ Add' }}
                </button>
              </div>
            </div>
          </article>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.menu-catalog {
  display: flex;
  flex-direction: column;
}

.catalog-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin-bottom: var(--space-6);
}

.category-tabs {
  display: flex;
  gap: var(--space-2);
  overflow-x: auto;
  min-width: 0;
  max-width: 100%;
  padding-bottom: 2px;
}

.search-controls {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
}

.search-box {
  position: relative;
  width: 220px;
  max-width: 100%;
  display: flex;
  align-items: center;
}

.search-svg {
  position: absolute;
  left: 11px;
  width: 14px;
  height: 14px;
  color: var(--color-text-muted);
  pointer-events: none;
}

.search-input {
  width: 100%;
  padding: 7px 34px 7px 32px;
  border-radius: 8px;
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-surface);
  font-size: 13px;
  color: var(--color-text-primary);
  outline: none;
  min-height: 40px;
  -webkit-appearance: none;
  appearance: none;
  box-shadow: var(--shadow-subtle);
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.search-input::-webkit-search-decoration,
.search-input::-webkit-search-cancel-button,
.search-input::-webkit-search-results-button,
.search-input::-webkit-search-results-decoration {
  -webkit-appearance: none;
  appearance: none;
  display: none;
}

.search-input:focus {
  border-color: var(--color-primary-base);
  box-shadow: 0 0 0 3px var(--color-primary-focus);
}

.search-clear {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 6px;
  background: transparent;
  border: none;
  font-size: 18px;
  line-height: 1;
  color: var(--color-text-muted);
  cursor: pointer;
  transition:
    color 0.15s ease,
    background-color 0.15s ease,
    transform 0.1s ease;
}

@media (hover: hover) {
  .search-clear:hover {
    color: var(--color-text-primary);
    background-color: var(--color-bg-subtle);
  }
}

.search-clear:active {
  transform: translateY(-50%) scale(0.92);
}

.search-clear:focus-visible {
  outline: 2px solid var(--color-primary-base);
  outline-offset: 1px;
}

.select-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.select-svg {
  position: absolute;
  left: 10px;
  width: 14px;
  height: 14px;
  color: var(--color-text-secondary);
  pointer-events: none;
}

.filter-select {
  padding: 7px 12px 7px 30px;
  border-radius: 8px;
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: 13px;
  font-weight: 600;
  outline: none;
  cursor: pointer;
  min-height: 40px;
  box-shadow: var(--shadow-subtle);
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.filter-select:focus {
  border-color: var(--color-primary-base);
  box-shadow: 0 0 0 3px var(--color-primary-focus);
}

.empty-filter-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--space-2);
}

.clear-search-btn {
  margin-top: var(--space-4);
  padding: 8px 18px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;
}

.clear-search-btn:hover {
  border-color: var(--color-primary-base);
  color: var(--color-primary-base);
}

@media (max-width: 640px) {
  .search-controls {
    width: 100%;
  }

  .search-box {
    flex: 1 1 100%;
    min-width: 0;
    width: 100%;
  }

  .select-wrap,
  .filter-select {
    width: 100%;
  }
}

.tab-pill {
  padding: 8px 18px;
  border-radius: var(--radius-full);
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-surface);
  color: var(--color-text-secondary);
  font-weight: 600;
  font-size: 14px;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s ease;
  min-height: 44px;
}

.tab-pill.active {
  background-color: var(--color-primary-base);
  color: var(--color-text-inverse);
  border-color: var(--color-primary-base);
  box-shadow: var(--shadow-subtle);
}

.sections-stack {
  display: flex;
  flex-direction: column;
  gap: var(--space-8);
}

.category-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.category-section-header {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding-bottom: var(--space-2);
  border-bottom: 1px solid var(--color-border-default);
}

.category-section-title {
  font-size: 14px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--color-text-primary);
  margin: 0;
}

.category-section-count {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-secondary);
  background-color: var(--color-bg-subtle);
  padding: 2px 8px;
  border-radius: var(--radius-full);
}

.items-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr));
  gap: var(--space-6);
}

.item-card {
  min-width: 0;
  background-color: var(--color-bg-surface);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border-subtle);
  box-shadow: var(--shadow-subtle);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  cursor: pointer;
  transition:
    transform 0.15s ease,
    box-shadow 0.15s ease;
}

@media (hover: hover) and (pointer: fine) {
  .item-card:hover:not(.sold-out):not(.skeleton-card) {
    transform: translateY(-2px);
    box-shadow: var(--shadow-card);
  }
}

.item-card.sold-out {
  opacity: 0.7;
  cursor: not-allowed;
}

.item-img-placeholder {
  height: 180px;
  background-color: var(--color-bg-subtle);
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.food-photo {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.food-emoji {
  font-size: 64px;
}

.stock-badge {
  position: absolute;
  top: 10px;
  right: 10px;
}

.favorite-heart-btn {
  position: absolute;
  top: 10px;
  left: 10px;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 1px solid var(--color-border-subtle);
  background: var(--color-bg-surface);
  box-shadow: var(--shadow-subtle);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
  cursor: pointer;
  z-index: 2;
  transition:
    transform 180ms cubic-bezier(0.23, 1, 0.32, 1),
    background-color 180ms ease;
  padding: 0;
  line-height: 1;
  touch-action: manipulation;
  user-select: none;
}

.favorite-heart-btn:active {
  transform: scale(0.92);
}

@media (hover: hover) and (pointer: fine) {
  .favorite-heart-btn:hover {
    transform: scale(1.1);
    background: var(--color-bg-surface);
  }
}

.item-details {
  padding: var(--space-4);
  display: flex;
  flex-direction: column;
  flex: 1;
}

.item-name {
  font-size: 17px;
  font-weight: 700;
  color: var(--color-text-primary);
  margin-bottom: 6px;
  overflow-wrap: anywhere;
}

.item-desc {
  font-size: 13px;
  color: var(--color-text-secondary);
  line-height: 1.4;
  margin-bottom: var(--space-4);
  flex: 1;
  overflow-wrap: anywhere;
}

.item-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin-top: auto;
}

.item-price {
  font-size: 18px;
  font-weight: 800;
  color: var(--color-primary-base);
}

.add-btn {
  background-color: var(--color-primary-base);
  color: var(--color-text-inverse);
  border: none;
  font-weight: 600;
  font-size: 14px;
  padding: 8px 16px;
  border-radius: var(--radius-md);
  cursor: pointer;
  min-height: 44px;
  transition: background-color 0.15s ease;
}

.add-btn:hover:not(:disabled) {
  background-color: var(--color-primary-hover);
}

.add-btn:disabled {
  background-color: var(--color-border-strong);
  cursor: not-allowed;
}

/* Skeleton Loading (Standard High-Contrast WCAG Compliant) */
.skeleton-card {
  cursor: default;
  pointer-events: none;
  background-color: var(--color-bg-surface);
  border: 1px solid var(--color-border-default);
  box-shadow: var(--shadow-subtle);
}

.skeleton-img-box {
  height: 180px;
  background: linear-gradient(
    90deg,
    #cbd5e1 0%,
    #e2e8f0 35%,
    #f1f5f9 50%,
    #e2e8f0 65%,
    #cbd5e1 100%
  );
  background-size: 200% 100%;
  animation: shimmer-anim 1.6s ease-in-out infinite;
}

.skeleton-line {
  border-radius: var(--radius-sm, 4px);
  background: linear-gradient(
    90deg,
    #cbd5e1 0%,
    #e2e8f0 35%,
    #f1f5f9 50%,
    #e2e8f0 65%,
    #cbd5e1 100%
  );
  background-size: 200% 100%;
  animation: shimmer-anim 1.6s ease-in-out infinite;
}

.skeleton-title {
  height: 20px;
  width: 58%;
  margin-bottom: 12px;
  background: linear-gradient(
    90deg,
    #94a3b8 0%,
    #cbd5e1 35%,
    #e2e8f0 50%,
    #cbd5e1 65%,
    #94a3b8 100%
  );
  background-size: 200% 100%;
}

.skeleton-desc-1 {
  height: 13px;
  width: 92%;
  margin-bottom: 8px;
}

.skeleton-desc-2 {
  height: 13px;
  width: 72%;
  margin-bottom: 20px;
}

.skeleton-price {
  height: 24px;
  width: 75px;
  background: linear-gradient(
    90deg,
    #94a3b8 0%,
    #cbd5e1 35%,
    #e2e8f0 50%,
    #cbd5e1 65%,
    #94a3b8 100%
  );
  background-size: 200% 100%;
}

.skeleton-btn {
  height: 40px;
  width: 85px;
  border-radius: var(--radius-md, 6px);
  background: linear-gradient(
    90deg,
    #94a3b8 0%,
    #cbd5e1 35%,
    #e2e8f0 50%,
    #cbd5e1 65%,
    #94a3b8 100%
  );
  background-size: 200% 100%;
}

@keyframes shimmer-anim {
  0% {
    background-position: 200% 0;
  }
  100% {
    background-position: -200% 0;
  }
}

/* Empty State */
.empty-menu-card {
  text-align: center;
  padding: var(--space-12) var(--space-4);
  background-color: var(--color-bg-surface);
  border-radius: var(--radius-xl);
  border: 1px dashed var(--color-border-default);
  margin: var(--space-4) 0;
}

.empty-icon {
  font-size: 48px;
  display: block;
  margin-bottom: var(--space-3);
}

.empty-title {
  font-size: 18px;
  font-weight: 700;
  color: var(--color-text-primary);
  margin-bottom: var(--space-1);
}

.empty-sub {
  font-size: 14px;
  color: var(--color-text-secondary);
}
</style>
