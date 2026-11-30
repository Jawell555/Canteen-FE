<script setup>
import { ref, watch, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import BaseAlert from '../components/common/BaseAlert.vue'
import BaseButton from '../components/common/BaseButton.vue'
import BaseModal from '../components/common/BaseModal.vue'
import { useCart, formatCurrency } from '../composables/useCart'
import { useAuth } from '../composables/useAuth'
import { api } from '../services/api'

const router = useRouter()
const { user, isAuthenticated } = useAuth()
const {
  items,
  isEmpty,
  formattedSubtotal,
  lastCartError,
  clearCartError,
  updateQuantity,
  removeItem,
  isHoldActive,
  formattedHoldTime,
  startHold,
  clearCart,
  clearHold,
  getCheckoutItems,
} = useCart()

function getMenuQtyInCart(menuItemId) {
  return items.value
    .filter((i) => i.menu_item_id === menuItemId)
    .reduce((sum, i) => sum + (Number(i.quantity) || 0), 0)
}

function getMaxQtyForLine(item) {
  if (item.current_stock === undefined || item.current_stock === null) return 999
  const otherQty = items.value
    .filter((i) => i.menu_item_id === item.menu_item_id && i.id !== item.id)
    .reduce((sum, i) => sum + (Number(i.quantity) || 0), 0)
  return Math.max(1, Math.min(999, Number(item.current_stock) - otherQty))
}

function isAtStockLimit(item) {
  if (item.current_stock === undefined || item.current_stock === null) return false
  return getMenuQtyInCart(item.menu_item_id) >= Number(item.current_stock)
}

function getLineTotalFormatted(item) {
  const cents = Math.round(Number(item.price || 0) * 100) * (Number(item.quantity) || 0)
  return formatCurrency(cents / 100)
}

const customerName = ref('')
const customerPhone = ref('')
const paymentMethod = ref('gcash')
const gcashQrUrl = ref(null)
const isLoadingQr = ref(false)
const isQrZoomOpen = ref(false)
const proofFile = ref(null)
const proofPreviewUrl = ref('')
const proofInputRef = ref(null)
const isSubmitting = ref(false)
const errorMessage = ref('')

watch(
  user,
  (currentUser) => {
    if (!currentUser) return
    if (!customerName.value && currentUser.name) {
      customerName.value = currentUser.name
    }
    if (!customerPhone.value && currentUser.phone_number) {
      customerPhone.value = currentUser.phone_number
    }
  },
  { immediate: true },
)

function revokeProofPreview() {
  if (proofPreviewUrl.value && proofPreviewUrl.value.startsWith('blob:')) {
    URL.revokeObjectURL(proofPreviewUrl.value)
  }
}

async function fetchGcashQr() {
  isLoadingQr.value = true
  try {
    const res = await api.get('/payment/gcash-qr')
    gcashQrUrl.value = res.data?.gcash_qr_url || null
  } catch {
    gcashQrUrl.value = null
  } finally {
    isLoadingQr.value = false
  }
}

function handleProofFileChange(event) {
  errorMessage.value = ''
  const file = event.target?.files?.[0]
  if (!file) return

  if (file.size > 10 * 1024 * 1024) {
    errorMessage.value = 'Payment proof image must be smaller than 10 MB.'
    if (proofInputRef.value) proofInputRef.value.value = ''
    return
  }

  revokeProofPreview()
  proofFile.value = file
  proofPreviewUrl.value = URL.createObjectURL(file)
}

function clearProofFile() {
  revokeProofPreview()
  proofPreviewUrl.value = ''
  proofFile.value = null
  if (proofInputRef.value) {
    proofInputRef.value.value = ''
  }
}

function handleCheckoutQtyInput(item, event) {
  const raw = event.target.value
  if (raw === '') return
  const parsed = Number.parseInt(raw, 10)
  if (Number.isNaN(parsed) || parsed < 1) return
  const maxQty = getMaxQtyForLine(item)
  const clamped = Math.min(parsed, maxQty)
  if (parsed > maxQty) {
    event.target.value = String(clamped)
  }
  updateQuantity(item.id, clamped)
}

function handleCheckoutQtyBlur(item, event) {
  const parsed = Number.parseInt(event.target.value, 10)
  if (Number.isNaN(parsed) || parsed < 1) {
    event.target.value = String(item.quantity)
    return
  }
  const maxQty = getMaxQtyForLine(item)
  const clamped = Math.min(parsed, maxQty)
  updateQuantity(item.id, clamped)
  event.target.value = String(clamped)
}

onMounted(() => {
  if (!isHoldActive.value && !isEmpty.value) {
    startHold(10)
  }
  fetchGcashQr()
})

onUnmounted(() => {
  revokeProofPreview()
})

async function handlePlaceOrder() {
  errorMessage.value = ''
  if (!customerName.value.trim()) {
    errorMessage.value = 'Please enter your name for pickup callout.'
    return
  }
  if (paymentMethod.value === 'gcash' && !proofFile.value) {
    errorMessage.value = 'Please upload your GCash payment receipt proof.'
    return
  }

  isSubmitting.value = true

  try {
    const rawItems = getCheckoutItems()
    const checkoutItems = rawItems.map((it) => ({
      menu_item_id: it.menu_item_id || it.id,
      quantity: it.quantity,
      custom_notes: it.custom_notes || '',
    }))

    let requestBody
    if (paymentMethod.value === 'gcash') {
      const formData = new FormData()
      formData.append('customer_name', customerName.value.trim())
      if (customerPhone.value.trim()) {
        formData.append('customer_phone', customerPhone.value.trim())
      }
      formData.append('payment_method', paymentMethod.value)
      formData.append('proof_image', proofFile.value)
      formData.append('items', JSON.stringify(checkoutItems))
      requestBody = formData
    } else {
      requestBody = {
        customer_name: customerName.value.trim(),
        customer_phone: customerPhone.value.trim() || null,
        payment_method: paymentMethod.value,
        items: checkoutItems,
      }
    }

    const response = await api.post('/orders/checkout', requestBody)
    const orderData = response.data?.order || response.data
    const orderUuid = response.data?.order_uuid || orderData?.uuid || orderData?.id
    const queueNumber = response.data?.queue_number || orderData?.formatted_queue_number || '#001'

    // Save to user's local order history and last active order
    localStorage.setItem('canteena_last_order', orderUuid)
    try {
      const history = JSON.parse(localStorage.getItem('canteena_order_history') || '[]')
      history.unshift({
        order_uuid: orderUuid,
        queue_number: queueNumber,
        date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ' • ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        status: orderData?.status || 'pending',
        total: Number(orderData?.total_amount || 0),
        payment_method: paymentMethod.value === 'gcash' ? 'GCash' : 'Cash at Counter',
        has_feedback: false,
        items: rawItems.map((it) => ({
          id: it.menu_item_id || it.id,
          name: it.name,
          price: it.price,
          quantity: it.quantity,
          custom_notes: it.custom_notes || '',
        })),
      })
      localStorage.setItem('canteena_order_history', JSON.stringify(history.slice(0, 25)))
    } catch {
      // Ignore local storage quota errors
    }

    await clearCart({ syncServer: false })
    clearHold()

    router.push(`/orders/${orderUuid}`)
  } catch (err) {
    errorMessage.value = err.message || 'Checkout failed. Please try again.'
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <div class="checkout-view">
    <div class="checkout-container">
      <h1 class="page-title">Checkout</h1>

      <!-- Empty Cart State -->
      <div v-if="isEmpty" class="empty-cart-card">
        <span class="empty-cart-icon" aria-hidden="true">🛒</span>
        <h2 class="empty-title">Your cart is empty</h2>
        <p class="empty-sub">Explore our menu and add some delicious canteen food.</p>
        <BaseButton variant="primary" class="mt-4" @click="router.push('/')">
          Browse Today's Menu
        </BaseButton>
      </div>

      <!-- Active Checkout Flow -->
      <div v-else>
        <!-- 10-Minute Reservation Alert banner -->
        <BaseAlert
          variant="warning"
          title="10-Minute Stock Reservation Active"
          role="region"
          aria-live="off"
        >
          Your items are temporarily reserved for <strong class="tabular-nums" aria-live="off">{{ formattedHoldTime }}</strong>. Please finalize your checkout before the timer expires to secure your meal.
        </BaseAlert>

        <BaseAlert
          v-if="errorMessage || lastCartError"
          variant="danger"
          class="mt-4 mb-4"
          :dismissible="true"
          @dismiss="() => { errorMessage = ''; clearCartError(); }"
        >
          {{ errorMessage || lastCartError }}
        </BaseAlert>

        <form class="checkout-grid" @submit.prevent="handlePlaceOrder">
          <section class="checkout-form-card">
            <div class="section-header-row">
              <h2 class="section-title">Customer Details</h2>
              <span v-if="isAuthenticated && user" class="autofill-pill">
                ✓ Auto-filled from account
              </span>
            </div>

            <div v-if="!isAuthenticated || !user" class="guest-checkout-note">
              <strong class="guest-note-title">Guest Checkout</strong>
              <p class="guest-note-text">
                Please enter your name so we can identify your order. Providing a contact number is optional.
              </p>
            </div>

            <div class="form-group">
              <label for="customerName" class="form-label">Full Name *</label>
              <input
                id="customerName"
                v-model="customerName"
                type="text"
                autocomplete="name"
                class="form-input"
                placeholder="Enter your full name"
                required
              />
            </div>

            <div class="form-group mt-4">
              <label for="customerPhone" class="form-label">Contact Number (Optional)</label>
              <input
                id="customerPhone"
                v-model="customerPhone"
                type="tel"
                autocomplete="tel"
                inputmode="tel"
                class="form-input"
                placeholder="Enter your contact number (optional)"
              />
            </div>

            <h2 class="section-title mt-6">Payment Method</h2>
            <div class="payment-options">
              <label class="payment-card" :class="{ active: paymentMethod === 'gcash' }">
                <input
                  v-model="paymentMethod"
                  type="radio"
                  name="paymentMethod"
                  value="gcash"
                />
                <div class="payment-info">
                  <span class="payment-title">GCash / E-Wallet</span>
                  <span class="payment-sub">Scan QR code and upload your payment receipt proof</span>
                </div>
              </label>

              <!-- GCash QR & Receipt Proof Upload -->
              <div v-if="paymentMethod === 'gcash'" class="gcash-fields">
                <div class="gcash-qr-section">
                  <div class="gcash-qr-header">
                    <span class="form-label">Scan Canteen GCash QR Code</span>
                    <button
                      v-if="gcashQrUrl"
                      type="button"
                      class="qr-enlarge-btn"
                      @click="isQrZoomOpen = true"
                    >
                      🔍 Enlarge QR
                    </button>
                  </div>
                  <div v-if="isLoadingQr" class="gcash-qr-placeholder">
                    Loading GCash QR...
                  </div>
                  <div
                    v-else-if="gcashQrUrl"
                    class="gcash-qr-frame is-clickable"
                    title="Click to enlarge QR code"
                    @click="isQrZoomOpen = true"
                  >
                    <img :src="gcashQrUrl" alt="Canteen GCash QR Code" class="gcash-qr-img" />
                  </div>
                  <div v-else class="gcash-qr-placeholder">
                    No GCash QR code has been uploaded yet. Please ask staff or pay cash at counter.
                  </div>
                </div>

                <div class="form-group">
                  <label for="gcashProof" class="form-label">Upload GCash Receipt Proof *</label>
                  <input
                    id="gcashProof"
                    ref="proofInputRef"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,.jfif"
                    class="form-input"
                    @change="handleProofFileChange"
                  />
                  <div v-if="proofPreviewUrl" class="proof-preview-wrap">
                    <img :src="proofPreviewUrl" alt="Selected GCash receipt proof" class="proof-preview-img" />
                    <button type="button" class="proof-remove-btn" @click="clearProofFile">
                      Remove
                    </button>
                  </div>
                </div>
              </div>

              <label class="payment-card" :class="{ active: paymentMethod === 'counter_cash' }">
                <input
                  v-model="paymentMethod"
                  type="radio"
                  name="paymentMethod"
                  value="counter_cash"
                />
                <div class="payment-info">
                  <span class="payment-title">Pay Cash at Counter</span>
                  <span class="payment-sub">Pay physical currency at the canteen counter upon queue call</span>
                </div>
              </label>
            </div>
          </section>

          <aside class="order-summary-card">
            <h2 class="section-title">Order Items</h2>
            <div class="summary-items">
              <div v-for="item in items" :key="item.id" class="summary-row">
                <div class="item-title-group">
                  <span class="item-name">{{ item.name }}</span>
                  <span v-if="item.custom_notes" class="item-note">"{{ item.custom_notes }}"</span>
                </div>
                <div class="item-controls">
                  <div class="qty-stepper">
                    <button
                      type="button"
                      class="qty-btn"
                      :aria-label="`Decrease quantity of ${item.name}`"
                      @click="updateQuantity(item.id, item.quantity - 1)"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      inputmode="numeric"
                      class="qty-input tabular-nums"
                      :value="item.quantity"
                      min="1"
                      :max="getMaxQtyForLine(item)"
                      :aria-label="`Quantity for ${item.name}`"
                      @input="handleCheckoutQtyInput(item, $event)"
                      @blur="handleCheckoutQtyBlur(item, $event)"
                    />
                    <button
                      type="button"
                      class="qty-btn"
                      :disabled="isAtStockLimit(item)"
                      :aria-label="`Increase quantity of ${item.name}`"
                      @click="updateQuantity(item.id, item.quantity + 1)"
                    >
                      +
                    </button>
                  </div>
                  <span class="item-line-total tabular-nums">{{ getLineTotalFormatted(item) }}</span>
                  <button
                    type="button"
                    class="remove-btn"
                    :aria-label="`Remove ${item.name} from order`"
                    @click="removeItem(item.id)"
                  >
                    &times;
                  </button>
                </div>
              </div>
            </div>

            <div class="summary-divider"></div>

            <div class="summary-total-row">
              <span>Total Amount</span>
              <span class="total-price tabular-nums">{{ formattedSubtotal }}</span>
            </div>

            <BaseButton
              type="submit"
              variant="primary"
              block
              size="lg"
              :loading="isSubmitting"
              class="mt-6"
            >
              Place Order & Get Queue Number
            </BaseButton>
          </aside>
        </form>
      </div>
    </div>

    <BaseModal
      :is-open="isQrZoomOpen"
      title="Scan GCash QR Code"
      max-width="540px"
      @close="isQrZoomOpen = false"
    >
      <div class="qr-zoom-body">
        <img
          v-if="gcashQrUrl"
          :src="gcashQrUrl"
          alt="Enlarged Canteen GCash QR Code"
          class="qr-zoom-img"
        />
      </div>
      <template #footer>
        <BaseButton variant="primary" size="md" @click="isQrZoomOpen = false">Done</BaseButton>
      </template>
    </BaseModal>
  </div>
</template>

<style scoped>
.checkout-view {
  max-width: 1000px;
  margin: 0 auto;
  padding: var(--space-6) var(--space-4);
}

.page-title {
  font-size: 26px;
  font-weight: 800;
  margin-bottom: var(--space-4);
  color: var(--color-text-primary);
}

.empty-cart-card {
  background-color: var(--color-bg-surface);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border-subtle);
  padding: var(--space-12) var(--space-6);
  text-align: center;
  box-shadow: var(--shadow-subtle);
}

.empty-cart-icon {
  font-size: 56px;
  display: block;
  margin-bottom: var(--space-4);
}

.empty-title {
  font-size: 20px;
  font-weight: 700;
}

.empty-sub {
  color: var(--color-text-secondary);
  font-size: 14px;
  margin-top: 4px;
}

.checkout-grid {
  display: grid;
  grid-template-columns: 1fr 380px;
  gap: var(--space-6);
  margin-top: var(--space-6);
}

.checkout-form-card,
.order-summary-card {
  background-color: var(--color-bg-surface);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border-subtle);
  padding: var(--space-6);
  box-shadow: var(--shadow-subtle);
}

.section-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  flex-wrap: wrap;
  margin-bottom: var(--space-4);
}

