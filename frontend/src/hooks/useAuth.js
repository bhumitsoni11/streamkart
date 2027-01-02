import { useEffect } from 'react';
import useAuthStore from '../store/authStore';
import { onAuthChange } from '../firebase/auth';
import { syncFirebaseSession } from '../services/auth.service';

const useAuth = () => {
  const { user, isAuthenticated, loading, setLoading, logout } = useAuthStore();

  useEffect(() => {
    // Instant loading if we already have cached user data
    if (useAuthStore.getState().user) {
      setLoading(false);
    }

    const unsubscribe = onAuthChange(async (firebaseUser) => {
      if (firebaseUser) {
        try {
          await syncFirebaseSession(firebaseUser);
        } catch (error) {
          console.error('Auth sync error:', error);
        }
      } else {
        logout(); // Only logout if Firebase says we are definitely not logged in
      }
    });

    return () => unsubscribe();
  }, [setLoading, logout]);

  return { user, isAuthenticated, loading };
};

export default useAuth;
