import { useRef } from 'react';

export default function Tabs({
  tabs = [], // [{ id, label, icon, count, disabled, badge }]
  activeTab,
  onTabChange,
  ariaLabel = 'Navigation Tabs',
}) {
  const tabListRef = useRef(null);

  const handleKeyDown = (e, index) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const nextIndex = (index + 1) % tabs.length;
      if (!tabs[nextIndex].disabled) {
        onTabChange(tabs[nextIndex].id);
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prevIndex = (index - 1 + tabs.length) % tabs.length;
      if (!tabs[prevIndex].disabled) {
        onTabChange(tabs[prevIndex].id);
      }
    }
  };

  return (
    <div
      style={{
        borderBottom: '1px solid var(--color-border)',
        marginBottom: 'var(--space-6)',
        overflowX: 'auto',
      }}
    >
      <div
        ref={tabListRef}
        role="tablist"
        aria-label={ariaLabel}
        style={{
          display: 'flex',
          gap: 'var(--space-1)',
          minWidth: 'max-content',
        }}
      >
        {tabs.map((tab, idx) => {
          const isActive = tab.id === activeTab;
          const isDisabled = tab.disabled;

          return (
            <button
              key={tab.id}
              role="tab"
              id={`tab-${tab.id}`}
              aria-controls={`panel-${tab.id}`}
              aria-selected={isActive}
              disabled={isDisabled}
              tabIndex={isActive ? 0 : -1}
              onClick={() => !isDisabled && onTabChange(tab.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: 'var(--space-2) var(--space-3)',
                fontSize: 'var(--text-xs)',
                fontWeight: isActive ? 600 : 500,
                color: isDisabled
                  ? 'var(--color-muted)'
                  : isActive
                  ? 'var(--color-ink)'
                  : 'var(--color-ink-2)',
                background: 'transparent',
                border: 'none',
                borderBottom: `2px solid ${isActive ? 'var(--color-ink)' : 'transparent'}`,
                cursor: isDisabled ? 'not-allowed' : 'pointer',
                opacity: isDisabled ? 0.5 : 1,
                whiteSpace: 'nowrap',
              }}
            >
              {tab.icon && <span style={{ display: 'inline-flex', alignItems: 'center' }}>{tab.icon}</span>}
              <span>{tab.label}</span>
              {typeof tab.count === 'number' && (
                <span
                  style={{
                    fontSize: '10px',
                    fontFamily: 'var(--font-mono)',
                    background: isActive ? 'var(--color-ink)' : 'var(--color-paper-2)',
                    color: isActive ? 'var(--color-paper)' : 'var(--color-muted)',
                    padding: '1px 5px',
                    borderRadius: 'var(--radius-sm)',
                    fontWeight: 600,
                  }}
                >
                  {tab.count}
                </span>
              )}
              {tab.badge && (
                <span
                  style={{
                    fontSize: '9px',
                    fontFamily: 'var(--font-mono)',
                    background: 'var(--color-paper-2)',
                    color: 'var(--color-ink)',
                    border: '1px solid var(--color-border)',
                    padding: '1px 4px',
                    borderRadius: 'var(--radius-sm)',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                  }}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
