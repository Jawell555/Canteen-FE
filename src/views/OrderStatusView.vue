<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BaseBadge from '../components/common/BaseBadge.vue'
import BaseAlert from '../components/common/BaseAlert.vue'
import BaseButton from '../components/common/BaseButton.vue'
import ReceiptView from '../components/orders/ReceiptView.vue'
import FeedbackModal from '../components/orders/FeedbackModal.vue'
import { useCart } from '../composables/useCart'
import { useAuth } from '../composables/useAuth'
import { api } from '../services/api'

const route = useRoute()
const router = useRouter()
const { formattedHoldTime, isHoldActive } = useCart()
const { user } = useAuth()

const activeOrderId = ref(route.params.id || localStorage.getItem('canteena_last_order') || '')
const isLoading = ref(false)
const lookupInput = ref('')
const lookupError = ref('')
const isLookingUp = ref(false)
let pollTimer = null
let isFetchingOrder = false

// Order state (connected to GET /orders/:id)
const order = ref(null)
const isFeedbackModalOpen = ref(false)

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}

function mapOrderData(resData) {
  const d = resData?.order || resData
  if (!d) return null
  return {
    id: d.uuid || d.id,
    queueNumber:
      resData?.queue_number ||
      d.formatted_queue_number ||
      `#${String(d.daily_queue_number || 1).padStart(3, '0')}`,
    status: d.status || 'pending',
    customerName: d.customer_name || 'Customer',
    createdAt: d.created_at
      ? new Date(d.created_at).toLocaleString([], {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : new Date().toLocaleDateString(),
    paymentMethod: d.payment_record?.method || d.payment?.method || 'gcash',
    referenceNumber: d.payment_record?.reference_number || d.payment?.reference_number || '',
    cancellationReason: d.cancellation_reason || '',
    hasFeedback: Boolean(d.has_feedback),
    items: (d.order_items || d.items || []).map((it) => ({
      name: it.item_name || it.menu_item?.name || 'Item',
      price: Number(it.unit_price || 0),
      quantity: Number(it.quantity || 1),
      custom_notes: it.custom_notes || '',
    })),
    total: Number(d.total_amount || 0),
  }
}

async function fetchOrderDetails() {
  const currentId = activeOrderId.value
  if (!currentId || isFetchingOrder) return

  isFetchingOrder = true
  try {
    const res = await api.get(`/orders/${currentId}`, { skipDedup: true })
    const mapped = mapOrderData(res.data)
    if (mapped) {
      order.value = mapped

      if (['completed', 'cancelled'].includes(order.value.status)) {
        stopPolling()
      }
    }
  } catch (err) {
    if (err?.status === 403 || err?.status === 404) {
      stopPolling()
      order.value = null
      if (route.params.id) {
        lookupError.value =
          err.message || 'Order not found. Please check your Queue Number or Order ID.'
      } else {
        activeOrderId.value = ''
        localStorage.removeItem('canteena_last_order')
      }
    }
    console.error('Error fetching order details:', err)
  } finally {
    isFetchingOrder = false
  }
}

async function queryLookup(params) {
  const qs = new URLSearchParams(params).toString()
  return api.get(`/orders/lookup?${qs}`, { skipDedup: true })
}

async function handleLookupOrder() {
  const raw = lookupInput.value.trim()
  lookupError.value = ''

  if (!raw) {
    lookupError.value = 'Please enter your Queue Number or Order ID.'
    return
  }

  isLookingUp.value = true
  try {
    let res
    if (isUuid(raw)) {
      res = await queryLookup({ order_id: raw })
    } else if (/^#?\d+$/.test(raw)) {
      try {
        res = await queryLookup({ queue_number: raw })
      } catch (err) {
        if (err?.status === 404 && !raw.startsWith('#') && !raw.startsWith('0')) {
          res = await queryLookup({ order_id: raw })
        } else {
          throw err
        }
      }
    } else {
      lookupError.value = 'Order not found. Please check your Queue Number or Order ID.'
      return
    }

    const mapped = mapOrderData(res?.data)
    if (!mapped) {
      lookupError.value = 'Order not found. Please check your Queue Number or Order ID.'
      return
    }

    order.value = mapped
    activeOrderId.value = String(mapped.id)
    localStorage.setItem('canteena_last_order', String(mapped.id))
    lookupInput.value = ''

    if (!['completed', 'cancelled'].includes(mapped.status)) {
      startPolling()
    } else {
      stopPolling()
    }
  } catch (err) {
    lookupError.value =
      err?.status === 404 || !err?.message
        ? 'Order not found. Please check your Queue Number or Order ID.'
        : err.message
  } finally {
    isLookingUp.value = false
  }
}

function resetLookup() {
  stopPolling()
  order.value = null
  activeOrderId.value = ''
  lookupError.value = ''
  localStorage.removeItem('canteena_last_order')
  if (route.params.id) {
    router.replace('/orders')
  }
}

function handleFeedbackSubmitted({ orderUuid }) {
  if (order.value && String(order.value.id) === String(orderUuid)) {
    order.value.hasFeedback = true
  }

  try {
    const saved = JSON.parse(localStorage.getItem('canteena_order_history') || '[]')
    const match = saved.find((x) => String(x.order_uuid) === String(orderUuid))
    if (match) {
      match.has_feedback = true
      localStorage.setItem('canteena_order_history', JSON.stringify(saved))
    }
  } catch {
    // Ignore storage quota errors
  }
}

function startPolling() {
  stopPolling()
  pollTimer = setInterval(() => {
    if (!document.hidden) {
      fetchOrderDetails()
    }
  }, 4000)
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

function handleVisibilityChange() {
  if (!document.hidden && order.value && !['completed', 'cancelled'].includes(order.value.status)) {
    fetchOrderDetails()
  }
}

watch(
  () => user.value?.id,
  async () => {
    lookupError.value = ''
    if (!activeOrderId.value) {
      order.value = null
      return
    }
    isLoading.value = true
    await fetchOrderDetails()
    isLoading.value = false
    if (order.value && !['completed', 'cancelled'].includes(order.value.status)) {
      startPolling()
    }
  },
)

watch(
  () => route.params.id,
  async (newId) => {
    lookupError.value = ''
    activeOrderId.value = newId || localStorage.getItem('canteena_last_order') || ''
    if (!activeOrderId.value) {
      stopPolling()
      order.value = null
      return
    }
    isLoading.value = true
    await fetchOrderDetails()
    isLoading.value = false
    if (order.value && !['completed', 'cancelled'].includes(order.value.status)) {
      startPolling()
    }
  },
)

onMounted(async () => {
  isLoading.value = true
  await fetchOrderDetails()
  isLoading.value = false
  document.addEventListener('visibilitychange', handleVisibilityChange)
  if (order.value && !['completed', 'cancelled'].includes(order.value.status)) {
    startPolling()
  }
})

onUnmounted(() => {
  stopPolling()
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>

<template>
  <div class="status-view">
    <!-- Order Lookup State (No Loaded Order) -->
    <div v-if="!activeOrderId || (!order && !isLoading)" class="status-card lookup-card">
      <span class="lookup-icon" aria-hidden="true">📋</span>
      <h2 class="lookup-title">Track Your Order</h2>
      <p class="lookup-sub">Enter the queue number or order ID from your receipt.</p>

      <BaseAlert v-if="lookupError" variant="danger" class="lookup-alert">
        {{ lookupError }}
      </BaseAlert>

      <form class="lookup-form" @submit.prevent="handleLookupOrder">
        <input
          v-model="lookupInput"
          type="text"
          class="lookup-input"
          placeholder="Queue Number or Order ID"
          aria-label="Queue Number or Order ID"
          @input="lookupError = ''"
        />
        <BaseButton type="submit" variant="primary" size="md" :loading="isLookingUp">
          Track Order
        </BaseButton>
      </form>

      <div class="lookup-secondary-action">
        <BaseButton variant="ghost" size="sm" @click="router.push('/')">
          Browse Today's Menu
        </BaseButton>
      </div>
    </div>

    <!-- Active Order Card -->
    <div v-else-if="order" class="status-card">
      <!-- Hold alert if order is pending payment -->
      <BaseAlert
        v-if="order.status === 'pending' && isHoldActive"
        variant="warning"
        title="Payment Hold Active"
      >
        Your meal reservation expires in
        <strong class="tabular-nums">{{ formattedHoldTime }}</strong
        >.
      </BaseAlert>

      <!-- Ready for pickup alert if ready -->
      <BaseAlert v-if="order.status === 'ready'" variant="success" title="Ready for Pickup!">
        Your order is ready at the counter. Please show your queue number
        <strong>{{ order.queueNumber }}</strong
        >.
      </BaseAlert>

      <!-- Cancelled order alert -->
      <BaseAlert
        v-if="order.status === 'cancelled'"
        variant="danger"
        title="Order Cancelled"
        class="cancelled-alert"
      >
        {{
          order.cancellationReason ||
          'This order was cancelled by canteen staff and any reserved stock has been released.'
        }}
      </BaseAlert>

      <div class="queue-badge-container">
        <span class="queue-label">Daily Queue Number</span>
        <h1 class="queue-number tabular-nums">{{ order.queueNumber }}</h1>
        <BaseBadge v-if="order.status === 'pending'" variant="pending" size="md">
          Pending Payment
        </BaseBadge>
        <BaseBadge v-else-if="order.status === 'preparing'" variant="preparing" size="md">
          Preparing in Kitchen
        </BaseBadge>
        <BaseBadge v-else-if="order.status === 'ready'" variant="ready" size="md">
          Ready for Counter Pickup
        </BaseBadge>
        <BaseBadge v-else-if="order.status === 'cancelled'" variant="danger" size="md">
          Cancelled
        </BaseBadge>
        <BaseBadge v-else variant="completed" size="md"> Completed </BaseBadge>
      </div>

      <!-- Step Timeline (hidden when cancelled) -->
      <div
        v-if="order.status !== 'cancelled'"
        class="status-timeline"
        role="progressbar"
        aria-label="Order status progress"
      >
        <div
          class="step"
          :class="{
            completed: ['pending', 'preparing', 'ready', 'completed'].includes(order.status),
          }"
        >
          <div class="step-dot">✓</div>
          <span class="step-text">Placed</span>
        </div>
        <div
          class="step"
          :class="{ completed: ['preparing', 'ready', 'completed'].includes(order.status) }"
        >
          <div class="step-dot">✓</div>
          <span class="step-text">Confirmed</span>
        </div>
        <div
          class="step"
          :class="{
            active: order.status === 'preparing',
            completed: ['ready', 'completed'].includes(order.status),
          }"
        >
          <div class="step-dot">🍳</div>
          <span class="step-text">Cooking</span>
        </div>
        <div
          class="step"
          :class="{
            active: order.status === 'ready',
            completed: order.status === 'completed',
          }"
        >
          <div class="step-dot">🍽️</div>
          <span class="step-text">Ready</span>
        </div>
      </div>

      <!-- Completed Order Feedback Callout -->
      <div v-if="order.status === 'completed'" class="feedback-callout">
        <div v-if="!order.hasFeedback" class="feedback-cta-row">
          <div class="feedback-cta-copy">
            <strong>How was your meal?</strong>
            <span>Share a quick rating and comment to help our kitchen improve.</span>
          </div>
          <BaseButton
            variant="primary"
            size="md"
            class="touch-target-mobile"
            @click="isFeedbackModalOpen = true"
          >
            ★ Rate Meal
          </BaseButton>
        </div>
        <div v-else class="feedback-done-row">
          <BaseBadge variant="ready" size="md">✓ Feedback Submitted</BaseBadge>
          <span class="feedback-done-note">Thank you for rating your order!</span>
        </div>
      </div>

      <!-- Printable & Downloadable Digital Thermal Receipt -->
      <ReceiptView :order="order" />

      <div class="back-action-bar">
        <BaseButton variant="ghost" size="md" @click="router.push('/')">
          ← Back to Menu
        </BaseButton>
        <BaseButton variant="outline" size="md" @click="resetLookup">
          Track Another Order
        </BaseButton>
      </div>
    </div>

    <FeedbackModal
      :is-open="isFeedbackModalOpen"
      :order-uuid="order ? String(order.id) : ''"
      :queue-number="order?.queueNumber || ''"
      @close="isFeedbackModalOpen = false"
      @submitted="handleFeedbackSubmitted"
    />
  </div>
</template>

<style scoped>
.status-view {
  max-width: 600px;
  margin: 0 auto;
  padding: var(--space-6) var(--space-4);
}

.status-card {
  background-color: var(--color-bg-surface);
  border-radius: var(--radius-xl);
  border: 1px solid var(--color-border-subtle);
  padding: var(--space-6);
  box-shadow: var(--shadow-card);
  text-align: center;
}

.queue-badge-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-6);
}

