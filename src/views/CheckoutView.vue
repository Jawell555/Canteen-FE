<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import BaseAlert from '../components/common/BaseAlert.vue'
import BaseButton from '../components/common/BaseButton.vue'
import { useCart } from '../composables/useCart'
import { useAuth } from '../composables/useAuth'
import { api } from '../services/api'

const router = useRouter()
const { user } = useAuth()
const {
  items,
  isEmpty,
  formattedSubtotal,
  updateQuantity,
  removeItem,
  isHoldActive,
  formattedHoldTime,
  startHold,
  clearCart,
  clearHold,
  getCheckoutItems,
} = useCart()

const gcashQrImageUrl = import.meta.env.VITE_GCASH_QR_URL || ''
const gcashAccountName = import.meta.env.VITE_GCASH_ACCOUNT_NAME || 'Canteena Campus Canteen'
const gcashAccountNumber = import.meta.env.VITE_GCASH_ACCOUNT_NUMBER || '0917 000 0000'
const qrImageFailed = ref(false)

const customerName = ref('')
const customerPhone = ref('')
const paymentMethod = ref('gcash')
const gcashRef = ref('')
const proofImageFile = ref(null)
const proofPreviewUrl = ref('')
const proofInputRef = ref(null)
const proofError = ref('')
const isSubmitting = ref(false)
const errorMessage = ref('')

function revokeProofPreview() {
  if (proofPreviewUrl.value && proofPreviewUrl.value.startsWith('blob:')) {
    URL.revokeObjectURL(proofPreviewUrl.value)
  }
}

function handleProofFileChange(event) {
  proofError.value = ''
  const file = event.target?.files?.[0]
  if (!file) return

  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  if (!allowedTypes.includes(file.type)) {
    proofError.value = 'Unsupported format. Please upload a JPG, PNG, WEBP, or GIF image.'
    if (proofInputRef.value) proofInputRef.value.value = ''
    return
  }

  if (file.size > 10 * 1024 * 1024) {
    proofError.value = 'Screenshot proof must be 10 MB or smaller.'
    if (proofInputRef.value) proofInputRef.value.value = ''
    return
  }

  revokeProofPreview()
  proofImageFile.value = file
  proofPreviewUrl.value = URL.createObjectURL(file)
}

function clearProofImage() {
  revokeProofPreview()
  proofImageFile.value = null
  proofPreviewUrl.value = ''
  proofError.value = ''
  if (proofInputRef.value) {
    proofInputRef.value.value = ''
  }
}

function handleCheckoutQtyInput(item, event) {
  const raw = event.target.value
  if (raw === '') return
  const parsed = Number.parseInt(raw, 10)
  if (Number.isNaN(parsed) || parsed < 1) return
  const clamped = Math.min(parsed, 999)
  updateQuantity(item.id, clamped)
}

function handleCheckoutQtyBlur(item, event) {
  const parsed = Number.parseInt(event.target.value, 10)
  if (Number.isNaN(parsed) || parsed < 1) {
    event.target.value = String(item.quantity)
    return
  }
  const clamped = Math.min(parsed, 999)
  updateQuantity(item.id, clamped)
  event.target.value = String(clamped)
}

