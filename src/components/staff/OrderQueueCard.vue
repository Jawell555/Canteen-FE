<script setup>
import { computed } from 'vue'
import BaseBadge from '../common/BaseBadge.vue'
import BaseButton from '../common/BaseButton.vue'

const props = defineProps({
  order: {
    type: Object,
    required: true,
  },
})

const emit = defineEmits([
  'advance-status',
  'view-proof',
  'verify-payment',
  'collect-cash',
  'edit-order',
  'cancel-order',
  'void-order',
])

const isGcash = computed(() => props.order.payment?.method === 'gcash')

const hasCashDetails = computed(
  () =>
    !isGcash.value &&
    props.order.payment?.status === 'verified' &&
    props.order.payment?.cash_received !== null &&
    props.order.payment?.cash_received !== undefined,
)

function formatMoney(amount) {
  return Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

const isHoldExpired = computed(
  () =>
    props.order.status === 'pending' &&
    (Boolean(props.order.is_hold_expired) || Number(props.order.hold_seconds_remaining ?? 0) <= 0),
)

const formattedHoldRemaining = computed(() => {
  const totalSeconds = Math.max(0, Math.floor(Number(props.order.hold_seconds_remaining) || 0))
  const mins = Math.floor(totalSeconds / 60)
  const secs = totalSeconds % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
})

const formattedOrderTime = computed(() => {
  if (props.order.created_at_iso) {
    const dt = new Date(props.order.created_at_iso)
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  }
  return props.order.created_at || ''
})

function handleNextStep() {
  if (props.order.status === 'pending') {
    if (isGcash.value) {
      emit('verify-payment', props.order.order_uuid)
    } else {
      emit('collect-cash', props.order)
    }
  } else if (props.order.status === 'preparing') {
    emit('advance-status', { orderUuid: props.order.order_uuid, nextStatus: 'ready' })
  } else if (props.order.status === 'ready') {
    emit('advance-status', { orderUuid: props.order.order_uuid, nextStatus: 'completed' })
  }
}

function handleVoidExpired() {
  emit('void-order', props.order)
}
</script>

<template>
  <article class="order-queue-card" :class="{ 'is-expired': isHoldExpired }">
    <!-- Queue Card Header -->
    <header class="queue-card-top">
      <div class="queue-no-group">
        <span class="queue-no tabular-nums">{{ order.queue_number }}</span>
        <time class="order-time tabular-nums">{{ formattedOrderTime }}</time>
      </div>

      <BaseBadge v-if="order.status === 'pending' && isHoldExpired" variant="danger" size="md">
        Expired
      </BaseBadge>
      <BaseBadge v-else-if="order.status === 'pending'" variant="pending" size="md">
        Hold ({{ formattedHoldRemaining }})
      </BaseBadge>
      <BaseBadge v-else-if="order.status === 'preparing'" variant="preparing" size="md">
        Cooking
      </BaseBadge>
      <BaseBadge v-else-if="order.status === 'ready'" variant="ready" size="md">
        Ready at Counter
      </BaseBadge>
    </header>

    <!-- Customer & Payment Details -->
    <div class="customer-info-row">
      <span class="customer-name">{{ order.customer_name }}</span>
      <span class="order-total tabular-nums">₱{{ Number(order.total_amount).toFixed(2) }}</span>
    </div>

    <!-- Items List with Highlighted Notes -->
    <div class="items-list">
      <div v-for="(item, idx) in order.items" :key="idx" class="order-item-line">
        <div class="item-name-qty">
          <span class="item-qty tabular-nums">{{ item.quantity }}x</span>
          <span class="item-name">{{ item.name }}</span>
        </div>
        <div v-if="item.custom_notes" class="order-note-alert">
          ⚠️ Note: "{{ item.custom_notes }}"
        </div>
      </div>
    </div>

    <!-- Payment Status Meta -->
    <div class="payment-meta-tag">
      <span v-if="isGcash" class="payment-method-chip gcash">
        📱 GCash: {{ order.payment?.status === 'verified' ? 'Verified' : 'Unverified' }}
      </span>
      <span
        v-else-if="order.payment?.status === 'verified'"
        class="payment-method-chip cash-verified tabular-nums"
      >
        💵 Cash: Verified
        <template v-if="hasCashDetails">
          • Paid ₱{{ formatMoney(order.payment.cash_received) }} • Sukli ₱{{
            formatMoney(order.payment.change_amount ?? 0)
          }}
        </template>
      </span>
      <span v-else class="payment-method-chip cash">💵 Cash at Counter • Unverified</span>
    </div>

    <!-- Operational Touch Actions (>= 48px height) -->
    <div class="card-actions" :class="{ 'has-void-action': isHoldExpired }">
      <!-- Pending stage actions -->
      <template v-if="order.status === 'pending'">
        <div class="primary-actions-row">
          <BaseButton
            v-if="isGcash"
            variant="outline"
            size="md"
            class="touch-target-staff"
            @click="$emit('view-proof', order)"
          >
            Inspect Proof
          </BaseButton>
          <BaseButton
            variant="primary"
            size="md"
            class="touch-target-staff flex-1"
            @click="handleNextStep"
          >
            {{ isGcash ? 'Confirm & Cook →' : 'Collect Cash & Cook →' }}
          </BaseButton>
        </div>

        <BaseButton
          v-if="isHoldExpired"
          variant="danger"
          size="md"
          block
          class="touch-target-staff void-expired-btn"
          @click="handleVoidExpired"
        >
          Void & Release Stock
        </BaseButton>
      </template>

      <!-- Preparing stage actions -->
      <template v-else-if="order.status === 'preparing'">
        <BaseButton
          variant="primary"
          size="lg"
          block
          class="touch-target-staff ready-action-btn"
          @click="handleNextStep"
        >
          ✓ Mark Ready for Pickup
        </BaseButton>
      </template>

      <!-- Ready stage actions -->
      <template v-else-if="order.status === 'ready'">
        <BaseButton
          variant="primary"
          size="lg"
          block
          class="touch-target-staff handover-action-btn"
          @click="handleNextStep"
        >
          🎉 Complete Handover
        </BaseButton>
      </template>

      <!-- Secondary Management Actions: Edit Items & Cancel with Reason -->
      <div class="secondary-actions-row">
        <BaseButton
          variant="outline"
          size="sm"
          class="touch-target-staff flex-1"
          @click="$emit('edit-order', order)"
        >
          ✏️ Edit Items
        </BaseButton>
        <BaseButton
          variant="outline"
          size="sm"
          class="touch-target-staff cancel-outline-btn"
          @click="$emit('cancel-order', order)"
        >
          Cancel
        </BaseButton>
      </div>
    </div>
  </article>
</template>

<style scoped>
.order-queue-card {
  background-color: var(--color-bg-surface);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-subtle);
  padding: var(--space-4);
  box-shadow: var(--shadow-subtle);
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  transition:
    box-shadow 150ms cubic-bezier(0.23, 1, 0.32, 1),
    border-color 150ms cubic-bezier(0.23, 1, 0.32, 1);
}

