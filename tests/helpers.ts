/** Returns a Date `dayOffset` days from today at the given clinic-local time (East Africa Time, UTC+3). */
export function slotAt(dayOffset: number, hour: number, minute = 0): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + dayOffset, hour - 3, minute));
}
