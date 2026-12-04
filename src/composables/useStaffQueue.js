import { ref, computed, onMounted, onUnmounted } from 'vue'
import { api } from '../services/api'

const ITEM_EMOJIS = {
  'Chicken Adobo with Rice': '🍗',
  'Chicken Inasal with Rice': '🍗',
  'Pork Sinigang with Rice': '🍲',
  'Toasted Ham & Cheese': '🥪',
  'Lumpiang Shanghai (6 pcs)': '🥢',
  'Crispy Turon (2 pcs)': '🍌',
  Tapsilog: '🍳',
  'Chilled Calamansi Juice': '🧃',
  'Iced Calamansi Juice': '🧃',
  "Sago't Gulaman": '🧋',
}

export function useStaffQueue() {
  const orders = ref([])
  const menuItems = ref([])
  const isLoading = ref(true)
  const isLoadingMenu = ref(true)
  const isPolling = ref(true)
  const actionError = ref('')
  let pollTimer = null
  let isFetchingOrders = false
  let activePollIntervalMs = 5000

  function clearActionError() {
    actionError.value = ''
  }

  function setActionError(err, fallback) {
    actionError.value = err?.message || fallback
  }

  const pendingOrders = computed(() => orders.value.filter((o) => o.status === 'pending'))
  const preparingOrders = computed(() => orders.value.filter((o) => o.status === 'preparing'))
  const readyOrders = computed(() => orders.value.filter((o) => o.status === 'ready'))

  const counts = computed(() => ({
    pending: pendingOrders.value.length,
    preparing: preparingOrders.value.length,
    ready: readyOrders.value.length,
  }))

  /**
   * Fetch menu items for rush hour Sold-Out toggle
   */
  async function fetchMenuItems({ initial = false } = {}) {
    if (initial) {
      isLoadingMenu.value = true
    }
    try {
      const response = await api.get('/menu/items')
      const items = response.data?.items || []
      menuItems.value = items.map((i) => ({
        id: i.id,
        name: i.name,
        emoji: ITEM_EMOJIS[i.name] || '🍽️',
        stock: i.current_stock ?? i.daily_stock_limit ?? 0,
        isSoldOut: Boolean(i.is_sold_out || i.current_stock <= 0),
      }))
    } catch {
      // Keep current list empty/unchanged on network or auth error
    } finally {
      isLoadingMenu.value = false
    }
  }

  /**
   * Fetch active queue from backend with in-flight deduplication
   */
  async function fetchOrders({ initial = false } = {}) {
    if (isFetchingOrders) return
    isFetchingOrders = true
    if (initial) {
      isLoading.value = true
    }
    try {
      const response = await api.get('/staff/orders', { skipDedup: true })
      if (Array.isArray(response.data?.orders)) {
        orders.value = response.data.orders
      }
    } catch {
      // Keep current state on network or auth error
    } finally {
      isFetchingOrders = false
      isLoading.value = false
    }
  }

  /**
   * Advance order to next status: pending -> preparing -> ready -> completed
   */
  async function advanceOrderStatus(orderUuid, nextStatus) {
    const order = orders.value.find((o) => o.order_uuid === orderUuid)
    if (!order) return

    clearActionError()
    const previousStatus = order.status
    order.status = nextStatus

    try {
      await api.patch(`/staff/orders/${orderUuid}/status`, { status: nextStatus })
    } catch (err) {
      order.status = previousStatus
      setActionError(err, 'Failed to update order status. Please refresh and try again.')
      fetchOrders()
    }
  }

  /**
   * Confirm GCash or Cash at counter payment and start cooking
   */
  async function confirmPayment(orderUuid, cashReceived = null) {
    const order = orders.value.find((o) => o.order_uuid === orderUuid)
    if (!order) return

    clearActionError()
    const prevPaymentStatus = order.payment?.status
    const prevOrderStatus = order.status
    const prevCashReceived = order.payment?.cash_received
    const prevChangeAmount = order.payment?.change_amount

    order.payment.status = 'verified'
    order.status = 'preparing'
    if (cashReceived !== null && Number.isFinite(Number(cashReceived))) {
      const received = Number(cashReceived)
      order.payment.cash_received = received
      order.payment.change_amount = Math.max(
        0,
        Number((received - Number(order.total_amount || 0)).toFixed(2)),
      )
    }

    try {
      const payload = {
        action: 'verify',
        payment_method: order.payment.method,
      }
      if (cashReceived !== null && Number.isFinite(Number(cashReceived))) {
        payload.cash_received = Number(cashReceived)
      }
      await api.post(`/staff/orders/${orderUuid}/verify-payment`, payload)
    } catch (err) {
      order.payment.status = prevPaymentStatus
      order.status = prevOrderStatus
      order.payment.cash_received = prevCashReceived
      order.payment.change_amount = prevChangeAmount
      setActionError(err, 'Failed to verify payment. Order state was restored.')
      fetchOrders()
    }
  }

  /**
   * Reject invalid GCash proof or void order with reason
   */
  async function rejectPayment(orderUuid, reason = 'Invalid payment proof') {
    const order = orders.value.find((o) => o.order_uuid === orderUuid)
    if (!order) return

    clearActionError()
    const prevOrders = [...orders.value]
    orders.value = orders.value.filter((o) => o.order_uuid !== orderUuid)

    try {
      await api.post(`/staff/orders/${orderUuid}/verify-payment`, {
        action: 'reject',
        reason,
      })
      await fetchMenuItems()
    } catch (err) {
      orders.value = prevOrders
      setActionError(err, 'Failed to reject payment. Order state was restored.')
      fetchOrders()
    }
  }

  /**
   * Quick toggle sold-out status of a menu item during peak rush
   */
  async function toggleSoldOut(itemId) {
    const item = menuItems.value.find((i) => i.id === itemId)
    if (!item) return

    clearActionError()
    const prevSoldOut = item.isSoldOut
    item.isSoldOut = !item.isSoldOut

    try {
      await api.patch(`/staff/menu/${itemId}/toggle-sold-out`, {
        is_sold_out: item.isSoldOut,
      })
    } catch (err) {
      item.isSoldOut = prevSoldOut
      setActionError(err, 'Failed to update item availability.')
    }
  }

  /**
   * Cancel order with reason and release inventory hold
   */
  async function cancelOrder(orderUuid, reason = 'Cancelled by kitchen staff') {
    clearActionError()
    const prevOrders = [...orders.value]
    orders.value = orders.value.filter((o) => o.order_uuid !== orderUuid)
    try {
      await api.post(`/staff/orders/${orderUuid}/cancel`, { reason })
      await fetchMenuItems()
    } catch (err) {
      orders.value = prevOrders
      setActionError(err, 'Failed to cancel order. Please refresh and try again.')
      fetchOrders()
    }
  }

  function startPolling(intervalMs = 5000) {
    stopPolling()
    activePollIntervalMs = intervalMs
    isPolling.value = true
    pollTimer = setInterval(() => {
      if (!document.hidden) {
        fetchOrders()
      }
    }, intervalMs)
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
    isPolling.value = false
  }

  function handleVisibilityChange() {
    if (!document.hidden && isPolling.value) {
      fetchOrders()
    }
  }

  onMounted(() => {
    fetchOrders({ initial: true })
    fetchMenuItems({ initial: true })
    startPolling(activePollIntervalMs)
    document.addEventListener('visibilitychange', handleVisibilityChange)
  })

  onUnmounted(() => {
    stopPolling()
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  })

  return {
    orders,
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
    fetchOrders,
    advanceOrderStatus,
    confirmPayment,
    rejectPayment,
    cancelOrder,
    toggleSoldOut,
    startPolling,
    stopPolling,
  }
}

export default useStaffQueue
