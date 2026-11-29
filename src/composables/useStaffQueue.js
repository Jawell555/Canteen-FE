import { ref, computed, onMounted, onUnmounted } from 'vue'
import { api } from '../services/api'

const ITEM_EMOJIS = {
  'Chicken Adobo with Rice': '🍗',
  'Chicken Inasal with Rice': '🍗',
  'Pork Sinigang with Rice': '🍲',
  'Toasted Ham & Cheese': '🥪',
  'Lumpiang Shanghai (6 pcs)': '🥢',
  'Crispy Turon (2 pcs)': '🍌',
  'Tapsilog': '🍳',
  'Chilled Calamansi Juice': '🧃',
  'Iced Calamansi Juice': '🧃',
  'Sago\'t Gulaman': '🧋',
}

export function useStaffQueue() {
  const orders = ref([])
  const menuItems = ref([])
  const isLoading = ref(true)
  const isLoadingMenu = ref(true)
  const isPolling = ref(true)
  let pollTimer = null
  let isFetchingOrders = false
  let activePollIntervalMs = 5000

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

    order.status = nextStatus

    try {
      await api.patch(`/staff/orders/${orderUuid}/status`, { status: nextStatus })
    } catch {
      // Keep optimistic UI update
    }
  }

  /**
   * Confirm GCash or Cash at counter payment and start cooking
   */
  async function confirmPayment(orderUuid) {
    const order = orders.value.find((o) => o.order_uuid === orderUuid)
    if (!order) return

    order.payment.status = 'verified'
    order.status = 'preparing'

    try {
      await api.post(`/staff/orders/${orderUuid}/verify-payment`, {
        action: 'verify',
        payment_method: order.payment.method,
      })
    } catch {
      // Optimistic local update
    }
  }

  /**
   * Reject invalid GCash proof or void order with reason
   */
  async function rejectPayment(orderUuid, reason = 'Invalid payment proof') {
    const order = orders.value.find((o) => o.order_uuid === orderUuid)
    if (!order) return

    orders.value = orders.value.filter((o) => o.order_uuid !== orderUuid)

    try {
      await api.post(`/staff/orders/${orderUuid}/verify-payment`, {
        action: 'reject',
        reason,
      })
    } catch {
      // Optimistic local update
    }
  }

  /**
   * Quick toggle sold-out status of a menu item during peak rush
   */
  async function toggleSoldOut(itemId) {
    const item = menuItems.value.find((i) => i.id === itemId)
    if (!item) return

    item.isSoldOut = !item.isSoldOut

    try {
      await api.patch(`/staff/menu/${itemId}/toggle-sold-out`, {
        is_sold_out: item.isSoldOut,
      })
    } catch {
      // Optimistic local update
    }
  }

  /**
   * Cancel order with reason and release inventory hold
   */
  async function cancelOrder(orderUuid, reason = 'Cancelled by kitchen staff') {
    const prevOrders = [...orders.value]
    orders.value = orders.value.filter((o) => o.order_uuid !== orderUuid)
    try {
      await api.post(`/staff/orders/${orderUuid}/cancel`, { reason })
      await fetchMenuItems()
    } catch {
      orders.value = prevOrders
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

