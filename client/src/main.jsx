/* EventOS design system fonts */
import '@fontsource-variable/epilogue';
import '@fontsource/ibm-plex-mono/400.css';
/* Design system: tokens, base resets, then legacy styles */
import './styles/tokens.css';
import './styles/base.css';
import './index.css';
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
