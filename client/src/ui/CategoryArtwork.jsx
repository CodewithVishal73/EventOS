import React from 'react';

export function CategoryArtwork({ category = 'other', className = 'art' }) {
  const normCat = (category || 'other').toLowerCase();

  switch (normCat) {
    case 'conference':
      return (
        <svg className={className} viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <circle cx="300" cy="150" r="115" fill="#FFC932" />
          <rect x="50" y="80" width="190" height="30" rx="15" fill="#fff" />
          <rect x="50" y="128" width="130" height="30" rx="15" fill="#fff" />
          <rect x="50" y="176" width="160" height="30" rx="15" fill="#0F0F10" />
          <circle cx="330" cy="290" r="30" fill="#FF6B4A" />
          <rect x="60" y="250" width="60" height="60" rx="14" fill="#0F0F10" opacity=".0" />
        </svg>
      );

    case 'workshop':
      return (
        <svg className={className} viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <circle cx="135" cy="160" r="95" fill="#2F5BFF" />
          <rect x="190" y="90" width="140" height="140" fill="#0F0F10" transform="rotate(12 260 160)" />
          <polygon points="240,300 340,300 290,215" fill="#fff" />
          <path d="M50 330a75 75 0 0 1 150 0z" fill="#FF6B4A" />
        </svg>
      );

    case 'hackathon':
      return (
        <svg className={className} viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <rect x="50" y="70" width="46" height="46" rx="10" fill="#FFF6E5" />
          <rect x="110" y="70" width="46" height="46" rx="10" fill="#FFC932" />
          <rect x="170" y="70" width="46" height="46" rx="10" fill="#FFF6E5" />
          <rect x="230" y="70" width="46" height="46" rx="10" fill="#FFF6E5" />
          <rect x="290" y="70" width="46" height="46" rx="10" fill="#FFC932" />
          <rect x="50" y="130" width="46" height="46" rx="10" fill="#FFF6E5" />
          <rect x="110" y="130" width="46" height="46" rx="10" fill="#FFF6E5" />
          <rect x="170" y="130" width="46" height="46" rx="10" fill="#FFC932" />
          <rect x="230" y="130" width="46" height="46" rx="10" fill="#FFF6E5" />
          <rect x="290" y="130" width="46" height="46" rx="10" fill="#FFF6E5" />
          <rect x="50" y="190" width="46" height="46" rx="10" fill="#FFC932" />
          <rect x="110" y="190" width="46" height="46" rx="10" fill="#FFF6E5" />
          <rect x="170" y="190" width="46" height="46" rx="10" fill="#FFF6E5" />
          <rect x="230" y="190" width="46" height="46" rx="10" fill="#FFC932" />
          <rect x="290" y="190" width="46" height="46" rx="10" fill="#FFF6E5" />
          <rect x="50" y="250" width="46" height="46" rx="10" fill="#FFF6E5" />
          <rect x="110" y="250" width="46" height="46" rx="10" fill="#FFC932" />
          <rect x="170" y="250" width="46" height="46" rx="10" fill="#FFF6E5" />
          <rect x="230" y="250" width="46" height="46" rx="10" fill="#FFF6E5" />
          <rect x="290" y="250" width="46" height="46" rx="10" fill="#FFC932" />
          <path d="M300 40l40 40-40 40" fill="none" stroke="#0F0F10" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'concert':
      return (
        <svg className={className} viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <circle cx="270" cy="170" r="135" fill="#0F0F10" />
          <circle cx="270" cy="170" r="105" fill="#FF9BC2" />
          <circle cx="270" cy="170" r="80" fill="#2F5BFF" />
          <circle cx="270" cy="170" r="52" fill="#FFC932" />
          <circle cx="270" cy="170" r="26" fill="#0F0F10" />
          <circle cx="270" cy="170" r="7" fill="#fff" />
          <path d="M40 300q40-40 80 0t80 0" fill="none" stroke="#0F0F10" strokeWidth="10" strokeLinecap="round" />
        </svg>
      );

    case 'festival':
    case 'fest':
      return (
        <svg className={className} viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <polygon points="200,170 460,170 451,237" fill="#FFC932" />
          <polygon points="200,170 425,300 384,354" fill="#FFC932" />
          <polygon points="200,170 330,395 267,421" fill="#FFC932" />
          <polygon points="200,170 200,430 133,421" fill="#FFC932" />
          <polygon points="200,170 70,395 16,354" fill="#FFC932" />
          <polygon points="200,170 -25,300 -51,237" fill="#FFC932" />
          <polygon points="200,170 -60,170 -51,103" fill="#FFC932" />
          <polygon points="200,170 -25,40 16,-14" fill="#FFC932" />
          <polygon points="200,170 70,-55 133,-81" fill="#FFC932" />
          <polygon points="200,170 200,-90 267,-81" fill="#FFC932" />
          <polygon points="200,170 330,-55 384,-14" fill="#FFC932" />
          <polygon points="200,170 425,40 451,103" fill="#FFC932" />
          <circle cx="200" cy="170" r="62" fill="#FF6B4A" />
          <circle cx="200" cy="170" r="26" fill="#0F0F10" />
        </svg>
      );

    case 'sports':
      return (
        <svg className={className} viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <circle cx="220" cy="175" r="125" fill="none" stroke="#0F0F10" strokeWidth="8" />
          <line x1="95" y1="175" x2="345" y2="175" stroke="#0F0F10" strokeWidth="8" />
          <circle cx="300" cy="105" r="36" fill="#2F5BFF" />
          <circle cx="130" cy="250" r="22" fill="#fff" />
          <path d="M60 310h280" stroke="#0F0F10" strokeWidth="8" />
        </svg>
      );

    case 'webinar':
      return (
        <svg className={className} viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <circle cx="200" cy="170" r="120" fill="#fff" />
          <polygon points="170,115 170,225 265,170" fill="#2F5BFF" />
          <circle cx="320" cy="60" r="26" fill="#FF6B4A" />
          <rect x="50" y="300" width="300" height="14" rx="7" fill="#0F0F10" />
        </svg>
      );

    case 'other':
    case 'meetup':
    case 'exhibition':
    default:
      return (
        <svg className={className} viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <circle cx="270" cy="150" r="90" fill="#7CC8FF" />
          <rect x="30" y="40" width="18" height="260" fill="#0F0F10" transform="rotate(14 200 170)" />
          <rect x="82" y="40" width="18" height="260" fill="#0F0F10" transform="rotate(14 200 170)" />
          <rect x="134" y="40" width="18" height="260" fill="#0F0F10" transform="rotate(14 200 170)" />
          <rect x="186" y="40" width="18" height="260" fill="#0F0F10" transform="rotate(14 200 170)" />
          <rect x="238" y="40" width="18" height="260" fill="#0F0F10" transform="rotate(14 200 170)" />
          <rect x="290" y="40" width="18" height="260" fill="#0F0F10" transform="rotate(14 200 170)" />
          <rect x="342" y="40" width="18" height="260" fill="#0F0F10" transform="rotate(14 200 170)" />
          <rect x="394" y="40" width="18" height="260" fill="#0F0F10" transform="rotate(14 200 170)" />
        </svg>
      );
  }
}

export default CategoryArtwork;
