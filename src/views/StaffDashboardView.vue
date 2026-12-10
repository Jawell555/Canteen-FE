<script setup>
import { ref, computed } from 'vue'
import { useRoute } from 'vue-router'
import BaseAlert from '../components/common/BaseAlert.vue'
import OrderQueueCard from '../components/staff/OrderQueueCard.vue'
import PaymentProofModal from '../components/staff/PaymentProofModal.vue'
import CashPaymentModal from '../components/staff/CashPaymentModal.vue'
import CancelOrderModal from '../components/staff/CancelOrderModal.vue'
import EditOrderItemsModal from '../components/staff/EditOrderItemsModal.vue'
import ConfirmModal from '../components/common/ConfirmModal.vue'
import AdminMenuManager from '../components/admin/AdminMenuManager.vue'
import { useStaffQueue } from '../composables/useStaffQueue'
import { useAuth } from '../composables/useAuth'

const route = useRoute()
const { isStaff, isAdmin, isAuthenticated } = useAuth()
const activeTab = computed(() => (route.query.tab === 'menu' ? 'menu' : 'queue'))

const {
  menuItems,
  isLoading,
  isLoadingMenu,
  isPolling,
  actionError,
  clearActionError,
  pendingOrders,
  preparingOrders,
  readyOrders,
  counts,
  advanceOrderStatus,
  confirmPayment,
  rejectPayment,
  cancelOrder,
  updateOrderItems,
  toggleSoldOut,
  startPolling,
  stopPolling,
} = useStaffQueue()

const selectedProofOrder = ref(null)
const isProofModalOpen = ref(false)
const selectedCashOrder = ref(null)
const isCashModalOpen = ref(false)
const isSubmittingCash = ref(false)
const cashModalError = ref('')
const selectedCancelOrder = ref(null)
const isCancelModalOpen = ref(false)
const isSubmittingCancel = ref(false)
const cancelModalError = ref('')
const selectedEditOrder = ref(null)
const isEditModalOpen = ref(false)
const isSubmittingEdit = ref(false)
const editModalError = ref('')
const pendingVoidOrder = ref(null)
const isVoidingOrder = ref(false)

const statusFilter = ref('all')
const searchQuery = ref('')

function matchesOrderSearch(order) {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return true
  const queueNo = String(order.queue_number || '').toLowerCase()
  const customer = String(order.customer_name || '').toLowerCase()
  const uuid = String(order.order_uuid || '').toLowerCase()
  return queueNo.includes(q) || customer.includes(q) || uuid.includes(q)
}

const filteredPendingOrders = computed(() => pendingOrders.value.filter(matchesOrderSearch))
const filteredPreparingOrders = computed(() => preparingOrders.value.filter(matchesOrderSearch))
const filteredReadyOrders = computed(() => readyOrders.value.filter(matchesOrderSearch))

const totalFilteredCount = computed(
  () =>
    filteredPendingOrders.value.length +
    filteredPreparingOrders.value.length +
    filteredReadyOrders.value.length,
)

function handleViewProof(order) {
  selectedProofOrder.value = order
  isProofModalOpen.value = true
}

function handleCloseProofModal() {
  isProofModalOpen.value = false
  selectedProofOrder.value = null
}

function handleOpenCashModal(order) {
  selectedCashOrder.value = order
  cashModalError.value = ''
  isCashModalOpen.value = true
}

function handleCloseCashModal() {
  if (isSubmittingCash.value) return
  isCashModalOpen.value = false
  selectedCashOrder.value = null
  cashModalError.value = ''
}

async function handleConfirmCashPayment({ orderUuid, cashReceived }) {
  if (isSubmittingCash.value) return
  isSubmittingCash.value = true
  cashModalError.value = ''
  try {
    const res = await confirmPayment(orderUuid, cashReceived, { suppressGlobalError: true })
    if (res?.ok) {
      isCashModalOpen.value = false
      selectedCashOrder.value = null
    } else {
      cashModalError.value = res?.message || 'Failed to verify cash payment.'
    }
  } finally {
    isSubmittingCash.value = false
  }
}

