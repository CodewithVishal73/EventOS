import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../lib/api';

const AuthContext = createContext(null);

let lastAuthMeTime = 0;
let lastOrgMeTime = 0;
const AUTH_VALIDATION_COOLDOWN = 10000;

export function AuthProvider({ children }) {
  // Attendee state
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('eventos_user'));
    } catch {
      return null;
    }
  });

  // Organizer state
  const [organizerUser, setOrganizerUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('eventos_organizer_user'));
    } catch {
      return null;
    }
  });

  const [loading, setLoading] = useState(true);

  // Validate active sessions on load
  useEffect(() => {
    const attendeeToken = localStorage.getItem('eventos_token');
    const orgToken = localStorage.getItem('eventos_organizer_token');

    const promises = [];

    const now = Date.now();
    const storedAuthTime = Number(sessionStorage.getItem('eventos_last_auth_check') || 0);
    const storedOrgTime = Number(sessionStorage.getItem('eventos_last_org_check') || 0);

    if (attendeeToken && (now - lastAuthMeTime > AUTH_VALIDATION_COOLDOWN) && (now - storedAuthTime > AUTH_VALIDATION_COOLDOWN)) {
      lastAuthMeTime = now;
      sessionStorage.setItem('eventos_last_auth_check', String(now));
      promises.push(
        api
          .get('/auth/me')
          .then((res) => {
            setUser(res.data.user);
            localStorage.setItem('eventos_user', JSON.stringify(res.data.user));
          })
          .catch(() => {
            localStorage.removeItem('eventos_token');
            localStorage.removeItem('eventos_user');
            setUser(null);
          })
      );
    }

    if (orgToken && (now - lastOrgMeTime > AUTH_VALIDATION_COOLDOWN) && (now - storedOrgTime > AUTH_VALIDATION_COOLDOWN)) {
      lastOrgMeTime = now;
      sessionStorage.setItem('eventos_last_org_check', String(now));
      promises.push(
        api
          .get('/organizer/auth/me')
          .then((res) => {
            setOrganizerUser(res.data.user);
            localStorage.setItem('eventos_organizer_user', JSON.stringify(res.data.user));
          })
          .catch(() => {
            localStorage.removeItem('eventos_organizer_token');
            localStorage.removeItem('eventos_organizer_user');
            setOrganizerUser(null);
          })
      );
    }

    Promise.allSettled(promises).finally(() => setLoading(false));
  }, []);

  // Attendee authentication
  const login = useCallback(async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    localStorage.setItem('eventos_token', res.data.token);
    localStorage.setItem('eventos_user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const register = useCallback(async (data) => {
    const res = await api.post('/auth/register', data);
    localStorage.setItem('eventos_token', res.data.token);
    localStorage.setItem('eventos_user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data;
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('eventos_token');
    localStorage.removeItem('eventos_user');
    setUser(null);
  }, []);

  // Attendee Google OAuth login
  const googleLogin = useCallback(async (tokenOrCredential) => {
    const payload = typeof tokenOrCredential === 'object' && tokenOrCredential !== null
      ? tokenOrCredential
      : typeof tokenOrCredential === 'string' && tokenOrCredential.includes('.')
        ? { credential: tokenOrCredential }
        : { access_token: tokenOrCredential };
    const res = await api.post('/auth/google', payload);
    localStorage.setItem('eventos_token', res.data.token);
    localStorage.setItem('eventos_user', JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  }, []);

  // Organizer authentication
  const organizerLogin = useCallback(async (email, password) => {
    const res = await api.post('/organizer/auth/login', { email, password });
    localStorage.setItem('eventos_organizer_token', res.data.token);
    localStorage.setItem('eventos_organizer_user', JSON.stringify(res.data.user));
    setOrganizerUser(res.data.user);
    return res.data.user;
  }, []);

  // Organizer Google OAuth login
  const organizerGoogleLogin = useCallback(async (tokenOrCredential) => {
    const payload = typeof tokenOrCredential === 'object' && tokenOrCredential !== null
      ? tokenOrCredential
      : typeof tokenOrCredential === 'string' && tokenOrCredential.includes('.')
        ? { credential: tokenOrCredential }
        : { access_token: tokenOrCredential };
    const res = await api.post('/organizer/auth/google', payload);
    localStorage.setItem('eventos_organizer_token', res.data.token);
    localStorage.setItem('eventos_organizer_user', JSON.stringify(res.data.user));
    setOrganizerUser(res.data.user);
    return res.data.user;
  }, []);

  const organizerLogout = useCallback(() => {
    localStorage.removeItem('eventos_organizer_token');
    localStorage.removeItem('eventos_organizer_user');
    setOrganizerUser(null);
  }, []);

  const setOrganizerFromInvite = useCallback((token, userDoc) => {
    localStorage.setItem('eventos_organizer_token', token);
    localStorage.setItem('eventos_organizer_user', JSON.stringify(userDoc));
    setOrganizerUser(userDoc);
  }, []);

  const isOrganizer = organizerUser?.role === 'organizer' || organizerUser?.role === 'admin' || user?.role === 'admin';
  const isAdmin = organizerUser?.role === 'admin' || user?.role === 'admin';
  const isAffiliated = Boolean(user?.college || organizerUser?.college);

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        organizerUser,
        setOrganizerUser,
        loading,
        login,
        register,
        logout,
        googleLogin,
        organizerLogin,
        organizerGoogleLogin,
        organizerLogout,
        setOrganizerFromInvite,
        isOrganizer,
        isAdmin,
        isAffiliated,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
};
