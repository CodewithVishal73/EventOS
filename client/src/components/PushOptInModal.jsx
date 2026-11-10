import { useState } from 'react';
import { Bell } from 'lucide-react';
import api from '../lib/api';
import { subscribeUserToPush, isIOS, isStandalone } from '../lib/push';
import { useToast } from '../context/ToastContext';
import Button from '../ui/Button';
import styles from './PushOptInModal.module.css';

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
        toast.success('Push Enabled', 'You will receive schedule changes and urgent event alerts.');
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
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-labelledby="push-optin-title">
      <div className={styles.modal}>
        <div className={styles.iconCircle}>
          <Bell size={24} strokeWidth={2} />
        </div>

        <h3 id="push-optin-title" className={styles.title}>
          Stay Updated with Event Alerts
        </h3>

        <p className={styles.description}>
          Enable Web Push notifications to receive live updates when session venues change, schedules shift, or campus organizers broadcast urgent safety announcements.
        </p>

        {showIosTip && (
          <div className={styles.iosNotice}>
            <strong>iOS Notice:</strong> Apple Safari requires EventOS to be added to your Home Screen before push notifications can be enabled (tap Share → Add to Home Screen).
          </div>
        )}

        {errorMessage && (
          <div className={styles.error} role="alert">
            {errorMessage}
          </div>
        )}

        <div className={styles.actions}>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onClose}
            disabled={loading}
          >
            Not Now
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={handleEnablePush}
            loading={loading}
          >
            Enable Notifications
          </Button>
        </div>
      </div>
    </div>
  );
}