function handleOpenCancelOrderModal(order) {
  selectedCancelOrder.value = order
  cancelModalError.value = ''
  isCancelModalOpen.value = true
}

function handleCloseCancelOrderModal() {
  if (isSubmittingCancel.value) return
  isCancelModalOpen.value = false
  selectedCancelOrder.value = null
  cancelModalError.value = ''
}

async function handleConfirmCancelOrder({ orderUuid, reason }) {
  if (isSubmittingCancel.value) return
  isSubmittingCancel.value = true
  cancelModalError.value = ''
  try {
    const res = await cancelOrder(orderUuid, reason, { suppressGlobalError: true })
    if (res?.ok) {
      isCancelModalOpen.value = false
      selectedCancelOrder.value = null
    } else {
      cancelModalError.value = res?.message || 'Failed to cancel order.'
    }
  } finally {
    isSubmittingCancel.value = false
  }
}

function handleOpenEditOrderModal(order) {
  selectedEditOrder.value = order
  editModalError.value = ''
  isEditModalOpen.value = true
}

function handleCloseEditOrderModal() {
  if (isSubmittingEdit.value) return
  isEditModalOpen.value = false
  selectedEditOrder.value = null
  editModalError.value = ''
}

async function handleSaveEditedOrder({ orderUuid, items, reason }) {
  if (isSubmittingEdit.value) return
  isSubmittingEdit.value = true
  editModalError.value = ''
  try {
    const res = await updateOrderItems(orderUuid, items, reason)
    if (res?.ok) {
      isEditModalOpen.value = false
      selectedEditOrder.value = null
    } else {
      editModalError.value = res?.message || 'Failed to save order changes.'
    }
  } finally {
    isSubmittingEdit.value = false
  }
}

function handleAdvanceStatus({ orderUuid, nextStatus }) {
  advanceOrderStatus(orderUuid, nextStatus)
}

function handleVerifyPayment(orderUuid) {
  confirmPayment(orderUuid)
}

function handleRejectPayment({ orderUuid, reason }) {
  rejectPayment(orderUuid, reason)
}

function handleVoidOrder(order) {
  pendingVoidOrder.value = order
}

function closeVoidModal() {
  pendingVoidOrder.value = null
}

async function confirmVoidOrder() {
  if (!pendingVoidOrder.value || isVoidingOrder.value) return
  isVoidingOrder.value = true
  try {
    await cancelOrder(pendingVoidOrder.value.order_uuid, 'Expired hold voided by kitchen staff')
  } finally {
    isVoidingOrder.value = false
    pendingVoidOrder.value = null
  }
}

function togglePolling() {
  if (isPolling.value) {
    stopPolling()
  } else {
    startPolling(5000)
  }
}

function handleMenuSoldOutToggled({ id, is_sold_out }) {
  const queueItem = menuItems.value.find((item) => item.id === id)
  if (queueItem) {
    queueItem.isSoldOut = is_sold_out
  }
}
</script>

