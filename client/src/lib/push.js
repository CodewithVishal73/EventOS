/**
 * Web Push notification helper utilities for EventOS
 */

export function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

export function isIOS() {
  if (typeof window === 'undefined') return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

export function isStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.navigator?.standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches
  );
}

export async function getExistingPushSubscription() {
  if (!isPushSupported()) return null;
  try {
    const reg = await navigator.serviceWorker.ready;
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function subscribeUserToPush(api) {
  if (!isPushSupported()) {
    return { ok: false, error: 'Push notifications are not supported in this browser' };
  }

  // iOS Safari requires PWA to be installed on home screen for Web Push
  if (isIOS() && !isStandalone()) {
    return {
      ok: false,
      isIOSPrompt: true,
      error: 'On iOS, push notifications require adding EventOS to your Home Screen first (Share → Add to Home Screen).',
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return { ok: false, error: 'Notification permission was denied.' };
    }

    // Fetch VAPID public key from backend
    const keyRes = await api.get('/me/notifications/vapid-public-key');
    const vapidPublicKey = keyRes.data?.data?.vapidPublicKey;

    if (!vapidPublicKey) {
      return {
        ok: false,
        disabled: true,
        error: 'Web Push is disabled in this environment (VAPID key not configured).',
      };
    }

    const reg = await navigator.serviceWorker.ready;
    let subscription = await reg.pushManager.getSubscription();

    if (!subscription) {
      const convertedKey = urlBase64ToUint8Array(vapidPublicKey);
      subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: convertedKey,
      });
    }

    // Sync subscription payload with backend
    const subJson = subscription.toJSON();
    await api.post('/me/notifications/push-subscription', {
      endpoint: subJson.endpoint,
      keys: {
        p256dh: subJson.keys?.p256dh,
        auth: subJson.keys?.auth,
      },
      userAgent: navigator.userAgent,
    });

    return { ok: true, subscription };
  } catch (err) {
    console.error('[WebPush] Subscription error:', err);
    return {
      ok: false,
      error: err.response?.data?.message || err.message || 'Failed to enable push notifications',
    };
  }
}

export async function unsubscribeUserFromPush(api) {
  if (!isPushSupported()) return { ok: true };

  try {
    const reg = await navigator.serviceWorker.ready;
    const subscription = await reg.pushManager.getSubscription();
    if (subscription) {
      const endpoint = subscription.endpoint;
      await subscription.unsubscribe();

      // Prune on backend
      try {
        await api.delete('/me/notifications/push-subscription', {
          data: { endpoint },
        });
      } catch {
        // Non-fatal
      }
    }
    return { ok: true };
  } catch (err) {
    console.error('[WebPush] Unsubscribe error:', err);
    return { ok: false, error: err.message };
  }
}

