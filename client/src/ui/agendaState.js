/**
 * Computes agenda item states (done, now, next, upcoming) for a live agenda board.
 * Pure function with no side effects — unit testable.
 *
 * @param {Array<{ _id?: string, title: string, startTime: string, endTime?: string }>} items
 * @param {Date|string} currentTime
 * @param {string|Date} eventDate
 * @returns {Array<{ item: object, state: 'done' | 'now' | 'next' | 'upcoming', isNow: boolean, isNext: boolean, isDone: boolean }>}
 */
export function computeAgendaStates(items, currentTime = new Date(), eventDate = null) {
  if (!Array.isArray(items) || items.length === 0) {
    return [];
  }

  const now = currentTime instanceof Date ? currentTime : new Date(currentTime);
  const nowMs = now.getTime();

  // If eventDate is provided, verify whether today is the event day
  if (eventDate) {
    const eDate = eventDate instanceof Date ? eventDate : new Date(eventDate);
    const isSameDay =
      now.getFullYear() === eDate.getFullYear() &&
      now.getMonth() === eDate.getMonth() &&
      now.getDate() === eDate.getDate();

    if (!isSameDay) {
      // Not today: render normal rows without live states
      return items.map((item) => ({
        item,
        state: 'upcoming',
        isNow: false,
        isNext: false,
        isDone: false,
      }));
    }
  }

  // Parse time strings or ISO dates for each item
  const parsedItems = items.map((item) => {
    let startMs = null;
    let endMs = null;

    if (item.startTime) {
      if (item.startTime.includes('T') || item.startTime.includes('-')) {
        startMs = new Date(item.startTime).getTime();
      } else {
        // e.g. "10:00" or "10:00 AM"
        const [timePart, modifier] = item.startTime.split(' ');
        const [rawH, rawM] = timePart.split(':').map(Number);
        let h = rawH || 0;
        const m = rawM || 0;
        if (modifier === 'PM' && h < 12) h += 12;
        if (modifier === 'AM' && h === 12) h = 0;
        const d = new Date(now);
        d.setHours(h, m, 0, 0);
        startMs = d.getTime();
      }
    }

    if (item.endTime) {
      if (item.endTime.includes('T') || item.endTime.includes('-')) {
        endMs = new Date(item.endTime).getTime();
      } else {
        const [timePart, modifier] = item.endTime.split(' ');
        const [rawH, rawM] = timePart.split(':').map(Number);
        let h = rawH || 0;
        const m = rawM || 0;
        if (modifier === 'PM' && h < 12) h += 12;
        if (modifier === 'AM' && h === 12) h = 0;
        const d = new Date(now);
        d.setHours(h, m, 0, 0);
        endMs = d.getTime();
      }
    } else if (startMs) {
      // Default duration: 45 minutes if no end time
      endMs = startMs + 45 * 60 * 1000;
    }

    return { item, startMs, endMs };
  });

  // Check if any items have valid timestamps
  const hasValidTimes = parsedItems.some((p) => p.startMs !== null && !isNaN(p.startMs));
  if (!hasValidTimes) {
    return items.map((item) => ({
      item,
      state: 'upcoming',
      isNow: false,
      isNext: false,
      isDone: false,
    }));
  }

  let foundNow = false;
  let foundNext = false;

  return parsedItems.map((p) => {
    const { item, startMs, endMs } = p;
    if (startMs === null || isNaN(startMs)) {
      return { item, state: 'upcoming', isNow: false, isNext: false, isDone: false };
    }

    if (nowMs >= startMs && (!endMs || nowMs < endMs)) {
      foundNow = true;
      return { item, state: 'now', isNow: true, isNext: false, isDone: false };
    }

    if (endMs && nowMs >= endMs) {
      return { item, state: 'done', isNow: false, isNext: false, isDone: true };
    }

    if (nowMs < startMs) {
      if (!foundNext) {
        foundNext = true;
        return { item, state: 'next', isNow: false, isNext: true, isDone: false };
      }
      return { item, state: 'upcoming', isNow: false, isNext: false, isDone: false };
    }

    return { item, state: 'upcoming', isNow: false, isNext: false, isDone: false };
  });
}

