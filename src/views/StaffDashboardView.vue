<script setup>
import { ref, computed } from 'vue'
import { useRoute } from 'vue-router'
import OrderQueueCard from '../components/staff/OrderQueueCard.vue'
import PaymentProofModal from '../components/staff/PaymentProofModal.vue'
import ConfirmModal from '../components/common/ConfirmModal.vue'
import BaseModal from '../components/common/BaseModal.vue'
import BaseButton from '../components/common/BaseButton.vue'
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
  pendingOrders,
  preparingOrders,
  readyOrders,
  counts,
  advanceOrderStatus,
  confirmPayment,
  rejectPayment,
  cancelOrder,
  toggleSoldOut,
  startPolling,
  stopPolling,
} = useStaffQueue()

const selectedProofOrder = ref(null)
const isProofModalOpen = ref(false)
const pendingVoidOrder = ref(null)
const isVoidingOrder = ref(false)
const isStockDrawerOpen = ref(false)

const soldOutCount = computed(() => menuItems.value.filter((item) => item.isSoldOut).length)

// Cash Money Received & Sukli Calculator Modal state
const selectedCashOrder = ref(null)
const isCashModalOpen = ref(false)
const cashReceivedInput = ref('')

const cashOrderTotal = computed(() => Number(selectedCashOrder.value?.total_amount || 0))
const parsedCashReceived = computed(() => {
  const num = Number(cashReceivedInput.value)
  return Number.isFinite(num) ? num : NaN
})
const hasCashInput = computed(() => cashReceivedInput.value !== '' && !Number.isNaN(parsedCashReceived.value))
const sukliAmount = computed(() => {
  if (!hasCashInput.value) return 0
  return Math.round((parsedCashReceived.value - cashOrderTotal.value) * 100) / 100
})
const isCashSufficient = computed(() => hasCashInput.value && parsedCashReceived.value >= cashOrderTotal.value)

const quickCashDenominations = computed(() => {
  const total = cashOrderTotal.value
  const presets = [50, 100, 200, 500, 1000]
  return presets.filter((amount) => amount >= total)
})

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
  cashReceivedInput.value = String(Number(order.total_amount || 0))
  isCashModalOpen.value = true
}

function handleCloseCashModal() {
  isCashModalOpen.value = false
  selectedCashOrder.value = null
  cashReceivedInput.value = ''
}

function setQuickCash(amount) {
  cashReceivedInput.value = String(Number(amount))
}

