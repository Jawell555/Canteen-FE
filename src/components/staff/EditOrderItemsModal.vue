<script setup>
import { ref, computed, watch } from 'vue'
import BaseModal from '../common/BaseModal.vue'
import BaseButton from '../common/BaseButton.vue'
import BaseAlert from '../common/BaseAlert.vue'

const props = defineProps({
  isOpen: {
    type: Boolean,
    default: false,
  },
  order: {
    type: Object,
    default: null,
  },
  menuItems: {
    type: Array,
    default: () => [],
  },
  isSubmitting: {
    type: Boolean,
    default: false,
  },
  submitError: {
    type: String,
    default: '',
  },
})

const emit = defineEmits(['close', 'save', 'clear-error'])

const draftItems = ref([])
const adjustmentReason = ref('')
const selectedAddMenuId = ref('')
const localError = ref('')
let nextLineKey = 1

const menuMap = computed(() => {
  const map = new Map()
  for (const m of props.menuItems) {
    map.set(Number(m.id), m)
  }
  return map
})

const originalQtyByMenuId = computed(() => {
  const map = new Map()
  for (const it of props.order?.items || []) {
    const id = Number(it.id)
    map.set(id, (map.get(id) || 0) + Number(it.quantity || 0))
  }
  return map
})

const draftQtyByMenuId = computed(() => {
  const map = new Map()
  for (const it of draftItems.value) {
    const id = Number(it.menu_item_id)
    map.set(id, (map.get(id) || 0) + Number(it.quantity || 0))
  }
  return map
})

function getMaxTotalAllowed(menuId) {
  const liveMenu = menuMap.value.get(Number(menuId))
  const origQty = originalQtyByMenuId.value.get(Number(menuId)) || 0
  if (!liveMenu) return origQty
  const liveStock = liveMenu.isSoldOut ? 0 : Number(liveMenu.stock ?? 0)
  return origQty + liveStock
}

function getRemainingAddable(menuId) {
  const maxAllowed = getMaxTotalAllowed(menuId)
  const used = draftQtyByMenuId.value.get(Number(menuId)) || 0
  return Math.max(0, maxAllowed - used)
}

const addableMenuOptions = computed(() =>
  props.menuItems.map((m) => {
    const remaining = getRemainingAddable(m.id)
    return {
      ...m,
      remaining,
      disabled: remaining <= 0,
    }
  }),
)

const originalTotal = computed(() => {
  const val = Number(props.order?.total_amount ?? 0)
  return Number.isFinite(val) ? Math.round(val * 100) / 100 : 0
})

const draftTotal = computed(() => {
  const cents = draftItems.value.reduce(
    (sum, it) => sum + Math.round(Number(it.unit_price || 0) * 100) * Number(it.quantity || 0),
    0,
  )
  return cents / 100
})

const totalDelta = computed(() => Math.round((draftTotal.value - originalTotal.value) * 100) / 100)

const isPaymentAlreadyVerified = computed(() => props.order?.payment?.status === 'verified')

const displayedError = computed(() => localError.value || props.submitError)

