import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import React from 'react';
import { ToastProvider, useToast } from '../context/ToastContext';

describe('ToastContext contract', () => {
  it('useToast() returns the toast object with success, error, warning, info methods', () => {
    const wrapper = ({ children }) => <ToastProvider>{children}</ToastProvider>;
    const { result } = renderHook(() => useToast(), { wrapper });

    expect(result.current).toBeDefined();
    expect(typeof result.current.success).toBe('function');
    expect(typeof result.current.error).toBe('function');
    expect(typeof result.current.warning).toBe('function');
    expect(typeof result.current.info).toBe('function');
    // Important: result.current is NOT { toast: ... }
    expect(result.current.toast).toBeUndefined();
  });
});