function handleConfirmCashPayment() {
  if (!selectedCashOrder.value || !isCashSufficient.value) return
  confirmPayment(selectedCashOrder.value.order_uuid, {
    cash_received: parsedCashReceived.value,
    change_amount: Math.max(0, sukliAmount.value),
  })
  handleCloseCashModal()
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
    await cancelOrder(
      pendingVoidOrder.value.order_uuid,
      'Expired hold voided by kitchen staff',
    )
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
    <div v-if="!isAuthenticated || (!isStaff && !isAdmin)" class="staff-auth-banner" style="background: #eff6ff; border: 1.5px solid #bfdbfe; border-radius: 8px; padding: 12px 16px; margin-bottom: 20px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
      <div style="display: flex; align-items: center; gap: 10px;">
        <span style="font-size: 20px;">ℹ️</span>
        <span style="color: #1e40af; font-size: 13px; font-weight: 600;">Viewing Kitchen Queue in preview mode. Sign in with kitchen staff credentials to verify payments and advance statuses live.</span>
      </div>
      <router-link to="/staff" style="background: #2563eb; color: white; padding: 6px 14px; border-radius: 6px; font-size: 13px; font-weight: 700; text-decoration: none;">
        Sign In as Staff
      </router-link>
    </div>

    <template v-if="activeTab === 'queue'">
      <!-- Operational Header (Touchscreen Friendly) -->
    <header class="staff-header">
      <div class="header-left">
        <h1 class="staff-title">Kitchen & Counter Queue</h1>
        <div class="queue-meta">
          <span class="active-pulse" :class="{ paused: !isPolling }"></span>
          <span class="meta-status">
            {{ isPolling ? 'Live Polling (5s interval)' : 'Polling Paused' }}
          </span>
          <button
            type="button"
            class="toggle-polling-btn"
            @click="togglePolling"
          >
            {{ isPolling ? 'Pause' : 'Resume' }}
          </button>
        </div>
      </div>

      <!-- Rush Stock Availability Control Trigger (replaces filter-like chip bar) -->
      <button
        type="button"
        class="stock-drawer-trigger touch-target-staff"
        :class="{ open: isStockDrawerOpen, 'has-sold-out': soldOutCount > 0 }"
        :aria-expanded="isStockDrawerOpen"
        aria-controls="rushStockSwitchboard"
        @click="isStockDrawerOpen = !isStockDrawerOpen"
      >
        <span class="trigger-title">⚡ Rush Stock Switchboard</span>
        <span class="trigger-status-badge tabular-nums" :class="soldOutCount > 0 ? 'off-menu' : 'all-ok'">
          {{ isLoadingMenu ? 'Loading…' : (soldOutCount > 0 ? `${soldOutCount} Sold Out` : 'All Available') }}
        </span>
        <span class="trigger-chevron" aria-hidden="true">{{ isStockDrawerOpen ? '▴' : '▾' }}</span>
      </button>
    </header>

    <!-- Collapsible Rush Stock Availability Switchboard -->
    <Transition name="panel-slide">
      <section
        v-if="isStockDrawerOpen"
        id="rushStockSwitchboard"
        class="stock-switchboard"
        aria-label="Rush hour menu availability switchboard"
        :aria-busy="isLoadingMenu"
      >
        <div class="switchboard-header">
          <div>
            <h2 class="switchboard-title">Rush-Hour Menu Availability</h2>
            <p class="switchboard-sub">Flip an item switch off to immediately mark it Sold Out on the customer menu.</p>
          </div>
          <button
            type="button"
            class="switchboard-close-btn"
            @click="isStockDrawerOpen = false"
          >
            Done
          </button>
        </div>

        <div v-if="isLoadingMenu" class="switchboard-empty">Loading menu availability…</div>
        <div v-else-if="menuItems.length === 0" class="switchboard-empty">No menu items available.</div>
        <div v-else class="switchboard-grid">
          <div
            v-for="item in menuItems"
            :key="item.id"
            class="stock-switch-row"
            :class="{ 'is-sold-out': item.isSoldOut }"
          >
            <div class="switch-item-info">
              <span class="switch-item-emoji" aria-hidden="true">{{ item.emoji }}</span>
              <div class="switch-item-meta">
                <span class="switch-item-name">{{ item.name }}</span>
                <span class="switch-item-stock tabular-nums">
                  {{ item.isSoldOut ? 'Marked Sold Out' : `Available • ${item.stock} left` }}
                </span>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              :aria-checked="!item.isSoldOut"
              :aria-label="`Toggle availability for ${item.name}`"
              class="availability-switch"
              :class="{ active: !item.isSoldOut }"
              @click="toggleSoldOut(item.id)"
            >
              <span class="switch-track">
                <span class="switch-thumb"></span>
              </span>
              <span class="switch-state-text">
                {{ item.isSoldOut ? 'Sold Out' : 'On Menu' }}
              </span>
            </button>
          </div>
        </div>
      </section>
    </Transition>

    <!-- 3-Column Kanban Board (Operate Mode: 1024px+ Tablet Landscape) -->
    <main class="kanban-grid">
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
          <div v-else-if="pendingOrders.length === 0" class="empty-column-state">
            <span>✨ No pending orders</span>
          </div>
          <TransitionGroup v-show="!isLoading" name="queue-card" tag="div" class="cards-list-inner">
            <OrderQueueCard
              v-for="order in pendingOrders"
              :key="order.order_uuid"
              :order="order"
              @advance-status="handleAdvanceStatus"
              @view-proof="handleViewProof"
              @void-order="handleVoidOrder"
              @confirm-cash="handleOpenCashModal"
            />
          </TransitionGroup>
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
          <div v-else-if="preparingOrders.length === 0" class="empty-column-state">
            <span>🍳 Kitchen queue clear</span>
          </div>
          <TransitionGroup v-show="!isLoading" name="queue-card" tag="div" class="cards-list-inner">
            <OrderQueueCard
              v-for="order in preparingOrders"
              :key="order.order_uuid"
              :order="order"
              @advance-status="handleAdvanceStatus"
            />
          </TransitionGroup>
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
          <div v-else-if="readyOrders.length === 0" class="empty-column-state">
            <span>🍽️ No items waiting at counter</span>
          </div>
          <TransitionGroup v-show="!isLoading" name="queue-card" tag="div" class="cards-list-inner">
            <OrderQueueCard
              v-for="order in readyOrders"
              :key="order.order_uuid"
              :order="order"
              @advance-status="handleAdvanceStatus"
            />
          </TransitionGroup>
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

    <!-- Void Expired Order Confirmation Modal -->
    <ConfirmModal
      :is-open="Boolean(pendingVoidOrder)"
      title="Void Expired Order"
      :message="pendingVoidOrder ? `Void order ${pendingVoidOrder.queue_number} for ${pendingVoidOrder.customer_name} and release its reserved stock back to the menu?` : ''"
      confirm-label="Void & Release Stock"
      confirm-variant="danger"
      :is-loading="isVoidingOrder"
      @confirm="confirmVoidOrder"
      @cancel="closeVoidModal"
    />

    <!-- Cash Received & Sukli (Change) Calculator Modal -->
    <BaseModal
      :is-open="isCashModalOpen"
      :title="selectedCashOrder ? `Confirm Cash Payment — ${selectedCashOrder.queue_number}` : 'Confirm Cash Payment'"
      max-width="460px"
      @close="handleCloseCashModal"
    >
      <div v-if="selectedCashOrder" class="cash-modal-body">
        <div class="cash-summary-strip">
          <div>
            <span class="cash-strip-label">Customer</span>
            <strong class="cash-strip-value">{{ selectedCashOrder.customer_name }}</strong>
          </div>
          <div class="cash-strip-right">
            <span class="cash-strip-label">Amount Due</span>
            <strong class="cash-strip-total tabular-nums">₱{{ cashOrderTotal.toFixed(2) }}</strong>
          </div>
        </div>

        <div class="cash-input-group">
          <label for="cashReceivedInput" class="cash-input-label">Money Received (₱) *</label>
          <input
            id="cashReceivedInput"
            v-model="cashReceivedInput"
            type="number"
            inputmode="decimal"
            step="0.01"
            min="0"
            class="cash-input tabular-nums"
            placeholder="Enter cash amount received"
          />

          <div class="quick-cash-row" aria-label="Quick cash denominations">
            <button
              type="button"
              class="quick-cash-chip"
              @click="setQuickCash(cashOrderTotal)"
            >
              Exact (₱{{ cashOrderTotal.toFixed(2) }})
            </button>
            <button
              v-for="bill in quickCashDenominations"
              :key="bill"
              type="button"
              class="quick-cash-chip tabular-nums"
              @click="setQuickCash(bill)"
            >
              ₱{{ bill }}
            </button>
          </div>
        </div>

        <div class="sukli-preview-card" :class="isCashSufficient ? 'valid' : 'short'">
          <template v-if="isCashSufficient">
            <span class="sukli-label">Sukli (Change to Return)</span>
            <strong class="sukli-value tabular-nums">₱{{ sukliAmount.toFixed(2) }}</strong>
          </template>
          <template v-else-if="hasCashInput">
            <span class="sukli-label">Insufficient Cash</span>
            <strong class="sukli-value tabular-nums">Short by ₱{{ Math.abs(sukliAmount).toFixed(2) }}</strong>
          </template>
          <template v-else>
            <span class="sukli-label">Sukli (Change to Return)</span>
            <strong class="sukli-value tabular-nums">Enter amount received</strong>
          </template>
        </div>
      </div>

      <template #footer>
        <BaseButton variant="ghost" size="md" class="touch-target-staff" @click="handleCloseCashModal">
          Cancel
        </BaseButton>
        <BaseButton
          variant="primary"
          size="md"
          class="touch-target-staff"
          :disabled="!isCashSufficient"
          @click="handleConfirmCashPayment"
        >
          ✓ Confirm Cash & Start Cooking
        </BaseButton>
      </template>
    </BaseModal>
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
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  font-size: 11px;
  cursor: pointer;
  font-weight: 600;
  color: var(--color-text-secondary);
  transition: background-color 150ms cubic-bezier(0.23, 1, 0.32, 1), color 150ms cubic-bezier(0.23, 1, 0.32, 1), transform 120ms cubic-bezier(0.23, 1, 0.32, 1);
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

.stock-drawer-trigger {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  border-radius: var(--radius-md);
  border: 1.5px solid var(--color-border-default);
  background-color: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: var(--shadow-subtle);
  touch-action: manipulation;
  transition: border-color 150ms cubic-bezier(0.23, 1, 0.32, 1), background-color 150ms cubic-bezier(0.23, 1, 0.32, 1), transform 120ms cubic-bezier(0.23, 1, 0.32, 1);
}

.stock-drawer-trigger:active {
  transform: scale(0.97);
}

.stock-drawer-trigger.open {
  border-color: var(--color-primary-base);
  background-color: var(--color-bg-subtle);
}

@media (hover: hover) and (pointer: fine) {
  .stock-drawer-trigger:hover {
    border-color: var(--color-primary-base);
    background-color: var(--color-bg-subtle);
  }
}

.stock-drawer-trigger.has-sold-out {
  border-color: rgba(220, 38, 38, 0.45);
}

.trigger-status-badge {
  font-size: 12px;
  font-weight: 700;
  padding: 2px 10px;
  border-radius: var(--radius-full);
}

.trigger-status-badge.all-ok {
  background-color: var(--status-ready-bg);
  color: var(--status-ready-text);
}

.trigger-status-badge.off-menu {
  background-color: var(--status-danger-bg);
  color: var(--status-danger-text);
}

.trigger-chevron {
  font-size: 12px;
  color: var(--color-text-secondary);
}

.stock-switchboard {
  background-color: var(--color-bg-surface);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-lg);
  padding: var(--space-4) var(--space-5);
  margin-bottom: var(--space-6);
  box-shadow: var(--shadow-card);
}

