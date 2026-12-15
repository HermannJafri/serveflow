import { AxiosError, AxiosHeaders, CanceledError, type AxiosAdapter } from "axios";
import { requireDemo } from "@/lib/app-mode";
import { useAuthStore } from "@/stores/auth-store";
import { DemoError } from "./errors";
import { route } from "./router";
import { withDataset } from "./db";
import { events, broadcast } from "./events";

export const base = "/api/v1";

export const demoAdapter: AxiosAdapter = async config => {
  requireDemo();
  const token = useAuthStore.getState().accessToken;
  const response = { config, headers: new AxiosHeaders(), status: 200, statusText: "OK" };
  try {
    const url = config.url ?? "";
    if (config.baseURL !== base || !/^\/(?!\/)/.test(url) || /[\\\s#]|(?:^|\/)\.\.?(?:\/|$)/.test(url)) {
      throw new DemoError(400, "Only local API paths are supported.", "DEMO_ONLY");
    }
    const [path, ...query] = url.split("?");
    const params = new URLSearchParams(query.join("?"));
    if (config.params instanceof URLSearchParams) config.params.forEach((v, k) => params.append(k, v));
    else for (const [key, value] of Object.entries(config.params ?? {})) {
      if (value == null) continue;
      params.delete(key);
      for (const v of Array.isArray(value) ? value : [value]) params.append(key, String(v));
    }
    let body = config.data;
    if (typeof body === "string" && body) {
      try { body = JSON.parse(body); }
      catch { throw new DemoError(400, "Expected a JSON request.", "BAD_JSON"); }
    }
    const pending: [string, unknown][] = [];
    const data = await withDataset((db, generation, changed) => {
      if (config.signal?.aborted) throw new CanceledError();
      if (token !== useAuthStore.getState().accessToken) throw new CanceledError();
      return route({
        db, generation, changed, token, params, body: body ?? {},
        method: config.method?.toUpperCase() ?? "GET", path,
        key: String(config.headers.get("Idempotency-Key") ?? ""),
        notify: (name, payload) => pending.push([name, payload]),
      });
    });
    if (pending.length) {
      broadcast("revision");
      if (useAuthStore.getState().accessToken === token) {
        for (const [name, payload] of pending) events.emit(name, payload);
      }
    }
    if (data instanceof Blob) {
      response.headers.set("content-type",data.type);
      response.headers.set("content-disposition",'attachment; filename="ServeFlow-invoice-' + path.split("/")[2] + '.pdf"');
      return { ...response, data };
    }
    return { ...response, data: { success: true, message: "OK", data } };
  } catch (error) {
    if (error instanceof CanceledError) throw error;
    const failure = error instanceof DemoError ? error :
      new DemoError(503, "Local demo storage is unavailable.", "STORAGE");
    const { message, status, code, field } = failure;
    if (status === 401 && token && token === useAuthStore.getState().accessToken) useAuthStore.getState().logout();
    throw new AxiosError(message, code, config, undefined, {
      ...response, status, statusText: message,
      data: { success: false, message, code, errors: field ? { [field]: [message] } : undefined },
    });
  }
};
