import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from '../composables/useAuth'

/**
 * Default landing route for each user role when redirected from an unauthorized path.
 */
const ROLE_HOME_PATHS = {
  guest: '/',
  customer: '/',
  staff: '/staff',
  admin: '/admin',
}

/**
 * Application routes.
 *
 * Route `meta` options:
 * - `title`: Document title applied after navigation passes guards.
 * - `requiresAuth`: Blocks unauthenticated guests (redirects to `/`).
 * - `allowGuestPortal`: Lets unauthenticated guests visit `/staff` or `/admin` so the
 *   wrapper view can render the portal login screen, while still blocking mismatched logged-in roles.
 * - `allowedRoles`: Roles permitted to access the route once evaluated.
 */
const routes = [
  // Public & Customer Storefront Routes (blocked for logged-in staff/admin)
  {
    path: '/',
    name: 'menu',
    component: () => import('../views/CustomerMenuView.vue'),
    meta: {
      title: 'Menu — Canteena',
      allowedRoles: ['guest', 'customer'],
    },
  },
  {
    path: '/checkout',
    name: 'checkout',
    component: () => import('../views/CheckoutView.vue'),
    meta: {
      title: 'Checkout — Canteena',
      allowedRoles: ['guest', 'customer'],
    },
  },
  {
    path: '/orders/:id?',
    name: 'orders',
    component: () => import('../views/OrderStatusView.vue'),
    meta: {
      title: 'Order Status — Canteena',
      allowedRoles: ['guest', 'customer'],
    },
  },

  // Shared Authenticated Account Routes (customer, staff, and admin)
  {
    path: '/profile',
    name: 'profile',
    component: () => import('../views/CustomerProfileView.vue'),
    meta: {
      title: 'My Profile & History — Canteena',
      requiresAuth: true,
      allowedRoles: ['customer', 'staff', 'admin'],
    },
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('../views/SettingsView.vue'),
    meta: {
      title: 'Settings — Canteena',
      requiresAuth: true,
      allowedRoles: ['customer', 'staff', 'admin'],
    },
  },

  // Password Recovery Route (accessible via emailed reset link with ?token=&email=)
  {
    path: '/reset-password',
    name: 'reset-password',
    component: () => import('../views/ResetPasswordView.vue'),
    meta: {
      title: 'Reset Password — Canteena',
      allowedRoles: ['guest', 'customer', 'staff', 'admin'],
    },
  },

  // Role-Gated Operational Portals (guests see portal LoginView; wrong roles redirect home)
  {
    path: '/staff',
    name: 'staff',
    component: () => import('../views/StaffView.vue'),
    meta: {
      title: 'Kitchen Queue — Canteena Staff',
      allowGuestPortal: true,
      allowedRoles: ['staff'],
    },
  },
  {
    path: '/admin',
    name: 'admin',
    component: () => import('../views/AdminView.vue'),
    meta: {
      title: 'Management — Canteena Admin',
      allowGuestPortal: true,
      allowedRoles: ['admin'],
    },
  },

  // Catch-all fallback: sends unknown URLs to `/`, which beforeEach routes by role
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

/**
 * Global role-based navigation guard.
 * Enforces `requiresAuth`, `allowGuestPortal`, and `allowedRoles` before updating document title.
 */
router.beforeEach((to) => {
  const { isAuthenticated, role } = useAuth()
  const activeRole = isAuthenticated.value ? role.value : 'guest'
  const homePath = ROLE_HOME_PATHS[activeRole] || '/'
  const allowedRoles = to.meta.allowedRoles

  // Block unauthenticated users from auth-only routes like /profile and /settings
  if (to.meta.requiresAuth && !isAuthenticated.value) {
    return { path: '/' }
  }

  // Allow guests onto /staff and /admin so StaffView/AdminView can render LoginView
  if (!isAuthenticated.value && to.meta.allowGuestPortal) {
    if (to.meta.title) {
      document.title = to.meta.title
    }
    return
  }

  // Redirect users whose role is not permitted on this route to their role's home path
  if (Array.isArray(allowedRoles) && !allowedRoles.includes(activeRole)) {
    if (to.path !== homePath) {
      return { path: homePath }
    }
    return { path: '/' }
  }

  if (to.meta.title) {
    document.title = to.meta.title
  }
})

// Session key used to ensure stale-chunk reloads happen at most once per navigation path
const CHUNK_RELOAD_KEY = 'canteena_chunk_reload_path'

/**
 * Detect dynamic ES module / CSS preload failures caused by stale cached HTML after a deploy.
 */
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

/**
 * Recover once via hard navigation when a lazy-loaded route chunk no longer exists on the server.
 */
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

/**
 * Clear the chunk-reload guard once a navigation succeeds cleanly.
 */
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
