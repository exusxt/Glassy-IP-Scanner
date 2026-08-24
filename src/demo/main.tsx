// Browser entry for the GitHub Pages live preview. Installs the in-memory
// mock of window.api (fake network, simulated scans) and then mounts the REAL
// renderer App unmodified, so the demo behaves exactly like the desktop app.
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '../renderer/src/App'
import '../renderer/src/index.css'
import { installMockApi } from './mock-api'

installMockApi()

/** Small fixed badge so nobody mistakes the fake network for a real one. */
function DemoBadge(): React.JSX.Element {
  return (
    <a
      href="https://github.com/exusxt/Glassy-IP-Scanner"
      target="_blank"
      rel="noreferrer"
      style={{
        position: 'fixed',
        left: 14,
        bottom: 14,
        zIndex: 60,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        padding: '6px 12px',
        borderRadius: 9999,
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: 0.2,
        textDecoration: 'none',
        color: '#e2e8f0',
        background: 'rgba(7, 11, 22, 0.72)',
        border: '1px solid rgba(56, 189, 248, 0.35)',
        boxShadow: '0 4px 18px rgba(0, 0, 0, 0.35)',
        backdropFilter: 'blur(10px)'
      }}
    >
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: 9999,
          background: '#34d399',
          boxShadow: '0 0 8px rgba(52, 211, 153, 0.9)'
        }}
      />
      Interactive demo — simulated network, no real devices are scanned
    </a>
  )
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
    <DemoBadge />
  </React.StrictMode>
)
