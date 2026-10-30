import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import api from '../lib/api';

describe('API 401 response interceptor', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    localStorage.clear();
    delete window.location;
    window.location = { replace: vi.fn(), href: '' };
  });

  afterEach(() => {
    window.location = originalLocation;
    vi.restoreAllMocks();
  });

  it('redirects to /login and clears storage when token was present (expired session)', async () => {
    localStorage.setItem('eventos_token', 'mock-token');
    localStorage.setItem('eventos_user', JSON.stringify({ name: 'Test' }));

    const error401 = { response: { status: 401 } };
    // Get the response error interceptor handler
    const responseInterceptor = api.interceptors.response.handlers[0];

    await expect(responseInterceptor.rejected(error401)).rejects.toEqual(error401);

    expect(localStorage.getItem('eventos_token')).toBeNull();
    expect(localStorage.getItem('eventos_user')).toBeNull();
    expect(window.location.replace).toHaveBeenCalledWith('/login');
  });

  it('does NOT redirect when visitor was unauthenticated (no token in storage)', async () => {
    const error401 = { response: { status: 401 } };
    const responseInterceptor = api.interceptors.response.handlers[0];

    await expect(responseInterceptor.rejected(error401)).rejects.toEqual(error401);

    expect(window.location.replace).not.toHaveBeenCalled();
  });
});

