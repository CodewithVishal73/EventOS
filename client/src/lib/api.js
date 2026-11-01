import axios from 'axios';

const baseURL = import.meta.env.VITE_API_URL
  ? `${import.meta.env.VITE_API_URL.replace(/\/+$/, '')}/api`
  : '/api';

const api = axios.create({ baseURL });

// Attach appropriate JWT token based on route namespace (strictly isolated)
api.interceptors.request.use((config) => {
  const inOrganizerPortal =
    typeof window !== 'undefined' &&
    Boolean(window.location.pathname && window.location.pathname.startsWith('/organizer'));

  const isOrganizerRoute =
    config.url?.startsWith('/organizer') ||
    config.url?.startsWith('/admin') ||
    config.url?.startsWith('organizer') ||
    config.url?.startsWith('admin');

  const useOrganizerToken = isOrganizerRoute || inOrganizerPortal;

  const token = useOrganizerToken
    ? (localStorage.getItem('eventos_organizer_token') || localStorage.getItem('eventos_token'))
    : localStorage.getItem('eventos_token');

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle 401 globally per audience namespace
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      const configUrl = err.config?.url || '';
      const inOrganizerPortal =
        typeof window !== 'undefined' &&
        Boolean(window.location.pathname && window.location.pathname.startsWith('/organizer'));
      const isOrganizerRoute =
        configUrl.includes('/organizer') ||
        configUrl.includes('/admin') ||
        inOrganizerPortal;

      if (isOrganizerRoute) {
        const hadToken = !!localStorage.getItem('eventos_organizer_token');
        localStorage.removeItem('eventos_organizer_token');
        localStorage.removeItem('eventos_organizer_user');
        if (hadToken && typeof window !== 'undefined' && (!window.location.pathname || !window.location.pathname.startsWith('/organizer/login'))) {
          window.location.replace('/organizer/login');
        }
      } else {
        const hadToken = !!localStorage.getItem('eventos_token');
        localStorage.removeItem('eventos_token');
        localStorage.removeItem('eventos_user');
        if (hadToken && typeof window !== 'undefined' && (!window.location.pathname || window.location.pathname !== '/login')) {
          window.location.replace('/login');
        }
      }
    }
    return Promise.reject(err);
  }
);

export default api;
