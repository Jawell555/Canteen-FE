import { ref, computed } from 'vue'
import { api, ApiError } from '../services/api'
import { useCart } from './useCart'
import { syncPreferencesFromUser } from './usePreferences'
import { resetNotificationsState } from './useNotifications'

// Shared module-level reactive state
const user = ref(JSON.parse(localStorage.getItem('canteena_user') || 'null'))
const token = ref(localStorage.getItem('canteena_token') || null)
const isLoading = ref(false)
const error = ref(null)
const isLoginModalOpen = ref(false)
const isRegisterModalOpen = ref(false)

if (typeof window !== 'undefined') {
  window.addEventListener('canteena:auth-expired', () => {
    user.value = null
    token.value = null
    error.value = 'Your session has expired. Please sign in again.'
  })
}

export function useAuth() {
  const isAuthenticated = computed(() => !!token.value)
  const role = computed(() => user.value?.role || 'guest')
  const isCustomer = computed(() => user.value?.role === 'customer')
  const isStaff = computed(() => ['staff', 'admin'].includes(user.value?.role))
  const isAdmin = computed(() => user.value?.role === 'admin')

  function openLoginModal() {
    isRegisterModalOpen.value = false
    isLoginModalOpen.value = true
  }

  function closeLoginModal() {
    isLoginModalOpen.value = false
  }

  function openRegisterModal() {
    isLoginModalOpen.value = false
    isRegisterModalOpen.value = true
  }

  function closeRegisterModal() {
    isRegisterModalOpen.value = false
  }

  /**
   * Set user session in state and localStorage
   */
  function setSession(userData, tokenString) {
    user.value = userData
    token.value = tokenString

    if (tokenString) {
      localStorage.setItem('canteena_token', tokenString)
    } else {
      localStorage.removeItem('canteena_token')
    }

    if (userData) {
      localStorage.setItem('canteena_user', JSON.stringify(userData))
      syncPreferencesFromUser(userData)
    } else {
      localStorage.removeItem('canteena_user')
      resetNotificationsState()
    }

    const { syncCartOnLogin, resetToGuestCart } = useCart()
    if (userData?.role === 'customer' && tokenString) {
      syncCartOnLogin()
    } else if (!userData) {
      resetToGuestCart()
    }
  }

  /**
   * Authenticate user with email and password
   */
  async function login({ email, password }) {
    isLoading.value = true
    error.value = null

    try {
      const response = await api.post('/auth/login', { email, password })
      const { user: userData, token: tokenString } = response.data
      setSession(userData, tokenString)
      return response.data
    } catch (err) {
      error.value = err.message || 'Login failed'
      throw err
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Send a 6-digit email OTP before completing customer registration
   */
  async function sendRegistrationOtp(registrationData) {
    isLoading.value = true
    error.value = null

    try {
      const response = await api.post('/auth/register/send-otp', registrationData)
      return response.data
    } catch (err) {
      error.value = err.message || 'Failed to send verification code'
      throw err
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Register a new customer account
   */
  async function register(registrationData) {
    isLoading.value = true
    error.value = null

    try {
      const response = await api.post('/auth/register', registrationData)
      if (response.data?.token) {
        setSession(response.data.user, response.data.token)
      }
      return response.data
    } catch (err) {
      error.value = err.message || 'Registration failed'
      throw err
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Sign out and clear active session
   */
  async function logout({ clearCartOnLogout = true } = {}) {
    isLoading.value = true
    try {
      if (token.value) {
        await api.post('/auth/logout').catch(() => {
          // Ignore network / unauthenticated error during logout
        })
      }
    } finally {
      setSession(null, null)
      if (clearCartOnLogout) {
        localStorage.removeItem('canteena_last_order')
        localStorage.removeItem('canteena_order_history')
      }
      isLoading.value = false
    }
  }

  function updateUser(userData) {
    user.value = userData

    if (userData) {
      localStorage.setItem('canteena_user', JSON.stringify(userData))
      syncPreferencesFromUser(userData)
    } else {
      localStorage.removeItem('canteena_user')
    }
  }

  /**
   * Send a password reset confirmation link to the user's email
   */
  async function forgotPassword(email) {
    isLoading.value = true
    error.value = null

    try {
      const response = await api.post('/auth/forgot-password', { email })
      return response.data
    } catch (err) {
      error.value = err.message || 'Failed to send password reset email'
      throw err
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Reset password using the emailed confirmation token
   */
  async function resetPassword({ token: resetToken, email, password, password_confirmation }) {
    isLoading.value = true
    error.value = null

    try {
      const response = await api.post('/auth/reset-password', {
        token: resetToken,
        email,
        password,
        password_confirmation,
      })
      return response.data
    } catch (err) {
      error.value = err.message || 'Failed to reset password'
      throw err
    } finally {
      isLoading.value = false
    }
  }

  /**
   * Fetch current authenticated user details from /auth/me
   */
  async function fetchUser() {
    if (!token.value) return null

    isLoading.value = true
    try {
      const response = await api.get('/auth/me')
      updateUser(response.data.user || response.data)
      return user.value
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setSession(null, null)
      }
      return null
    } finally {
      isLoading.value = false
    }
  }

  return {
    user,
    token,
    isLoading,
    error,
    isLoginModalOpen,
    isRegisterModalOpen,
    isAuthenticated,
    role,
    isCustomer,
    isStaff,
    isAdmin,
    openLoginModal,
    closeLoginModal,
    openRegisterModal,
    closeRegisterModal,
    login,
    sendRegistrationOtp,
    register,
    forgotPassword,
    resetPassword,
    logout,
    fetchUser,
    updateUser,
    setSession,
  }
}

export default useAuth
