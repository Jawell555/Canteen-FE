<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuth } from '../../composables/useAuth'
import { useNotifications } from '../../composables/useNotifications'
import { isImageUrl, resolveMediaUrl } from '../../services/media'
import LoginModal from './LoginModal.vue'
import RegisterModal from './RegisterModal.vue'
import canteenaLogo from '../../assets/canteena-logo.svg'

defineProps({
  cartCount: {
    type: Number,
    default: 0,
  },
})

defineEmits(['toggle-cart'])

const route = useRoute()
const router = useRouter()
const currentRouteName = computed(() => route.name)
const currentTab = computed(() => route.query.tab)
const {
  user,
  isAuthenticated,
  isAdmin,
  isLoginModalOpen,
  isRegisterModalOpen,
  openLoginModal: openAuthLoginModal,
  closeLoginModal,
  closeRegisterModal,
  logout,
} = useAuth()
const {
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
} = useNotifications()
const showCustomerNav = computed(() => user.value?.role !== 'staff' && !isAdmin.value)

const isMobileDrawerOpen = ref(false)
const isAccountMenuOpen = ref(false)
const isNotifPanelOpen = ref(false)
const navbarActionsRef = ref(null)

function toggleAccountMenu() {
  isNotifPanelOpen.value = false
  isAccountMenuOpen.value = !isAccountMenuOpen.value
}

function closeAccountMenu() {
  isAccountMenuOpen.value = false
}

function toggleNotifPanel() {
  isAccountMenuOpen.value = false
  isNotifPanelOpen.value = !isNotifPanelOpen.value
  if (isNotifPanelOpen.value) {
    fetchNotifications()
  }
}

function closeNotifPanel() {
  isNotifPanelOpen.value = false
}

async function handleNotificationClick(notif) {
  await markAsRead(notif.key)
  closeNotifPanel()
  if (notif.link) {
    router.push(notif.link)
  }
}

function handleDocumentClick(event) {
  if (navbarActionsRef.value && !navbarActionsRef.value.contains(event.target)) {
    isAccountMenuOpen.value = false
    isNotifPanelOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
  if (isAuthenticated.value) {
    startNotificationPolling()
  }
})

onUnmounted(() => {
  document.removeEventListener('click', handleDocumentClick)
  stopNotificationPolling()
})

watch(isAuthenticated, (authed) => {
  if (authed) {
    startNotificationPolling()
  } else {
    stopNotificationPolling()
    isNotifPanelOpen.value = false
  }
})

function toggleMobileDrawer() {
  isMobileDrawerOpen.value = !isMobileDrawerOpen.value
}

function closeMobileDrawer() {
  isMobileDrawerOpen.value = false
  isAccountMenuOpen.value = false
}

function openLoginModal() {
  closeMobileDrawer()
  openAuthLoginModal()
}

function switchToRegister() {
  isLoginModalOpen.value = false
  setTimeout(() => {
    isRegisterModalOpen.value = true
  }, 220)
}

function switchToLogin() {
  isRegisterModalOpen.value = false
  setTimeout(() => {
    isLoginModalOpen.value = true
  }, 220)
}

async function handleLogout() {
  closeMobileDrawer()
  await logout()
  router.push('/')
}

// Automatically close drawer when route changes
watch(
  () => router.currentRoute.value.fullPath,
  () => {
    closeMobileDrawer()
    closeAccountMenu()
    closeNotifPanel()
  },
)

// Prevent background scrolling when mobile drawer is open
watch(isMobileDrawerOpen, (isOpen) => {
  if (isOpen) {
    document.body.style.overflow = 'hidden'
  } else {
    document.body.style.overflow = ''
  }
})
</script>

