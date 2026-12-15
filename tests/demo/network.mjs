import { chromium } from "playwright-core";
import { existsSync } from "node:fs";

export function previewOrigin() {
  const port = Number(process.env.DEMO_TEST_PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Invalid local preview port");
  return "http://localhost:" + port;
}

export async function browser() {
  const executablePath = process.env.CHROMIUM_PATH ?? ["/usr/bin/brave-browser", "/usr/bin/chromium", "/usr/bin/google-chrome"].find(existsSync);
  return chromium.launch({ executablePath, args: ["--disable-background-networking", "--disable-dev-shm-usage"] });
}

export async function monitor(browser, origin, synthetic = false) {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const blocked = [], errors = [], requests = [];
  await context.routeWebSocket("**/*", socket => {
    blocked.push("WS " + socket.url());
    void socket.close();
  });
  await context.route("**/*", route => {
    const req = route.request();
    const url = new URL(req.url());
    requests.push(url.pathname);
    if (synthetic && req.isNavigationRequest() && url.href === origin + "/") {
      return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Adapter test</title>" });
    }
    if (synthetic || url.origin !== origin || /^\/(api|socket\.io)(\/|$)/.test(url.pathname)) {
      blocked.push(req.method() + " " + url.origin + url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  context.on("page", page => {
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", msg => {
      if (msg.type() === "error" && /Content Security Policy|Refused to|violates|Hydration|Minified React/i.test(msg.text())) errors.push(msg.text().slice(0, 240));
    });
  });
  return { context, blocked, errors, requests };
}
