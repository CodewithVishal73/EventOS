// Google Identity Services (GSI) loader and helper
let scriptPromise = null;

export function loadGoogleScript() {
  if (typeof window === 'undefined') return Promise.reject(new Error('Window not available'));
  if (window.google?.accounts) return Promise.resolve(window.google);

  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve, reject) => {
    let script = document.getElementById('google-gsi-script');
    if (!script) {
      script = document.createElement('script');
      script.id = 'google-gsi-script';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    let attempts = 0;
    const maxAttempts = 50; // 5 seconds max
    const checkInterval = setInterval(() => {
      attempts++;
      if (window.google?.accounts) {
        clearInterval(checkInterval);
        resolve(window.google);
      } else if (attempts >= maxAttempts) {
        clearInterval(checkInterval);
        reject(new Error('Google Sign-In failed to load. Please check your internet connection or disable ad-blockers for this page.'));
      }
    }, 100);

    script.addEventListener('load', () => {
      if (window.google?.accounts) {
        clearInterval(checkInterval);
        resolve(window.google);
      }
    });

    script.addEventListener('error', () => {
      clearInterval(checkInterval);
      reject(new Error('Failed to load Google Sign-In script. Please check your network or ad-blocker.'));
    });
  });

  return scriptPromise;
}

/**
 * Triggers Google OAuth popup using token client
 * Returns Promise<{ access_token }>
 */
export async function promptGoogleOAuth(clientId) {
  if (!clientId) {
    throw new Error('Google Client ID is not configured in client environment (VITE_GOOGLE_CLIENT_ID).');
  }

  const google = await loadGoogleScript();

  return new Promise((resolve, reject) => {
    try {
      if (google.accounts?.oauth2) {
        const client = google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: 'email profile openid',
          error_callback: () => reject(new Error('Google verification did not finish. Please try again.')),
          callback: async (tokenResponse) => {
            if (tokenResponse.error) {
              reject(new Error(tokenResponse.error_description || 'Google sign-in was cancelled.'));
            } else if (tokenResponse.access_token) {
              try {
                // Fetch user profile directly in the browser where network is always accessible
                const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                  headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
                });
                const profile = res.ok ? await res.json() : null;
                resolve({
                  access_token: tokenResponse.access_token,
                  profile,
                });
              } catch (err) {
                // Fallback to sending token only if client-side userinfo fetch fails
                resolve({
                  access_token: tokenResponse.access_token,
                  profile: null,
                });
              }
            } else {
              reject(new Error('No access token received from Google.'));
            }
          },
        });
        client.requestAccessToken({ prompt: 'select_account' });
      } else {
        reject(new Error('Google OAuth2 client is not available.'));
      }
    } catch (err) {
      reject(err);
    }
  });
}

