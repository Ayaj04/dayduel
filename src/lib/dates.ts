import { addDays, format, parseISO, startOfWeek, subDays } from 'date-fns';

// Device-local calendar dates, matching the blueprint's locked decision.
export const today = () => format(new Date(), 'yyyy-MM-dd');
export const dateKey = (date: Date) => format(date, 'yyyy-MM-dd');
export const shiftDate = (date: string, days: number) => dateKey(addDays(parseISO(date), days));
export const weekStart = (date: string) =>
  dateKey(startOfWeek(parseISO(date), { weekStartsOn: 1 }));
export const prettyDate = (date: string, pattern = 'd MMM') => format(parseISO(date), pattern);
export function datesToClose(
  lastClosed: string | null,
  currentDate: string,
  createdDate?: string,
): string[] {
  let first = lastClosed ? shiftDate(lastClosed, 1) : dateKey(subDays(parseISO(currentDate), 7));
  // Do not assign dares for days before the account existed.
  if (createdDate && first < createdDate) first = createdDate;
  const dates: string[] = [];
  for (let date = first; date < currentDate; date = shiftDate(date, 1)) dates.push(date);
  return dates;
}
