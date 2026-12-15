"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Circle, GoogleMap, InfoWindow, Marker } from "@react-google-maps/api";
import { demoMapState } from "@/lib/maps/google-maps-loader";
import { HeatCanvas } from "@/components/maps/heat-canvas";
import { Segmented, Select, Spin, Typography } from "antd";
import { EnvironmentOutlined } from "@ant-design/icons";
import { getBookingAreas, listBookings } from "../services/bookings-service";
import type { BookingListItem } from "../types";
import { formatTime12h } from "@/lib/utils/format-time";

const { Text } = Typography;

const MAP_CONTAINER: React.CSSProperties = { width: "100%", height: "100%" };
const DEFAULT_CENTER = { lat: 25.5, lng: 84.5 };
const DEV = process.env.NODE_ENV === "development";

const STATUS_OPTIONS = [
  { value: "", label: "All Statuses" },
  { value: "DRAFT", label: "Draft" },
  { value: "PENDING_PAYMENT", label: "Pending Payment" },
  { value: "PENDING_ASSIGNMENT", label: "Pending Assignment" },
  { value: "ASSIGNED", label: "Assigned" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "ON_THE_WAY", label: "On The Way" },
  { value: "ARRIVED", label: "Arrived" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "REFUNDED", label: "Refunded" },
  { value: "ON_HOLD", label: "On Hold" },
];

const STATUS_COLOR: Record<string, string> = {
  DRAFT: "#9ca3af",
  PENDING_PAYMENT: "#eab308",
  PENDING_ASSIGNMENT: "#f59e0b",
  ASSIGNED: "#3b82f6",
  ACCEPTED: "#0ea5e9",
  ON_THE_WAY: "#6366f1",
  ARRIVED: "#8b5cf6",
  IN_PROGRESS: "#7c3aed",
  COMPLETED: "#22c55e",
  CANCELLED: "#ef4444",
  REFUNDED: "#f97316",
  ON_HOLD: "#9ca3af",
};

interface Coordinates {
  lat: number;
  lng: number;
}

/**
 * Defensive coordinate extractor. The dashboard API currently returns
 * `latitude` / `longitude` as decimal strings on the booking itself, but
 * this normalizes a few other field-name shapes in case the source ever
 * changes (e.g. nested customerAddress/address objects) and rejects
 * invalid/placeholder values instead of silently plotting (0, 0).
 */
function getBookingCoordinates(booking: BookingListItem): Coordinates | null {
  const b = booking as BookingListItem & {
    lat?: string | number | null;
    lng?: string | number | null;
    customerLatitude?: string | number | null;
    customerLongitude?: string | number | null;
    customerLat?: string | number | null;
    customerLng?: string | number | null;
    customerAddress?: { latitude?: string | number | null; longitude?: string | number | null } | null;
    address?: { latitude?: string | number | null; longitude?: string | number | null } | null;
    serviceAddressLatitude?: string | number | null;
    serviceAddressLongitude?: string | number | null;
  };

  const rawLat =
    b.latitude ??
    b.lat ??
    b.customerLatitude ??
    b.customerLat ??
    b.customerAddress?.latitude ??
    b.address?.latitude ??
    b.serviceAddressLatitude ??
    null;
  const rawLng =
    b.longitude ??
    b.lng ??
    b.customerLongitude ??
    b.customerLng ??
    b.customerAddress?.longitude ??
    b.address?.longitude ??
    b.serviceAddressLongitude ??
    null;

  if (rawLat === null || rawLng === null || rawLat === undefined || rawLng === undefined) {
    return null;
  }

  const lat = typeof rawLat === "number" ? rawLat : Number.parseFloat(String(rawLat));
  const lng = typeof rawLng === "number" ? rawLng : Number.parseFloat(String(rawLng));

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  if (lat === 0 && lng === 0) return null; // (0, 0) is treated as "no real location"

  return { lat, lng };
}

type BookingMapView = "pins" | "areas" | "heat";

interface Props {
  onSelect: (id: number) => void;
}

