const eastern = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function localDay(now = new Date()) {
  const parts = Object.fromEntries(eastern.formatToParts(now).map(({ type, value }) => [type, value]));
  return parts.year + '-' + parts.month + '-' + parts.day;
}

export function dayKey(year, month, date) {
  return new Date(Date.UTC(year, month, date)).toISOString().slice(0, 10);
}

export function outcome(scores, date, today) {
  if (date < scores.start || date > today) return 'blank';
  if (scores.days[date] === 31) return 'win';
  return date === today ? 'open' : 'loss';
}

export function countWins(scores, first, end, today) {
  let wins = 0;
  let losses = 0;
  const cursor = new Date((first < scores.start ? scores.start : first) + 'T00:00:00Z');
  for (let day = cursor.toISOString().slice(0, 10); day < end && day <= today;) {
    const result = outcome(scores, day, today);
    wins += Number(result === 'win');
    losses += Number(result === 'loss');
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    day = cursor.toISOString().slice(0, 10);
  }
  return { wins, losses };
}
