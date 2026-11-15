import React from 'react';
import { Link } from 'react-router-dom';
import { FIXTURES } from './fixturesData.js';

const TARGET_VIEWPORTS = {
  'discover-expressive': [1440, 390],
  'event-expressive': [1280, 390],
  'landing-expressive': [1440],
  'ticket': [1280, 390],
  'auth-signin': [1440, 1024, 390],
  'auth-organizer': [1440],
  'auth-signup': [1280],
  'settings': [1280],
  'components': [1280],
  'checkout': [1280, 390],
  'checkin': [1280],
  'motion': [1280],
  'landing-long': [1440, 390],
  'event-long': [1280],
  'dashboard': [1280, 390],
  'workspace': [1280],
  'table': [1280, 390],
  'list-detail': [1280],
  'states': [1280],
  'tool': [1280],
  'header-menu': [1280, 390],
};

export default function RefIndex() {
  const fixtureKeys = Object.keys(FIXTURES);

  return (
    <div style={{ maxWidth: '880px', margin: '40px auto', padding: '0 24px', fontFamily: '"Epilogue Variable", system-ui, sans-serif' }}>
      <header style={{ borderBottom: '1px solid #0D0D0D', paddingBottom: '20px', marginBottom: '32px' }}>
        <h1 style={{ fontSize: '34px', fontWeight: 700, margin: '0 0 8px' }}>EventOS Design Reference Harness</h1>
        <p style={{ color: '#525252', margin: 0, fontSize: '16px' }}>
          Pixel-for-pixel development fixtures matching the Front Desk design system reference files.
        </p>
      </header>

      <div style={{ display: 'grid', gap: '16px' }}>
        {fixtureKeys.map(key => {
          const viewports = TARGET_VIEWPORTS[key] || [1280];
          return (
            <div
              key={key}
              style={{
                border: '1px solid #DBDBD8',
                borderRadius: '10px',
                padding: '20px',
                background: '#FEFDFB',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <div>
                <h3 style={{ margin: '0 0 6px', fontSize: '19px' }}>
                  <Link
                    to={`/__design/refs/${key}`}
                    style={{ color: '#0D0D0D', textDecoration: 'none', fontWeight: 600 }}
                  >
                    {key}
                  </Link>
                </h3>
                <div style={{ fontSize: '13px', color: '#525252' }}>
                  Target Viewports: {viewports.join('px, ')}px
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                {viewports.map(vp => (
                  <Link
                    key={vp}
                    to={`/__design/refs/${key}`}
                    target="_blank"
                    style={{
                      padding: '6px 12px',
                      borderRadius: '6px',
                      border: '1px solid #868686',
                      background: '#F6F5F2',
                      fontSize: '13px',
                      textDecoration: 'none',
                      color: '#0D0D0D',
                      fontWeight: 600,
                    }}
                  >
                    {vp}px
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
