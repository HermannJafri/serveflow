import { build } from "esbuild";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  broadLocationSignalContainsPii,
  exactCoordinateLabel,
  heroDisplayName,
  heroReferenceLabel,
  liveMapRowsFromSnapshot,
  locationAge,
  shouldRefreshSelectedHero,
  validCoordinate,
} from "./live-map-state.js";

test("identity display uses full name only with identity permission", () => {
  const hero = {
    heroId: 29,
    heroReference: "H-000029",
    displayName: "Authorized Hero",
    maskedName: "A*****",
    canViewIdentity: true,
  };
  assert.equal(heroDisplayName(hero), "Authorized Hero");
  assert.equal(heroReferenceLabel(hero), "Ref: H-000029 · ID: 29");
  assert.equal(heroDisplayName({ ...hero, canViewIdentity: false }), "A*****");
  assert.equal(heroReferenceLabel({ ...hero, canViewIdentity: false }), "Ref: H-000029");
});

test("exact coordinates are formatted only when exact-location permission allows them", () => {
  const location = { latitude: 25, longitude: 80 };
  assert.equal(exactCoordinateLabel({ canViewExactLocation: false }, location), null);
  assert.equal(exactCoordinateLabel({ canViewExactLocation: true }, location), "25.00000, 80.00000");
});

test("checked-in unavailable and stale Heroes remain visible with explicit state", () => {
  const rows = liveMapRowsFromSnapshot([
    { heroId: 1, locationStatus: "UNAVAILABLE" },
    { heroId: 2, locationStatus: "STALE" },
  ]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].locationStatus, "UNAVAILABLE");
  assert.equal(rows[1].locationStatus, "STALE");
});

test("fresh markers require finite in-range non-zero coordinates", () => {
  assert.equal(validCoordinate(25, 80), true);
  assert.equal(validCoordinate(Number.NaN, 80), false);
  assert.equal(validCoordinate(91, 80), false);
  assert.equal(validCoordinate(0, 0), false);
});

test("stale and unavailable ages have explicit UI text", () => {
  const now = Date.parse("2026-07-18T12:10:00.000Z");
  assert.equal(locationAge(null, now), "Location unavailable");
  assert.equal(locationAge("2026-07-18T12:00:00.000Z", now), "10m ago");
});

test("socket delta refreshes selected location only for the matching Hero", () => {
  assert.equal(shouldRefreshSelectedHero({ heroId: 7 }, 7), true);
  assert.equal(shouldRefreshSelectedHero({ heroId: 8 }, 7), false);
});

test("broad socket signal contract contains no exact coordinates or customer PII", () => {
  assert.equal(broadLocationSignalContainsPii({ heroId: 7, cityId: 2, locationStatus: "FRESH" }), false);
  assert.equal(broadLocationSignalContainsPii({ heroId: 7, latitude: 25 }), true);
  assert.equal(broadLocationSignalContainsPii({ heroId: 7, serviceAddress: "private" }), true);
});

