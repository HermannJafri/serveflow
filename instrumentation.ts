import { requireDemo } from "./lib/app-mode";

// Next also starts workers without the local CLI preload on managed platforms.
export async function register() {
  requireDemo();
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./services/demo/deny-egress.cjs");
  }
}
