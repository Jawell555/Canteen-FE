<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import AppNavbar from './components/common/AppNavbar.vue'
import AppFooter from './components/common/AppFooter.vue'
import CartDrawer from './components/common/CartDrawer.vue'
import AboutCanteenaModal from './components/common/AboutCanteenaModal.vue'
import HelpSupportModal from './components/common/HelpSupportModal.vue'
import FaqModal from './components/common/FaqModal.vue'
import { useCart } from './composables/useCart'
import { useAuth } from './composables/useAuth'
import { usePreferences } from './composables/usePreferences'

const route = useRoute()
const { itemCount, fetchServerCart } = useCart()
const { user, isAuthenticated, isCustomer, fetchUser } = useAuth()
const {
  isAboutModalOpen,
  isHelpModalOpen,
  isFaqModalOpen,
  closeAboutModal,
  closeHelpModal,
  closeFaqModal,
} = usePreferences()
const isCartDrawerOpen = ref(false)

const showCustomerFooter = computed(
  () => !['staff', 'admin'].includes(route.name) && !['staff', 'admin'].includes(user.value?.role),
)

const hasFloatingCartBar = computed(
  () => showCustomerFooter.value && route.name === 'menu' && itemCount.value > 0,
)

function handleToggleCart() {
  isCartDrawerOpen.value = !isCartDrawerOpen.value
}

onMounted(async () => {
  if (isAuthenticated.value) {
    const tasks = [fetchUser()]
    if (isCustomer.value) {
      tasks.push(fetchServerCart())
    }
    await Promise.all(tasks)
  }
})
</script>

<template>
  <div class="app-layout" :class="{ 'has-floating-cart-bar': hasFloatingCartBar }">
    <AppNavbar :cart-count="itemCount" @toggle-cart="handleToggleCart" />
    <CartDrawer :is-open="isCartDrawerOpen" @close="isCartDrawerOpen = false" />

    <main class="main-content">
      <router-view />
    </main>

    <AppFooter v-if="showCustomerFooter" />
    <AboutCanteenaModal :is-open="isAboutModalOpen" @close="closeAboutModal" />
    <HelpSupportModal :is-open="isHelpModalOpen" @close="closeHelpModal" />
    <FaqModal :is-open="isFaqModalOpen" @close="closeFaqModal" />
  </div>
</template>

<style scoped>
.app-layout {
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  background-color: var(--color-bg-canvas);
}

.app-layout.has-floating-cart-bar {
  padding-bottom: calc(76px + env(safe-area-inset-bottom, 0px));
}

.main-content {
  flex: 1;
  min-width: 0;
}
</style>
