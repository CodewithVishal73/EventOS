import { useState, useEffect } from 'react';

/**
 * RouteGuidancePanel: Step-by-step navigation instructions, ETA, profile toggles, and voice guidance.
 */
export default function RouteGuidancePanel({
  route = null,
  currentStepIndex = 0,
  profile = 'default',
  onChangeProfile = () => {},
  onCancel = () => {},
  onNextAgenda = null,
  hasArrived = false,
  closureWarnings = [],
  reRouteMessage = null,
  className = '',
}) {
  const [speechEnabled, setSpeechEnabled] = useState(false);

  // Spoken Guidance (Browser Web Speech API)
  useEffect(() => {
    if (!speechEnabled || !route?.steps || route.steps.length === 0) return;
    const currentStep = route.steps[currentStepIndex];
    if (currentStep && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(currentStep.text);
      utterance.rate = 1.0;
      window.speechSynthesis.speak(utterance);
    }
  }, [currentStepIndex, speechEnabled, route]);

  if (!route) return null;

  const getManeuverIcon = (maneuver) => {
    switch (maneuver) {
      case 'left':
      case 'slight-left':
      case 'sharp-left':
        return '⬅️';
      case 'right':
      case 'slight-right':
      case 'sharp-right':
        return '➡️';
      case 'straight':
        return '⬆️';
      case 'u-turn':
        return '🔄';
      case 'lift':
        return '🛗';
      case 'stairs':
        return '🪜';
      case 'ramp':
        return '📐';
      case 'arrive':
        return '🏁';
      case 'depart':
      default:
        return '🧭';
    }
  };

  const durationMin = Math.max(1, Math.round((route.durationSeconds || 0) / 60));
  const distanceM = Math.round(route.distanceMeters || 0);

  return (
    <div
      className={`route-guidance-panel ${className}`}
      style={{
        background: '#ffffff',
        borderRadius: '16px',
        border: '1px solid #e2e8f0',
        padding: '1.25rem',
        boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
      }}
    >
      {/* Re-route Live Region for screen-readers & visual toast */}
      <div
        aria-live="polite"
        style={{
          display: reRouteMessage ? 'block' : 'none',
          padding: '8px 12px',
          background: '#eff6ff',
          borderRadius: '8px',
          border: '1px solid #bfdbfe',
          color: '#1e40af',
          fontSize: '0.85rem',
          fontWeight: 600,
          marginBottom: '1rem',
        }}
      >
        {reRouteMessage}
      </div>

      {/* Arrival Banner */}
      {hasArrived && (
        <div
          role="status"
          style={{
            padding: '1rem',
            background: '#ecfdf5',
            borderRadius: '12px',
            border: '1px solid #a7f3d0',
            color: '#065f46',
            marginBottom: '1rem',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: '1.75rem', marginBottom: '4px' }}>🎉</div>
          <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>You Have Arrived!</div>
          <p style={{ fontSize: '0.85rem', marginTop: '4px' }}>
            You've reached your destination.
          </p>
          {onNextAgenda && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ marginTop: '8px' }}
              onClick={onNextAgenda}
            >
              🗓️ Go to Next Agenda Item
            </button>
          )}
        </div>
      )}

      {/* Closure Warnings */}
      {closureWarnings.length > 0 && (
        <div
          style={{
            padding: '8px 12px',
            background: '#fffbeb',
            borderRadius: '8px',
            border: '1px solid #fde68a',
            color: '#92400e',
            fontSize: '0.82rem',
            marginBottom: '1rem',
          }}
        >
          {closureWarnings.map((w, idx) => (
            <div key={idx}>⚠️ {w}</div>
          ))}
        </div>
      )}

      {/* Route Header: Summary & Voice Guidance Toggle */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '1rem' }}>
        <div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0f172a' }}>
            {durationMin} min <span style={{ fontSize: '0.9rem', color: '#64748b', fontWeight: 500 }}>({distanceM} m)</span>
          </div>
          <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
            via campus walkways • {route.steps?.length || 0} steps
          </div>
        </div>

        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSpeechEnabled(!speechEnabled)}
            title="Toggle voice guidance"
            aria-pressed={speechEnabled}
            style={{ fontSize: '0.82rem' }}
          >
            {speechEnabled ? '🔊 Voice On' : '🔇 Voice Off'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onCancel}
            style={{ fontSize: '0.82rem' }}
          >
            End Route
          </button>
        </div>
      </div>

      {/* Profile Toggle Pills */}
      <div
        style={{
          display: 'flex',
          gap: '6px',
          background: '#f1f5f9',
          padding: '4px',
          borderRadius: '8px',
          marginBottom: '1.25rem',
        }}
      >
        <button
          type="button"
          onClick={() => onChangeProfile('default')}
          style={{
            flex: 1,
            padding: '6px 8px',
            fontSize: '0.78rem',
            fontWeight: profile === 'default' ? 700 : 500,
            borderRadius: '6px',
            border: 'none',
            background: profile === 'default' ? '#ffffff' : 'transparent',
            color: profile === 'default' ? '#2563eb' : '#64748b',
            boxShadow: profile === 'default' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
            cursor: 'pointer',
          }}
        >
          🚶 Standard
        </button>
        <button
          type="button"
          onClick={() => onChangeProfile('stepFree')}
          style={{
            flex: 1,
            padding: '6px 8px',
            fontSize: '0.78rem',
            fontWeight: profile === 'stepFree' ? 700 : 500,
            borderRadius: '6px',
            border: 'none',
            background: profile === 'stepFree' ? '#ffffff' : 'transparent',
            color: profile === 'stepFree' ? '#2563eb' : '#64748b',
            boxShadow: profile === 'stepFree' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
            cursor: 'pointer',
          }}
        >
          ♿ Step-free
        </button>
        <button
          type="button"
          onClick={() => onChangeProfile('avoidStairs')}
          style={{
            flex: 1,
            padding: '6px 8px',
            fontSize: '0.78rem',
            fontWeight: profile === 'avoidStairs' ? 700 : 500,
            borderRadius: '6px',
            border: 'none',
            background: profile === 'avoidStairs' ? '#ffffff' : 'transparent',
            color: profile === 'avoidStairs' ? '#2563eb' : '#64748b',
            boxShadow: profile === 'avoidStairs' ? '0 1px 2px rgba(0,0,0,0.08)' : 'none',
            cursor: 'pointer',
          }}
        >
          🪜 Avoid Stairs
        </button>
      </div>

      {/* Step List (Screen-reader friendly <ol>) */}
      <div style={{ maxHeight: '240px', overflowY: 'auto' }}>
        <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {route.steps?.map((step, idx) => {
            const isCurrent = idx === currentStepIndex;
            return (
              <li
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  background: isCurrent ? '#eff6ff' : '#f8fafc',
                  border: isCurrent ? '1px solid #bfdbfe' : '1px solid #e2e8f0',
                  color: isCurrent ? '#1e3a8a' : '#334155',
                }}
              >
                <span style={{ fontSize: '1.2rem', marginTop: '2px' }}>
                  {getManeuverIcon(step.maneuver)}
                </span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '0.88rem', fontWeight: isCurrent ? 700 : 500 }}>
                    {step.text}
                  </div>
                  {step.distanceMeters > 0 && (
                    <div style={{ fontSize: '0.75rem', color: isCurrent ? '#3b82f6' : '#64748b', marginTop: '2px' }}>
                      {Math.round(step.distanceMeters)} m
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

