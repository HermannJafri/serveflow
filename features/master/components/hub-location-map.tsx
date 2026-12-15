"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GoogleMap, Marker, Circle } from "@react-google-maps/api";
import { demoMapState } from "@/lib/maps/google-maps-loader";
import { Spin, Typography } from "antd";
import { EnvironmentOutlined } from "@ant-design/icons";
import { CHECKIN_CIRCLE, SERVICE_CIRCLE } from "./hub-map";

const { Text } = Typography;

const MAP_STYLE: React.CSSProperties = {
  width: "100%",
  height: 320,
  borderRadius: 8,
};

/** Lets a full-screen form give the map the height it has spare. */
const MAP_CLASS = "jf-hub-map";

/** Metres per degree of latitude — close enough anywhere to frame a circle. */
const METRES_PER_DEGREE = 111_320;

interface Props {
  latitude: number | null;
  longitude: number | null;
  checkinRadiusMeters: number | null;
  serviceRadiusMeters: number | null;
  /** Called when the pin, either circle, or a click on the map moves the hub. */
  onPick: (latitude: number, longitude: number) => void;
  /**
   * The extra circles this hub covers, as the form currently holds them.
   * Each carries its own centre, so together they can follow a city's shape
   * instead of the disc a single radius is stuck with.
   */
  serviceAreas?: Array<{ label?: string; latitude?: string; longitude?: string; radiusMeters?: number }>;
  /** Called when one of those circles is dragged, by its position in the list. */
  onPickArea?: (index: number, latitude: number, longitude: number) => void;
  /**
   * Which area this map is about. The hub editor shows the service area and
   * the check-in area on separate tabs: a 10 km service circle drawn over a
   * 500 m check-in circle hid the one that decides attendance.
   */
  mode?: "both" | "service" | "checkin";
}

/** Extra areas are drawn in the service colour, but outlined to read apart. */
const EXTRA_AREA_CIRCLE = {
  strokeColor: "#0EA5E9",
  strokeOpacity: 0.9,
  strokeWeight: 2,
  fillColor: "#0EA5E9",
  fillOpacity: 0.12,
};

/**
 * The hub's two radii, drawn where they actually fall.
 *
 * Check-in and service radius were four-figure numbers in a box, and a number
 * in metres says nothing about whether it reaches the next neighbourhood or
 * halfway across the city. Someone setting them had to guess and find out
 * later, from heroes who could not check in or bookings routed to the wrong
 * hub. Drawn on the map they are a decision that can be seen before saving.
 */
