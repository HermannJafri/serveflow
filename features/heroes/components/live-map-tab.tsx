"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { GoogleMap, Marker } from "@react-google-maps/api";
import { demoMapState } from "@/lib/maps/google-maps-loader";
import {
  Alert,
  Button,
  Card,
  Empty,
  Input,
  Pagination,
  Popover,
  Select,
  Spin,
  Tag,
  Typography,
} from "antd";
import {
  AimOutlined,
  CloseOutlined,
  ReloadOutlined,
  SearchOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { getDashboardSocket } from "@/services/socket/dashboard-socket";
import {
  getLiveMapHeroLocation,
  listHeroStates,
  listLiveMapHeroes,
  type LiveMapFilters,
  type LiveMapHeroRow,
  type LiveMapLatestLocation,
} from "../services/heroes-service";
import {
  exactCoordinateLabel,
  heroDisplayName,
  heroReferenceLabel,
  liveMapRowsFromSnapshot,
  locationAge,
  shouldRefreshSelectedHero,
  validCoordinate,
} from "../live-map-state.js";

const { Text } = Typography;
const DEFAULT_CENTER = { lat: 24.5, lng: 83.5 };

const MAP_OPTIONS: google.maps.MapOptions = {
  zoomControl: true,
  streetViewControl: false,
  mapTypeControl: false,
  fullscreenControl: true,
};

type WorkState = NonNullable<LiveMapHeroRow["workState"]>;

/**
 * The card's one badge, from attendance rather than from whether the app is
 * open.
 *
 * It used to be worked out from the connection: a hero who had punched out
 * but still had the app open read "Not On Job", as though working with
 * nothing to do; one with the app closed read "Absent" in red, on a day they
 * were never due; and a punched-in hero whose location had stopped arriving
 * read "Active", though dispatch cannot use them. Whether the app is open is
 * now said on its own line under the badge.
 */
const WORK_STATES: Record<WorkState, { label: string; color: string }> = {
  ON_JOB: { label: "On Job", color: "#7c3aed" },
  AVAILABLE: { label: "Available", color: "#16a34a" },
  NO_LOCATION: { label: "No location", color: "#d97706" },
  PUNCHED_OUT: { label: "Punched out", color: "#64748b" },
  // Not punched in today on a day they were due. There is no "Off duty":
  // punching in late brings them back, and attendance's hours decide the day.
  ABSENT: { label: "Absent", color: "#dc2626" },
  // Not punched in, and not due: said as such rather than counted absent.
  ON_LEAVE: { label: "On leave", color: "#2563eb" },
  WEEKLY_OFF: { label: "Weekly off", color: "#94a3b8" },
  // No work schedule set, so the app will not let them punch in: a setup gap
  // for the office to fix (Heroes → Schedule & Salary), not an absence.
  NO_SCHEDULE: { label: "No schedule", color: "#a16207" },
};

function heroWorkState(hero: LiveMapHeroRow): WorkState {
  // Only a state this page knows how to draw; a newer backend's extra one
  // falls through to the status reading below instead of a blank badge.
  if (hero.workState && hero.workState in WORK_STATES) return hero.workState;
  // An older backend without workState: the nearest reading of status.
  if (hero.status === "BUSY") return "ON_JOB";
  if (hero.status === "ON_DUTY_AVAILABLE") return "AVAILABLE";
  if (hero.status === "STALE") return "NO_LOCATION";
  return "ABSENT";
}

function heroWorkTag(hero: LiveMapHeroRow): { bucket: WorkState; label: string; color: string } {
  const bucket = heroWorkState(hero);
  return { bucket, ...WORK_STATES[bucket] };
}

/** The letter in the list's status-coloured circle. */
function heroInitial(hero: LiveMapHeroRow): string {
  return heroDisplayName(hero).trim().charAt(0).toUpperCase() || "H";
}

// The hero list's width, dragged by the divider between it and the map.
const LIST_WIDTH_KEY = "jf.liveMap.listWidth";
const LIST_MIN = 280;
const LIST_MAX = 640;
const LIST_DEFAULT = 360;
/** Keeps the list between its limits and always leaves the map 360 px. */
function clampListWidth(width: number, splitWidth?: number): number {
  const max = splitWidth ? Math.min(LIST_MAX, splitWidth - 360) : LIST_MAX;
  return Math.round(Math.max(LIST_MIN, Math.min(max, width)));
}

/** "App open" / "App closed", then when they punched out, then location age. */
function heroPresenceLine(hero: LiveMapHeroRow): string {
  const appOpen = hero.appConnected ?? hero.connectivityStatus === "ONLINE";
  const parts = [appOpen ? "App open" : "App closed"];
  if (hero.punchedOutAt) {
    parts.push(
      `punched out ${new Date(hero.punchedOutAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`,
    );
  }
  parts.push(`location ${locationAge(hero.lastLocationAt)}`);
  return parts.join(" · ");
}

// Local symbols distinguish late arrivals without fetching branded artwork.
const HERO_MARKER_URL = "/images/map/hero.svg";
const HERO_MARKER_LATE_URL = "/images/map/late.svg";
const HERO_MARKER_PX = 44;

function markerIcon(hero: LiveMapHeroRow): google.maps.Icon {
  return {
    url: hero.activeBookingReference?.runningLate ? HERO_MARKER_LATE_URL : HERO_MARKER_URL,
    scaledSize: new google.maps.Size(HERO_MARKER_PX, HERO_MARKER_PX),
    anchor: new google.maps.Point(HERO_MARKER_PX / 2, HERO_MARKER_PX / 2),
  };
}

/**
 * The list's quick views; the map shows the same heroes as the list. Same
 * three-way split as the card's own badge (heroWorkTag) — filtering and the
 * badge always agree on what a hero is.
 */
type QuickView = "ALL" | WorkState;
const QUICK_VIEWS: { value: QuickView; label: string; matches: (hero: LiveMapHeroRow) => boolean }[] = [
  { value: "ALL", label: "All", matches: () => true },
  ...(Object.keys(WORK_STATES) as WorkState[]).map((state) => ({
    value: state,
    label: WORK_STATES[state].label,
    matches: (hero: LiveMapHeroRow) => heroWorkState(hero) === state,
  })),
];

/**
 * Where a hero sits in the list: ready for work — fresh location, available,
 * online — first; the rest of those working after; stale locations next;
 * offline last.
 */
function heroTier(hero: LiveMapHeroRow): number {
  const state = heroWorkState(hero);
  if (state === "AVAILABLE" && hero.locationStatus === "FRESH" && hero.connectivityStatus === "ONLINE") return 0;
  if (state === "AVAILABLE" || state === "ON_JOB") return 1;
  if (state === "NO_LOCATION") return 2;
  if (state === "PUNCHED_OUT") return 3;
  if (state === "ABSENT") return 4;
  if (state === "NO_SCHEDULE") return 5;
  return 6;
}

/** Tier, then connected before not, then the latest location first. */
function compareHeroes(a: LiveMapHeroRow, b: LiveMapHeroRow): number {
  const tier = heroTier(a) - heroTier(b);
  if (tier !== 0) return tier;
  const online = Number(b.connectivityStatus === "ONLINE") - Number(a.connectivityStatus === "ONLINE");
  if (online !== 0) return online;
  const at = (value: string | null) => (value ? new Date(value).getTime() : 0);
  return at(b.lastLocationAt) - at(a.lastLocationAt);
}

/** A card picked on the map blinks three times. */
const FLASH_CSS = `
@keyframes jfLiveMapFlash {
  0%, 50%, 100% { box-shadow: 0 0 0 0 rgba(128, 59, 163, 0); }
  25%, 75% { box-shadow: 0 0 0 3px rgba(128, 59, 163, 0.6); }
}
.jf-live-map-flash { border-radius: 8px; animation: jfLiveMapFlash 0.8s ease-in-out 3; }
`;
const FLASH_MS = 2400;

function HeroDetails({
  hero,
  exact,
}: {
  hero: LiveMapHeroRow;
  exact?: LiveMapLatestLocation | null;
}) {
  const location = exact?.location ?? null;
  const coordinates = exactCoordinateLabel(hero, location);
  const locationStatus = exact?.locationStatus ?? hero.locationStatus;
  const lastLocationAt = location?.locationUpdatedAt ?? hero.lastLocationAt;
  const accuracy = location?.accuracyMeters ?? hero.accuracyMeters;
  const mode = location?.mode ?? hero.mode;
  const isMocked = location?.isMocked ?? hero.isMocked;
  const detailStyle = { display: "grid", gridTemplateColumns: "105px minmax(0, 1fr)", gap: "5px 10px" } as const;

  const line = (label: string, value: React.ReactNode) => (
    <Fragment key={label}>
      <span style={{ color: "var(--jf-text-secondary)", fontWeight: 600 }}>{label}</span>
      <span style={{ color: "var(--jf-text)", overflowWrap: "anywhere" }}>{value || "—"}</span>
    </Fragment>
  );

  return (
    <div
      data-testid="live-map-hero-details"
      style={{
        width: "100%",
        maxWidth: "100%",
        padding: 0,
        color: "var(--jf-text)",
        background: "transparent",
        fontSize: 12,
        lineHeight: 1.45,
      }}
    >
      <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 2 }}>{heroDisplayName(hero)}</div>
      <div style={{ color: "var(--jf-text-secondary)", marginBottom: 9 }}>{heroReferenceLabel(hero)}</div>
      <div style={detailStyle}>
        {line("Hub", hero.hub?.name)}
        {line("City / State", [hero.city?.name, hero.state?.name].filter(Boolean).join(" · "))}
        {line("Duty", hero.dutyStatus)}
        {line("Connectivity", hero.connectivityStatus)}
        {line("Availability", hero.status)}
        {line("Service groups", hero.serviceGroups.map((group) => group.name).join(", "))}
        {line("Location", locationStatus)}
        {line("Last update", locationAge(lastLocationAt))}
        {line("Accuracy", accuracy == null ? "Unavailable" : `${Math.round(accuracy)} m`)}
        {line("Mode", mode ?? "No active location mode")}
        {line("Active booking", hero.activeBookingReference
          ? `${hero.activeBookingReference.reference} · ${hero.activeBookingReference.status}`
          : "None")}
        {hero.customerRoute && line(
          "Customer route",
          `${Math.ceil(hero.customerRoute.etaSeconds / 60)} min · ${(hero.customerRoute.distanceMeters / 1000).toFixed(1)} km`,
        )}
        {coordinates && line("Coordinates", coordinates)}
      </div>
      {!hero.canViewExactLocation && (
        <div style={{ marginTop: 9, color: "#92400e", fontWeight: 600 }}>Exact location restricted</div>
      )}
      {hero.canViewExactLocation && locationStatus === "UNAVAILABLE" && (
        <div style={{ marginTop: 9, color: "#475569", fontWeight: 600 }}>Location unavailable</div>
      )}
      {isMocked && (
        <div style={{ marginTop: 9, color: "#c026d3", fontWeight: 700 }}>
          <WarningOutlined /> Mock/synthetic location flagged
        </div>
      )}
    </div>
  );
}

