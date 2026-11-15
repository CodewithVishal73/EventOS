/**
 * Category mappings per EventOS Front Desk Design System (Section 8.8)
 * Maps event categories to strict category token classes and icon names.
 */

export const CATEGORIES = {
  conference: {
    key: 'conference',
    label: 'Conference',
    className: 'cat-conference',
    icon: 'Presentation',
  },
  workshop: {
    key: 'workshop',
    label: 'Workshop',
    className: 'cat-workshop',
    icon: 'Wrench',
  },
  hackathon: {
    key: 'hackathon',
    label: 'Hackathon',
    className: 'cat-hackathon',
    icon: 'CodeXml',
  },
  concert: {
    key: 'concert',
    label: 'Concert',
    className: 'cat-concert',
    icon: 'Music',
  },
  festival: {
    key: 'festival',
    label: 'Festival',
    className: 'cat-festival',
    icon: 'Tent',
  },
  sports: {
    key: 'sports',
    label: 'Sports',
    className: 'cat-sports',
    icon: 'Trophy',
  },
  other: {
    key: 'other',
    label: 'Other',
    className: 'cat-other',
    icon: 'CalendarDays',
  },
};

/**
 * Returns the category configuration for a given category string.
 * Unknown or unmapped categories safely default to 'cat-other'.
 *
 * @param {string} [category]
 * @returns {{ key: string, label: string, className: string, icon: string }}
 */
export function getCategoryConfig(category) {
  if (!category || typeof category !== 'string') {
    return CATEGORIES.other;
  }

  const normalized = category.trim().toLowerCase();

  if (normalized.includes('conference') || normalized === 'academic') {
    return CATEGORIES.conference;
  }
  if (normalized.includes('workshop') || normalized.includes('seminar') || normalized === 'tech') {
    return CATEGORIES.workshop;
  }
  if (normalized.includes('hackathon') || normalized.includes('coding') || normalized.includes('build')) {
    return CATEGORIES.hackathon;
  }
  if (normalized.includes('concert') || normalized.includes('music')) {
    return CATEGORIES.concert;
  }
  if (normalized.includes('festival') || normalized.includes('cultural') || normalized.includes('social')) {
    return CATEGORIES.festival;
  }
  if (normalized.includes('sport') || normalized.includes('tournament') || normalized.includes('athletic')) {
    return CATEGORIES.sports;
  }

  return CATEGORIES.other;
}