<template>
  <header class="app-navbar" :class="{ 'is-admin-nav': isAdmin }">
    <div class="navbar-container">
      <div class="navbar-left">
        <!-- Mobile Hamburger Button (Touch target >= 44px) -->
        <button
          type="button"
          class="hamburger-btn"
          :aria-expanded="isMobileDrawerOpen"
          aria-label="Toggle navigation menu"
          @click="toggleMobileDrawer"
        >
          <span class="hamburger-icon" aria-hidden="true">
            <span class="bar"></span>
            <span class="bar"></span>
            <span class="bar"></span>
          </span>
        </button>

        <!-- Brand Link -->
        <router-link to="/" class="brand-link" @click="closeMobileDrawer">
          <img :src="canteenaLogo" alt="" width="32" height="32" class="brand-logo" />
          <div class="brand-text">
            <span class="brand-name">Canteena</span>
            <span class="brand-sub">Campus Bites</span>
          </div>
        </router-link>
      </div>

      <!-- Desktop Nav Links (> 640px) -->
      <nav class="nav-links desktop-nav" aria-label="Main Navigation">
        <template v-if="showCustomerNav">
          <router-link to="/" class="nav-link" :class="{ active: currentRouteName === 'menu' }">
            Menu
          </router-link>
          <router-link
            to="/orders"
            class="nav-link"
            :class="{ active: currentRouteName === 'orders' }"
          >
            Track Order
          </router-link>
        </template>

        <template v-else-if="user?.role === 'staff'">
          <router-link
            to="/staff"
            class="nav-link"
            :class="{ active: currentRouteName === 'staff' && currentTab !== 'menu' }"
          >
            Kitchen Queue
          </router-link>
          <router-link
            :to="{ path: '/staff', query: { tab: 'menu' } }"
            class="nav-link"
            :class="{ active: currentRouteName === 'staff' && currentTab === 'menu' }"
          >
            Menu
          </router-link>
        </template>

        <template v-else-if="isAdmin">
          <router-link
            :to="{ path: '/admin', query: { tab: 'menu' } }"
            class="nav-link"
            :class="{ active: currentRouteName === 'admin' && currentTab === 'menu' }"
          >
            Menu Management
          </router-link>
          <router-link
            to="/admin"
            class="nav-link"
            :class="{
              active: currentRouteName === 'admin' && (currentTab === 'reports' || !currentTab),
            }"
          >
            Reports
          </router-link>
          <router-link
            :to="{ path: '/admin', query: { tab: 'staff' } }"
            class="nav-link"
            :class="{ active: currentRouteName === 'admin' && currentTab === 'staff' }"
          >
            Staff
          </router-link>
          <router-link
            :to="{ path: '/admin', query: { tab: 'audit' } }"
            class="nav-link"
            :class="{ active: currentRouteName === 'admin' && currentTab === 'audit' }"
          >
            Audit Trail
          </router-link>
          <router-link
            :to="{ path: '/admin', query: { tab: 'reviews' } }"
            class="nav-link"
            :class="{ active: currentRouteName === 'admin' && currentTab === 'reviews' }"
          >
            Customer Reviews
          </router-link>
          <router-link
            :to="{ path: '/admin', query: { tab: 'inbox' } }"
            class="nav-link"
            :class="{ active: currentRouteName === 'admin' && currentTab === 'inbox' }"
          >
            Support &amp; Promos
          </router-link>
        </template>
      </nav>

      <div ref="navbarActionsRef" class="navbar-actions">
        <!-- NOTIFICATION BELL & PANEL (ALL AUTHENTICATED ROLES) -->
        <div v-if="isAuthenticated" class="notif-dropdown">
          <button
            type="button"
            class="notif-trigger-btn"
            :aria-expanded="isNotifPanelOpen"
            aria-haspopup="true"
            aria-label="Open notifications"
            @click="toggleNotifPanel"
          >
            <svg
              class="notif-bell-svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
              <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
            </svg>
            <span v-if="unreadCount > 0" class="notif-badge tabular-nums">
              {{ unreadCount > 99 ? '99+' : unreadCount }}
            </span>
          </button>

          <Transition name="dropdown">
            <div
              v-if="isNotifPanelOpen"
              class="notif-panel"
              role="region"
              aria-label="Notifications panel"
            >
              <div class="notif-panel-header">
                <div>
                  <strong>Notifications</strong>
                  <span v-if="unreadCount > 0" class="notif-unread-sub tabular-nums">
                    {{ unreadCount }} unread
                  </span>
                </div>
                <div class="notif-header-actions">
                  <button
                    v-if="unreadCount > 0"
                    type="button"
                    class="notif-link-btn"
                    @click="markAllAsRead"
                  >
                    Mark all read
                  </button>
                  <router-link
                    to="/settings#notifications"
                    class="notif-settings-link"
                    title="Notification Settings"
                    @click="closeNotifPanel"
                  >
                    ⚙️
                  </router-link>
                </div>
              </div>

              <div class="notif-filter-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  class="notif-tab"
                  :class="{ active: categoryFilter === 'all' }"
                  @click="categoryFilter = 'all'"
                >
                  All
                </button>
                <button
                  type="button"
                  role="tab"
                  class="notif-tab"
                  :class="{ active: categoryFilter === 'order_update' }"
                  @click="categoryFilter = 'order_update'"
                >
                  Order Updates
                </button>
                <button
                  type="button"
                  role="tab"
                  class="notif-tab"
                  :class="{ active: categoryFilter === 'promotions' }"
                  @click="categoryFilter = 'promotions'"
                >
                  Promos &amp; News
                </button>
              </div>

              <div class="notif-list">
                <div
                  v-if="!prefState.order_updates && !prefState.promotions"
                  class="notif-muted-banner"
                >
                  <p>Order &amp; promotion notifications are currently turned off in Settings.</p>
                  <router-link
                    to="/settings#notifications"
                    class="notif-link-btn"
                    @click="closeNotifPanel"
                  >
                    Manage Notification Settings →
                  </router-link>
                </div>
                <div
                  v-else-if="isLoadingNotifications && filteredNotifications.length === 0"
                  class="notif-empty"
                >
                  Loading notifications...
                </div>
                <div v-else-if="filteredNotifications.length === 0" class="notif-empty">
                  <template v-if="categoryFilter === 'order_update' && !prefState.order_updates">
                    Order Update notifications are turned off in Settings.
                  </template>
                  <template v-else-if="categoryFilter === 'promotions' && !prefState.promotions">
                    Promotions &amp; Announcements notifications are turned off in Settings.
                  </template>
                  <template v-else>No notifications yet.</template>
                </div>
                <button
                  v-else
                  v-for="notif in filteredNotifications"
                  :key="notif.key"
                  type="button"
                  class="notif-item"
                  :class="{ unread: !notif.is_read }"
                  @click="handleNotificationClick(notif)"
                >
                  <span class="notif-type-icon" aria-hidden="true">
                    {{
                      notif.category === 'order_update'
                        ? '🧾'
                        : notif.category === 'promotion'
                          ? '🎉'
                          : '📢'
                    }}
                  </span>
                  <div class="notif-item-body">
                    <div class="notif-item-title-row">
                      <span class="notif-item-title">{{ notif.title }}</span>
                      <span v-if="!notif.is_read" class="unread-dot" aria-hidden="true"></span>
                    </div>
                    <p class="notif-item-msg">{{ notif.message }}</p>
                    <time class="notif-item-time">{{ notif.formatted_time }}</time>
                  </div>
                </button>
              </div>
            </div>
          </Transition>
        </div>
        <!-- ACCOUNT DROPDOWN - LOGGED IN USERS -->
        <div v-if="isAuthenticated" class="account-dropdown">
          <button
            type="button"
            class="user-chip account-trigger"
            :aria-expanded="isAccountMenuOpen"
            aria-haspopup="true"
            @click="toggleAccountMenu"
          >
            <span class="user-role-badge" :class="user?.role">
              {{ user?.role }}
            </span>

            <span class="user-name-text">
              {{ user?.name?.split(' ')[0] }}
            </span>

            <span class="dropdown-arrow" :class="{ rotated: isAccountMenuOpen }"> ▾ </span>
          </button>

          <Transition name="dropdown">
            <div v-if="isAccountMenuOpen" class="account-menu">
              <div class="account-menu-header">
                <strong>{{ user?.name }}</strong>
                <span>{{ user?.email }}</span>
              </div>

              <div class="account-menu-divider"></div>

              <router-link to="/profile" class="account-menu-item" @click="closeAccountMenu">
                <span>👤</span>
                Profile
              </router-link>

              <router-link to="/settings" class="account-menu-item" @click="closeAccountMenu">
                <span>⚙️</span>
                Settings
              </router-link>

              <div class="account-menu-divider"></div>

              <button
                type="button"
                class="account-menu-item logout-menu-item"
                @click="handleLogout"
              >
                <span>↪</span>
                Logout
              </button>
            </div>
          </Transition>
        </div>

        <!-- SIGN IN - GUEST USERS -->
        <button v-else type="button" class="login-btn" @click="openLoginModal">Sign In</button>

        <button
          v-if="showCustomerNav"
          type="button"
          class="cart-btn"
          aria-label="Open shopping cart"
          @click="$emit('toggle-cart')"
        >
          <span class="cart-icon" aria-hidden="true">🛒</span>
          <span class="cart-label">Cart</span>
          <span v-if="cartCount > 0" class="cart-badge tabular-nums">
            {{ cartCount }}
          </span>
        </button>
      </div>
    </div>

    <!-- Mobile Slide-out Drawer (Impeccable & Taste Standard) -->
    <Teleport to="body">
      <Transition name="drawer-fade">
        <div
          v-if="isMobileDrawerOpen"
          class="drawer-backdrop"
          aria-modal="true"
          role="dialog"
          @click.self="closeMobileDrawer"
        >
          <aside class="drawer-panel">
            <header class="drawer-header">
              <div class="drawer-brand">
                <img :src="canteenaLogo" alt="" width="32" height="32" class="brand-logo" />
                <div class="brand-text">
                  <span class="brand-name">Canteena</span>
                  <span class="brand-sub">Campus Bites</span>
                </div>
              </div>
              <button
                type="button"
                class="drawer-close-btn"
                aria-label="Close navigation drawer"
                @click="closeMobileDrawer"
              >
                &times;
              </button>
            </header>

            <div class="drawer-content">
              <!-- Mobile Auth Status Banner -->
              <div v-if="isAuthenticated" class="drawer-user-info">
                <span class="drawer-avatar">
                  <img
                    v-if="isImageUrl(user?.profile_photo_url)"
                    :src="resolveMediaUrl(user?.profile_photo_url)"
                    :alt="`${user?.name || 'User'} profile photo`"
                    class="drawer-avatar-img"
                  />
                  <template v-else>👤</template>
                </span>
                <div class="drawer-user-meta">
                  <span class="drawer-user-name">{{ user?.name }}</span>
                  <span class="drawer-user-email">{{ user?.email }}</span>
                </div>
                <button type="button" class="drawer-logout-btn" @click="handleLogout">
                  Logout
                </button>
              </div>
              <div v-else class="drawer-signin-banner">
                <button type="button" class="drawer-signin-btn" @click="openLoginModal">
                  🔑 Sign In to Canteena
                </button>
              </div>

              <span class="drawer-section-label">Order & Account</span>

              <nav class="drawer-nav" aria-label="Mobile Main Navigation">
                <!-- Menu: Available to Guests and Customers -->
                <router-link
                  v-if="showCustomerNav"
                  to="/"
                  class="drawer-nav-item"
                  :class="{ active: currentRouteName === 'menu' }"
                  @click="closeMobileDrawer"
                >
                  <span class="nav-icon" aria-hidden="true">🍲</span>
                  <span>Today's Menu</span>
                </router-link>

                <!-- Track Order: Available to Guests and Customers -->
                <router-link
                  v-if="showCustomerNav"
                  to="/orders"
                  class="drawer-nav-item"
                  :class="{ active: currentRouteName === 'orders' }"
                  @click="closeMobileDrawer"
                >
                  <span class="nav-icon" aria-hidden="true">📋</span>
                  <span>Track Live Order</span>
                </router-link>

                <!-- Profile and Settings: Logged-in Users Only -->
                <template v-if="isAuthenticated">
                  <router-link
                    to="/profile"
                    class="drawer-nav-item"
                    :class="{ active: currentRouteName === 'profile' }"
                    @click="closeMobileDrawer"
                  >
                    <span class="nav-icon" aria-hidden="true">👤</span>
                    <span>My Profile & History</span>
                  </router-link>

                  <router-link
                    to="/settings"
                    class="drawer-nav-item"
                    :class="{ active: currentRouteName === 'settings' }"
                    @click="closeMobileDrawer"
                  >
                    <span class="nav-icon" aria-hidden="true">⚙️</span>
                    <span>Settings</span>
                  </router-link>
                </template>
              </nav>

              <template v-if="user?.role === 'staff' || isAdmin">
                <div class="drawer-divider"></div>
                <span class="drawer-section-label">Canteen Operations</span>
                <nav class="drawer-nav" aria-label="Mobile Staff Navigation">
                  <template v-if="user?.role === 'staff'">
                    <router-link
                      to="/staff"
                      class="drawer-nav-item staff-item"
                      :class="{ active: currentRouteName === 'staff' && currentTab !== 'menu' }"
                      @click="closeMobileDrawer"
                    >
                      <span class="nav-icon" aria-hidden="true">👨‍🍳</span>
                      <span>Kitchen Queue</span>
                    </router-link>
                    <router-link
                      :to="{ path: '/staff', query: { tab: 'menu' } }"
                      class="drawer-nav-item staff-item"
                      :class="{ active: currentRouteName === 'staff' && currentTab === 'menu' }"
                      @click="closeMobileDrawer"
                    >
                      <span class="nav-icon" aria-hidden="true">🍲</span>
                      <span>Menu</span>
                    </router-link>
                  </template>
                  <template v-else-if="isAdmin">
                    <router-link
                      :to="{ path: '/admin', query: { tab: 'menu' } }"
                      class="drawer-nav-item staff-item"
                      :class="{ active: currentRouteName === 'admin' && currentTab === 'menu' }"
                      @click="closeMobileDrawer"
                    >
                      <span class="nav-icon" aria-hidden="true">🍲</span>
                      <span>Menu Management</span>
                    </router-link>
                    <router-link
                      to="/admin"
                      class="drawer-nav-item staff-item"
                      :class="{
                        active:
                          currentRouteName === 'admin' && (currentTab === 'reports' || !currentTab),
                      }"
                      @click="closeMobileDrawer"
                    >
                      <span class="nav-icon" aria-hidden="true">📊</span>
                      <span>Reports</span>
                    </router-link>
                    <router-link
                      :to="{ path: '/admin', query: { tab: 'staff' } }"
                      class="drawer-nav-item staff-item"
                      :class="{ active: currentRouteName === 'admin' && currentTab === 'staff' }"
                      @click="closeMobileDrawer"
                    >
                      <span class="nav-icon" aria-hidden="true">👥</span>
                      <span>Staff</span>
                    </router-link>
                    <router-link
                      :to="{ path: '/admin', query: { tab: 'audit' } }"
                      class="drawer-nav-item staff-item"
                      :class="{ active: currentRouteName === 'admin' && currentTab === 'audit' }"
                      @click="closeMobileDrawer"
                    >
                      <span class="nav-icon" aria-hidden="true">📜</span>
                      <span>Audit Trail</span>
                    </router-link>
                    <router-link
                      :to="{ path: '/admin', query: { tab: 'reviews' } }"
                      class="drawer-nav-item staff-item"
                      :class="{ active: currentRouteName === 'admin' && currentTab === 'reviews' }"
                      @click="closeMobileDrawer"
                    >
                      <span class="nav-icon" aria-hidden="true">⭐</span>
                      <span>Customer Reviews</span>
                    </router-link>
                    <router-link
                      :to="{ path: '/admin', query: { tab: 'inbox' } }"
                      class="drawer-nav-item staff-item"
                      :class="{ active: currentRouteName === 'admin' && currentTab === 'inbox' }"
                      @click="closeMobileDrawer"
                    >
                      <span class="nav-icon" aria-hidden="true">📢</span>
                      <span>Support &amp; Promos</span>
                    </router-link>
                  </template>
                </nav>
              </template>
            </div>

            <footer class="drawer-footer">
              <span class="footer-canteen-note">Canteena v1.0 • Campus Ordering</span>
            </footer>
          </aside>
        </div>
      </Transition>
    </Teleport>

    <LoginModal
      :is-open="isLoginModalOpen"
      @close="closeLoginModal"
      @switch-to-register="switchToRegister"
    />
    <RegisterModal
      :is-open="isRegisterModalOpen"
      @close="closeRegisterModal"
      @switch-to-login="switchToLogin"
    />
  </header>
