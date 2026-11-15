/**
 * Computes live agenda item statuses (Done, Now, Next, or normal).
 * Pure function per Front Desk design system section 8.4.
 *
 * @param {Array<{ startTime: string, endTime?: string, title: string }>} items
 * @param {Date} [now]
 * @param {string|Date} [eventDate]
 * @returns {Array<{ ...item, status: 'past'|'now'|'next'|null }>}
 */
export function computeAgendaStates(items = [], now = new Date(), eventDate) {
  if (!Array.isArray(items) || items.length === 0) return [];
  if (!eventDate) {
    return items.map(item => ({ ...item, status: null, state: 'upcoming', isDone: false, isNow: false, isNext: false }));
  }

  const eDate = new Date(eventDate);
  const nowDate = new Date(now);

  // Check if today matches the event date
  const isSameDay =
    eDate.getFullYear() === nowDate.getFullYear() &&
    eDate.getMonth() === nowDate.getMonth() &&
    eDate.getDate() === nowDate.getDate();

  if (!isSameDay) {
    return items.map(item => ({ ...item, status: null, state: 'upcoming', isDone: false, isNow: false, isNext: false }));
  }

  const nowMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();

  // Helper to parse HH:MM or ISO time to minutes from midnight
  function parseToMinutes(timeStr) {
    if (!timeStr) return null;
    if (typeof timeStr === 'string' && timeStr.includes(':')) {
      const parts = timeStr.split(':');
      const h = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      if (!isNaN(h) && !isNaN(m)) return h * 60 + m;
    }
    const d = new Date(timeStr);
    if (!isNaN(d.getTime())) {
      return d.getHours() * 60 + d.getMinutes();
    }
    return null;
  }

  const parsed = items.map((item, index) => {
    const startMin = parseToMinutes(item.startTime || item.time);
    let endMin = parseToMinutes(item.endTime);
    return { item, index, startMin, endMin };
  });

  // If times are invalid, return with no states
  if (parsed.some(p => p.startMin === null)) {
    return items.map(item => ({ ...item, status: null }));
  }

  // Infer end times from next item start if omitted
  for (let i = 0; i < parsed.length; i++) {
    if (parsed[i].endMin === null) {
      if (i + 1 < parsed.length && parsed[i + 1].startMin !== null) {
        parsed[i].endMin = parsed[i + 1].startMin;
      } else {
        parsed[i].endMin = parsed[i].startMin + 60; // default 1 hour
      }
    }
  }

  let nowIndex = -1;
  for (let i = 0; i < parsed.length; i++) {
    const { startMin, endMin } = parsed[i];
    if (nowMinutes >= startMin && nowMinutes < endMin) {
      nowIndex = i;
      break;
    }
  }

  // If between sessions or before start, find the next upcoming session
  let nextIndex = -1;
  if (nowIndex !== -1) {
    if (nowIndex + 1 < parsed.length) {
      nextIndex = nowIndex + 1;
    }
  } else {
    for (let i = 0; i < parsed.length; i++) {
      if (nowMinutes < parsed[i].startMin) {
        nextIndex = i;
        break;
      }
    }
  }

  return parsed.map(({ item, index, startMin, endMin }) => {
    let status = null;
    if (index === nowIndex) {
      status = 'now';
    } else if (index === nextIndex) {
      status = 'next';
    } else if (nowIndex !== -1 ? index < nowIndex : nowMinutes >= endMin) {
      status = 'past';
    }
    const state = status === 'past' ? 'done' : (status || 'upcoming');
    return {
      ...item,
      status,
      state,
      isDone: status === 'past',
      isNow: status === 'now',
      isNext: status === 'next',
    };
  });
}
