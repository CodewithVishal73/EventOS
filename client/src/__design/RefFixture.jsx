import React, { useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { FIXTURES } from './fixturesData.js';
import './reference-layout.css';

export default function RefFixture() {
  const { name } = useParams();
  const containerRef = useRef(null);
  const content = FIXTURES[name];

  useEffect(() => {
    // Reset body background and margin for fidelity check
    document.body.style.background = '#FEFDFB';
    document.body.style.margin = '0';
    document.body.style.padding = '0';

    const rootEl = document.getElementById('root');
    if (rootEl) {
      rootEl.style.display = 'block';
      rootEl.style.minHeight = 'auto';
    }

    // Motion interactive tab handling if present
    document.fonts.ready.then(() => {
      const t = document.getElementById('t');
      if (t) {
        const i = t.querySelector('i');
        if (i) {
          const cur = t.querySelector('a.cur');
          if (cur) {
            i.style.width = cur.offsetWidth + 'px';
            i.style.transform = 'translateX(' + cur.offsetLeft + 'px)';
          }
        }
      }
    });

    const t = document.getElementById('t');
    if (t) {
      const i = t.querySelector('i');
      if (i) {
        const links = t.querySelectorAll('a');
        const handlers = [];
        links.forEach(a => {
          const handler = (e) => {
            e.preventDefault();
            links.forEach(x => x.classList.remove('cur'));
            a.classList.add('cur');
            i.style.width = a.offsetWidth + 'px';
            i.style.transform = 'translateX(' + a.offsetLeft + 'px)';
          };
          a.addEventListener('click', handler);
          handlers.push({ a, handler });
        });

        return () => {
          handlers.forEach(({ a, handler }) => a.removeEventListener('click', handler));
        };
      }
    }

    return () => {
      document.body.style.background = '';
      document.body.style.margin = '';
      document.body.style.padding = '';
      if (rootEl) {
        rootEl.style.display = '';
        rootEl.style.minHeight = '';
      }
    };
  }, [name]);

  if (!content) {
    return (
      <div style={{ padding: '40px', fontFamily: 'sans-serif' }}>
        <h2>Reference fixture not found: <code>{name}</code></h2>
        <p>Available fixtures:</p>
        <ul>
          {Object.keys(FIXTURES).map(k => (
            <li key={k}>
              <Link to={`/__design/refs/${k}`}>{k}</Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div
      id="ref-fixture-root"
      ref={containerRef}
      dangerouslySetInnerHTML={{ __html: content }}
    />
  );
}