</template>

<style scoped>
/* ACCOUNT DROPDOWN */
.account-dropdown {
  position: relative;
  display: flex;
  align-items: center;
}

.account-trigger {
  cursor: pointer;
  font-family: inherit;
  min-height: 44px;
}

.dropdown-arrow {
  font-size: 12px;
  transition: transform 0.2s ease;
}

.dropdown-arrow.rotated {
  transform: rotate(180deg);
}

.account-menu {
  position: absolute;
  top: calc(100% + 12px);
  right: 0;
  width: 230px;
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-elevated);
  padding: 8px;
  z-index: 200;
}

.account-menu-header {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 12px;
  overflow: hidden;
}

.account-menu-header strong {
  font-size: 14px;
  color: var(--color-text-primary);
}

.account-menu-header span {
  font-size: 12px;
  color: var(--color-text-secondary);
  overflow-wrap: anywhere;
}

.account-menu-divider {
  height: 1px;
  background: var(--color-border-subtle);
  margin: 5px 0;
}

.account-menu-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 12px;
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text-primary);
  text-decoration: none;
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  text-align: left;
}

@media (hover: hover) and (pointer: fine) {
  .account-menu-item:hover {
    background: var(--color-bg-subtle);
    color: var(--color-primary-base);
  }

  .logout-menu-item:hover {
    background: #fee2e2;
    color: #b91c1c;
  }
}

