export function calculateHours(from: string, to: string): string {
  const [fromHours, fromMinutes] = from.split(":").map(Number);
  const [toHours, toMinutes] = to.split(":").map(Number);
  let diffMinutes = toHours * 60 + toMinutes - (fromHours * 60 + fromMinutes);

  if (diffMinutes <= 0) {
    diffMinutes += 24 * 60;
  }

  const hours = Math.floor(diffMinutes / 60);
  const minutes = diffMinutes % 60;

  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}
