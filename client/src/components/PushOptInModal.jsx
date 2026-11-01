import React, { useState } from 'react';
import api from '../lib/api';
import { subscribeUserToPush, isIOS, isStandalone } from '../lib/push';
import { useToast } from '../context/ToastContext';

export default function PushOptInModal({ isOpen, onClose, onSubscribed }) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  if (!isOpen) return null;

  const handleEnablePush = async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const result = await subscribeUserToPush(api);
      if (result.ok) {
        toast.success('Push Enabled!', 'You will receive schedule changes and urgent event alerts.');
        if (onSubscribed) onSubscribed();
        onClose();
      } else {
        setErrorMessage(result.error || 'Failed to enable push notifications');
      }
    } catch (err) {
      setErrorMessage(err.message || 'An unexpected error occurred');
    } finally {
      setLoading(false);
    }
  };

  const showIosTip = isIOS() && !isStandalone();

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(4px)',
        padding: '1rem',
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          maxWidth: '460px',
          width: '100%',
          padding: '2rem',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
          textAlign: 'center',
        }}
      >
        <div style={{ fontSize: '3rem', marginBottom: '0.75rem' }}>🔔</div>

        <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.5rem' }}>
          Stay Updated with Event Alerts
        </h3>

        <p style={{ fontSize: '0.88rem', color: '#64748b', lineHeight: 1.5, marginBottom: '1.25rem' }}>
          Enable Web Push notifications to receive live updates when session venues change, schedules shift, or campus organizers broadcast urgent safety announcements.
        </p>

        {showIosTip && (
          <div
            style={{
              background: '#f0f9ff',
              border: '1px solid #bae6fd',
              borderRadius: '8px',
              padding: '10px 14px',
              fontSize: '0.8rem',
              color: '#0369a1',
              textAlign: 'left',
              marginBottom: '1.25rem',
            }}
          >
            📱 <strong>iOS Notice:</strong> Apple Safari requires EventOS to be added to your Home Screen before push notifications can be enabled (tap <strong>Share ⎋</strong> → <strong>Add to Home Screen ⊞</strong>).
          </div>
        )}

        {errorMessage && (
          <div
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '8px',
              padding: '8px 12px',
              fontSize: '0.8rem',
              color: '#b91c1c',
              marginBottom: '1.25rem',
            }}
          >
            {errorMessage}
          </div>
        )}

        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onClose}
            disabled={loading}
          >
            Not Now
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleEnablePush}
            disabled={loading}
          >
            {loading ? 'Enabling...' : 'Enable Notifications'}
          </button>
        </div>
      </div>
    </div>
  );
}