.switchboard-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: var(--space-4);
  margin-bottom: var(--space-4);
}

.switchboard-title {
  font-size: 16px;
  font-weight: 800;
  color: var(--color-text-primary);
}

.switchboard-sub {
  font-size: 13px;
  color: var(--color-text-secondary);
  margin-top: 2px;
}

.switchboard-close-btn {
  min-height: 44px;
  padding: 8px 16px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-subtle);
  color: var(--color-text-primary);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  touch-action: manipulation;
  transition: transform 120ms cubic-bezier(0.23, 1, 0.32, 1), border-color 150ms ease;
}

.switchboard-close-btn:active {
  transform: scale(0.97);
}

.switchboard-empty {
  padding: var(--space-4) 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-muted);
}

.switchboard-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
  gap: var(--space-3);
}

.stock-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: 10px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-subtle);
  background-color: var(--color-bg-canvas);
  transition: border-color 180ms cubic-bezier(0.23, 1, 0.32, 1), background-color 180ms cubic-bezier(0.23, 1, 0.32, 1);
}

.stock-switch-row.is-sold-out {
  background-color: var(--status-danger-bg);
  border-color: rgba(220, 38, 38, 0.35);
}

.switch-item-info {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.switch-item-emoji {
  font-size: 24px;
  line-height: 1;
}

.switch-item-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.switch-item-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.switch-item-stock {
  font-size: 12px;
  color: var(--color-text-secondary);
}

.availability-switch {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 4px 8px;
  background: transparent;
  border: none;
  cursor: pointer;
  flex-shrink: 0;
  touch-action: manipulation;
}

.switch-track {
  position: relative;
  width: 44px;
  height: 24px;
  border-radius: var(--radius-full);
  background-color: var(--status-danger-accent);
  transition: background-color 180ms cubic-bezier(0.23, 1, 0.32, 1);
}

.availability-switch.active .switch-track {
  background-color: var(--status-ready-accent);
}

.switch-thumb {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background-color: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
  transition: transform 0.2s ease;
}

.availability-switch.active .switch-thumb {
  transform: translateX(20px);
}

.switch-state-text {
  font-size: 12px;
  font-weight: 700;
  min-width: 56px;
  text-align: left;
  color: var(--status-danger-text);
}

.availability-switch.active .switch-state-text {
  color: var(--status-ready-text);
}

.panel-slide-enter-active {
  transition: opacity 200ms cubic-bezier(0.23, 1, 0.32, 1), transform 200ms cubic-bezier(0.23, 1, 0.32, 1);
}

.panel-slide-leave-active {
  transition: opacity 160ms cubic-bezier(0.23, 1, 0.32, 1), transform 160ms cubic-bezier(0.23, 1, 0.32, 1);
}

.panel-slide-enter-from,
.panel-slide-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

.kanban-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--space-6);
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
  flex: 1;
}

