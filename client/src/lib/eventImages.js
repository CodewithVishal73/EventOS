/**
 * Premium Vector SVG Posters & Hero Visuals
 * Rich, high-fidelity editorial illustrations inspired by Linear, Stripe, Luma & Vercel.
 */

export const CATEGORY_ART = {
  conference: {
    gradient: ['#003834', '#00746D', '#031716'],
    accent: '#45E5D8',
    glow: '#00A89E',
    tag: 'KEYNOTE // TALKS',
    svgArt: `
      <g opacity="0.9">
        <circle cx="480" cy="90" r="140" fill="url(#grad-glow)" opacity="0.4"/>
        <!-- 3D Layered Isometric Stage Platform -->
        <g transform="translate(360, 60)">
          <path d="M120 40 L220 95 L120 150 L20 95 Z" fill="#024D48" stroke="#45E5D8" stroke-width="1.5" opacity="0.7"/>
          <path d="M20 95 L120 150 L120 170 L20 115 Z" fill="#013632" stroke="#45E5D8" stroke-width="1" opacity="0.5"/>
          <path d="M220 95 L120 150 L120 170 L220 115 Z" fill="#002926" stroke="#45E5D8" stroke-width="1" opacity="0.5"/>
          
          <path d="M120 15 L190 55 L120 95 L50 55 Z" fill="#00746D" stroke="#A7F3D0" stroke-width="2"/>
          <path d="M50 55 L120 95 L120 108 L50 68 Z" fill="#025651"/>
          <path d="M190 55 L120 95 L120 108 L190 68 Z" fill="#01413D"/>
          
          <!-- Holographic Stage Beam -->
          <line x1="120" y1="15" x2="120" y2="-40" stroke="#45E5D8" stroke-width="2" stroke-dasharray="3 3"/>
          <circle cx="120" cy="15" r="4" fill="#FFFFFF"/>
          
          <!-- Sound wave pulses -->
          <circle cx="120" cy="55" r="28" fill="none" stroke="#45E5D8" stroke-width="1" stroke-dasharray="2 4" opacity="0.8"/>
          <circle cx="120" cy="55" r="48" fill="none" stroke="#45E5D8" stroke-width="0.75" opacity="0.4"/>
        </g>
      </g>
    `
  },
  hackathon: {
    gradient: ['#0B132B', '#1C2541', '#060B18'],
    accent: '#60A5FA',
    glow: '#3B82F6',
    tag: '48H SPRINT // BUILD',
    svgArt: `
      <g opacity="0.95">
        <circle cx="480" cy="110" r="150" fill="url(#grad-glow)" opacity="0.35"/>
        <!-- Cybernetic terminal matrix node -->
        <g transform="translate(350, 45)">
          <rect x="30" y="20" width="180" height="120" rx="12" fill="#0A1128" stroke="#3B82F6" stroke-width="1.5"/>
          <path d="M30 46 L210 46" stroke="#1E293B" stroke-width="1"/>
          <circle cx="45" cy="33" r="3.5" fill="#EF4444"/>
          <circle cx="57" cy="33" r="3.5" fill="#F59E0B"/>
          <circle cx="69" cy="33" r="3.5" fill="#10B981"/>
          
          <!-- Matrix Syntax glow lines -->
          <path d="M50 65 L95 65" stroke="#60A5FA" stroke-width="3" stroke-linecap="round"/>
          <path d="M105 65 L140 65" stroke="#93C5FD" stroke-width="3" stroke-linecap="round" opacity="0.7"/>
          <path d="M50 82 L75 82 M85 82 L130 82 M140 82 L175 82" stroke="#38BDF8" stroke-width="2.5" stroke-linecap="round" opacity="0.85"/>
          <path d="M50 99 L115 99 M125 99 L160 99" stroke="#60A5FA" stroke-width="2.5" stroke-linecap="round"/>
          <path d="M50 116 L85 116" stroke="#34D399" stroke-width="2.5" stroke-linecap="round"/>
          
          <!-- Floating energy chip -->
          <g transform="translate(140, 95)">
            <rect x="0" y="0" width="36" height="36" rx="6" fill="#1E3A8A" stroke="#93C5FD" stroke-width="1.5"/>
            <path d="M10 18 L26 18 M18 10 L18 26" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
          </g>
        </g>
      </g>
    `
  },
  workshop: {
    gradient: ['#2A1805', '#572E06', '#140A02'],
    accent: '#FBBF24',
    glow: '#D97706',
    tag: 'HANDS-ON LAB',
    svgArt: `
      <g opacity="0.95">
        <circle cx="470" cy="110" r="140" fill="url(#grad-glow)" opacity="0.3"/>
        <!-- Precision Gear and Compass Blueprint -->
        <g transform="translate(370, 50)">
          <!-- Outer rotary ring -->
          <circle cx="90" cy="80" r="64" fill="none" stroke="#FBBF24" stroke-width="1.5" stroke-dasharray="4 6" opacity="0.8"/>
          <circle cx="90" cy="80" r="48" fill="#3D1F04" stroke="#FDE68A" stroke-width="2"/>
          <circle cx="90" cy="80" r="28" fill="#1C0E02" stroke="#F59E0B" stroke-width="1.5"/>
          <circle cx="90" cy="80" r="10" fill="#FBBF24"/>
          
          <!-- Compass ticks -->
          <line x1="90" y1="12" x2="90" y2="24" stroke="#FBBF24" stroke-width="2"/>
          <line x1="90" y1="136" x2="90" y2="148" stroke="#FBBF24" stroke-width="2"/>
          <line x1="22" y1="80" x2="34" y2="80" stroke="#FBBF24" stroke-width="2"/>
          <line x1="146" y1="80" x2="158" y2="80" stroke="#FBBF24" stroke-width="2"/>
          
          <!-- Blueprint angle caliper -->
          <path d="M90 80 L140 30" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/>
          <circle cx="140" cy="30" r="4" fill="#FBBF24"/>
        </g>
      </g>
    `
  },
  fest: {
    gradient: ['#290B1E', '#581238', '#14030D'],
    accent: '#F472B6',
    glow: '#E11D48',
    tag: 'CULTURAL FEST',
    svgArt: `
      <g opacity="0.95">
        <circle cx="480" cy="90" r="140" fill="url(#grad-glow)" opacity="0.35"/>
        <!-- Prismatic Sound Waves & Stage Lighting -->
        <g transform="translate(370, 45)">
          <!-- Dynamic Prism Waves -->
          <path d="M20 130 C 50 60, 90 60, 120 130 S 190 130, 210 60" fill="none" stroke="#F472B6" stroke-width="3" stroke-linecap="round"/>
          <path d="M10 110 C 40 40, 80 40, 110 110 S 180 110, 200 40" fill="none" stroke="#FB7185" stroke-width="2" opacity="0.6"/>
          <path d="M30 140 C 60 80, 100 80, 130 140 S 200 140, 220 80" fill="none" stroke="#C084FC" stroke-width="1.5" opacity="0.5"/>
          
          <!-- Spotlight beams -->
          <polygon points="60,0 20,150 100,150" fill="#F472B6" opacity="0.08"/>
          <polygon points="160,0 120,150 200,150" fill="#E879F9" opacity="0.08"/>
          <circle cx="60" cy="15" r="6" fill="#FDF2F8"/>
          <circle cx="160" cy="15" r="6" fill="#FDF2F8"/>
        </g>
      </g>
    `
  },
  exhibition: {
    gradient: ['#0A192F', '#11324D', '#040E1A'],
    accent: '#38BDF8',
    glow: '#0284C7',
    tag: 'EXPO // SHOWCASE',
    svgArt: `
      <g opacity="0.95">
        <circle cx="480" cy="90" r="140" fill="url(#grad-glow)" opacity="0.3"/>
        <g transform="translate(360, 50)">
          <!-- Isometric Pedestal / Hologram Showcase -->
          <polygon points="100,20 180,60 100,100 20,60" fill="#0C4A6E" stroke="#38BDF8" stroke-width="1.5"/>
          <polygon points="20,60 100,100 100,150 20,110" fill="#082F49" stroke="#0284C7" stroke-width="1"/>
          <polygon points="180,60 100,100 100,150 180,110" fill="#075985" stroke="#0284C7" stroke-width="1"/>
          
          <!-- Floating Robotic Orb Core -->
          <circle cx="100" cy="40" r="18" fill="#E0F2FE" stroke="#38BDF8" stroke-width="2"/>
          <ellipse cx="100" cy="40" rx="30" ry="8" fill="none" stroke="#38BDF8" stroke-width="1.5" stroke-dasharray="3 3"/>
        </g>
      </g>
    `
  }
};