.logout-menu-item {
  color: #dc2626;
}

/* DROPDOWN ANIMATION */
.dropdown-enter-active,
.dropdown-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}

.dropdown-enter-from,
.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

.app-navbar {
  position: sticky;
  top: 0;
  z-index: 50;
  background-color: var(--color-bg-elevated);
  border-bottom: 1px solid var(--color-border-subtle);
  box-shadow: var(--shadow-subtle);
  min-height: 64px;
  padding-top: env(safe-area-inset-top, 0px);
}

.navbar-container {
  max-width: 1200px;
  min-height: 64px;
  margin: 0 auto;
  padding: 0 var(--space-4);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.navbar-left {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
}

/* Mobile Hamburger Button */
.hamburger-btn {
  display: none;
  background: transparent;
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-md);
  padding: 8px;
  cursor: pointer;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  transition: all 0.15s ease;
}

.hamburger-btn:hover {
  background-color: var(--color-bg-subtle);
  border-color: var(--color-primary-base);
}

.hamburger-icon {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  width: 20px;
  height: 14px;
}

.bar {
  display: block;
  width: 100%;
  height: 2px;
  background-color: var(--color-text-primary);
  border-radius: 1px;
}

.brand-link {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  text-decoration: none;
  color: var(--color-text-primary);
}