test("Live Map source is backend API and no Firestore listener remains", () => {
  const component = readFileSync("features/heroes/components/live-map-tab.tsx", "utf8");
  const service = readFileSync("features/heroes/services/heroes-service.ts", "utf8");
  assert.doesNotMatch(component, /from ["']firebase|onSnapshot\s*\(|live_locations/i);
  assert.match(service, /\/dashboard\/heroes\/live-map/);
  assert.match(component, /dashboard:hero_location_updated/);
});

test("marker click selects the Hero without rendering duplicate popup details", () => {
  const component = readFileSync("features/heroes/components/live-map-tab.tsx", "utf8");
  assert.match(component, /find\(\(item\) => item\.heroId === selectedHeroId\)/);
  assert.match(component, /onClick=\{\(\) => selectHero\(hero\)\}/);
  assert.match(component, /<Marker[\s\S]*?onClick=\{\(\) => selectFromMap\(hero\)\}/);
  assert.match(component, /const selectFromMap =[^{]+\{\s*selectHero\(hero\);/);
  assert.match(component, /const selectHero =[^{]+\{\s*setSelectedHeroId\(hero\.heroId\);/);
  assert.doesNotMatch(component, /\bInfoWindow\b/);
  assert.equal(component.match(/<HeroDetails\b/g)?.length, 1);
});

test("work-state counts and visible rows use the same filters and late markers use the booking flag", () => {
  const component = readFileSync("features/heroes/components/live-map-tab.tsx", "utf8");
  const service = readFileSync("features/heroes/services/heroes-service.ts", "utf8");
  assert.match(service, /\/dashboard\/heroes\/live-status/);
  assert.match(component, /hero\.workState && hero\.workState in WORK_STATES/);
  for (const [status, state] of [
    ["BUSY", "ON_JOB"],
    ["ON_DUTY_AVAILABLE", "AVAILABLE"],
    ["STALE", "NO_LOCATION"],
  ]) {
    assert.ok(component.includes('if (hero.status === "' + status + '") return "' + state + '"'));
  }
  assert.match(
    component,
    /quickCounts = new Map\(QUICK_VIEWS\.map[\s\S]*?allRows\.filter\(view.matches\)\.length/,
  );
  assert.match(component, /allRows\.filter\(activeView.matches\)/);
  assert.match(component, /icon=\{markerIcon\(hero\)\}/);
  assert.match(component, /activeBookingReference\?\.runningLate \? HERO_MARKER_LATE_URL : HERO_MARKER_URL/);
  assert.match(component, /validCoordinate\(hero\.latitude, hero\.longitude\)/);
});

test("service group filtering and customer route simulation render only backend ETA", () => {
  const component = readFileSync("features/heroes/components/live-map-tab.tsx", "utf8");
  const service = readFileSync("features/heroes/services/heroes-service.ts", "utf8");
  assert.match(component, /Service group/);
  assert.match(component, /Customer address simulation/);
  assert.match(component, /customerRoute/);
  assert.match(component, /Route ETA appears only when the backend route source succeeds/);
  for (const field of ["serviceGroupId", "customerLatitude", "customerLongitude"]) {
    assert.match(service, new RegExp(field));
  }
});

test("right-side selected Hero panel owns the full details and mock warning", () => {
  const component = readFileSync("features/heroes/components/live-map-tab.tsx", "utf8");
  assert.match(component, /title="Selected Hero"/);
  for (const label of [
    "Hub",
    "City / State",
    "Duty",
    "Connectivity",
    "Location",
    "Last update",
    "Accuracy",
    "Mode",
  ]) {
    assert.match(component, new RegExp(label.replace("/", "\\/")));
  }
  assert.match(component, /Mock\/synthetic location flagged/);
  assert.match(component, /heroDisplayName\(hero\)/);
  assert.match(component, /heroReferenceLabel\(hero\)/);
  assert.match(component, /onClick=\{\(\) => setSelectedHeroId\(null\)\}/);
});

test("visible map controls update the filter object passed to the snapshot query", () => {
  const source = readFileSync("features/heroes/components/live-map-tab.tsx", "utf8");
  for (const key of ["stateId", "bookingMode", "search"]) {
    assert.ok(source.includes("filters." + key));
    assert.ok(source.includes("updateFilters({ " + key));
  }
  assert.match(source, /listLiveMapHeroes\(filters\)/);
});

test("snapshot service forwards all supported filters without a network connection", async () => {
  // Compile the actual service against a recording client. Some API filters
  // have no dashboard control, so checking UI source for their names is misleading.
  const { outputFiles } = await build({
    entryPoints: ["features/heroes/services/heroes-service.ts"],
    bundle: true,
    write: false,
    format: "esm",
    plugins: [
      {
        name: "record-client",
        setup(builder) {
          builder.onResolve({ filter: /^@\/services\/api\/client$/ }, () => ({
            path: "client",
            namespace: "local",
          }));
          builder.onLoad({ filter: /.*/, namespace: "local" }, () => ({
            contents: "export default { async get(url, {params}) {return {data:{data:{url,params}}}} }",
          }));
        },
      },
    ],
  });
  const service = await import(
    "data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64")
  );
  const params = {
    stateId: 1,
    cityId: 2,
    hubId: 3,
    connectivity: "ONLINE",
    bookingMode: "NO_ACTIVE_BOOKING",
    freshness: "FRESH",
    search: "SF",
  };
  assert.deepEqual(await service.listLiveMapHeroes(params), { url: "/dashboard/heroes/live-map", params });
});

test("selection uses permission-gated exact API and never retries a denial", () => {
  const component = readFileSync("features/heroes/components/live-map-tab.tsx", "utf8");
  const service = readFileSync("features/heroes/services/heroes-service.ts", "utf8");
  assert.match(service, /live-map\/\$\{heroId\}\/location/);
  assert.match(component, /canViewExactLocation === true/);
  assert.match(component, /retry:\s*false/);
  assert.match(component, /Location unavailable|Exact location access is not available/);
});

test("reconnect rehydrates snapshot and source errors remain explicit", () => {
  const component = readFileSync("features/heroes/components/live-map-tab.tsx", "utf8");
  assert.match(component, /dashboard:hero_location_ready/);
  assert.match(component, /invalidateQueries/);
  assert.match(component, /connect_error/);
  assert.match(component, /Live updates disconnected/);
});