export function LiveMapTab() {
  const queryClient = useQueryClient();
  const mapRef = useRef<google.maps.Map | null>(null);
  const [selectedHeroId, setSelectedHeroId] = useState<number | null>(null);
  const [quickView, setQuickView] = useState<QuickView>("ALL");
  const [flashHeroId, setFlashHeroId] = useState<number | null>(null);
  const cardRefs = useRef(new Map<number, HTMLDivElement>());
  const flashTimer = useRef<number | null>(null);
  useEffect(() => () => {
    if (flashTimer.current != null) window.clearTimeout(flashTimer.current);
  }, []);
  const [socketConnected, setSocketConnected] = useState(false);
  const [socketError, setSocketError] = useState<string | null>(null);
  // The most the API sends at once (100). The list is ordered here, so the
  // heroes ready for work only come first when they are all on one page.
  const [filters, setFilters] = useState<LiveMapFilters>({ page: 1, limit: 100 });
  const [customerLatitude, setCustomerLatitude] = useState("");
  const [customerLongitude, setCustomerLongitude] = useState("");

  // How wide the hero list is. Dragged by the divider, remembered per browser,
  // and never so wide the map has no room.
  const splitRef = useRef<HTMLDivElement | null>(null);
  const [listWidth, setListWidth] = useState<number>(() => {
    // The tab mounts on click, in the browser; this only guards a server render.
    if (typeof window === "undefined") return LIST_DEFAULT;
    try {
      const saved = Number(window.localStorage.getItem(LIST_WIDTH_KEY));
      return Number.isFinite(saved) && saved > 0 ? clampListWidth(saved) : LIST_DEFAULT;
    } catch {
      return LIST_DEFAULT;
    }
  });
  const saveListWidth = useCallback((width: number) => {
    const next = clampListWidth(width, splitRef.current?.clientWidth);
    setListWidth(next);
    try {
      window.localStorage.setItem(LIST_WIDTH_KEY, String(next));
    } catch {
      // Storage refused (private window): the width still applies for this visit.
    }
  }, []);
  const startResize = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const split = splitRef.current;
    if (!split) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const left = split.getBoundingClientRect().left;
    const onMove = (move: PointerEvent) => saveListWidth(move.clientX - left);
    const onUp = () => {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("pointercancel", onUp);
      document.body.classList.remove("lm-resizing");
    };
    document.body.classList.add("lm-resizing");
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onUp);
  }, [saveListWidth]);

  const { isLoaded, loadError } = demoMapState;
  const onMapLoad = useCallback((map: google.maps.Map) => { mapRef.current = map; }, []);

  const listQuery = useQuery({
    queryKey: ["heroes", "live-map", filters],
    queryFn: () => listLiveMapHeroes(filters),
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
  const selectedRow = listQuery.data?.items.find((item) => item.heroId === selectedHeroId) ?? null;
  const locationQuery = useQuery({
    queryKey: ["heroes", "live-map", "location", selectedHeroId],
    queryFn: () => getLiveMapHeroLocation(selectedHeroId!),
    enabled: selectedHeroId != null && selectedRow?.canViewExactLocation === true,
    retry: false,
  });

  const statesQuery = useQuery({ queryKey: ["geography", "states"], queryFn: listHeroStates });

  useEffect(() => {
    let socket: ReturnType<typeof getDashboardSocket> | null = null;
    try {
      socket = getDashboardSocket();
      const refresh = (payload?: { heroId?: number }) => {
        void queryClient.invalidateQueries({ queryKey: ["heroes", "live-map"] });
        if (shouldRefreshSelectedHero(payload, selectedHeroId)) {
          void queryClient.invalidateQueries({
            queryKey: ["heroes", "live-map", "location", selectedHeroId],
          });
        }
      };
      const onConnect = () => {
        setSocketConnected(true);
        setSocketError(null);
      };
      const onDisconnect = () => setSocketConnected(false);
      const onConnectError = (error: Error) => {
        setSocketConnected(false);
        setSocketError(error.message || "Live update connection unavailable");
      };
      const onReady = () => refresh();

      const initialStateTimer = window.setTimeout(() => {
        setSocketConnected(socket?.connected === true);
      }, 0);
      socket.on("connect", onConnect);
      socket.on("disconnect", onDisconnect);
      socket.on("connect_error", onConnectError);
      socket.on("dashboard:hero_location_ready", onReady);
      socket.on("dashboard:hero_location_updated", refresh);
      socket.on("dashboard:hero_location_stale", refresh);
      socket.on("dashboard:hero_duty_changed", refresh);
      socket.on("dashboard:hero_booking_tracking_updated", refresh);

      return () => {
        window.clearTimeout(initialStateTimer);
        socket?.off("connect", onConnect);
        socket?.off("disconnect", onDisconnect);
        socket?.off("connect_error", onConnectError);
        socket?.off("dashboard:hero_location_ready", onReady);
        socket?.off("dashboard:hero_location_updated", refresh);
        socket?.off("dashboard:hero_location_stale", refresh);
        socket?.off("dashboard:hero_duty_changed", refresh);
        socket?.off("dashboard:hero_booking_tracking_updated", refresh);
      };
    } catch (error) {
      const errorTimer = window.setTimeout(() => {
        setSocketError(error instanceof Error ? error.message : "Live update connection unavailable");
      }, 0);
      return () => window.clearTimeout(errorTimer);
    }
  }, [queryClient, selectedHeroId]);

  const selectedLocation = locationQuery.data?.location ?? null;
  const markerPosition = useMemo(() => {
    if (!selectedLocation || !validCoordinate(selectedLocation.latitude, selectedLocation.longitude)) return null;
    return { lat: selectedLocation.latitude, lng: selectedLocation.longitude };
  }, [selectedLocation]);

  useEffect(() => {
    if (!markerPosition) return;
    mapRef.current?.panTo(markerPosition);
    mapRef.current?.setZoom(15);
  }, [markerPosition]);

  const updateFilters = (patch: Partial<LiveMapFilters>) => {
    setFilters((current) => ({ ...current, ...patch, page: patch.page ?? 1 }));
    setSelectedHeroId(null);
  };

  const selectHero = (hero: LiveMapHeroRow) => {
    setSelectedHeroId(hero.heroId);
  };

  // Picked on the map: bring its card into view in the list and make it blink.
  const selectFromMap = (hero: LiveMapHeroRow) => {
    selectHero(hero);
    setFlashHeroId(hero.heroId);
    if (flashTimer.current != null) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlashHeroId(null), FLASH_MS);
    window.requestAnimationFrame(() => {
      cardRefs.current.get(hero.heroId)?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const allRows = liveMapRowsFromSnapshot(listQuery.data?.items) as LiveMapHeroRow[];
  const quickCounts = new Map(QUICK_VIEWS.map((view) => [view.value, allRows.filter(view.matches).length]));
  const activeView = QUICK_VIEWS.find((view) => view.value === quickView) ?? QUICK_VIEWS[0];
  // The list and the map show the same heroes, ready ones first.
  const rows = allRows.filter(activeView.matches).sort(compareHeroes);

  return (
    <div className="lm">
      <style>{FLASH_CSS}</style>

      {listQuery.isError && (
        <Alert
          type="error"
          showIcon
          message="Live Map data source unavailable"
          description="The checked-in Hero list could not be loaded from the backend. No Firestore fallback is used."
          action={<Button size="small" onClick={() => void listQuery.refetch()}>Retry</Button>}
        />
      )}
      {socketError && <Alert type="warning" showIcon message="Live updates disconnected" description={socketError} />}

      {/* One toolbar: filters on the left, liveness and refresh on the right. */}
      <div className="lm-toolbar">
        <div className="lm-toolbar-filters">
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Search Hero name/reference"
            value={filters.search}
            onChange={(event) => updateFilters({ search: event.target.value || undefined })}
            style={{ width: 230 }}
          />
          <Select
            allowClear placeholder="State" style={{ width: 150 }} value={filters.stateId}
            options={statesQuery.data?.map((item) => ({ value: item.id, label: item.name }))}
            onChange={(stateId) => updateFilters({ stateId })}
          />
          <Select
            allowClear placeholder="Booking" style={{ width: 170 }} value={filters.bookingMode}
            options={[
              { value: "ACTIVE_BOOKING", label: "Active booking" },
              { value: "NO_ACTIVE_BOOKING", label: "No active booking" },
            ]}
            onChange={(bookingMode) => updateFilters({ bookingMode })}
          />
          <Popover
            trigger="click"
            placement="bottomLeft"
            title="Customer address simulation"
            content={(
              <div className="lm-sim">
                <Input
                  aria-label="Customer latitude"
                  placeholder="Customer latitude"
                  value={customerLatitude}
                  onChange={(event) => setCustomerLatitude(event.target.value)}
                />
                <Input
                  aria-label="Customer longitude"
                  placeholder="Customer longitude"
                  value={customerLongitude}
                  onChange={(event) => setCustomerLongitude(event.target.value)}
                />
                <Button
                  type="primary"
                  block
                  onClick={() => {
                    const latitude = Number(customerLatitude);
                    const longitude = Number(customerLongitude);
                    updateFilters({
                      customerLatitude: Number.isFinite(latitude) ? latitude : undefined,
                      customerLongitude: Number.isFinite(longitude) ? longitude : undefined,
                    });
                  }}
                >
                  Find nearest available Heroes
                </Button>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Route ETA appears only when the backend route source succeeds.
                </Text>
              </div>
            )}
          >
            <Button icon={<AimOutlined />}>Nearest to customer</Button>
          </Popover>
        </div>
        <div className="lm-toolbar-live">
          <span className={`lm-live-dot${socketConnected ? " lm-live-dot--on" : ""}`} />
          <Text type="secondary" style={{ fontSize: 12 }}>
            {socketConnected ? "Live" : "Polling"}
            {listQuery.data?.refreshedAt ? ` · refreshed ${locationAge(listQuery.data.refreshedAt)}` : ""}
          </Text>
          <Button
            icon={<ReloadOutlined />}
            loading={listQuery.isFetching}
            onClick={() => void listQuery.refetch()}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Status chips: the counts and the filter in one row. */}
      <div className="lm-chips" role="tablist" aria-label="Hero status">
        {QUICK_VIEWS.map((view) => {
          const active = view.value === quickView;
          const color = view.value === "ALL" ? "var(--jf-text-secondary)" : WORK_STATES[view.value].color;
          return (
            <button
              key={view.value}
              type="button"
              role="tab"
              aria-selected={active}
              className={`lm-chip${active ? " lm-chip--on" : ""}`}
              style={{ ["--lm-chip" as string]: color }}
              onClick={() => setQuickView(view.value)}
            >
              <span className="lm-chip-dot" />
              <span>{view.label}</span>
              <span className="lm-chip-count">{quickCounts.get(view.value) ?? 0}</span>
            </button>
          );
        })}
      </div>

      {/* List | drag handle | map. The handle moves the split; the width is remembered. */}
      <div ref={splitRef} className="lm-split" style={{ ["--lm-list" as string]: `${listWidth}px` }}>
        <aside className="lm-list" aria-label="Heroes">
          <div className="lm-list-head">
            <Text strong>{activeView.label}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>{rows.length} heroes</Text>
          </div>
          <div className="lm-list-scroll">
            {listQuery.isLoading ? (
              <div style={{ textAlign: "center", padding: 48 }}><Spin /></div>
            ) : rows.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                style={{ marginTop: 48 }}
                description={allRows.length === 0
                  ? "No checked-in Heroes match the current scope and filters."
                  : "No heroes in this view."}
              />
            ) : rows.map((hero) => {
              const tag = heroWorkTag(hero);
              const selected = selectedHeroId === hero.heroId;
              return (
                <div
                  key={hero.heroId}
                  ref={(node) => {
                    if (node) cardRefs.current.set(hero.heroId, node);
                    else cardRefs.current.delete(hero.heroId);
                  }}
                  role="button"
                  tabIndex={0}
                  aria-pressed={selected}
                  className={[
                    "lm-hero",
                    selected ? "lm-hero--on" : "",
                    flashHeroId === hero.heroId ? "jf-live-map-flash" : "",
                  ].filter(Boolean).join(" ")}
                  style={{ ["--lm-state" as string]: tag.color }}
                  onClick={() => selectHero(hero)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      selectHero(hero);
                    }
                  }}
                >
                  <span className="lm-avatar" aria-hidden>{heroInitial(hero)}</span>
                  <div className="lm-hero-main">
                    <div className="lm-hero-top">
                      <span className="lm-hero-name">{heroDisplayName(hero)}</span>
                      <span className="lm-pill">{tag.label}</span>
                    </div>
                    <div className="lm-hero-sub">
                      {[heroReferenceLabel(hero), hero.hub?.name].filter(Boolean).join(" · ")}
                    </div>
                    <div className="lm-hero-meta">{heroPresenceLine(hero)}</div>
                    {hero.activeBookingReference && (
                      <div className="lm-hero-booking">
                        <span>{hero.activeBookingReference.reference} · {hero.activeBookingReference.status}</span>
                        {hero.activeBookingReference.runningLate ? <Tag color="orange">Running late</Tag> : null}
                      </div>
                    )}
                    {hero.customerRoute && (
                      <div className="lm-hero-route">
                        Route {Math.ceil(hero.customerRoute.etaSeconds / 60)} min · {(hero.customerRoute.distanceMeters / 1000).toFixed(1)} km
                      </div>
                    )}
                    {hero.isMocked && <Tag color="magenta" icon={<WarningOutlined />}>Mock/synthetic</Tag>}
                  </div>
                </div>
              );
            })}
          </div>
          {(listQuery.data?.total ?? 0) > filters.limit && (
            <div className="lm-list-foot">
              <Pagination
                simple
                current={filters.page}
                pageSize={filters.limit}
                total={listQuery.data?.total}
                onChange={(page) => updateFilters({ page })}
              />
            </div>
          )}
        </aside>

        <div
          className="lm-divider"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize hero list"
          aria-valuenow={listWidth}
          aria-valuemin={LIST_MIN}
          aria-valuemax={LIST_MAX}
          tabIndex={0}
          title="Drag to resize · double-click to reset"
          onPointerDown={startResize}
          onDoubleClick={() => saveListWidth(LIST_DEFAULT)}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") saveListWidth(listWidth - 24);
            if (event.key === "ArrowRight") saveListWidth(listWidth + 24);
          }}
        >
          <span className="lm-divider-grip" />
        </div>

        <section className="lm-map">
          {loadError ? (
            <Alert type="error" showIcon message="Map provider failed to load" style={{ margin: 16 }} />
          ) : !isLoaded ? (
            <div style={{ display: "grid", placeItems: "center", height: "100%" }}><Spin size="large" /></div>
          ) : (
            <GoogleMap
              mapContainerStyle={{ width: "100%", height: "100%" }}
              center={DEFAULT_CENTER}
              zoom={6}
              options={MAP_OPTIONS}
              onLoad={onMapLoad}
            >
              {rows.filter((hero) => (
                hero.latitude != null
                && hero.longitude != null
                && validCoordinate(hero.latitude, hero.longitude)
              )).map((hero) => (
                <Marker
                  key={hero.heroId}
                  position={{ lat: hero.latitude!, lng: hero.longitude! }}
                  title={heroDisplayName(hero)}
                  onClick={() => selectFromMap(hero)}
                  icon={markerIcon(hero)}
                />
              ))}
            </GoogleMap>
          )}

          {selectedRow && (
            <Card
              size="small"
              title="Selected Hero"
              extra={(
                <Button
                  type="text"
                  size="small"
                  aria-label="Close selected Hero details"
                  icon={<CloseOutlined />}
                  onClick={() => setSelectedHeroId(null)}
                />
              )}
              className="lm-selected"
            >
              <HeroDetails hero={selectedRow} exact={locationQuery.data} />
            </Card>
          )}
          {selectedRow?.canViewExactLocation && locationQuery.isLoading && (
            <div style={{ position: "absolute", top: 16, right: 16 }}><Spin /></div>
          )}
          {selectedRow?.canViewExactLocation && locationQuery.isError && (
            <Alert
              type="error"
              showIcon
              message="Latest location could not be loaded"
              description="The authorized location request failed and will not be retried automatically."
              style={{ position: "absolute", bottom: 16, left: 16, right: 16 }}
            />
          )}
        </section>
      </div>
    </div>
  );
}
