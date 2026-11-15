/* EventOS design system fonts */
import '@fontsource-variable/epilogue';
import '@fontsource/ibm-plex-mono/400.css';
/* Legacy styles first, then design system tokens and base resets */
import './index.css';
import './styles/tokens.css';
import './styles/category-tokens.css';
import './styles/base.css';
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import { features } from './config/features';

// If offline feature flag is disabled, unregister any active service workers
if (!features.offline && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((registrations) => {
    for (const registration of registrations) {
      registration.unregister();
    }
  }).catch(() => {});
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
