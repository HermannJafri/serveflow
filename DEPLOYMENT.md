# Deployment guide

This guide describes a future deployment of the independent portfolio source. It does not require the original infrastructure. Confirm redistribution rights and obtain release approval before connecting a repository or creating a preview.

## Build and runtime

| Setting | Value |
| --- | --- |
| Framework | Next.js App Router, Node runtime |
| Root | Directory containing package.json |
| Node | 24.x |
| Install | npm ci, including development dependencies |
| Build | npm run build |
| Output | Framework default |
| Application mode | NEXT_PUBLIC_APP_MODE=demo |
| Telemetry | NEXT_TELEMETRY_DISABLED=1 |

Use the two non-secret settings from [.env.example](.env.example). Apply them to every intended environment before building. The public mode is inlined at build time. Changes require a rebuild. Missing or invalid mode stops configuration. Keep .env.local private. Do not configure database URLs, external API origins, OAuth, maps, sockets, storage or provider credentials.

The build uses a POSIX shell and mktemp. The offline policy prevents outbound Node connections during the build and when serving the app locally. The automatic Next upgrade reminder is disabled because it checks the registry during builds. Review dependency advisories separately before release. Keep services/demo/deny-egress.cjs, instrumentation.ts and tests/demo/build.sh in the deployment source.

The server renders the shell and dynamic routes. IndexedDB access is browser-only. No user record is stored in server memory or a writable server directory. Different preview aliases and production domains have separate workspaces. Browser profiles at the same origin also have separate data.

## Future Vercel preview

1. Complete the [local verification](docs/testing.md) in a clean working directory. Confirm the source contains only intended files, has no secret configuration and has an independent initial commit.
2. After approval, select the [Next.js preset](https://vercel.com/docs/frameworks/full-stack/nextjs), configure [Node 24.x](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions), [build settings](https://vercel.com/docs/builds/configure-a-build) and both [environment scopes](https://vercel.com/docs/environment-variables). Keep the default Next output. Do not use a static export.
3. Check the build log for the guard success message. On an approved HTTPS preview, check response headers, provider function logs, role selection, restricted navigation, reload, reset and separate visitor profiles. Confirm there is no injected analytics or toolbar script, cross-origin call, API forwarding or socket traffic. Verify external image optimization is rejected.
4. Stop on any unexpected connection, shared state or runtime incompatibility. Diagnose the cause with the guard in place. Hosting infrastructure needs its own verification before any public release.
