import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from '../composables/useAuth'

const routes = [
  {
    path: '/',
    name: 'menu',
    component: () => import('../views/CustomerMenuView.vue'),
    meta: { title: 'Menu — Canteena' },
  },
  {
    path: '/checkout',
    name: 'checkout',
    component: () => import('../views/CheckoutView.vue'),
    meta: { title: 'Checkout — Canteena' },
  },
  {
    path: '/orders/:id?',
    name: 'orders',
    component: () => import('../views/OrderStatusView.vue'),
    meta: { title: 'Order Status — Canteena' },
  },
  {
    path: '/profile',
    name: 'profile',
    component: () => import('../views/CustomerProfileView.vue'),
    meta: { title: 'My Profile & History — Canteena', requiresAuth: true },
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('../views/SettingsView.vue'),
    meta: { title: 'Settings — Canteena' },
  },
  {
    path: '/reset-password',
    name: 'reset-password',
    component: () => import('../views/ResetPasswordView.vue'),
    meta: { title: 'Reset Password — Canteena' },
  },
  {
    path: '/staff',
    name: 'staff',
    component: () => import('../views/StaffView.vue'),
    meta: { title: 'Kitchen Queue — Canteena Staff', requiresAuth: true, role: 'staff' },
  },
  {
    path: '/admin',
    name: 'admin',
    component: () => import('../views/AdminView.vue'),
    meta: { title: 'Management — Canteena Admin', requiresAuth: true, role: 'admin' },
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior() {
    return { top: 0 }
  },
})

router.beforeEach((to) => {
  if (to.name === 'profile') {
    const { isAuthenticated } = useAuth()
    if (!isAuthenticated.value) {
      return { path: '/' }
    }
  }

  if (to.meta.title) {
    document.title = to.meta.title
  }
})

const CHUNK_RELOAD_KEY = 'canteena_chunk_reload_path'

function isChunkLoadError(error) {
  const message = error?.message || ''
  return (
    error?.name === 'ChunkLoadError' ||
    message.includes('Failed to fetch dynamically imported module') ||
    message.includes('Importing a module script failed') ||
    message.includes('error loading dynamically imported module') ||
    message.includes('Unable to preload CSS')
  )
}

router.onError((error, to) => {
  if (!isChunkLoadError(error)) return

  const targetPath = to?.fullPath || window.location.pathname + window.location.search
  try {
    if (sessionStorage.getItem(CHUNK_RELOAD_KEY) === targetPath) {
      sessionStorage.removeItem(CHUNK_RELOAD_KEY)
      return
    }
    sessionStorage.setItem(CHUNK_RELOAD_KEY, targetPath)
  } catch {
    // Proceed with reload even if sessionStorage is unavailable
  }

  window.location.assign(targetPath)
})

router.afterEach((to) => {
  try {
    if (sessionStorage.getItem(CHUNK_RELOAD_KEY) === to.fullPath) {
      sessionStorage.removeItem(CHUNK_RELOAD_KEY)
    }
  } catch {
    // Ignore storage errors
  }
})

export default router
