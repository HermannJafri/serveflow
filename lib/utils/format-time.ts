import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';

dayjs.extend(customParseFormat);

export function formatTime12h(hhmm: string | null | undefined): string {
  if (!hhmm) return '';
  const parsed = dayjs(hhmm, 'HH:mm');
  if (!parsed.isValid()) return hhmm;
  return parsed.format('h:mm A');
}

export function formatDateTime12h(
  value: string | Date | null | undefined,
  includeDate = true
): string {
  if (!value) return '';
  const d = dayjs(value);
  if (!d.isValid()) return String(value);
  return includeDate ? d.format('DD MMM YYYY, h:mm A') : d.format('h:mm A');
}