<template>
  <div class="staff-dashboard">
    <!-- Read-Only Banner for Unauthenticated / Non-Staff Users -->
    <div
      v-if="!isAuthenticated || (!isStaff && !isAdmin)"
      class="staff-auth-banner"
      style="
        background: #eff6ff;
        border: 1.5px solid #bfdbfe;
        border-radius: 8px;
        padding: 12px 16px;
        margin-bottom: 20px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
      "
    >
      <div style="display: flex; align-items: center; gap: 10px">
        <span style="font-size: 20px">ℹ️</span>
        <span style="color: #1e40af; font-size: 13px; font-weight: 600"
          >Viewing Kitchen Queue in preview mode. Sign in with kitchen staff credentials to verify
          payments and advance statuses live.</span
        >
      </div>
      <router-link
        to="/staff"
        style="
          background: #2563eb;
          color: white;
          padding: 6px 14px;
          border-radius: 6px;
          font-size: 13px;
          font-weight: 700;
          text-decoration: none;
        "
      >
        Sign In as Staff
      </router-link>
    </div>

    <template v-if="activeTab === 'queue'">
      <BaseAlert
        v-if="actionError"
        variant="danger"
        title="Action Failed"
        :dismissible="true"
        style="margin-bottom: 16px"
        @dismiss="clearActionError"
      >
        {{ actionError }}
      </BaseAlert>

      <!-- Operational Header (Touchscreen Friendly) -->
      <header class="staff-header">
        <div class="header-left">
          <h1 class="staff-title">Kitchen & Counter Queue</h1>
          <div class="queue-meta">
            <span class="active-pulse" :class="{ paused: !isPolling }"></span>
            <span class="meta-status">
              {{ isPolling ? 'Live Polling (5s interval)' : 'Polling Paused' }}
            </span>
            <button type="button" class="toggle-polling-btn" @click="togglePolling">
              {{ isPolling ? 'Pause' : 'Resume' }}
            </button>
          </div>
        </div>

        <!-- Quick Sold-Out Strip for Rush Hours -->
        <div
          class="sold-out-strip"
          aria-label="Rush hour quick sold-out toggles"
          :aria-busy="isLoadingMenu"
        >
          <span class="strip-label">⚡ Rush Sold-Out:</span>
          <template v-if="isLoadingMenu">
            <div v-for="n in 4" :key="'pill-skel-' + n" class="skeleton-pill shimmer"></div>
          </template>
          <span v-else-if="menuItems.length === 0" class="strip-empty"
            >No menu items available</span
          >
          <button
            v-else
            v-for="item in menuItems"
            :key="item.id"
            type="button"
            class="quick-toggle touch-target-staff"
            :class="{ 'sold-out': item.isSoldOut }"
            @click="toggleSoldOut(item.id)"
          >
            {{ item.emoji }} {{ item.name }}
            <span class="stock-sub tabular-nums"
              >({{ item.isSoldOut ? 'Unavailable' : item.stock }})</span
            >
          </button>
        </div>
      </header>

      <!-- Queue Status Filter Tabs & Order Search Bar -->
      <div class="queue-filter-bar" role="region" aria-label="Filter and search active orders">
        <div class="status-filter-pills" role="tablist" aria-label="Order queue status filter">
          <button
            type="button"
            role="tab"
            class="filter-pill"
            :class="{ active: statusFilter === 'all' }"
            :aria-selected="statusFilter === 'all'"
            @click="statusFilter = 'all'"
          >
            All
            <span class="pill-count tabular-nums">{{
              counts.pending + counts.preparing + counts.ready
            }}</span>
          </button>
          <button
            type="button"
            role="tab"
            class="filter-pill"
            :class="{ active: statusFilter === 'pending' }"
            :aria-selected="statusFilter === 'pending'"
            @click="statusFilter = 'pending'"
          >
            Pending <span class="pill-count tabular-nums">{{ counts.pending }}</span>
          </button>
          <button
            type="button"
            role="tab"
            class="filter-pill"
            :class="{ active: statusFilter === 'preparing' }"
            :aria-selected="statusFilter === 'preparing'"
            @click="statusFilter = 'preparing'"
          >
            Preparing <span class="pill-count tabular-nums">{{ counts.preparing }}</span>
          </button>
          <button
            type="button"
            role="tab"
            class="filter-pill"
            :class="{ active: statusFilter === 'ready' }"
            :aria-selected="statusFilter === 'ready'"
            @click="statusFilter = 'ready'"
          >
            Ready <span class="pill-count tabular-nums">{{ counts.ready }}</span>
          </button>
        </div>

        <div class="queue-search-wrap">
          <input
            v-model="searchQuery"
            type="search"
            class="queue-search-input"
            placeholder="Search queue # (e.g. A-001) or customer name..."
            aria-label="Search queue number or customer name"
          />
          <button
            v-if="searchQuery"
            type="button"
            class="clear-search-btn"
            aria-label="Clear search"
            @click="searchQuery = ''"
          >
            Clear
          </button>
          <span v-if="searchQuery" class="search-match-count tabular-nums">
            {{ totalFilteredCount }} match{{ totalFilteredCount === 1 ? '' : 'es' }}
          </span>
        </div>
      </div>

      <!-- 3-Column Kanban Board (Operate Mode: 1024px+ Tablet Landscape) -->
      <main class="kanban-grid" :data-status-filter="statusFilter">
        <!-- Column 1: Pending Payment & Hold Verification -->
        <section class="kanban-col" :aria-busy="isLoading">
          <header class="col-header pending-header">
            <span class="col-title">1. Pending Payment</span>
            <span class="col-count tabular-nums">{{ isLoading ? '–' : counts.pending }}</span>
          </header>

          <div class="cards-list">
            <template v-if="isLoading">
              <div v-for="n in 2" :key="'pending-skel-' + n" class="queue-skeleton-card">
                <div class="skel-top-row">
                  <div class="skel-stack">
                    <div class="skel-line skel-queue-no shimmer"></div>
                    <div class="skel-line skel-time shimmer"></div>
                  </div>
                  <div class="skel-line skel-badge shimmer"></div>
                </div>
                <div class="skel-customer-row">
                  <div class="skel-line skel-name shimmer"></div>
                  <div class="skel-line skel-price shimmer"></div>
                </div>
                <div class="skel-items">
                  <div class="skel-line skel-item-1 shimmer"></div>
                  <div class="skel-line skel-item-2 shimmer"></div>
                </div>
                <div class="skel-line skel-chip shimmer"></div>
                <div class="skel-actions">
                  <div class="skel-line skel-btn-sm shimmer"></div>
                  <div class="skel-line skel-btn-lg shimmer"></div>
                </div>
              </div>
            </template>
            <div v-else-if="filteredPendingOrders.length === 0" class="empty-column-state">
              <span>{{
                searchQuery ? '🔍 No matching pending orders' : '✨ No pending orders'
              }}</span>
            </div>
            <OrderQueueCard
              v-else
              v-for="order in filteredPendingOrders"
              :key="order.order_uuid"
              :order="order"
              @advance-status="handleAdvanceStatus"
              @view-proof="handleViewProof"
              @verify-payment="handleVerifyPayment"
              @collect-cash="handleOpenCashModal"
              @edit-order="handleOpenEditOrderModal"
              @cancel-order="handleOpenCancelOrderModal"
              @void-order="handleVoidOrder"
            />
          </div>
        </section>

        <!-- Column 2: Preparing / Cooking -->
        <section class="kanban-col" :aria-busy="isLoading">
          <header class="col-header preparing-header">
            <span class="col-title">2. Cooking in Kitchen</span>
            <span class="col-count tabular-nums">{{ isLoading ? '–' : counts.preparing }}</span>
          </header>

          <div class="cards-list">
            <template v-if="isLoading">
              <div v-for="n in 2" :key="'preparing-skel-' + n" class="queue-skeleton-card">
                <div class="skel-top-row">
                  <div class="skel-stack">
                    <div class="skel-line skel-queue-no shimmer"></div>
                    <div class="skel-line skel-time shimmer"></div>
                  </div>
                  <div class="skel-line skel-badge shimmer"></div>
                </div>
                <div class="skel-customer-row">
                  <div class="skel-line skel-name shimmer"></div>
                  <div class="skel-line skel-price shimmer"></div>
                </div>
                <div class="skel-items">
                  <div class="skel-line skel-item-1 shimmer"></div>
                  <div class="skel-line skel-item-2 shimmer"></div>
                </div>
                <div class="skel-line skel-chip shimmer"></div>
                <div class="skel-actions">
                  <div class="skel-line skel-btn-full shimmer"></div>
                </div>
              </div>
            </template>
            <div v-else-if="filteredPreparingOrders.length === 0" class="empty-column-state">
              <span>{{
                searchQuery ? '🔍 No matching preparing orders' : '🍳 Kitchen queue clear'
              }}</span>
            </div>
            <OrderQueueCard
              v-else
              v-for="order in filteredPreparingOrders"
              :key="order.order_uuid"
              :order="order"
              @advance-status="handleAdvanceStatus"
              @edit-order="handleOpenEditOrderModal"
              @cancel-order="handleOpenCancelOrderModal"
            />
          </div>
        </section>

        <!-- Column 3: Ready for Pickup -->
        <section class="kanban-col" :aria-busy="isLoading">
          <header class="col-header ready-header">
            <span class="col-title">3. Ready for Counter Pickup</span>
            <span class="col-count tabular-nums">{{ isLoading ? '–' : counts.ready }}</span>
          </header>

          <div class="cards-list">
            <template v-if="isLoading">
              <div v-for="n in 2" :key="'ready-skel-' + n" class="queue-skeleton-card">
                <div class="skel-top-row">
                  <div class="skel-stack">
                    <div class="skel-line skel-queue-no shimmer"></div>
                    <div class="skel-line skel-time shimmer"></div>
                  </div>
                  <div class="skel-line skel-badge shimmer"></div>
                </div>
                <div class="skel-customer-row">
                  <div class="skel-line skel-name shimmer"></div>
                  <div class="skel-line skel-price shimmer"></div>
                </div>
                <div class="skel-items">
                  <div class="skel-line skel-item-1 shimmer"></div>
                </div>
                <div class="skel-line skel-chip shimmer"></div>
                <div class="skel-actions">
                  <div class="skel-line skel-btn-full shimmer"></div>
                </div>
              </div>
            </template>
            <div v-else-if="filteredReadyOrders.length === 0" class="empty-column-state">
              <span>{{
                searchQuery ? '🔍 No matching ready orders' : '🍽️ No items waiting at counter'
              }}</span>
            </div>
            <OrderQueueCard
              v-else
              v-for="order in filteredReadyOrders"
              :key="order.order_uuid"
              :order="order"
              @advance-status="handleAdvanceStatus"
              @edit-order="handleOpenEditOrderModal"
              @cancel-order="handleOpenCancelOrderModal"
            />
          </div>
        </section>
      </main>

      <!-- GCash Payment Proof Inspection Modal -->
      <PaymentProofModal
        :is-open="isProofModalOpen"
        :order="selectedProofOrder"
        @close="handleCloseProofModal"
        @verify="handleVerifyPayment"
        @reject="handleRejectPayment"
      />

      <!-- Counter Cash Collection & Sukli Modal -->
      <CashPaymentModal
        :is-open="isCashModalOpen"
        :order="selectedCashOrder"
        :is-submitting="isSubmittingCash"
        :submit-error="cashModalError"
        @close="handleCloseCashModal"
        @confirm="handleConfirmCashPayment"
        @clear-error="cashModalError = ''"
      />

      <!-- Cancel Order with Reason Modal -->
      <CancelOrderModal
        :is-open="isCancelModalOpen"
        :order="selectedCancelOrder"
        :is-submitting="isSubmittingCancel"
        :submit-error="cancelModalError"
        @close="handleCloseCancelOrderModal"
        @confirm="handleConfirmCancelOrder"
        @clear-error="cancelModalError = ''"
      />

      <!-- Edit Order Items Modal -->
      <EditOrderItemsModal
        :is-open="isEditModalOpen"
        :order="selectedEditOrder"
        :menu-items="menuItems"
        :is-submitting="isSubmittingEdit"
        :submit-error="editModalError"
        @close="handleCloseEditOrderModal"
        @save="handleSaveEditedOrder"
        @clear-error="editModalError = ''"
      />

      <!-- Void Expired Order Confirmation Modal -->
      <ConfirmModal
        :is-open="Boolean(pendingVoidOrder)"
        title="Void Expired Order"
        :message="
          pendingVoidOrder
            ? `Void order ${pendingVoidOrder.queue_number} for ${pendingVoidOrder.customer_name} and release its reserved stock back to the menu?`
            : ''
        "
        confirm-label="Void & Release Stock"
        confirm-variant="danger"
        :is-loading="isVoidingOrder"
        @confirm="confirmVoidOrder"
        @cancel="closeVoidModal"
      />
    </template>

    <section v-else-if="activeTab === 'menu'">
      <AdminMenuManager :read-only="true" @sold-out-toggled="handleMenuSoldOutToggled" />
    </section>
  </div>
