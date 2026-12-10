<script setup>
import { usePreferences } from '../../composables/usePreferences'
import canteenaLogo from '../../assets/canteena-logo.svg'

const { openAboutModal, openHelpModal, openFaqModal } = usePreferences()
</script>

<template>
  <footer class="app-footer">
    <div class="footer-container">
      <div class="footer-grid">
        <!-- A. Branding -->
        <div class="footer-brand-col">
          <router-link to="/" class="footer-brand-link">
            <img
              :src="canteenaLogo"
              alt=""
              width="34"
              height="34"
              class="footer-brand-logo"
            />
            <div class="footer-brand-text">
              <span class="footer-brand-name">Canteena</span>
              <span class="footer-brand-sub">Campus Bites</span>
            </div>
          </router-link>
          <p class="footer-tagline">Your convenient campus canteen ordering experience.</p>
        </div>

        <!-- B. Quick Links -->
        <nav class="footer-nav-col" aria-label="Footer Quick Links">
          <h2 class="footer-heading">Quick Links</h2>
          <ul class="footer-links">
            <li>
              <router-link to="/" class="footer-link">Home / Menu</router-link>
            </li>
            <li>
              <router-link to="/orders" class="footer-link">Track Order</router-link>
            </li>
            <li>
              <router-link to="/profile" class="footer-link">My Profile</router-link>
            </li>
          </ul>
        </nav>

        <!-- C. Information -->
        <nav class="footer-nav-col" aria-label="Footer Information">
          <h2 class="footer-heading">Information</h2>
          <ul class="footer-links">
            <li>
              <button type="button" class="footer-link footer-link-btn" @click="openAboutModal">
                About Canteena
              </button>
            </li>
            <li>
              <button type="button" class="footer-link footer-link-btn" @click="openHelpModal">
                Help &amp; Support
              </button>
            </li>
            <li>
              <button type="button" class="footer-link footer-link-btn" @click="openFaqModal">
                FAQs
              </button>
            </li>
          </ul>
        </nav>

        <!-- D. Canteen Hours & Location -->
        <div class="footer-info-col">
          <h2 class="footer-heading">Canteen Hours &amp; Location</h2>
          <div class="footer-details">
            <div class="footer-detail-item">
              <span class="footer-detail-label">Operating Hours</span>
              <span class="footer-detail-value">Mon–Fri • School Break &amp; Lunch Hours</span>
            </div>
            <div class="footer-detail-item">
              <span class="footer-detail-label">Location</span>
              <span class="footer-detail-value"
                >School Campus Canteen (Online &amp; Counter Pickup)</span
              >
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Copyright -->
    <div class="footer-bottom">
      <p class="footer-copyright">© 2026 Canteena. All rights reserved.</p>
    </div>
  </footer>
</template>

<style scoped>
.app-footer {
  background-color: #4a1c0e;
  background-color: color-mix(in srgb, var(--color-primary-active) 62%, #1c1917);
  color: var(--color-text-inverse);
  border-top: 3px solid var(--color-primary-base);
  padding-bottom: env(safe-area-inset-bottom, 0px);
}

:global(:root[data-theme='dark']) .app-footer {
  background-color: #162032;
  border-top: 2px solid var(--color-primary-base);
}

.footer-container {
  max-width: 1200px;
  margin: 0 auto;
  padding: var(--space-8) var(--space-4) var(--space-6);
}

.footer-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.25fr);
  gap: var(--space-8);
  align-items: start;
}

.footer-brand-col {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.footer-brand-link {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  text-decoration: none;
  color: var(--color-text-inverse);
  width: fit-content;
}

.footer-brand-logo {
  width: 34px;
  height: 34px;
  display: block;
  flex-shrink: 0;
  object-fit: contain;
  border-radius: 8px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25);
}

.footer-brand-text {
  display: flex;
  flex-direction: column;
}

.footer-brand-name {
  font-size: 18px;
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--color-text-inverse);
  line-height: 1.1;
}

.footer-brand-sub {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #fed7aa;
  font-weight: 600;
}

.footer-tagline {
  font-size: 14px;
  line-height: 1.5;
  color: rgba(253, 251, 247, 0.85);
  max-width: 320px;
  margin: 0;
}

.footer-nav-col {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.footer-heading {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #fed7aa;
  margin: 0;
}

.footer-links {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: 0;
  margin: 0;
}

.footer-link {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  font-size: 14px;
  font-weight: 500;
  color: rgba(253, 251, 247, 0.88);
  text-decoration: none;
  padding: 6px 0;
  transition:
    color 0.15s ease,
    transform 0.15s ease;
}

@media (hover: hover) and (pointer: fine) {
  .footer-link:hover {
    color: var(--color-text-inverse);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
}

.footer-link-btn {
  background: transparent;
  border: none;
  cursor: pointer;
  font-family: inherit;
  text-align: left;
}

.footer-info-col {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.footer-details {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.footer-detail-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.footer-detail-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--color-text-inverse);
}

.footer-detail-value {
  font-size: 13px;
  line-height: 1.45;
  color: rgba(253, 251, 247, 0.78);
  overflow-wrap: anywhere;
}

.footer-bottom {
  width: 100%;
  padding: var(--space-4);
  border-top: 1px solid rgba(255, 255, 255, 0.14);
  text-align: center;
}

.footer-copyright {
  font-size: 13px;
  color: rgba(253, 251, 247, 0.8);
  margin: 0;
}

@media (max-width: 900px) {
  .footer-grid {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: var(--space-6);
  }
}

@media (max-width: 640px) {
  .footer-container {
    padding: var(--space-6) var(--space-4);
  }

  .footer-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-5);
  }
}
</style>
