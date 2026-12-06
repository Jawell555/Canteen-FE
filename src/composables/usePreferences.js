import { ref } from 'vue'
import { api } from '../services/api'

const STORAGE_KEY = 'canteena_preferences'

function readStoredPreferences() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')
  } catch {
    return {}
  }
}

function writeStoredPreferences(prefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
  } catch {
    // Ignore storage quota errors
  }
}

const initial = readStoredPreferences()

const orderNotifications = ref(initial.orderNotifications ?? true)
const promotionsNotifications = ref(initial.promotionsNotifications ?? true)
const darkMode = ref(initial.darkMode ?? false)
const isSavingPreferences = ref(false)

// Shared modal visibility for Help & Support, About Canteena, and FAQs (accessible across all routes/roles)
const isAboutModalOpen = ref(false)
const isHelpModalOpen = ref(false)
const isFaqModalOpen = ref(false)

function applyThemeToDocument(isDark) {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light'
  }
}

export function initPreferences() {
  applyThemeToDocument(darkMode.value)
}

export function syncPreferencesFromUser(userData) {
  if (!userData) return

  if (typeof userData.notify_order_updates === 'boolean') {
    orderNotifications.value = userData.notify_order_updates
  }
  if (typeof userData.notify_promotions === 'boolean') {
    promotionsNotifications.value = userData.notify_promotions
  }
  if (typeof userData.dark_mode === 'boolean') {
    darkMode.value = userData.dark_mode
  }

  writeStoredPreferences({
    orderNotifications: orderNotifications.value,
    promotionsNotifications: promotionsNotifications.value,
    darkMode: darkMode.value,
  })
  applyThemeToDocument(darkMode.value)
}

export function usePreferences() {
  async function savePreferences(
    partial = {},
    { isAuthenticated = false, onUserUpdated = null } = {},
  ) {
    if (typeof partial.orderNotifications === 'boolean') {
      orderNotifications.value = partial.orderNotifications
    }
    if (typeof partial.promotionsNotifications === 'boolean') {
      promotionsNotifications.value = partial.promotionsNotifications
    }
    if (typeof partial.darkMode === 'boolean') {
      darkMode.value = partial.darkMode
    }

    writeStoredPreferences({
      orderNotifications: orderNotifications.value,
      promotionsNotifications: promotionsNotifications.value,
      darkMode: darkMode.value,
    })
    applyThemeToDocument(darkMode.value)

    if (!isAuthenticated) {
      return null
    }

    isSavingPreferences.value = true
    try {
      const response = await api.patch('/profile/preferences', {
        notify_order_updates: orderNotifications.value,
        notify_promotions: promotionsNotifications.value,
        dark_mode: darkMode.value,
      })
      if (response?.data?.user && typeof onUserUpdated === 'function') {
        onUserUpdated(response.data.user)
      }
      return response?.data
    } finally {
      isSavingPreferences.value = false
    }
  }

  function openAboutModal() {
    isHelpModalOpen.value = false
    isFaqModalOpen.value = false
    isAboutModalOpen.value = true
  }

  function closeAboutModal() {
    isAboutModalOpen.value = false
  }

  function openHelpModal() {
    isAboutModalOpen.value = false
    isFaqModalOpen.value = false
    isHelpModalOpen.value = true
  }

  function closeHelpModal() {
    isHelpModalOpen.value = false
  }

  function openFaqModal() {
    isAboutModalOpen.value = false
    isHelpModalOpen.value = false
    isFaqModalOpen.value = true
  }

  function closeFaqModal() {
    isFaqModalOpen.value = false
  }

  return {
    orderNotifications,
    promotionsNotifications,
    darkMode,
    isSavingPreferences,
    isAboutModalOpen,
    isHelpModalOpen,
    isFaqModalOpen,
    initPreferences,
    syncPreferencesFromUser,
    savePreferences,
    openAboutModal,
    closeAboutModal,
    openHelpModal,
    closeHelpModal,
    openFaqModal,
    closeFaqModal,
  }
}
