// Preload in Next's build and server processes, including forked Node workers.
/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const net = require("node:net");
const dns = require("node:dns");
const { syncBuiltinESMExports } = require("node:module");

function verify(host) {
  if (host == null || host === "" || ["localhost", "127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(host))
    return;
  if (process.env.DEMO_EGRESS_LOG) fs.appendFileSync(process.env.DEMO_EGRESS_LOG, "blocked non-local host\n");
  throw Error("ServeFlow demo blocked a non-local connection");
}
// The CLI preload and bundled Next instrumentation may run in the same process.
const installed = Symbol.for("serveflow.demo.node-guard");
if (!net.Socket.prototype[installed]) {
  const connect = net.Socket.prototype.connect;
  net.Socket.prototype.connect = function (...args) {
    const [address, second] = Array.isArray(args[0]) ? args[0] : args;
    if (typeof address === "object") verify(address.host ?? address.hostname);
    else if (typeof second === "string") verify(second);
    return connect.apply(this, args);
  };
  for (const resolver of [dns, dns.promises]) {
    for (const method of Object.keys(resolver).filter(
      (key) => key === "lookup" || key.startsWith("resolve"),
    )) {
      const original = resolver[method];
      resolver[method] = function (host, ...args) {
        verify(host);
        return original.call(this, host, ...args);
      };
    }
  }
  syncBuiltinESMExports();
  Object.defineProperty(net.Socket.prototype, installed, { value: true });
}