.brand-logo {
  width: 32px;
  height: 32px;
  display: block;
  flex-shrink: 0;
  object-fit: contain;
  border-radius: 8px;
}

.brand-text {
  display: flex;
  flex-direction: column;
}

.brand-name {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--color-primary-base);
  line-height: 1.1;
}

.brand-sub {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--color-text-secondary);
  font-weight: 600;
}

.desktop-nav {
  display: flex;
  align-items: center;
  gap: var(--space-4);
}

.nav-link {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-secondary);
  text-decoration: none;
  padding: 8px 12px;
  border-radius: var(--radius-md);
  transition: all 0.15s ease;
}

.nav-link:hover {
  color: var(--color-primary-base);
  background-color: var(--color-bg-subtle);
}

.nav-link.active {
  color: var(--color-primary-base);
  background-color: var(--color-primary-subtle);
}

.staff-link {
  font-size: 13px;
  background-color: var(--color-bg-subtle);
}

.navbar-actions {
  display: flex;
  align-items: center;
  gap: var(--space-3);
}

.cart-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  border-radius: var(--radius-full);
  background-color: var(--color-primary-base);
  color: var(--color-text-inverse);
  border: none;
  font-weight: 600;
  font-size: 14px;
  cursor: pointer;
  box-shadow: var(--shadow-subtle);
  transition: background-color 0.15s ease;
  min-height: 44px;
}

