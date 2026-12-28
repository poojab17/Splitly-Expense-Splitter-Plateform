import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { getCurrentUser } from '../services/authService.js';
import {
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from '../services/tokenStorage.js';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => getStoredToken());
  const [isLoading, setIsLoading] = useState(() => Boolean(getStoredToken()));
  const [sessionError, setSessionError] = useState('');

  const clearSession = useCallback(() => {
    clearStoredToken();
    setToken(null);
    setUser(null);
    setSessionError('');
  }, []);

  const setSession = useCallback(({ user: nextUser, token: nextToken }) => {
    if (nextToken) {
      setStoredToken(nextToken);
      setToken(nextToken);
    }
    setUser(nextUser || null);
    setSessionError('');
    setIsLoading(false);
  }, []);

  const verifySession = useCallback(async (activeToken) => {
    const tokenToVerify = activeToken ?? getStoredToken();
    if (!tokenToVerify) {
      setUser(null);
      setToken(null);
      setSessionError('');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setSessionError('');

    try {
      const response = await getCurrentUser(tokenToVerify);
      const authenticatedUser = response?.data?.user;
      if (!authenticatedUser) {
        throw new Error('Could not load your profile details.');
      }
      setUser(authenticatedUser);
      setToken(tokenToVerify);
    } catch (error) {
      if (error?.status === 401) {
        clearStoredToken();
        setToken(null);
        setUser(null);
        setSessionError('');
      } else {
        setSessionError(error?.message || 'Unable to verify your session right now.');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    verifySession();
  }, [verifySession]);

  const value = useMemo(
    () => ({
      user,
      token,
      isLoading,
      isAuthenticated: Boolean(user && token),
      sessionError,
      setSession,
      logout: clearSession,
      refreshUser: () => verifySession(token),
    }),
    [user, token, isLoading, sessionError, setSession, clearSession, verifySession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