function formatMoney(amount) {
  return Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

watch(
  () => [props.isOpen, props.order?.order_uuid],
  ([open]) => {
    if (open && props.order) {
      draftItems.value = (props.order.items || []).map((it) => ({
        key: nextLineKey++,
        menu_item_id: Number(it.id),
        name: it.name,
        unit_price: Number(it.unit_price ?? 0),
        quantity: Number(it.quantity ?? 1),
        custom_notes: it.custom_notes || '',
      }))
      adjustmentReason.value = ''
      selectedAddMenuId.value = ''
      localError.value = ''
    }
  },
)

function clearErrors() {
  localError.value = ''
  if (props.submitError) {
    emit('clear-error')
  }
}

function incrementLine(line) {
  clearErrors()
  if (getRemainingAddable(line.menu_item_id) <= 0) {
    localError.value = `No additional stock left for "${line.name}".`
    return
  }
  line.quantity += 1
}

function decrementLine(line) {
  clearErrors()
  if (line.quantity > 1) {
    line.quantity -= 1
  }
}

function removeLine(key) {
  clearErrors()
  if (draftItems.value.length <= 1) {
    localError.value = 'An order must have at least 1 item. Use Cancel Order instead.'
    return
  }
  draftItems.value = draftItems.value.filter((it) => it.key !== key)
}

function handleAddItem() {
  clearErrors()
  const menuId = Number(selectedAddMenuId.value)
  if (!menuId) return

  const menuItem = menuMap.value.get(menuId)
  if (!menuItem) return

  if (getRemainingAddable(menuId) <= 0) {
    localError.value = `"${menuItem.name}" has no remaining stock.`
    return
  }

  const existingNoNotes = draftItems.value.find(
    (it) => it.menu_item_id === menuId && !it.custom_notes.trim(),
  )
  if (existingNoNotes) {
    existingNoNotes.quantity += 1
  } else {
    draftItems.value.push({
      key: nextLineKey++,
      menu_item_id: menuId,
      name: menuItem.name,
      unit_price: Number(menuItem.price ?? 0),
      quantity: 1,
      custom_notes: '',
    })
  }
  selectedAddMenuId.value = ''
}

function handleSave() {
  if (!props.order || props.isSubmitting) return
  clearErrors()

  if (draftItems.value.length === 0) {
    localError.value = 'Order must contain at least 1 item.'
    return
  }

  emit('save', {
    orderUuid: props.order.order_uuid,
    items: draftItems.value.map((it) => ({
      menu_item_id: it.menu_item_id,
      quantity: it.quantity,
      custom_notes: it.custom_notes.trim(),
    })),
    reason: adjustmentReason.value.trim(),
  })
}
</script>

<template>
  <BaseModal
    :is-open="isOpen"
    :title="order ? `Edit Order Items — ${order.queue_number}` : 'Edit Order Items'"
    max-width="580px"
    @close="emit('close')"
  >
    <div v-if="order" class="edit-modal-content">
      <div class="summary-strip">
        <div class="strip-col">
          <span class="strip-label">Customer</span>
          <span class="strip-val customer-val">{{ order.customer_name }}</span>
        </div>
        <div class="strip-col text-right">
          <span class="strip-label">Original Total</span>
          <span class="strip-val tabular-nums">₱{{ formatMoney(originalTotal) }}</span>
        </div>
      </div>

      <BaseAlert
        v-if="isPaymentAlreadyVerified && totalDelta !== 0"
        variant="warning"
        title="Verified Payment Adjustment"
      >
        This order's payment is already verified.
        <template v-if="totalDelta > 0">
          Collect an additional <strong class="tabular-nums">₱{{ formatMoney(totalDelta) }}</strong>
          at the counter.
        </template>
        <template v-else>
          Refund
          <strong class="tabular-nums">₱{{ formatMoney(Math.abs(totalDelta)) }}</strong> at the
          counter.
        </template>
      </BaseAlert>

      <BaseAlert
        v-if="displayedError"
        variant="danger"
        :dismissible="true"
        @dismiss="clearErrors"
      >
        {{ displayedError }}
      </BaseAlert>

      <!-- Current Order Line Items -->
      <div class="items-editor-list">
        <div v-for="line in draftItems" :key="line.key" class="editor-line-card">
          <div class="line-top-row">
            <div class="line-info">
              <span class="line-name">{{ line.name }}</span>
              <span class="line-unit-price tabular-nums"
                >₱{{ formatMoney(line.unit_price) }} each</span
              >
            </div>

            <div class="line-controls">
              <div class="qty-stepper">
                <button
                  type="button"
                  class="stepper-btn touch-target-staff"
                  :disabled="line.quantity <= 1"
                  aria-label="Decrease quantity"
                  @click="decrementLine(line)"
                >
                  −
                </button>
                <span class="stepper-val tabular-nums">{{ line.quantity }}</span>
                <button
                  type="button"
                  class="stepper-btn touch-target-staff"
                  :disabled="getRemainingAddable(line.menu_item_id) <= 0"
                  aria-label="Increase quantity"
                  @click="incrementLine(line)"
                >
                  +
                </button>
              </div>

              <span class="line-subtotal tabular-nums">
                ₱{{ formatMoney(line.unit_price * line.quantity) }}
              </span>

              <button
                type="button"
                class="remove-line-btn touch-target-staff"
                :disabled="draftItems.length <= 1"
                :title="
                  draftItems.length <= 1
                    ? 'Order needs at least 1 item'
                    : 'Remove item from order'
                "
                aria-label="Remove item"
                @click="removeLine(line.key)"
              >
                &times;
              </button>
            </div>
          </div>

          <input
            v-model="line.custom_notes"
            type="text"
            maxlength="500"
            class="notes-input"
            placeholder="Optional note (e.g., Penge sabaw, Less rice)"
          />
        </div>
      </div>

      <!-- Add Menu Item Selector -->
      <div class="add-item-bar">
        <select
          v-model="selectedAddMenuId"
          class="add-select"
          aria-label="Select menu item to add"
        >
          <option value="">+ Add another menu item...</option>
          <option
            v-for="opt in addableMenuOptions"
            :key="opt.id"
            :value="opt.id"
            :disabled="opt.disabled"
          >
            {{ opt.name }} — ₱{{ formatMoney(opt.price) }} ({{
              opt.remaining > 0 ? `${opt.remaining} available` : 'Sold Out'
            }})
          </option>
        </select>
        <BaseButton
          variant="outline"
          size="md"
          class="touch-target-staff"
          :disabled="!selectedAddMenuId"
          @click="handleAddItem"
        >
          Add Item
        </BaseButton>
      </div>

      <!-- Optional Reason -->
      <div class="form-group">
        <label for="editOrderReason" class="field-label">Adjustment Note (Optional)</label>
        <input
          id="editOrderReason"
          v-model="adjustmentReason"
          type="text"
          maxlength="500"
          class="reason-input"
          placeholder="e.g., Customer swapped drink / Out of extra egg"
        />
      </div>

      <!-- Recalculated Total Bar -->
      <div class="new-total-bar">
        <div class="total-label-col">
          <span class="total-title">Updated Order Total</span>
          <span v-if="totalDelta !== 0" class="total-delta tabular-nums">
            {{ totalDelta > 0 ? '+' : '−' }}₱{{ formatMoney(Math.abs(totalDelta)) }} from original
          </span>
        </div>
        <span class="new-total-val tabular-nums">₱{{ formatMoney(draftTotal) }}</span>
      </div>
    </div>

    <template #footer>
      <div class="action-footer-group">
        <BaseButton
          variant="ghost"
          size="md"
          class="touch-target-staff"
          :disabled="isSubmitting"
          @click="emit('close')"
        >
          Cancel
        </BaseButton>
        <BaseButton
          variant="primary"
          size="md"
          class="touch-target-staff"
          :disabled="draftItems.length === 0 || isSubmitting"
          :loading="isSubmitting"
          @click="handleSave"
        >
          Save Order Changes
        </BaseButton>
      </div>
    </template>
  </BaseModal>
</template>

<style scoped>
.edit-modal-content {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.summary-strip {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-3);
  background-color: var(--color-bg-subtle);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-subtle);
}