.order-queue-card.is-expired {
  border-color: rgba(220, 38, 38, 0.35);
}

@media (hover: hover) and (pointer: fine) {
  .order-queue-card:hover {
    box-shadow: var(--shadow-card);
  }
}

.queue-card-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: var(--space-2);
}

.queue-no-group {
  display: flex;
  flex-direction: column;
}

.queue-no {
  font-size: 28px;
  font-weight: 900;
  color: var(--color-primary-base);
  line-height: 1;
}

.order-time {
  font-size: 11px;
  color: var(--color-text-muted);
  margin-top: 3px;
}

.customer-info-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-2);
  padding-bottom: var(--space-2);
  border-bottom: 1px solid var(--color-border-subtle);
}

.customer-name {
  font-size: 16px;
  font-weight: 700;
  color: var(--color-text-primary);
  min-width: 0;
  overflow-wrap: anywhere;
}

.order-total {
  font-size: 15px;
  font-weight: 800;
  color: var(--color-text-primary);
}

.items-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.order-item-line {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.item-name-qty {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.item-qty {
  font-weight: 800;
  color: var(--color-primary-base);
  font-size: 14px;
}

.item-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-primary);
  min-width: 0;
  overflow-wrap: anywhere;
}

.order-note-alert {
  font-size: 12px;
  font-weight: 700;
  color: #b45309;
  background-color: #fef3c7;
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  margin-top: 2px;
  overflow-wrap: anywhere;
}

.payment-meta-tag {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  font-size: 12px;
}

.payment-method-chip {
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  font-weight: 600;
  max-width: 100%;
  overflow-wrap: anywhere;
}

.payment-method-chip.gcash {
  background-color: #eff6ff;
  color: #1d4ed8;
}

.payment-method-chip.cash {
  background-color: var(--color-bg-subtle);
  color: var(--color-text-secondary);
}

.payment-method-chip.cash-verified {
  background-color: var(--status-ready-bg);
  color: var(--status-ready-text);
}

.card-actions {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-top: var(--space-1);
}

.primary-actions-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  width: 100%;
}

.secondary-actions-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  width: 100%;
}

.cancel-outline-btn {
  color: var(--status-danger-accent);
  border-color: rgba(220, 38, 38, 0.35);
}

@media (hover: hover) and (pointer: fine) {
  .cancel-outline-btn:hover {
    background-color: var(--status-danger-bg);
  }
}

.flex-1 {
  flex: 1;
}

.ready-action-btn {
  background-color: var(--status-preparing-accent);
}
@media (hover: hover) and (pointer: fine) {
  .ready-action-btn:hover {
    background-color: #c2410c;
  }
}

.handover-action-btn {
  background-color: var(--status-ready-accent);
}
@media (hover: hover) and (pointer: fine) {
  .handover-action-btn:hover {
    background-color: #166534;
  }
}
</style>