.queue-label {
  font-size: 13px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-weight: 700;
  color: var(--color-text-secondary);
}

.queue-number {
  font-size: 52px;
  font-weight: 900;
  color: var(--color-primary-base);
  line-height: 1;
}

.status-timeline {
  display: flex;
  justify-content: space-between;
  gap: var(--space-2);
  margin: var(--space-6) 0;
  position: relative;
}

.step {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  flex: 1;
}

.step-dot {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background-color: var(--color-bg-subtle);
  border: 2px solid var(--color-border-default);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: bold;
  color: var(--color-text-muted);
  transition: all 0.2s ease;
}

.step.completed .step-dot {
  background-color: var(--status-ready-bg);
  border-color: var(--status-ready-accent);
  color: var(--status-ready-accent);
}

.step.active .step-dot {
  background-color: var(--status-preparing-bg);
  border-color: var(--status-preparing-accent);
  color: var(--status-preparing-accent);
  box-shadow: 0 0 0 4px var(--color-primary-subtle);
}

.step-text {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.back-action-bar {
  margin-top: var(--space-6);
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: var(--space-3);
}

.cancelled-alert {
  margin-bottom: var(--space-4);
  text-align: left;
}

.feedback-callout {
  margin: var(--space-4) 0 var(--space-5);
  padding: var(--space-3) var(--space-4);
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-lg);
}

