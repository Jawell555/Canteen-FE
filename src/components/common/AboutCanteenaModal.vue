<script setup>
import BaseModal from './BaseModal.vue'
import BaseButton from './BaseButton.vue'
import canteenaLogo from '../../assets/canteena-logo.svg'

defineProps({
  isOpen: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['close'])

const objectives = [
  'Provide customers with an accessible online menu showing available food and beverage items.',
  'Allow customers to place orders, select quantities, and see their total payment upfront.',
  'Help canteen staff monitor and manage incoming orders efficiently via a real-time queue.',
  'Provide administrators with tools for managing menu items, transactions, sales, and inventory.',
  'Improve order accuracy and reduce confusion during busy canteen break hours.',
  'Let customers submit feedback ratings and reviews after completing their orders.',
]

const teamMembers = [
  'Alatiit, Jian Karlo',
  'Andal, Arabella Mae',
  'De Torres, Gabriel',
  'Reyes, Ryza Faye',
  'San Lorenzo, John Ruell',
  'Santos, Dacs Allen',
  'Tuazon, Jazmine Rei',
]
</script>

<template>
  <BaseModal
    :is-open="isOpen"
    title="About Canteena — School Canteen Ordering System"
    max-width="640px"
    @close="emit('close')"
  >
    <div class="about-body">
      <div class="about-hero">
        <div class="about-brand-row">
          <img :src="canteenaLogo" alt="" width="40" height="40" class="about-logo" />
          <div>
            <h3 class="about-heading">Canteena: Campus Bites</h3>
            <p class="about-sub">Centralized School Canteen Online Ordering &amp; Queue System</p>
          </div>
        </div>
        <p class="about-desc">
          Canteena improves the daily campus food ordering experience by replacing congested
          face-to-face lines with an organized web-based ordering flow. Customers can browse live
          menu availability, customize items, choose GCash or Counter Cash payment, track their
          daily queue number, save receipts, and submit order feedback.
        </p>
      </div>

      <section class="about-section">
        <h4 class="about-section-title">System Objectives</h4>
        <ul class="about-list">
          <li v-for="(item, idx) in objectives" :key="idx">{{ item }}</li>
        </ul>
      </section>

      <section class="about-section">
        <h4 class="about-section-title">User Roles &amp; Capabilities</h4>
        <div class="roles-grid">
          <div class="role-card">
            <strong>Students &amp; Customers</strong>
            <p>
              Browse categorized menus, customize cart orders (guest or registered), receive queue
              numbers, track status updates, download/print receipts, save favorites, and rate
              completed meals.
            </p>
          </div>
          <div class="role-card">
            <strong>Canteen Staff</strong>
            <p>
              Monitor incoming orders on a live kitchen queue, update order progress, verify GCash
              and counter cash payments (with sukli calculation), adjust active orders, and toggle
              sold-out items.
            </p>
          </div>
          <div class="role-card">
            <strong>Administrators</strong>
            <p>
              Manage menu items, categories, daily stock resets, staff accounts, transaction &amp;
              audit logs, customer reviews, announcements, support tickets, and daily/weekly/monthly
              sales reports.
            </p>
          </div>
        </div>
      </section>

      <section class="about-section">
        <h4 class="about-section-title">Technology Stack</h4>
        <div class="stack-pills">
          <span class="stack-pill">Vue.js 3</span>
          <span class="stack-pill">Laravel (PHP) + Sanctum</span>
          <span class="stack-pill">Neon PostgreSQL</span>
          <span class="stack-pill">Cloudflare Pages</span>
          <span class="stack-pill">Render</span>
          <span class="stack-pill">Cloudinary</span>
          <span class="stack-pill">Mailjet SMTP</span>
        </div>
      </section>

      <section class="about-section team-box">
        <div class="team-meta">
          <div>
            <h4 class="about-section-title">Project Team — Group 6 (BSIT 3-2)</h4>
          </div>
        </div>
        <div class="team-grid">
          <span v-for="member in teamMembers" :key="member" class="team-chip">{{ member }}</span>
        </div>
      </section>
    </div>

    <template #footer>
      <BaseButton variant="primary" size="md" @click="emit('close')">Close</BaseButton>
    </template>
  </BaseModal>
</template>

<style scoped>
.about-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  color: var(--color-text-primary);
}

.about-hero {
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  padding: var(--space-4);
}

.about-brand-row {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  margin-bottom: var(--space-2);
}

.about-logo {
  width: 40px;
  height: 40px;
  display: block;
  flex-shrink: 0;
  object-fit: contain;
  border-radius: 10px;
}

.about-heading {
  margin: 0;
  font-size: 16px;
  font-weight: 800;
  color: var(--color-text-primary);
}

.about-sub {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--color-primary-base);
}

.about-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--color-text-secondary);
}

.about-section-title {
  margin: 0 0 var(--space-2) 0;
  font-size: 13px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--color-text-primary);
}

.about-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 13px;
  color: var(--color-text-secondary);
}

.roles-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(170px, 100%), 1fr));
  gap: var(--space-3);
}

.role-card {
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-md);
  padding: var(--space-3);
  font-size: 12.5px;
  color: var(--color-text-secondary);
}

.role-card strong {
  display: block;
  margin-bottom: 4px;
  color: var(--color-text-primary);
  font-size: 13px;
}

.role-card p {
  margin: 0;
  line-height: 1.45;
}

.stack-pills,
.team-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.stack-pill,
.team-chip {
  padding: 4px 10px;
  border-radius: var(--radius-full);
  background-color: var(--color-bg-subtle);
  border: 1px solid var(--color-border-default);
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-primary);
}

.team-box {
  border-top: 1px solid var(--color-border-subtle);
  padding-top: var(--space-3);
}
</style>