export function HubLocationMap({
  latitude,
  longitude,
  checkinRadiusMeters,
  serviceRadiusMeters,
  serviceAreas,
  onPick,
  onPickArea,
  mode = "both",
}: Props) {
  const showService = mode !== "checkin";
  const showCheckin = mode !== "service";
  const { isLoaded, loadError } = demoMapState;

  const mapRef = useRef<google.maps.Map | null>(null);
  // Flips once the map exists, so the first framing waits for it.
  const [mapReady, setMapReady] = useState(false);
  const serviceCircleRef = useRef<google.maps.Circle | null>(null);
  const checkinCircleRef = useRef<google.maps.Circle | null>(null);
  const lastFittedRadius = useRef<string | null>(null);
  const extraCircleRefs = useRef<Record<number, google.maps.Circle | null>>({});

  const hasPin = latitude != null && longitude != null
    && Number.isFinite(latitude) && Number.isFinite(longitude);
  const center = useMemo(
    // Patna, only until the hub has coordinates of its own.
    () => (hasPin ? { lat: latitude!, lng: longitude! } : { lat: 25.5941, lng: 85.1376 }),
    [hasPin, latitude, longitude],
  );

  // What would change the framing: the radii, and how many circles there are.
  // Moving one only pans — refitting on every drag would re-zoom under the
  // cursor mid-adjustment, which makes a circle impossible to place.
  const areaCircles = (showService ? serviceAreas ?? [] : [])
    .map((area) => ({
      lat: Number(area?.latitude),
      lng: Number(area?.longitude),
      radius: Number(area?.radiusMeters),
    }))
    .filter((area) => Number.isFinite(area.lat) && Number.isFinite(area.lng) && area.radius > 0);
  const framingKey = `${mode}|${showService ? serviceRadiusMeters ?? 0 : checkinRadiusMeters ?? 0}|${areaCircles.map((area) => area.radius).join(",")}`;

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !hasPin) return;
    if (lastFittedRadius.current === framingKey) {
      map.panTo({ lat: latitude!, lng: longitude! });
      return;
    }
    lastFittedRadius.current = framingKey;

    // Every circle the hub has, so an area dropped across town is on screen
    // rather than somewhere off the edge being wondered about.
    const bounds = new window.google.maps.LatLngBounds();
    const extend = (lat: number, lng: number, radius: number) => {
      const latDelta = radius / METRES_PER_DEGREE;
      const lngDelta = radius / (METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180) || 1);
      bounds.extend({ lat: lat - latDelta, lng: lng - lngDelta });
      bounds.extend({ lat: lat + latDelta, lng: lng + lngDelta });
    };
    // The check-in map frames the check-in circle with room round it, so a
    // 300 m area is not a dot on a city.
    const frameRadius = showService
      ? (serviceRadiusMeters && serviceRadiusMeters > 0 ? serviceRadiusMeters : 1000)
      : Math.max(150, (checkinRadiusMeters && checkinRadiusMeters > 0 ? checkinRadiusMeters : 300) * 1.6);
    extend(latitude!, longitude!, frameRadius);
    areaCircles.forEach((area) => extend(area.lat, area.lng, area.radius));
    map.fitBounds(bounds, 24);
    // areaCircles is derived from serviceAreas each render; framingKey is what
    // actually decides whether a refit is due.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasPin, latitude, longitude, framingKey, mapReady]);

  const onLoad = useCallback((map: google.maps.Map) => {
    mapRef.current = map;
    setMapReady(true);
  }, []);

  const handlePick = useCallback(
    (event: google.maps.MapMouseEvent) => {
      const lat = event.latLng?.lat();
      const lng = event.latLng?.lng();
      if (lat == null || lng == null) return;
      onPick(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
    },
    [onPick],
  );

  /**
   * Dragging a circle moves the hub, not just the drawing.
   *
   * The pin alone was not enough: once a service radius is right, the thing
   * left to adjust is where that whole area sits, and reaching for a pin
   * buried under a fifteen-kilometre circle to shift it a street east is
   * fiddly. Either circle can now be taken hold of anywhere and moved; both
   * of them and the pin share one centre, so they land together.
   *
   * The dragged circle is asked for its own new centre — google.maps fires
   * 'dragend' without one.
   */
  const handleCircleDragEnd = useCallback(
    (circle: google.maps.Circle | null) => {
      const next = circle?.getCenter();
      if (!next) return;
      onPick(Number(next.lat().toFixed(6)), Number(next.lng().toFixed(6)));
    },
    [onPick],
  );

  if (loadError) {
    return (
      <div style={{ ...MAP_STYLE, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--jf-surface-alt, #f5f5f5)" }}>
        <Text type="secondary">
          <EnvironmentOutlined style={{ marginRight: 8 }} />
          Map unavailable — the coordinates above still save normally
        </Text>
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div style={{ ...MAP_STYLE, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Spin />
      </div>
    );
  }

  return (
    <div>
      <GoogleMap
        mapContainerStyle={MAP_STYLE}
        mapContainerClassName={MAP_CLASS}
        center={center}
        zoom={hasPin ? 13 : 11}
        onLoad={onLoad}
        onClick={handlePick}
        options={{
          streetViewControl: false,
          mapTypeControl: false,
          // The map is the point of this form; let it be opened on its own.
          fullscreenControl: true,
          zoomControl: true,
        }}
      >
        {hasPin && (
          <>
            <Marker position={center} draggable onDragEnd={handlePick} />
            {showService && serviceRadiusMeters != null && serviceRadiusMeters > 0 && (
              <Circle
                center={center}
                radius={serviceRadiusMeters}
                options={{ ...SERVICE_CIRCLE, draggable: true, clickable: true }}
                onClick={handlePick}
                onLoad={(circle) => { serviceCircleRef.current = circle; }}
                onUnmount={() => { serviceCircleRef.current = null; }}
                onDragEnd={() => handleCircleDragEnd(serviceCircleRef.current)}
              />
            )}
            {showCheckin && checkinRadiusMeters != null && checkinRadiusMeters > 0 && (
              <Circle
                center={center}
                radius={checkinRadiusMeters}
                options={{ ...CHECKIN_CIRCLE, draggable: true, clickable: true }}
                onClick={handlePick}
                onLoad={(circle) => { checkinCircleRef.current = circle; }}
                onUnmount={() => { checkinCircleRef.current = null; }}
                onDragEnd={() => handleCircleDragEnd(checkinCircleRef.current)}
              />
            )}
          </>
        )}
        {(showService ? serviceAreas ?? [] : []).map((area, index) => {
          const lat = Number(area?.latitude);
          const lng = Number(area?.longitude);
          const radius = Number(area?.radiusMeters);
          if (!Number.isFinite(lat) || !Number.isFinite(lng) || !(radius > 0)) return null;
          const moveArea = (nextLat: number, nextLng: number) =>
            onPickArea?.(index, Number(nextLat.toFixed(6)), Number(nextLng.toFixed(6)));
          return (
            // Keyed by position, because that is what identifies a row in the
            // form list: these have no id until they are saved.
            <Fragment key={`area-${index}`}>
              <Circle
                center={{ lat, lng }}
                radius={radius}
                options={{ ...EXTRA_AREA_CIRCLE, draggable: true, clickable: true }}
                onLoad={(circle) => { extraCircleRefs.current[index] = circle; }}
                onUnmount={() => { delete extraCircleRefs.current[index]; }}
                onDragEnd={() => {
                  const next = extraCircleRefs.current[index]?.getCenter();
                  if (next) moveArea(next.lat(), next.lng());
                }}
              />
              {/* Its own pin, numbered to match its row in the list.
                  A wide circle drawn over a city is easy to lose track of —
                  two of them overlapping, more so — and there was nothing to
                  aim at when the whole area needed nudging a street over. */}
              <Marker
                position={{ lat, lng }}
                draggable
                title={area?.label?.trim() || `Service area ${index + 1}`}
                label={{ text: String(index + 1), color: "#ffffff", fontSize: "12px", fontWeight: "700" }}
                onDragEnd={(event) => {
                  const next = event.latLng;
                  if (next) moveArea(next.lat(), next.lng());
                }}
              />
            </Fragment>
          );
        })}
      </GoogleMap>
      <Text type="secondary" style={{ fontSize: 12, display: "block", marginTop: 6 }}>
        {hasPin
          ? mode === "checkin"
            ? "Drag the pin or the circle to move this hub, or click the map. Heroes punch in only inside this circle. "
            : "Drag the pin or the circle to move this hub, or click the map. Each extra area has its own numbered pin. "
          : "Click the map to place this hub. "}
        {showService ? <><span style={{ color: SERVICE_CIRCLE.strokeColor }}>●</span> service area{"  "}</> : null}
        {showCheckin ? <><span style={{ color: CHECKIN_CIRCLE.strokeColor }}>●</span> check-in area</> : null}
      </Text>
    </div>
  );
}