</template>

<style scoped>
.staff-dashboard {
  padding: var(--space-6);
  max-width: 1400px;
  margin: 0 auto;
}

.staff-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: var(--space-6);
  flex-wrap: wrap;
  gap: var(--space-4);
}

.header-left {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.staff-title {
  font-size: 26px;
  font-weight: 800;
  color: var(--color-text-primary);
}

.queue-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--color-text-secondary);
}

.active-pulse {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background-color: var(--status-ready-accent);
  box-shadow: 0 0 0 3px rgba(21, 128, 61, 0.25);
}

.active-pulse.paused {
  background-color: var(--color-text-muted);
  box-shadow: none;
}

.toggle-polling-btn {
  background: transparent;
  border: 1px solid var(--color-border-default);
  padding: 6px 12px;
  min-height: 36px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  cursor: pointer;
  font-weight: 600;
  color: var(--color-text-secondary);
  transition:
    background-color 150ms cubic-bezier(0.23, 1, 0.32, 1),
    color 150ms cubic-bezier(0.23, 1, 0.32, 1),
    transform 120ms cubic-bezier(0.23, 1, 0.32, 1);
}

.toggle-polling-btn:active {
  transform: scale(0.96);
}

@media (hover: hover) and (pointer: fine) {
  .toggle-polling-btn:hover {
    background-color: var(--color-bg-subtle);
    color: var(--color-text-primary);
  }
}

