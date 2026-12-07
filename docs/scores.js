const eastern = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
});

export function localDay(now = new Date()) {
  const parts = Object.fromEntries(eastern.formatToParts(now).map(({ type, value }) => [type, value]));
  return parts.year + '-' + parts.month + '-' + parts.day;
}

export function savedResults(scores, today) {
  return Object.entries(scores.days)
    .filter(([date, mask]) => date >= scores.start && (date < today || (date === today && mask === 31)))
    .sort(([left], [right]) => left.localeCompare(right));
}
