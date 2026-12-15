import { requireDemo } from "@/lib/app-mode";

type Listener = (payload: unknown) => void;

class LocalEvents {
  connected = false;
  private listeners = new Map<string, Set<Listener>>();

  connect() {
    requireDemo();
    this.connected = true;
    return this;
  }

  on<T>(name: string, listener: (value: T) => void) {
    const group = this.listeners.get(name) ?? new Set<Listener>();
    group.add(listener as Listener);
    this.listeners.set(name, group);
    return this;
  }

  off<T>(name: string, listener?: (value: T) => void) {
    if (listener) this.listeners.get(name)?.delete(listener as Listener);
    else this.listeners.delete(name);
    return this;
  }

  emit(name: string, payload?: unknown) {
    if (!this.connected) return;
    for (const handle of Array.from(this.listeners.get(name) ?? [])) {
      // Subscriber failures cannot roll back or invalidate a committed mutation.
      try { handle(payload); } catch (err) { console.error("Local event listener failed", err); }
    }
  }

  disconnect() {
    this.listeners.clear();
    this.connected = false;
  }
}

export const events = new LocalEvents();
export const channelName = "serveflow-demo-revisions";

// Other tabs must re-read with their own permissions. Never broadcast personal data.
export function broadcast(change: "reset" | "revision") {
  try {
    const channel = new BroadcastChannel(channelName);
    channel.postMessage(change);
    channel.close();
  } catch {
    // The next transaction still checks the stored generation.
  }
}