onMounted(() => {
  if (user.value) {
    if (!customerName.value && user.value.name) customerName.value = user.value.name
    if (!customerPhone.value && user.value.phone_number) customerPhone.value = user.value.phone_number
  }

  if (!isHoldActive.value && !isEmpty.value) {
    startHold(10)
  }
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
  if (paymentMethod.value === 'gcash' && !gcashRef.value.trim() && !proofImageFile.value) {
    errorMessage.value = 'Please provide a GCash reference number or upload your payment screenshot proof.'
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

    let response
    if (paymentMethod.value === 'gcash' && proofImageFile.value) {
      const formData = new FormData()
      formData.append('customer_name', customerName.value.trim())
      if (customerPhone.value.trim()) {
        formData.append('customer_phone', customerPhone.value.trim())
      }
      formData.append('payment_method', paymentMethod.value)
      if (gcashRef.value.trim()) {
        formData.append('reference_number', gcashRef.value.trim())
      }
      formData.append('proof_image', proofImageFile.value)
      formData.append('items', JSON.stringify(checkoutItems))

      response = await api.upload('/orders/checkout', formData)
    } else {
      const payload = {
        customer_name: customerName.value.trim(),
        customer_phone: customerPhone.value.trim() || null,
        payment_method: paymentMethod.value,
        reference_number: paymentMethod.value === 'gcash' ? gcashRef.value.trim() : null,
        items: checkoutItems,
      }

      response = await api.post('/orders/checkout', payload)
    }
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

    clearCart()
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
          v-if="errorMessage"
          variant="danger"
          class="mt-4 mb-4"
          :dismissible="true"
          @dismiss="errorMessage = ''"
        >
          {{ errorMessage }}
        </BaseAlert>

        <form class="checkout-grid" @submit.prevent="handlePlaceOrder">
          <section class="checkout-form-card">
            <h2 class="section-title">Customer Details</h2>
            <div class="form-group">
              <label for="customerName" class="form-label">Full Name / Order Tag *</label>
              <input
                id="customerName"
                v-model="customerName"
                type="text"
                class="form-input"
                placeholder="e.g., Juan Dela Cruz"
                required
              />
            </div>

            <div class="form-group mt-4">
              <label for="customerPhone" class="form-label">Mobile Number (Optional)</label>
              <input
                id="customerPhone"
                v-model="customerPhone"
                type="tel"
                class="form-input"
                placeholder="e.g., 09171234567"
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
                  <span class="payment-sub">Scan QR code, submit reference number and screenshot proof</span>
                </div>
              </label>

              <!-- GCash Fields -->
              <div v-if="paymentMethod === 'gcash'" class="gcash-fields">
                <div class="gcash-qr-card">
                  <div class="gcash-qr-frame">
                    <img
                      v-if="gcashQrImageUrl && !qrImageFailed"
                      :src="gcashQrImageUrl"
                      alt="GCash merchant QR code"
                      class="gcash-qr-img"
                      @error="qrImageFailed = true"
                    />
                    <svg
                      v-else
                      class="gcash-qr-svg"
                      viewBox="0 0 120 120"
                      role="img"
                      aria-label="GCash payment QR code"
                    >
                      <rect width="120" height="120" rx="8" fill="#ffffff" />
                      <!-- Finder squares -->
                      <rect x="10" y="10" width="28" height="28" rx="3" fill="none" stroke="#1c1917" stroke-width="4" />
                      <rect x="18" y="18" width="12" height="12" fill="#1c1917" />
                      <rect x="82" y="10" width="28" height="28" rx="3" fill="none" stroke="#1c1917" stroke-width="4" />
                      <rect x="90" y="18" width="12" height="12" fill="#1c1917" />
                      <rect x="10" y="82" width="28" height="28" rx="3" fill="none" stroke="#1c1917" stroke-width="4" />
                      <rect x="18" y="90" width="12" height="12" fill="#1c1917" />
                      <!-- Data modules -->
                      <rect x="46" y="12" width="6" height="6" fill="#1c1917" />
                      <rect x="58" y="12" width="6" height="6" fill="#1c1917" />
                      <rect x="70" y="18" width="6" height="6" fill="#1c1917" />
                      <rect x="46" y="24" width="12" height="6" fill="#1c1917" />
                      <rect x="64" y="30" width="12" height="6" fill="#1c1917" />
                      <rect x="12" y="46" width="6" height="12" fill="#1c1917" />
                      <rect x="24" y="52" width="12" height="6" fill="#1c1917" />
                      <rect x="42" y="46" width="8" height="8" fill="#007dfe" />
                      <rect x="54" y="44" width="12" height="12" rx="2" fill="#007dfe" />
                      <rect x="70" y="46" width="8" height="8" fill="#007dfe" />
                      <rect x="44" y="60" width="32" height="6" fill="#1c1917" />
                      <rect x="84" y="46" width="10" height="6" fill="#1c1917" />
                      <rect x="100" y="52" width="10" height="12" fill="#1c1917" />
                      <rect x="12" y="68" width="18" height="6" fill="#1c1917" />
                      <rect x="34" y="70" width="6" height="6" fill="#1c1917" />
                      <rect x="48" y="72" width="12" height="8" fill="#1c1917" />
                      <rect x="66" y="70" width="12" height="6" fill="#1c1917" />
                      <rect x="84" y="68" width="14" height="8" fill="#1c1917" />
                      <rect x="46" y="86" width="8" height="8" fill="#1c1917" />
                      <rect x="60" y="84" width="12" height="6" fill="#1c1917" />
                      <rect x="78" y="84" width="10" height="10" fill="#1c1917" />
                      <rect x="94" y="88" width="16" height="6" fill="#1c1917" />
                      <rect x="48" y="100" width="16" height="10" fill="#1c1917" />
                      <rect x="72" y="98" width="12" height="12" fill="#1c1917" />
                      <rect x="92" y="102" width="16" height="8" fill="#1c1917" />
                    </svg>
                  </div>
                  <div class="gcash-qr-meta">
                    <span class="gcash-badge">GCash Scan to Pay</span>
                    <strong class="gcash-account-name">{{ gcashAccountName }}</strong>
                    <span class="gcash-account-number tabular-nums">{{ gcashAccountNumber }}</span>
                    <span class="gcash-amount-due">
                      Amount due: <strong class="tabular-nums">{{ formattedSubtotal }}</strong>
                    </span>
                  </div>
                </div>

                <div class="form-group">
                  <label for="gcashRef" class="form-label">GCash Reference Number</label>
                  <input
                    id="gcashRef"
                    v-model="gcashRef"
                    type="text"
                    class="form-input tabular-nums"
                    placeholder="e.g., 902148192031"
                  />
                </div>

                <div class="form-group">
                  <label for="gcashProof" class="form-label">Payment Screenshot Proof</label>
                  <div class="proof-upload-controls">
                    <input
                      id="gcashProof"
                      ref="proofInputRef"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      class="sr-only-input"
                      @change="handleProofFileChange"
                    />
                    <label for="gcashProof" class="proof-upload-btn">
                      {{ proofImageFile ? 'Change Screenshot' : 'Upload GCash Screenshot' }}
                    </label>
                    <button
                      v-if="proofImageFile"
                      type="button"
                      class="proof-remove-btn"
                      @click="clearProofImage"
                    >
                      Remove
                    </button>
                  </div>
                  <span class="proof-hint">
                    Provide your reference number, screenshot proof (JPG, PNG, WEBP, GIF up to 10 MB), or both.
                  </span>
                  <p v-if="proofError" class="proof-error" role="alert">{{ proofError }}</p>
                  <div v-if="proofPreviewUrl" class="proof-preview-card">
                    <img
                      :src="proofPreviewUrl"
                      alt="Selected GCash payment proof preview"
                      class="proof-preview-img"
                    />
                    <span class="proof-file-name">{{ proofImageFile?.name }}</span>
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
                      max="999"
                      :aria-label="`Quantity for ${item.name}`"
                      @input="handleCheckoutQtyInput(item, $event)"
                      @blur="handleCheckoutQtyBlur(item, $event)"
                    />
                    <button
                      type="button"
                      class="qty-btn"
                      :aria-label="`Increase quantity of ${item.name}`"
                      @click="updateQuantity(item.id, item.quantity + 1)"
                    >
                      +
                    </button>
                  </div>
                  <span class="item-line-total tabular-nums">₱{{ (item.price * item.quantity).toFixed(2) }}</span>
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
  font-size: 15px;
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

.gcash-qr-card {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-3);
  background-color: var(--color-bg-surface);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-md);
}

.gcash-qr-frame {
  flex-shrink: 0;
  width: 112px;
  height: 112px;
  padding: 6px;
  background-color: #ffffff;
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-sm);
  display: flex;
  align-items: center;
  justify-content: center;
}