.strip-col {
  min-width: 0;
}

.strip-label {
  display: block;
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  font-weight: 700;
  color: var(--color-text-secondary);
}

.strip-val {
  font-size: 15px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.customer-val {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.text-right {
  text-align: right;
  flex-shrink: 0;
}

.items-editor-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  max-height: 290px;
  overflow-y: auto;
  padding-right: 2px;
}

.editor-line-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-surface);
}

.line-top-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  flex-wrap: wrap;
}

.line-info {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}

.line-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.line-unit-price {
  font-size: 12px;
  color: var(--color-text-secondary);
}

.line-controls {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.qty-stepper {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md);
  background-color: var(--color-bg-subtle);
  overflow: hidden;
}

.stepper-btn {
  background: transparent;
  border: none;
  font-size: 18px;
  font-weight: 800;
  color: var(--color-text-primary);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition:
    background-color 120ms cubic-bezier(0.23, 1, 0.32, 1),
    transform 100ms cubic-bezier(0.23, 1, 0.32, 1);
}

.stepper-btn:active:not(:disabled) {
  transform: scale(0.92);
}

@media (hover: hover) and (pointer: fine) {
  .stepper-btn:hover:not(:disabled) {
    background-color: var(--color-border-default);
  }
}

.stepper-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.stepper-val {
  min-width: 28px;
  text-align: center;
  font-size: 14px;
  font-weight: 800;
  color: var(--color-text-primary);
}

.line-subtotal {
  min-width: 68px;
  text-align: right;
  font-size: 14px;
  font-weight: 800;
  color: var(--color-text-primary);
}

.remove-line-btn {
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  font-size: 20px;
  font-weight: 700;
  color: var(--status-danger-accent);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 120ms cubic-bezier(0.23, 1, 0.32, 1);
}

@media (hover: hover) and (pointer: fine) {
  .remove-line-btn:hover:not(:disabled) {
    background-color: var(--status-danger-bg);
  }
}

.remove-line-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.notes-input,
.reason-input,
.add-select {
  width: 100%;
  padding: 8px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-subtle);
  color: var(--color-text-primary);
  font-size: 13px;
  outline: none;
  transition:
    border-color 150ms cubic-bezier(0.23, 1, 0.32, 1),
    background-color 150ms cubic-bezier(0.23, 1, 0.32, 1);
}

.notes-input:focus,
.reason-input:focus,
.add-select:focus {
  border-color: var(--color-primary-base);
  background-color: var(--color-bg-surface);
}

.add-item-bar {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  flex-wrap: wrap;
}

.add-select {
  flex: 1;
  min-width: 200px;
  min-height: 48px;
  font-size: 14px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.new-total-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  background-color: var(--color-primary-subtle);
  border: 1px solid rgba(194, 65, 12, 0.25);
}

.total-label-col {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.total-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-primary-active);
}

.total-delta {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-secondary);
}

.new-total-val {
  font-size: 22px;
  font-weight: 900;
  color: var(--color-primary-base);
}

.action-footer-group {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: var(--space-2);
  width: 100%;
}
</style>
