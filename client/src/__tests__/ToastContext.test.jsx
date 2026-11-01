import { describe, it, expect } from 'vitest';
import { renderHook, act, render, screen } from '@testing-library/react';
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
    expect(result.current.toast).toBeUndefined();
  });

  it('deduplicates identical error messages within deduplication window and displays count badge', () => {
    function TestComponent() {
      const toast = useToast();
      return (
        <div>
          <button onClick={() => toast.error('Failed to load zones')}>Trigger Error</button>
        </div>
      );
    }

    render(
      <ToastProvider>
        <TestComponent />
      </ToastProvider>
    );

    const btn = screen.getByText('Trigger Error');
    act(() => {
      btn.click();
      btn.click();
      btn.click();
    });

    // Should only have 1 toast card in DOM
    const toastCards = screen.getAllByText('Failed to load zones');
    expect(toastCards.length).toBe(1);

    // Should have a count badge ×3
    expect(screen.getByText('×3')).toBeDefined();
  });

  it('enforces maximum toast stack cap (MAX_TOASTS = 3)', () => {
    function MultiToastComponent() {
      const toast = useToast();
      return (
        <div>
          <button onClick={() => {
            toast.info('Message 1');
            toast.info('Message 2');
            toast.info('Message 3');
            toast.info('Message 4');
            toast.info('Message 5');
          }}>Trigger 5 Different</button>
        </div>
      );
    }

    render(
      <ToastProvider>
        <MultiToastComponent />
      </ToastProvider>
    );

    act(() => {
      screen.getByText('Trigger 5 Different').click();
    });

    // Should cap at 3 most recent toasts
    expect(screen.queryByText('Message 1')).toBeNull();
    expect(screen.queryByText('Message 2')).toBeNull();
    expect(screen.getByText('Message 3')).toBeDefined();
    expect(screen.getByText('Message 4')).toBeDefined();
    expect(screen.getByText('Message 5')).toBeDefined();
  });
});