.section-header-row .section-title {
  margin-bottom: 0;
}

.autofill-pill {
  font-size: 12px;
  font-weight: 600;
  color: var(--status-ready-text);
  background-color: var(--status-ready-bg);
  border: 1px solid rgba(21, 128, 61, 0.2);
  padding: 2px 10px;
  border-radius: var(--radius-full);
}

.guest-checkout-note {
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-md);
  padding: 10px 14px;
  margin-bottom: var(--space-4);
}

.guest-note-title {
  display: block;
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text-primary);
  margin-bottom: 2px;
}

.guest-note-text {
  font-size: 13px;
  line-height: 1.45;
  color: var(--color-text-secondary);
  margin: 0;
}

.section-title {
  font-size: 17px;
  font-weight: 700;
  margin-bottom: var(--space-4);
  color: var(--color-text-primary);
}

.mt-4 {
  margin-top: var(--space-4);
}

.mt-6 {
  margin-top: var(--space-6);
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-label {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-primary);
}

.form-input {
  padding: 10px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  font-size: 16px;
  outline: none;
  background-color: var(--color-bg-subtle);
  transition: border-color 0.15s ease;
}

.form-input:focus {
  border-color: var(--color-primary-base);
  background-color: var(--color-bg-surface);
}

.payment-options {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.payment-card {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  cursor: pointer;
  transition: all 0.15s ease;
}

.payment-card.active {
  border-color: var(--color-primary-base);
  background-color: var(--color-primary-subtle);
}

.payment-title {
  font-weight: 700;
  font-size: 15px;
  color: var(--color-text-primary);
  display: block;
}

.payment-sub {
  font-size: 13px;
  color: var(--color-text-secondary);
}

.gcash-fields {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-4);
  background-color: var(--color-bg-subtle);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-subtle);
  margin-left: 24px;
}

