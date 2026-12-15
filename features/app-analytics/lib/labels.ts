/**
 * Friendly names for the app's screen ids and funnel steps, in one place.
 *
 * The ids are the app's own (`lib/core/analytics/analytics_events.dart`); a
 * name that is not listed here — a screen added in a later app release —
 * falls back to the id made readable, so nothing shows as blank or breaks.
 */

export const SCREEN_LABELS: Readonly<Record<string, string>> = {
  splash: "Splash",
  login: "Login",
  location_permission: "Location permission",
  location_search: "Location search",
  location_map: "Location map",
  home: "Home",
  bookings: "Bookings",
  refer: "Refer & earn",
  profile: "Profile",
  wallet: "Wallet",
  wallet_recharge_checkout: "Wallet recharge payment",
  service_category: "Service category",
  service_group: "Service group",
  service_detail: "Service detail",
  checkout: "Checkout",
  payment_gateway: "Payment gateway",
  booking_success: "Booking success",
  booking_detail: "Booking detail",
  edit_profile: "Edit profile",
  support_tickets: "Support tickets",
  support_chat: "Support chat",
  my_ratings: "My ratings",
  my_packages: "My packages",
  package_detail: "Package detail",
  blogs: "Blogs",
  terms: "Terms",
  privacy_policy: "Privacy policy",
  about: "About",
  address_list: "Addresses",
  address_add: "Add address",
  address_edit: "Edit address",
  review_reels: "Review reels",
  blog_detail: "Blog post",
  booking_photo: "Booking photo",
  support_chat_image: "Chat image",
  address_picker: "Address picker",
  coupon_offers: "Coupon offers",
  service_variant_picker: "Add to cart sheet",
  rate_booking: "Rate booking",
  wallet_recharge_amount: "Wallet recharge amount",
  support_new_ticket: "New support ticket",
  cancel_booking_confirm: "Cancel booking confirm",
  switch_to_cash_confirm: "Switch to cash confirm",
  empty_cart_confirm: "Empty cart confirm",
  coupon_celebration: "Coupon applied",
};

/** The screen's friendly name, or its id made readable ("my_new_screen" → "My new screen"). */
export function screenLabel(id: string | null | undefined): string {
  if (!id) return "Unknown";
  const known = SCREEN_LABELS[id];
  if (known) return known;
  const words = id.replace(/[_\s]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "Unknown";
}

export const FUNNEL_STEP_LABELS: Readonly<Record<string, string>> = {
  session_start: "App opened",
  service_viewed: "Looked at a service",
  add_to_cart: "Added to cart",
  checkout_started: "Reached checkout",
  slot_selected: "Picked a slot",
  order_placed: "Placed the order",
  payment_done: "Payment done",
  booking_confirmed: "Booking confirmed",
};

export function funnelStepLabel(step: string): string {
  return FUNNEL_STEP_LABELS[step] ?? screenLabel(step);
}

export const EXIT_TYPE_LABELS: Readonly<Record<string, string>> = {
  back: "Back",
  forward: "Moved on",
  replaced: "Replaced",
  app_background: "Left the app",
  app_killed: "App closed",
};

export function exitTypeLabel(type: string | null | undefined): string {
  if (!type) return "—";
  return EXIT_TYPE_LABELS[type] ?? screenLabel(type);
}

/** A funnel `breakdown=category` key: "0" means the session had no known category. */
export function categoryKeyLabel(key: string): string {
  return key === "0" ? "No category" : `Category ${key}`;
}

/** "add_to_cart" → "Add to cart"; for any event or reason code with no entry of its own. */
export function humanize(code: string | null | undefined): string {
  return screenLabel(code && !SCREEN_LABELS[code] ? code.toLowerCase() : code);
}

export function eventLabel(name: string | null | undefined): string {
  return humanize(name);
}

export const REASON_LABELS: Readonly<Record<string, string>> = {
  // Payments
  GATEWAY_FAILED: "Gateway failed",
  USER_EXIT: "Customer left the payment page",
  EXPIRED: "Link or offer expired",
  NOT_PLACED: "Booking not placed",
  LINK_MISSING: "Payment link missing",
  LINK_BLOCKED: "Payment link blocked",
  // Coupons
  NOT_FOUND: "Code not valid",
  INACTIVE: "Code no longer active",
  NOT_STARTED: "Offer not started",
  WRONG_AREA: "Not available in the area",
  WRONG_SERVICE: "Not for the services in the cart",
  MIN_CART: "Cart below the minimum",
  MAX_CART: "Cart above the limit",
  NOT_ELIGIBLE: "Customer not eligible",
  ALREADY_USED: "Already used",
  FULLY_REDEEMED: "Fully claimed",
  // Slots
  NO_SLOTS: "No slots left",
  LOAD_ERROR: "Slots would not load",
  NO_ADDRESS: "No address chosen",
  OTHER: "Other",
};

/** A reason code the apps send, in words; an unknown code is made readable. */
export function reasonLabel(code: string | null | undefined): string {
  if (!code) return "Unknown";
  return REASON_LABELS[code] ?? humanize(code);
}
