export const localDate = (date = new Date()) => (
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
);

export function daysBefore(date, amount) {
  const result = new Date(`${date}T00:00:00`);
  result.setDate(result.getDate() - amount);
  return localDate(result);
}

export function formatHours(minutes = 0) {
  const value = Number(minutes) || 0;
  return `${Math.floor(value / 60)}h ${value % 60}m`;
}

export function attendanceRate(records) {
  const eligible = records.filter((record) => !['On Leave', 'On leave'].includes(record.status));
  if (!eligible.length) return null;
  const attended = eligible.filter((record) => ['Present', 'Late'].includes(record.status)).length
    + eligible.filter((record) => record.status === 'Half-day').length * 0.5;
  return Math.round((attended / eligible.length) * 100);
}