.sold-out-strip {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  background-color: var(--color-bg-surface);
  padding: 8px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-subtle);
  flex-wrap: wrap;
}

.strip-label {
  font-size: 12px;
  font-weight: 800;
  text-transform: uppercase;
  color: var(--color-text-secondary);
}

.strip-empty {
  font-size: 12px;
  font-weight: 500;
  color: var(--color-text-muted);
  padding: 6px 4px;
}

.quick-toggle {
  padding: 6px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  background-color: var(--color-bg-subtle);
  color: var(--color-text-primary);
  transition:
    border-color 150ms cubic-bezier(0.23, 1, 0.32, 1),
    background-color 150ms cubic-bezier(0.23, 1, 0.32, 1),
    transform 120ms cubic-bezier(0.23, 1, 0.32, 1);
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.quick-toggle:active {
  transform: scale(0.97);
}

@media (hover: hover) and (pointer: fine) {
  .quick-toggle:hover {
    border-color: var(--color-primary-base);
  }
}

.quick-toggle.sold-out {
  background-color: var(--status-danger-bg);
  color: var(--status-danger-text);
  border-color: rgba(220, 38, 38, 0.4);
}

.stock-sub {
  font-size: 11px;
  opacity: 0.75;
}

.queue-filter-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-3);
  margin-bottom: var(--space-4);
  background-color: var(--color-bg-surface);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border-subtle);
}