export function getEventCover(ev) {
  if (ev?.bannerUrl && ev.bannerUrl.trim().length > 0) {
    return ev.bannerUrl;
  }

  const type = (ev?.eventType || 'conference').toLowerCase();
  const art = CATEGORY_ART[type] || CATEGORY_ART.conference;
  const rawTitle = ev?.name || 'EventOS Campus Session';
  const safeTitle = rawTitle.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const shortTitle = safeTitle.length > 34 ? safeTitle.slice(0, 32) + '…' : safeTitle;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 340" width="100%" height="100%">
    <defs>
      <!-- Base Gradient -->
      <linearGradient id="grad-base-${type}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${art.gradient[0]}"/>
        <stop offset="60%" stop-color="${art.gradient[1]}"/>
        <stop offset="100%" stop-color="${art.gradient[2]}"/>
      </linearGradient>

      <!-- Radial Ambient Glow -->
      <radialGradient id="grad-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${art.glow}" stop-opacity="0.9"/>
        <stop offset="100%" stop-color="${art.glow}" stop-opacity="0"/>
      </radialGradient>

      <!-- Subtle Dot Matrix Mesh -->
      <pattern id="dots-${type}" width="20" height="20" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1" fill="#FFFFFF" fill-opacity="0.08"/>
      </pattern>
    </defs>

    <!-- Background Canvas -->
    <rect width="640" height="340" fill="url(#grad-base-${type})"/>
    <rect width="640" height="340" fill="url(#dots-${type})"/>

    <!-- Subtle Diagonal Ink Rule Lines -->
    <line x1="0" y1="0" x2="640" y2="340" stroke="#FFFFFF" stroke-opacity="0.03" stroke-width="1"/>
    <line x1="0" y1="170" x2="340" y2="340" stroke="#FFFFFF" stroke-opacity="0.02" stroke-width="1"/>

    <!-- Dynamic 3D Vector Art (Category specific) -->
    ${art.svgArt}

    <!-- Left Content Plate -->
    <!-- Pill Badge -->
    <rect x="36" y="36" width="132" height="26" rx="13" fill="${art.accent}" fill-opacity="0.16" stroke="${art.accent}" stroke-opacity="0.4" stroke-width="1"/>
    <circle cx="48" cy="49" r="3.5" fill="${art.accent}"/>
    <text x="58" y="53" font-family="'IBM Plex Mono', monospace" font-size="10.5" font-weight="700" fill="${art.accent}" letter-spacing="1">${art.tag}</text>

    <!-- Main Title Typography -->
    <text x="36" y="145" font-family="'Epilogue', system-ui, sans-serif" font-size="27" font-weight="800" fill="#FFFFFF" letter-spacing="-0.03em">${shortTitle}</text>
    
    <!-- Meta Details with Tabular Font -->
    <text x="36" y="178" font-family="'Epilogue', system-ui, sans-serif" font-size="13.5" font-weight="500" fill="#94A3B8">OFFLINE-VERIFIABLE PASS · ED25519</text>
    
    <!-- Hairline Separator -->
    <line x1="36" y1="210" x2="604" y2="210" stroke="#FFFFFF" stroke-opacity="0.1" stroke-width="1"/>

    <!-- Signature Notched Pass Stamp Line at Bottom -->
    <circle cx="36" cy="285" r="12" fill="#000000" fill-opacity="0.4"/>
    <circle cx="604" cy="285" r="12" fill="#000000" fill-opacity="0.4"/>
    <line x1="50" y1="285" x2="590" y2="285" stroke="#FFFFFF" stroke-opacity="0.15" stroke-width="1.5" stroke-dasharray="6 6"/>

    <!-- Bottom Verification Chips -->
    <text x="36" y="316" font-family="'IBM Plex Mono', monospace" font-size="11" font-weight="600" fill="${art.accent}" letter-spacing="0.08em">EVENTOS GATE PROTOCOL</text>
    <text x="604" y="316" font-family="'IBM Plex Mono', monospace" font-size="11" font-weight="600" fill="#94A3B8" text-anchor="end" letter-spacing="0.05em">INSTANT CHECK-IN ✓</text>
  </svg>`;

  const base64 = typeof btoa !== 'undefined'
    ? btoa(unescape(encodeURIComponent(svg)))
    : Buffer.from(svg).toString('base64');

  return `data:image/svg+xml;base64,${base64}`;
}