@media (hover: hover) and (pointer: fine) {
  .cart-btn:hover {
    background-color: var(--color-primary-hover);
  }
}

.cart-icon {
  font-size: 16px;
}

.cart-badge {
  background-color: var(--color-bg-surface);
  color: var(--color-primary-base);
  font-size: 12px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: var(--radius-full);
  line-height: 1;
}

/* Mobile Side-out Drawer */
.drawer-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background-color: rgba(28, 25, 23, 0.55);
  backdrop-filter: blur(4px);
  display: flex;
}

.drawer-panel {
  width: 300px;
  max-width: 85vw;
  height: 100%;
  height: 100dvh;
  padding-top: env(safe-area-inset-top, 0px);
  padding-bottom: env(safe-area-inset-bottom, 0px);
  background-color: var(--color-bg-canvas);
  border-right: 1px solid var(--color-border-strong);
  box-shadow: var(--shadow-elevated);
  display: flex;
  flex-direction: column;
}

.drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-4) var(--space-6);
  border-bottom: 1px solid var(--color-border-subtle);
  background-color: var(--color-bg-surface);
}

.drawer-brand {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.drawer-close-btn {
  background: transparent;
  border: none;
  font-size: 28px;
  line-height: 1;
  color: var(--color-text-secondary);
  cursor: pointer;
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  min-width: 44px;
  min-height: 44px;
  display: flex;
  align-items: center;
  justify-content: center;
}

@media (hover: hover) and (pointer: fine) {
  .drawer-close-btn:hover {
    background-color: var(--color-bg-subtle);
    color: var(--color-text-primary);
  }
}

.drawer-content {
  padding: var(--space-6) var(--space-4);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  flex: 1;
  overflow-y: auto;
}

.drawer-section-label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-weight: 700;
  color: var(--color-text-muted);
  margin-bottom: var(--space-2);
  padding: 0 var(--space-2);
}

