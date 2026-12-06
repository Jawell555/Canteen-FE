import { ref, computed } from 'vue'
import { api } from '../services/api'

const notifications = ref([])
const unreadCount = ref(0)
const isLoadingNotifications = ref(false)
const categoryFilter = ref('all') // 'all' | 'order_update' | 'promotions'
const prefState = ref({ order_updates: true, promotions: true })

let pollTimer = null
let activeController = null

export function resetNotificationsState() {
  notifications.value = []
  unreadCount.value = 0
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

export function useNotifications() {
  const filteredNotifications = computed(() => {
    if (categoryFilter.value === 'order_update') {
      return notifications.value.filter((n) => n.category === 'order_update')
    }
    if (categoryFilter.value === 'promotions') {
      return notifications.value.filter((n) => ['promotion', 'announcement'].includes(n.category))
    }
    return notifications.value
  })

  async function fetchNotifications() {
    const token = localStorage.getItem('canteena_token')
    if (!token) {
      resetNotificationsState()
      return
    }

    if (activeController) {
      activeController.abort()
    }
    const controller = new AbortController()
    activeController = controller

    isLoadingNotifications.value = true
    try {
      const res = await api.get('/notifications', {
        skipDedup: true,
        signal: controller.signal,
      })
      if (controller.signal.aborted) return

      notifications.value = Array.isArray(res?.data?.notifications) ? res.data.notifications : []
      unreadCount.value = Number(res?.data?.unread_count ?? 0)
      if (res?.data?.preferences) {
        prefState.value = {
          order_updates: Boolean(res.data.preferences.order_updates),
          promotions: Boolean(res.data.preferences.promotions),
        }
      }
    } catch {
      if (controller.signal.aborted) return
    } finally {
      if (activeController === controller) {
        activeController = null
        isLoadingNotifications.value = false
      }
    }
  }

  async function markAsRead(key) {
    if (!key) return
    const target = notifications.value.find((n) => n.key === key)
    if (target && !target.is_read) {
      target.is_read = true
      unreadCount.value = Math.max(0, unreadCount.value - 1)
    }
    try {
      await api.post('/notifications/read', { key })
    } catch {
      // Ignore silent read sync error
    }
  }

  async function markAllAsRead() {
    const unreadKeys = notifications.value.filter((n) => !n.is_read).map((n) => n.key)
    if (unreadKeys.length === 0) return

    notifications.value = notifications.value.map((n) => ({ ...n, is_read: true }))
    unreadCount.value = 0

    try {
      await api.post('/notifications/read', { keys: unreadKeys })
    } catch {
      // Re-fetch on next poll if failed
    }
  }

  function startNotificationPolling(intervalMs = 20000) {
    fetchNotifications()
    if (pollTimer) clearInterval(pollTimer)
    pollTimer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchNotifications()
      }
    }, intervalMs)
  }

  function stopNotificationPolling() {
    if (pollTimer) {
      clearInterval(pollTimer)
      pollTimer = null
    }
  }

  return {
    notifications,
    filteredNotifications,
    unreadCount,
    isLoadingNotifications,
    categoryFilter,
    prefState,
    fetchNotifications,
    markAsRead,
    markAllAsRead,
    startNotificationPolling,
    stopNotificationPolling,
  }
}