.feedback-cta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  flex-wrap: wrap;
  text-align: left;
}

.feedback-cta-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
  font-size: 13px;
  color: var(--color-text-secondary);
}

.feedback-cta-copy strong {
  font-size: 14px;
  color: var(--color-text-primary);
}

.feedback-done-row {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.feedback-done-note {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.lookup-card {
  padding: 40px 24px;
}

.lookup-icon {
  font-size: 44px;
  display: block;
  margin-bottom: 12px;
}

.lookup-title {
  font-size: 22px;
  font-weight: 800;
  margin: 0 0 8px;
  color: var(--color-text-primary);
}

.lookup-sub {
  font-size: 14px;
  color: var(--color-text-secondary);
  max-width: 400px;
  margin: 0 auto 20px;
  line-height: 1.5;
}

.lookup-alert {
  max-width: 420px;
  margin: 0 auto 16px;
  text-align: left;
}

.lookup-form {
  max-width: 420px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.lookup-input {
  width: 100%;
  min-height: 44px;
  padding: 12px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-subtle);
  color: var(--color-text-primary);
  font-size: 16px;
  outline: none;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease,
    background-color 0.15s ease;
}

@media (max-width: 480px) {
  .status-view {
    padding: var(--space-4) var(--space-3);
  }

  .status-card {
    padding: var(--space-4);
  }

  .lookup-card {
    padding: var(--space-6) var(--space-4);
  }

  .queue-number {
    font-size: 42px;
  }
}

.lookup-input:focus {
  border-color: var(--color-primary-base);
  background-color: var(--color-bg-surface);
  box-shadow: 0 0 0 3px var(--color-primary-focus);
}

.lookup-secondary-action {
  margin-top: var(--space-4);
}
</style>