.drawer-nav {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.drawer-nav-item {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: 12px 14px;
  border-radius: var(--radius-md);
  text-decoration: none;
  color: var(--color-text-primary);
  font-size: 15px;
  font-weight: 600;
  transition: all 0.15s ease;
  min-height: 48px;
}

.drawer-nav-item:hover {
  background-color: var(--color-bg-subtle);
  color: var(--color-primary-base);
}

.drawer-nav-item.active {
  background-color: var(--color-primary-subtle);
  color: var(--color-primary-base);
  font-weight: 700;
}

.staff-item {
  background-color: rgba(0, 0, 0, 0.02);
}

.nav-icon {
  font-size: 18px;
}

.drawer-divider {
  height: 1px;
  background-color: var(--color-border-subtle);
  margin: var(--space-4) 0;
}

.drawer-footer {
  padding: var(--space-4);
  border-top: 1px solid var(--color-border-subtle);
  text-align: center;
  background-color: var(--color-bg-surface);
}

.footer-canteen-note {
  font-size: 11px;
  color: var(--color-text-muted);
  font-weight: 600;
}

/* Transitions */
.drawer-fade-enter-active,
.drawer-fade-leave-active {
  transition: opacity 0.25s ease;
}

.drawer-fade-enter-from,
.drawer-fade-leave-to {
  opacity: 0;
}

.drawer-fade-enter-active .drawer-panel,
.drawer-fade-leave-active .drawer-panel {
  transition: transform 0.25s cubic-bezier(0.16, 1, 0.3, 1);
}

.drawer-fade-enter-from .drawer-panel,
.drawer-fade-leave-to .drawer-panel {
  transform: translateX(-100%);
}

/* Auth in Navbar */
.auth-box {
  display: flex;
  align-items: center;
  gap: 8px;
}

.user-chip {
  display: flex;
  align-items: center;
  gap: 6px;
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-full);
  padding: 4px 10px 4px 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-primary);
}

.user-role-badge {
  text-transform: uppercase;
  font-size: 10px;
  font-weight: 800;
  padding: 2px 6px;
  border-radius: var(--radius-full);
  letter-spacing: 0.5px;
}

.user-role-badge.admin {
  background-color: #fee2e2;
  color: #991b1b;
}

.user-role-badge.staff {
  background-color: #e0f2fe;
  color: #0369a1;
}

.user-role-badge.customer {
  background-color: #dcfce7;
  color: #15803d;
}