.cards-list-inner {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

/* Smooth Queue Item Transitions */
.queue-card-move,
.queue-card-enter-active {
  transition: transform 240ms cubic-bezier(0.23, 1, 0.32, 1), opacity 200ms cubic-bezier(0.23, 1, 0.32, 1);
}

.queue-card-leave-active {
  position: absolute;
  left: 0;
  right: 0;
  transition: transform 180ms cubic-bezier(0.23, 1, 0.32, 1), opacity 160ms cubic-bezier(0.23, 1, 0.32, 1);
}

.queue-card-enter-from {
  opacity: 0;
  transform: translateY(-8px) scale(0.98);
}

.queue-card-leave-to {
  opacity: 0;
  transform: translateX(14px) scale(0.97);
}

@media (prefers-reduced-motion: reduce) {
  .queue-card-move,
  .queue-card-enter-active,
  .queue-card-leave-active,
  .panel-slide-enter-active,
  .panel-slide-leave-active {
    transition: opacity 150ms ease;
  }

  .queue-card-enter-from,
  .queue-card-leave-to,
  .panel-slide-enter-from,
  .panel-slide-leave-to {
    transform: none;
  }

  .switch-track,
  .switch-thumb {
    transition: none;
  }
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

/* Queue Skeleton Loaders */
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

/* Cash Received & Sukli Modal */
.cash-modal-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.cash-summary-strip {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--space-3) var(--space-4);
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
}

.cash-strip-label {
  display: block;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--color-text-secondary);
}

