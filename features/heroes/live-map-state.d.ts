export function validCoordinate(latitude: number, longitude: number): boolean;
export function locationAge(value: string | null, now?: number): string;
export function shouldRefreshSelectedHero(payload: { heroId?: number } | undefined, selectedHeroId: number | null): boolean;
export function liveMapRowsFromSnapshot<T>(items: T[] | null | undefined): T[];
export function heroDisplayName(hero: {
  heroId: number;
  displayName?: string | null;
  maskedName?: string | null;
  canViewIdentity?: boolean;
}): string;
export function heroReferenceLabel(hero: {
  heroId: number;
  heroReference?: string | null;
  canViewIdentity?: boolean;
}): string;
export function exactCoordinateLabel(
  hero: { canViewExactLocation?: boolean },
  location: { latitude?: number; longitude?: number } | null | undefined,
): string | null;
export function broadLocationSignalContainsPii(payload: Record<string, unknown> | null | undefined): boolean;