.status-filter-pills {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 44px;
  padding: 8px 14px;
  border-radius: var(--radius-full);
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-subtle);
  color: var(--color-text-secondary);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.filter-pill.active {
  background-color: var(--color-primary-base);
  border-color: var(--color-primary-base);
  color: #ffffff;
}

.pill-count {
  font-size: 11px;
  opacity: 0.85;
}

.queue-search-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  flex: 1 1 220px;
  min-width: 0;
  max-width: 420px;
}

.queue-search-input {
  flex: 1 1 160px;
  min-width: 0;
  width: 100%;
  padding: 8px 12px;
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-md);
  font-size: 14px;
  background-color: var(--color-bg-surface);
  color: var(--color-text-primary);
  outline: none;
  min-height: 44px;
  -webkit-appearance: none;
  appearance: none;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.queue-search-input::-webkit-search-decoration,
.queue-search-input::-webkit-search-cancel-button,
.queue-search-input::-webkit-search-results-button,
.queue-search-input::-webkit-search-results-decoration {
  -webkit-appearance: none;
  appearance: none;
  display: none;
}

.queue-search-input:focus {
  border-color: var(--color-primary-base);
  box-shadow: 0 0 0 3px var(--color-primary-focus);
}

.clear-search-btn {
  min-height: 44px;
  padding: 8px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-subtle);
  color: var(--color-text-secondary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.search-match-count {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-secondary);
  white-space: nowrap;
}

