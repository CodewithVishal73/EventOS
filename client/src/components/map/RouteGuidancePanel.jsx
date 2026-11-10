import { useState, useEffect } from 'react';
import {
  Volume2,
  VolumeX,
  AlertTriangle,
  CheckCircle2,
  Navigation,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  RotateCcw,
  Footprints
} from 'lucide-react';
import Button from '../../ui/Button';
import Pill from '../../ui/Pill';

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
        return <ArrowLeft size={16} />;
      case 'right':
      case 'slight-right':
      case 'sharp-right':
        return <ArrowRight size={16} />;
      case 'straight':
        return <ArrowUp size={16} />;
      case 'u-turn':
        return <RotateCcw size={16} />;
      case 'arrive':
        return <CheckCircle2 size={16} />;
      default:
        return <Navigation size={16} />;
    }
  };

  const durationMin = Math.max(1, Math.round((route.durationSeconds || 0) / 60));
  const distanceM = Math.round(route.distanceMeters || 0);

  return (
    <div
      className={`route-guidance-panel ${className}`}
      style={{
        background: 'var(--color-paper)',
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--color-border)',
        padding: 'var(--space-4)',
        boxShadow: '0 4px 16px rgba(18, 18, 18, 0.08)',
      }}
    >
      {/* Re-route Live Region */}
      {reRouteMessage && (
        <div
          aria-live="polite"
          style={{
            padding: 'var(--space-2) var(--space-3)',
            background: 'var(--color-paper-2)',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--color-border)',
            color: 'var(--color-ink)',
            fontSize: 'var(--text-xs)',
            fontWeight: 600,
            marginBottom: 'var(--space-3)',
          }}
        >
          {reRouteMessage}
        </div>
      )}

      {/* Arrival Banner */}
      {hasArrived && (
        <div
          role="status"
          style={{
            padding: 'var(--space-3)',
            background: 'var(--color-accent-soft)',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--color-accent)',
            color: 'var(--color-accent-soft-ink)',
            marginBottom: 'var(--space-3)',
            textAlign: 'center',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 'var(--text-sm)' }}>You Have Arrived</div>
          <p style={{ fontSize: 'var(--text-xs)', margin: '4px 0 0' }}>
            You reached your destination.
          </p>
          {onNextAgenda && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              style={{ marginTop: 'var(--space-2)' }}
              onClick={onNextAgenda}
            >
              Go to Next Agenda Item
            </Button>
          )}
        </div>
      )}

      {/* Closure Warnings */}
      {closureWarnings.length > 0 && (
        <div
          style={{
            padding: 'var(--space-2) var(--space-3)',
            background: 'var(--color-danger-soft)',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--color-danger)',
            color: 'var(--color-danger-soft-ink)',
            fontSize: 'var(--text-xs)',
            marginBottom: 'var(--space-3)',
          }}
        >
          {closureWarnings.map((w, idx) => (
            <div key={idx}>Notice: {w}</div>
          ))}
        </div>
      )}

      {/* Route Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: 'var(--space-3)' }}>
        <div>
          <div style={{ fontSize: 'var(--text-xl)', fontWeight: 700, color: 'var(--color-ink)' }}>
            {durationMin} min <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', fontWeight: 500 }}>({distanceM} m)</span>
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-ink-2)' }}>
            via campus walkways • {route.steps?.length || 0} steps
          </div>
        </div>

        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setSpeechEnabled(!speechEnabled)}
            title="Toggle voice guidance"
            aria-pressed={speechEnabled}
          >
            {speechEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onCancel}
          >
            End Route
          </Button>
        </div>
      </div>

      {/* Profile Toggle Pills */}
      <div
        style={{
          display: 'flex',
          gap: '6px',
          alignItems: 'center',
          marginBottom: 'var(--space-3)',
          padding: 'var(--space-1) 0',
          borderBottom: '1px solid var(--color-border)',
        }}
      >
        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-muted)', fontWeight: 600 }}>Profile:</span>
        {[
          { id: 'default', label: 'Standard' },
          { id: 'stepFree', label: 'Step-free' },
          { id: 'avoidStairs', label: 'Avoid Stairs' },
        ].map((p) => (
          <Button
            key={p.id}
            type="button"
            variant={profile === p.id ? 'primary' : 'ghost'}
            size="sm"
            onClick={() => onChangeProfile(p.id)}
            style={{ minHeight: '30px' }}
          >
            {p.label}
          </Button>
        ))}
      </div>

      {/* Steps List */}
      {route.steps && route.steps.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', maxHeight: '200px', overflowY: 'auto' }}>
          {route.steps.map((step, idx) => {
            const isCurrent = idx === currentStepIndex;
            return (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  padding: 'var(--space-2)',
                  borderRadius: 'var(--radius-sm)',
                  background: isCurrent ? 'var(--color-paper-2)' : 'transparent',
                  borderLeft: isCurrent ? '2px solid var(--color-accent)' : '2px solid transparent',
                  fontSize: 'var(--text-xs)',
                  color: isCurrent ? 'var(--color-ink)' : 'var(--color-ink-2)',
                }}
              >
                <span style={{ flexShrink: 0, marginTop: '2px', color: 'var(--color-accent)' }}>
                  {getManeuverIcon(step.maneuver)}
                </span>
                <div style={{ flex: 1 }}>
                  <strong>{step.instruction || step.text}</strong>
                  {step.distanceMeters > 0 && (
                    <span style={{ color: 'var(--color-muted)', marginLeft: '6px', fontFamily: 'var(--font-mono)' }}>
                      ({Math.round(step.distanceMeters)} m)
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
