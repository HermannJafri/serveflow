/**
 * A pasted phone number, reduced to the ten digits we store.
 *
 * Numbers reach the office from anywhere — a WhatsApp chat, a spreadsheet, the
 * old admin — and they arrive written every possible way: "+91 00000 00001",
 * "000000-00001", "91 0000000001". The form used to take the raw text and clip
 * it at ten characters, which happens before any of that is stripped, so
 * "00000 00001" became "00000 0000" and the last digit was silently lost. The
 * number then looked ten digits long and belonged to nobody.
 *
 * Everything that is not a digit goes, then the country code or a trunk zero,
 * and what is left is the last ten digits. Short input is returned as typed so
 * the field still fills normally keystroke by keystroke.
 */
export function normalisePhone(value: string | undefined | null): string {
  const digits = (value ?? "").replace(/\D/g, "");
  if (digits.length <= 10) return digits;
  // 91 only counts as a country code when there is more number after it; an
  // Indian mobile can itself start with 91.
  const national = digits.startsWith("91") ? digits.slice(2) : digits.replace(/^0+/, "");
  return national.slice(-10);
}