.user-name-text {
  max-width: 90px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.logout-btn {
  background: transparent;
  border: 1px solid var(--color-border-default);
  color: var(--color-text-secondary);
  font-size: 13px;
  font-weight: 600;
  padding: 6px 12px;
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: all 0.15s ease;
  min-height: 36px;
}

.logout-btn:hover {
  background-color: #fee2e2;
  color: #b91c1c;
  border-color: #fca5a5;
}

.login-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background-color: transparent;
  border: 1.5px solid var(--color-primary-base);
  color: var(--color-primary-base);
  text-decoration: none;
  font-family: inherit;
  font-weight: 600;
  font-size: 14px;
  padding: 6px 14px;
  border-radius: var(--radius-full);
  min-height: 38px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.login-btn:hover {
  background-color: var(--color-primary-subtle);
  color: var(--color-primary-hover);
}

.drawer-user-info {
  display: flex;
  align-items: center;
  gap: 10px;
  background-color: var(--color-bg-surface);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  padding: 10px 12px;
  margin-bottom: var(--space-3);
}

.drawer-avatar {
  font-size: 20px;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
  background-color: var(--color-primary-subtle);
}

.drawer-avatar-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.drawer-user-meta {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.drawer-user-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--color-text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.drawer-user-email {
  font-size: 11px;
  color: var(--color-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.drawer-logout-btn {
  background: transparent;
  border: 1px solid var(--color-border-default);
  color: #b91c1c;
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.drawer-signin-banner {
  margin-bottom: var(--space-3);
}

.drawer-signin-btn {
  display: block;
  width: 100%;
  border: none;
  cursor: pointer;
  font-family: inherit;
  text-align: center;
  background-color: var(--color-primary-base);
  color: white;
  text-decoration: none;
  font-weight: 700;
  font-size: 14px;
  padding: 10px;
  border-radius: var(--radius-md);
}

/* Responsive Media Queries */
@media (max-width: 1024px) {
  .is-admin-nav .hamburger-btn {
    display: flex;
  }
  .is-admin-nav .desktop-nav {
    display: none;
  }
}

@media (max-width: 640px) {
  .account-dropdown {
    display: none;
  }
  .hamburger-btn {
    display: flex;
  }
  .desktop-nav {
    display: none;
  }
  .cart-label {
    display: none;
  }
  .auth-box {
    display: none;
  }
  .login-btn {
    display: none;
  }
}

/* NOTIFICATION BELL & PANEL */
.notif-dropdown {
  position: relative;
  display: flex;
  align-items: center;
}

.notif-trigger-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: var(--radius-full);
  border: 1px solid var(--color-border-default);
  background-color: var(--color-bg-surface);
  color: var(--color-text-primary);
  cursor: pointer;
}

@media (hover: hover) and (pointer: fine) {
  .notif-trigger-btn:hover {
    border-color: var(--color-primary-base);
    color: var(--color-primary-base);
  }
}

.notif-bell-svg {
  width: 19px;
  height: 19px;
}

.notif-badge {
  position: absolute;
  top: -4px;
  right: -4px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: var(--radius-full);
  background-color: var(--color-primary-base);
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--color-bg-surface);
}

.notif-panel {
  position: absolute;
  top: calc(100% + 12px);
  right: 0;
  width: 350px;
  max-width: calc(100vw - 24px);
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-elevated);
  z-index: 220;
  overflow: hidden;
}

@media (max-width: 480px) {
  .notif-panel {
    position: fixed;
    top: calc(64px + env(safe-area-inset-top, 0px) + 6px);
    left: 12px;
    right: 12px;
    width: auto;
    max-width: none;
  }
}

.notif-panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 14px;
  border-bottom: 1px solid var(--color-border-subtle);
}

.notif-panel-header strong {
  font-size: 14px;
  color: var(--color-text-primary);
}

.notif-unread-sub {
  margin-left: 6px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--color-primary-base);
}

.notif-header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.notif-link-btn {
  background: transparent;
  border: none;
  padding: 0;
  font-size: 12px;
  font-weight: 700;
  color: var(--color-primary-base);
  cursor: pointer;
  text-decoration: none;
}

.notif-settings-link {
  text-decoration: none;
  font-size: 14px;
}

.notif-filter-tabs {
  display: flex;
  gap: 4px;
  padding: 8px 12px;
  background-color: var(--color-bg-subtle);
  border-bottom: 1px solid var(--color-border-subtle);
}

.notif-tab {
  border: none;
  background: transparent;
  padding: 5px 10px;
  border-radius: var(--radius-full);
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-secondary);
  cursor: pointer;
}

.notif-tab.active {
  background-color: var(--color-bg-surface);
  color: var(--color-primary-base);
  box-shadow: var(--shadow-subtle);
}

.notif-list {
  max-height: 360px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}

.notif-item {
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 11px 14px;
  border: none;
  border-bottom: 1px solid var(--color-border-subtle);
  background: transparent;
  text-align: left;
  cursor: pointer;
  font-family: inherit;
}

.notif-item:hover {
  background-color: var(--color-bg-subtle);
}

.notif-item.unread {
  background-color: var(--color-primary-subtle);
}

.notif-type-icon {
  font-size: 18px;
  line-height: 1.2;
  flex-shrink: 0;
}

.notif-item-body {
  flex: 1;
  min-width: 0;
}

.notif-item-title-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}

.notif-item-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--color-text-primary);
}

.unread-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background-color: var(--color-primary-base);
  flex-shrink: 0;
}

.notif-item-msg {
  margin: 3px 0;
  font-size: 12px;
  color: var(--color-text-secondary);
  line-height: 1.4;
}

.notif-item-time {
  font-size: 11px;
  color: var(--color-text-muted);
}

.notif-empty,
.notif-muted-banner {
  padding: 20px 14px;
  text-align: center;
  font-size: 12.5px;
  color: var(--color-text-muted);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>