export function BookingMapTab({ onSelect }: Props) {
  const [statusFilter, setStatusFilter] = useState("");

  const { isLoaded, loadError } = demoMapState;

  const { data, isLoading } = useQuery({
    queryKey: ["bookings-map", statusFilter],
    queryFn: () =>
      // Backend caps `limit` at 100 (express-validator `max: 100`) — requesting
      // more than that fails the whole request with a 422 and silently empties
      // the map. Page through results so the map isn't truncated past 100 bookings.
      listBookings({
        limit: 100,
        ...(statusFilter ? { status: statusFilter } : {}),
      }),
    staleTime: 60_000,
  });

  const allBookings = useMemo(() => data?.bookings ?? [], [data]);

  // "Where is this job" and "where is our work coming from" are different
  // questions. Pins answer the first, one page of bookings at a time; the
  // second needs every located booking, which only the server can count.
  const [view, setView] = useState<BookingMapView>("pins");
  const { data: areas = [], isLoading: areasLoading } = useQuery({
    queryKey: ["booking-areas", statusFilter],
    queryFn: () => getBookingAreas({ status: statusFilter || undefined }),
    enabled: view !== "pins",
    staleTime: 5 * 60_000,
  });
  const busiest = areas[0]?.count ?? 1;

  // Plain lat/lng/weight: the canvas projects them itself, so none of this
  // waits on the Maps script.
  const heatPoints = useMemo(
    () => areas.map((area) => ({ lat: area.latitude, lng: area.longitude, weight: area.count })),
    [areas],
  );

  // Without a ceiling the single busiest cell sets the top of the scale and
  // every other city renders the same faint blue. The 90th percentile keeps
  // the genuinely busy places hot while leaving the rest readable.
  const heatMax = useMemo(() => {
    if (areas.length === 0) return 1;
    const counts = areas.map((area) => area.count).sort((a, b) => a - b);
    return Math.max(1, counts[Math.floor(counts.length * 0.9)] ?? counts[counts.length - 1]);
  }, [areas]);
  const [areaSelected, setAreaSelected] = useState<{ latitude: number; longitude: number; count: number } | null>(null);
  const [areaLabel, setAreaLabel] = useState<string | null>(null);

  /** Named on demand — one geocode for the cell actually clicked, not 500. */
  const describeArea = useCallback((area: { latitude: number; longitude: number; count: number }) => {
    setAreaSelected(area);
    setAreaLabel(null);
    if (!window.google) return;
    const geocoder = new window.google.maps.Geocoder();
    void geocoder
      .geocode({ location: { lat: area.latitude, lng: area.longitude } })
      .then(({ results }) => {
        const named = results.find((r) => r.types.includes("sublocality") || r.types.includes("locality"))
          ?? results[0];
        setAreaLabel(named?.formatted_address ?? null);
      })
      .catch(() => setAreaLabel(null));
  }, []);

  const mappable = useMemo(
    () =>
      allBookings.reduce<Array<{ booking: BookingListItem; coords: Coordinates }>>((acc, booking) => {
        const coords = getBookingCoordinates(booking);
        if (coords) acc.push({ booking, coords });
        return acc;
      }, []),
    [allBookings],
  );

  useEffect(() => {
    if (!DEV) return;
    console.log("[BookingMapTab] total bookings received:", allBookings.length);
    console.log("[BookingMapTab] bookings with valid coordinates:", mappable.length);
    if (allBookings[0]) {
      console.log("[BookingMapTab] raw booking sample:", allBookings[0]);
    }
    if (mappable[0]) {
      console.log("[BookingMapTab] normalized coordinates sample:", mappable[0].coords);
    }
  }, [allBookings, mappable]);

  const mapRef = useRef<google.maps.Map | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  // State as well as the ref: the heat canvas has to re-render once the map
  // exists, and a ref assignment does not trigger that.
  const [mapInstance, setMapInstance] = useState<google.maps.Map | null>(null);
  const [selected, setSelected] = useState<{ booking: BookingListItem; coords: Coordinates } | null>(null);

  const onLoad = useCallback((map: google.maps.Map) => {
    mapRef.current = map;
    setMapInstance(map);
  }, []);

  const fitBoundsToMappable = useCallback(() => {
    const map = mapRef.current;
    if (!map || !isLoaded || typeof window === "undefined") return;
    if (mappable.length === 0) return;
    if (mappable.length === 1) {
      map.setCenter(mappable[0].coords);
      map.setZoom(14);
      return;
    }
    const bounds = new window.google.maps.LatLngBounds();
    mappable.forEach(({ coords }) => bounds.extend(coords));
    map.fitBounds(bounds, 80);
  }, [mappable, isLoaded]);

  // Re-fit bounds whenever the filtered/mappable list changes
  useEffect(() => {
    fitBoundsToMappable();
  }, [fitBoundsToMappable]);

  // Ant Design Tabs mounts every pane up front and hides inactive ones with
  // `display:none`, so this tab's GoogleMap can initialize against a
  // zero-size container before the user ever clicks "Booking Map" — its
  // fitBounds math comes out wrong and never recovers on its own. Watch the
  // container and re-fit once it actually gets a real size (tab activated).
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let lastWidth = 0;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0;
      if (width > 0 && lastWidth === 0 && mapRef.current && typeof window !== "undefined" && window.google) {
        window.google.maps.event.trigger(mapRef.current, "resize");
        fitBoundsToMappable();
      }
      lastWidth = width;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [fitBoundsToMappable]);

  const formatSchedule = (b: BookingListItem) => {
    if (!b.scheduledDate) return "Not scheduled";
    const d = new Date(b.scheduledDate);
    const dateStr = d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    const timeStr = b.scheduledFromTime
      ? ` · ${formatTime12h(b.scheduledFromTime)}`
      : "";
    return dateStr + timeStr;
  };

  const noBookingsMatchFilter = !isLoading && allBookings.length === 0;
  const bookingsExistButNoCoords = !isLoading && allBookings.length > 0 && mappable.length === 0;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "calc(100vh - 260px)",
        minHeight: 500,
      }}
    >
      {/* Toolbar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          marginBottom: 10,
          flexWrap: "wrap",
        }}
      >
        <Segmented
          size="small"
          value={view}
          onChange={(v) => {
            setSelected(null);
            setAreaSelected(null);
            setView(v as BookingMapView);
          }}
          options={[
            { value: "pins", label: "Pins" },
            { value: "areas", label: "Areas" },
            { value: "heat", label: "Heat map" },
          ]}
        />
        <Select
          style={{ width: 200 }}
          value={statusFilter}
          onChange={(v) => {
            setSelected(null);
            setStatusFilter(v as string);
          }}
          options={STATUS_OPTIONS}
          size="small"
          placeholder="Filter by status"
        />
        {view !== "pins" ? (
          areasLoading ? <Spin size="small" /> : (
            <Text type="secondary" style={{ fontSize: 12 }}>
              {areas.reduce((sum, a) => sum + a.count, 0).toLocaleString("en-IN")} bookings across{" "}
              {areas.length} area{areas.length !== 1 ? "s" : ""} ·{" "}
              {view === "heat" ? "warmer is busier" : "circle size is how many"}
            </Text>
          )
        ) : isLoading ? (
          <Spin size="small" />
        ) : (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {mappable.length} location{mappable.length !== 1 ? "s" : ""} shown
            {allBookings.length > 0 &&
              ` · ${allBookings.length - mappable.length} without coordinates`}
            {DEV && ` (dev: ${allBookings.length} fetched)`}
          </Text>
        )}
      </div>

      {/* Map container */}
      <div
        ref={mapContainerRef}
        style={{
          flex: 1,
          borderRadius: 12,
          overflow: "hidden",
          border: "1px solid var(--jf-border)",
          position: "relative",
          background: "var(--jf-surface-muted)",
        }}
      >
        {/* Spinner overlay while loading */}
        {(isLoading || !isLoaded) && !loadError && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "color-mix(in srgb, var(--jf-surface) 75%, transparent)",
              zIndex: 10,
            }}
          >
            <Spin tip="Loading map…" />
          </div>
        )}

        {/* Empty state overlay */}
        {isLoaded && view === "pins" && (noBookingsMatchFilter || bookingsExistButNoCoords) && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              zIndex: 10,
              background: "color-mix(in srgb, var(--jf-surface) 88%, transparent)",
            }}
          >
            <EnvironmentOutlined style={{ fontSize: 40, color: "var(--jf-text-muted)" }} />
            <Text type="secondary">
              {noBookingsMatchFilter
                ? "No bookings found for this filter."
                : "Bookings found, but no saved customer latitude/longitude is available."}
            </Text>
            {bookingsExistButNoCoords && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                {allBookings.length} booking{allBookings.length !== 1 ? "s" : ""} matched this filter, none have location data yet.
              </Text>
            )}
          </div>
        )}

        {loadError && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
              gap: 8,
              color: "var(--jf-text-secondary)",
            }}
          >
            <EnvironmentOutlined />
            <Text type="secondary">Failed to load Google Maps</Text>
          </div>
        )}

        {!loadError && isLoaded && (
          <GoogleMap
            mapContainerStyle={MAP_CONTAINER}
            center={DEFAULT_CENTER}
            zoom={6}
            onLoad={onLoad}
            options={{
              streetViewControl: false,
              mapTypeControl: false,
              fullscreenControl: true,
              zoomControl: true,
            }}
          >
            {view === "areas" && areas.map((area) => {
              const share = area.count / busiest;
              return (
                <Circle
                  key={`${area.latitude},${area.longitude}`}
                  center={{ lat: area.latitude, lng: area.longitude }}
                  // Area, not radius, scales with the count — a circle twice
                  // as wide looks four times as busy otherwise.
                  radius={300 + Math.sqrt(share) * 1400}
                  options={{
                    strokeColor: "#7c3aed",
                    strokeOpacity: 0.85,
                    strokeWeight: 1,
                    fillColor: share > 0.6 ? "#6d28d9" : share > 0.3 ? "#8b5cf6" : "#c4b5fd",
                    fillOpacity: 0.45,
                    clickable: true,
                  }}
                  onClick={() => describeArea(area)}
                />
              );
            })}

            {view === "areas" && areaSelected && (
              <InfoWindow
                position={{ lat: areaSelected.latitude, lng: areaSelected.longitude }}
                onCloseClick={() => setAreaSelected(null)}
              >
                <div style={{ minWidth: 180 }}>
                  <Text strong style={{ display: "block" }}>
                    {areaSelected.count} booking{areaSelected.count !== 1 ? "s" : ""}
                  </Text>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {areaLabel ?? `${areaSelected.latitude.toFixed(3)}, ${areaSelected.longitude.toFixed(3)}`}
                  </Text>
                </div>
              </InfoWindow>
            )}

            {view === "pins" && mappable.map(({ booking, coords }) => (
              <Marker
                key={booking.id}
                position={coords}
                title={`${booking.bookingNo} · ${booking.customerName}`}
                onClick={() => setSelected({ booking, coords })}
              />
            ))}

            {selected && (
              <InfoWindow
                position={selected.coords}
                onCloseClick={() => setSelected(null)}
                options={{
                  pixelOffset: new window.google.maps.Size(0, -36),
                }}
              >
                <div
                  style={{ minWidth: 220, maxWidth: 280, fontFamily: "system-ui, sans-serif" }}
                >
                  {/* Booking ID + customer */}
                  <div style={{ marginBottom: 8 }}>
                    <div
                      style={{ fontWeight: 700, fontSize: 13, color: "#111827", marginBottom: 2 }}
                    >
                      {selected.booking.bookingNo}
                    </div>
                    <div style={{ fontSize: 12, color: "#374151", fontWeight: 600 }}>
                      {selected.booking.customerName}
                    </div>
                    {selected.booking.customerPhone && (
                      <div style={{ fontSize: 11, color: "#6b7280" }}>
                        {selected.booking.customerPhone}
                      </div>
                    )}
                  </div>

                  {/* Status + payment badges */}
                  <div style={{ marginBottom: 8, display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <div
                      style={{
                        display: "inline-block",
                        padding: "2px 9px",
                        borderRadius: 99,
                        fontSize: 10,
                        fontWeight: 700,
                        color: "#fff",
                        background: STATUS_COLOR[selected.booking.status] ?? "#6b7280",
                        letterSpacing: 0.3,
                      }}
                    >
                      {selected.booking.status.replace(/_/g, " ")}
                    </div>
                    <div
                      style={{
                        display: "inline-block",
                        padding: "2px 9px",
                        borderRadius: 99,
                        fontSize: 10,
                        fontWeight: 700,
                        color: "#374151",
                        background: "#e5e7eb",
                        letterSpacing: 0.3,
                      }}
                    >
                      {selected.booking.paymentStatus}
                    </div>
                  </div>

                  {/* Details rows */}
                  {selected.booking.serviceCategory && (
                    <div style={{ fontSize: 11, color: "#4b5563", marginBottom: 3 }}>
                      🔧 {selected.booking.serviceCategory.name}
                    </div>
                  )}
                  <div style={{ fontSize: 11, color: "#4b5563", marginBottom: 3 }}>
                    📅 {formatSchedule(selected.booking)}
                  </div>
                  <div style={{ fontSize: 11, color: "#4b5563", marginBottom: 3 }}>
                    ₹ {selected.booking.payableTotal}
                  </div>
                  {selected.booking.serviceAddress && (
                    <div style={{ fontSize: 11, color: "#4b5563", marginBottom: 3 }}>
                      📍 {selected.booking.serviceAddress}
                    </div>
                  )}
                  <div style={{ fontSize: 11, color: "#4b5563", marginBottom: 3 }}>
                    🏙️ {selected.booking.city.name}
                  </div>
                  {selected.booking.assignedHero && (
                    <div style={{ fontSize: 11, color: "#4b5563", marginBottom: 3 }}>
                      👤{" "}
                      {selected.booking.assignedHero.name ??
                        selected.booking.assignedHero.phone}
                    </div>
                  )}

                  {/* View details button */}
                  <button
                    style={{
                      marginTop: 10,
                      width: "100%",
                      padding: "7px 0",
                      background: "#470066",
                      color: "#fff",
                      border: "none",
                      borderRadius: 6,
                      cursor: "pointer",
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                    onClick={() => {
                      onSelect(selected.booking.id);
                      setSelected(null);
                    }}
                  >
                    View Details
                  </button>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        )}

        {/* Sits over the map, never intercepts clicks. */}
        {view === "heat" && (
          <HeatCanvas map={mapInstance} points={heatPoints} maxWeight={heatMax} />
        )}
      </div>
    </div>
  );
}