.cash-strip-value {
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.cash-strip-right {
  text-align: right;
}

.cash-strip-total {
  font-size: 20px;
  font-weight: 900;
  color: var(--color-primary-base);
}

.cash-input-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cash-input-label {
  font-size: 14px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.cash-input {
  width: 100%;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  border: 1.5px solid var(--color-border-default);
  background-color: var(--color-bg-subtle);
  font-size: 18px;
  font-weight: 700;
  color: var(--color-text-primary);
  outline: none;
}

.cash-input:focus {
  border-color: var(--color-primary-base);
  background-color: var(--color-bg-surface);
}

.quick-cash-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.quick-cash-chip {
  min-height: 44px;
  padding: 6px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-surface);
  color: var(--color-text-primary);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  touch-action: manipulation;
  transition: background-color 150ms cubic-bezier(0.23, 1, 0.32, 1), border-color 150ms cubic-bezier(0.23, 1, 0.32, 1), transform 120ms cubic-bezier(0.23, 1, 0.32, 1);
}

.quick-cash-chip:active {
  transform: scale(0.97);
}

@media (hover: hover) and (pointer: fine) {
  .quick-cash-chip:hover {
    border-color: var(--color-primary-base);
    background-color: var(--color-primary-subtle);
  }
}

.sukli-preview-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
}

.sukli-preview-card.valid {
  background-color: var(--status-ready-bg);
  border-color: rgba(21, 128, 61, 0.35);
  color: var(--status-ready-text);
}

.sukli-preview-card.short {
  background-color: var(--status-danger-bg);
  border-color: rgba(220, 38, 38, 0.35);
  color: var(--status-danger-text);
}

.sukli-label {
  font-size: 13px;
  font-weight: 700;
}

.sukli-value {
  font-size: 20px;
  font-weight: 900;
}

@media (max-width: 1024px) {
  .kanban-grid {
    grid-template-columns: 1fr;
  }
}
</style>
