import React from 'react';
import { 
  Presentation, 
  Wrench, 
  CodeXml, 
  Music, 
  Tent, 
  Trophy, 
  CalendarDays,
  Video
} from 'lucide-react';
import CategoryArtwork from './CategoryArtwork';
import styles from './Poster.module.css';

export const CATEGORY_ICONS = {
  conference: Presentation,
  workshop: Wrench,
  hackathon: CodeXml,
  concert: Music,
  festival: Tent,
  fest: Tent,
  sports: Trophy,
  other: CalendarDays,
  meetup: CalendarDays,
  exhibition: CalendarDays,
  webinar: Video,
};

export const CATEGORY_LABELS = {
  conference: 'Conference',
  workshop: 'Workshop',
  hackathon: 'Hackathon',
  concert: 'Concert',
  festival: 'Festival',
  fest: 'Festival',
  sports: 'Sports',
  other: 'Gathering',
  meetup: 'Meetup',
  webinar: 'Webinar',
  exhibition: 'Exhibition',
};

export default function Poster({
  category = 'other',
  day = '01',
  weekday = 'Monday',
  coverUrl = null,
  className = '',
  style = {},
  hideDate = false,
}) {
  const normCat = (category || 'other').toLowerCase();
  const catClass = `cat-${normCat === 'fest' ? 'festival' : normCat}`;
  const label = CATEGORY_LABELS[normCat] || 'Event';

  if (coverUrl) {
    return (
      <div className={`${styles.poster} ${styles.hasCover} ${className}`} style={style}>
        <img src={coverUrl} alt="" className={styles.coverImg} loading="lazy" />
      </div>
    );
  }

  return (
    <div className={`${styles.poster} ${catClass} ${className}`} style={style}>
      {/* Signature geometric SVG artwork */}
      <CategoryArtwork category={normCat} className={styles.art} />

      {/* Top category pill badge */}
      <div className={styles.pc}>
        <span>{label}</span>
      </div>

      {/* Bottom date numeral and weekday */}
      {!hideDate && (
        <div className={styles.dateBlock}>
          <div className={styles.num}>{day}</div>
          <div className={styles.mo}>{weekday}</div>
        </div>
      )}
    </div>
  );
}
