export function validCoordinate(latitude, longitude) {
  return Number.isFinite(latitude) && Number.isFinite(longitude) &&
    latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180 &&
    !(Math.abs(latitude) < 0.000001 && Math.abs(longitude) < 0.000001);
}

export function locationAge(value, now = Date.now()) {
  if (!value) return "Location unavailable";
  const seconds = Math.max(0, Math.floor((now - new Date(value).getTime()) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.floor(minutes / 60)}h ago`;
}

export function shouldRefreshSelectedHero(payload, selectedHeroId) {
  return selectedHeroId != null && payload?.heroId === selectedHeroId;
}

export function liveMapRowsFromSnapshot(items) {
  // The backend snapshot is attendance-first. Never remove rows merely
  // because their latest location is stale or unavailable.
  return Array.isArray(items) ? items : [];
}

export function heroDisplayName(hero) {
  const displayName = typeof hero?.displayName === "string" ? hero.displayName.trim() : "";
  const maskedName = typeof hero?.maskedName === "string" ? hero.maskedName.trim() : "";
  if (hero?.canViewIdentity === true && displayName) return displayName;
  return maskedName || displayName || `Hero H-${String(hero?.heroId ?? 0).padStart(6, "0")}`;
}

export function heroReferenceLabel(hero) {
  const reference = hero?.heroReference || `H-${String(hero?.heroId ?? 0).padStart(6, "0")}`;
  return hero?.canViewIdentity === true
    ? `Ref: ${reference} · ID: ${hero.heroId}`
    : `Ref: ${reference}`;
}

export function exactCoordinateLabel(hero, location) {
  if (hero?.canViewExactLocation !== true) return null;
  if (!validCoordinate(location?.latitude, location?.longitude)) return null;
  return `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`;
}

export function broadLocationSignalContainsPii(payload) {
  const forbidden = ["latitude", "longitude", "lat", "lng", "phone", "customerName", "customerPhone", "serviceAddress"];
  return forbidden.some((key) => Object.hasOwn(payload ?? {}, key));
}