.gcash-qr-img,
.gcash-qr-svg {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.gcash-qr-meta {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.gcash-badge {
  align-self: flex-start;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #1d4ed8;
  background-color: #dbeafe;
  padding: 2px 8px;
  border-radius: var(--radius-full);
}

.gcash-account-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.gcash-account-number {
  font-size: 13px;
  color: var(--color-text-secondary);
}

.gcash-amount-due {
  font-size: 13px;
  color: var(--color-text-primary);
  margin-top: 2px;
}

.sr-only-input {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.proof-upload-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.proof-upload-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 10px 16px;
  border-radius: var(--radius-md);
  border: 1.5px dashed var(--color-primary-base);
  background-color: var(--color-bg-surface);
  color: var(--color-primary-base);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.proof-upload-btn:hover {
  background-color: var(--color-primary-subtle);
}

.proof-remove-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  min-width: 44px;
  padding: 8px 14px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-surface);
  color: var(--status-danger-text);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.proof-hint {
  font-size: 12px;
  color: var(--color-text-secondary);
  line-height: 1.4;
}

.proof-error {
  font-size: 13px;
  font-weight: 600;
  color: var(--status-danger-text);
}

.proof-preview-card {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-2);
  background-color: var(--color-bg-surface);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-md);
}

.proof-preview-img {
  width: 56px;
  height: 56px;
  object-fit: cover;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-subtle);
}

.proof-file-name {
  font-size: 13px;
  color: var(--color-text-primary);
  overflow-wrap: anywhere;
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

@media (max-width: 768px) {
  .checkout-grid {
    grid-template-columns: 1fr;
  }

  .gcash-fields {
    margin-left: 0;
  }
}

@media (max-width: 480px) {
  .gcash-qr-card {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
