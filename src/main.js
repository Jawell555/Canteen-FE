import './assets/tokens.css'
import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { initPreferences } from './composables/usePreferences'

initPreferences()

const PRELOAD_RELOAD_KEY = 'canteena_preload_reloaded'

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault()
  try {
    if (sessionStorage.getItem(PRELOAD_RELOAD_KEY)) {
      sessionStorage.removeItem(PRELOAD_RELOAD_KEY)
      return
    }
    sessionStorage.setItem(PRELOAD_RELOAD_KEY, '1')
  } catch {
    // Proceed with reload even if sessionStorage is unavailable
  }
  window.location.reload()
})

const app = createApp(App)

app.use(router)

router.isReady().then(() => {
  try {
    sessionStorage.removeItem(PRELOAD_RELOAD_KEY)
  } catch {
    // Ignore storage errors
  }
})

app.mount('#app')