.kanban-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-6);
}

.kanban-grid[data-status-filter='pending'],
.kanban-grid[data-status-filter='preparing'],
.kanban-grid[data-status-filter='ready'] {
  grid-template-columns: minmax(0, 1fr);
}

.kanban-grid[data-status-filter='pending'] > .kanban-col:not(:nth-child(1)),
.kanban-grid[data-status-filter='preparing'] > .kanban-col:not(:nth-child(2)),
.kanban-grid[data-status-filter='ready'] > .kanban-col:not(:nth-child(3)) {
  display: none;
}

.kanban-col {
  background-color: var(--color-bg-subtle);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border-subtle);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-height: 620px;
}

.col-header {
  padding: var(--space-4);
  font-weight: 800;
  font-size: 15px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.pending-header {
  background-color: var(--status-pending-bg);
  color: var(--status-pending-text);
  border-bottom: 2px solid var(--status-pending-accent);
}

.preparing-header {
  background-color: var(--status-preparing-bg);
  color: var(--status-preparing-text);
  border-bottom: 2px solid var(--status-preparing-accent);
}

.ready-header {
  background-color: var(--status-ready-bg);
  color: var(--status-ready-text);
  border-bottom: 2px solid var(--status-ready-accent);
}

.col-count {
  background-color: var(--color-bg-surface);
  padding: 2px 8px;
  border-radius: var(--radius-full);
  font-size: 12px;
  font-weight: 800;
}

.cards-list {
  padding: var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  flex: 1;
}

.empty-column-state {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-12) var(--space-4);
  color: var(--color-text-muted);
  font-size: 14px;
  font-weight: 600;
}

/* Queue & Strip Skeleton Loaders */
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
  animation: staff-shimmer 1.6s linear infinite;
}

@keyframes staff-shimmer {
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

.skeleton-pill {
  height: 36px;
  width: 148px;
  border-radius: var(--radius-md);
}

.queue-skeleton-card {
  background-color: var(--color-bg-surface);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border-subtle);
  padding: var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.skel-top-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: var(--space-2);
}

.skel-stack {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.skel-line {
  border-radius: var(--radius-sm, 4px);
}

.skel-queue-no {
  width: 68px;
  height: 26px;
}

.skel-time {
  width: 54px;
  height: 12px;
}

.skel-badge {
  width: 96px;
  height: 26px;
  border-radius: var(--radius-full);
}

.skel-customer-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: var(--space-2);
  border-bottom: 1px solid var(--color-border-subtle);
}

.skel-name {
  width: 120px;
  height: 16px;
}

.skel-price {
  width: 68px;
  height: 18px;
}

.skel-items {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.skel-item-1 {
  width: 82%;
  height: 14px;
}

.skel-item-2 {
  width: 60%;
  height: 14px;
}

.skel-chip {
  width: 126px;
  height: 24px;
  border-radius: var(--radius-md);
}

.skel-actions {
  display: flex;
  gap: var(--space-2);
  padding-top: var(--space-1);
}

.skel-btn-sm {
  width: 112px;
  height: 48px;
  border-radius: var(--radius-md);
}

.skel-btn-lg {
  flex: 1;
  height: 48px;
  border-radius: var(--radius-md);
}

.skel-btn-full {
  width: 100%;
  height: 48px;
  border-radius: var(--radius-md);
}

@media (max-width: 1024px) {
  .kanban-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .kanban-col {
    min-height: 220px;
  }
}

@media (max-width: 640px) {
  .staff-dashboard {
    padding: var(--space-4) var(--space-3);
  }

  .staff-title {
    font-size: 22px;
  }

  .queue-search-wrap {
    max-width: none;
    width: 100%;
  }

  .cards-list {
    padding: var(--space-3);
  }
}
</style>
