/**
 * Diwali mode: the festive layer on the dashboard for the season, for
 * everyone, without anybody switching it on.
 *
 * Between DIWALI_FROM and DIWALI_UNTIL (India dates, both included) every
 * signed-in screen carries a greeting banner, small fireworks and a sparkler
 * that follows the mouse (components/festive). After DIWALI_UNTIL it is gone
 * by itself. The dashboard under it is the light theme all year.
 *
 * For next year, move the two dates.
 */
export const DIWALI_FROM = "2026-11-01";
export const DIWALI_UNTIL = "2026-11-20";

/** Today's date in India, YYYY-MM-DD. */
function indiaToday(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
}

export function inDiwaliSeason(now = new Date()): boolean {
  const today = indiaToday(now);
  return today >= DIWALI_FROM && today <= DIWALI_UNTIL;
}

/**
 * Run in <head> before the first paint, so the header line and the warm
 * glow are there from the first frame. The same test as above, written out
 * by hand because nothing is loaded yet.
 */
export const DIWALI_BOOT_SCRIPT = `(function(){try{
var t=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata"}).format(new Date());
if(t>="${DIWALI_FROM}"&&t<="${DIWALI_UNTIL}")document.documentElement.setAttribute("data-festive","diwali");
}catch(e){}})();`;