.summary-items {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.summary-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-2);
  font-size: 14px;
  padding: 6px 0;
  border-bottom: 1px solid var(--color-border-subtle);
}

.item-title-group {
  display: flex;
  flex-direction: column;
}

.item-name {
  font-weight: 600;
  color: var(--color-text-primary);
}

.item-note {
  font-size: 12px;
  color: var(--color-text-secondary);
  font-style: italic;
}

.item-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}

.qty-stepper {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-sm);
  background-color: var(--color-bg-subtle);
}

.qty-btn {
  background: transparent;
  border: none;
  min-width: 44px;
  min-height: 44px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  font-weight: bold;
  font-size: 16px;
  color: var(--color-text-primary);
}

.qty-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.qty-input {
  width: 44px;
  height: 44px;
  border: none;
  border-left: 1px solid var(--color-border-subtle);
  border-right: 1px solid var(--color-border-subtle);
  background-color: var(--color-bg-surface);
  text-align: center;
  font-weight: 600;
  font-size: 14px;
  color: var(--color-text-primary);
  outline: none;
  -moz-appearance: textfield;
}

.qty-input:focus {
  box-shadow: inset 0 0 0 2px var(--color-primary-focus);
}

.qty-input::-webkit-outer-spin-button,
.qty-input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.item-line-total {
  font-weight: 700;
  min-width: 60px;
  text-align: right;
}

