// This distribution deliberately has no live mode. Do not infer a mode from NODE_ENV.
export function requireDemo() {
  if (process.env.NEXT_PUBLIC_APP_MODE !== "demo") {
    throw new Error("Missing or invalid ServeFlow demo mode");
  }
}

// Reject browser navigations to external services, including phone and chat schemes.
export function localLink(value: string) {
  if (typeof window === "undefined") return null;
  try {
    const link = new URL(value, window.location.href);
    if (link.origin === window.location.origin && ["http:", "https:", "blob:"].includes(link.protocol)) return link.href;
  } catch { /* Invalid links stay inert. */ }
  return null;
}
