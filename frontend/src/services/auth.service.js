import { apiGet, apiPost, apiPut } from './api';
import useAuthStore from '../store/authStore';

export const registerUser = (data) => apiPost('/auth/register', data);
export const loginUser = () => apiPost('/auth/login', {});
export const getMe = () => apiGet('/auth/me');
export const updateProfile = (data) => apiPut('/auth/profile', data);
export const updateFCMToken = (fcmToken) => apiPut('/auth/fcm-token', { fcmToken });
export const sendVerificationEmail = () => apiPost('/auth/send-verification', {});
export const requestPasswordReset = (email) => apiPost('/auth/send-password-reset', { email });
export const becomeSeller = () => apiPut('/auth/become-seller', {});

let inFlightSync = null;
let inFlightUid = null;

/**
 * Ensures Firebase ID token and MongoDB user profile are synced into authStore
 * before callers navigate into ProtectedRoute screens.
 */
export const syncFirebaseSession = async (firebaseUser, forceRefresh = false) => {
  if (!firebaseUser) return null;

  if (inFlightSync && inFlightUid === firebaseUser.uid && !forceRefresh) {
    return inFlightSync;
  }

  inFlightUid = firebaseUser.uid;
  inFlightSync = (async () => {
    const store = useAuthStore.getState();
    if (!store.user) {
      store.setLoading(true);
    }

    try {
      const token = await firebaseUser.getIdToken(forceRefresh);
      useAuthStore.getState().setToken(token);
      const response = await loginUser();
      const syncedUser = response?.data || null;
      useAuthStore.getState().setUser(syncedUser);
      return syncedUser;
    } catch (error) {
      useAuthStore.getState().setLoading(false);
      throw error;
    } finally {
      if (inFlightUid === firebaseUser.uid) {
        inFlightSync = null;
        inFlightUid = null;
      }
    }
  })();

  return inFlightSync;
};