.remove-btn {
  background: transparent;
  border: none;
  color: var(--status-danger-accent);
  font-size: 20px;
  cursor: pointer;
  min-width: 44px;
  min-height: 44px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-sm);
}

.summary-divider {
  height: 1px;
  background-color: var(--color-border-subtle);
  margin: var(--space-4) 0;
}

.summary-total-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 800;
  font-size: 16px;
  color: var(--color-text-primary);
}

.total-price {
  font-size: 22px;
  color: var(--color-primary-base);
}

.gcash-qr-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: var(--space-4);
}

.gcash-qr-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}

.qr-enlarge-btn {
  background: transparent;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-primary-base);
  cursor: pointer;
}

.qr-enlarge-btn:hover {
  background: var(--color-primary-subtle);
}

.gcash-qr-frame {
  display: flex;
  justify-content: center;
  padding: var(--space-3);
  background-color: #ffffff;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-lg);
}

.gcash-qr-frame.is-clickable {
  cursor: zoom-in;
}

.gcash-qr-img {
  width: 100%;
  max-width: 360px;
  height: auto;
  max-height: 460px;
  object-fit: contain;
  border-radius: var(--radius-md);
}

.qr-zoom-body {
  display: flex;
  justify-content: center;
  padding: var(--space-2);
  background: #ffffff;
  border-radius: var(--radius-md);
}

.qr-zoom-img {
  width: 100%;
  max-width: 480px;
  max-height: 75vh;
  object-fit: contain;
}

.gcash-qr-placeholder {
  padding: var(--space-4);
  text-align: center;
  font-size: 13px;
  color: var(--color-text-muted);
  background-color: var(--color-bg-surface);
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-md);
}

.proof-preview-wrap {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin-top: var(--space-2);
  padding: var(--space-2);
  background: var(--color-bg-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
}

.proof-preview-img {
  width: 72px;
  height: 72px;
  object-fit: cover;
  border-radius: var(--radius-sm);
}

.proof-remove-btn {
  background: transparent;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 600;
  color: var(--status-danger-accent);
  cursor: pointer;
}

@media (max-width: 768px) {
  .checkout-grid {
    grid-template-columns: 1fr;
  }

  .gcash-fields {
    margin-left: 0;
  }
}
</style>
