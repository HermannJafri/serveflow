"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Circle, GoogleMap, Marker } from "@react-google-maps/api";
import { Alert, App, Button, Input, Space, Spin, Typography } from "antd";
import { AimOutlined, EnvironmentOutlined } from "@ant-design/icons";
import { demoMapState } from "@/lib/maps/google-maps-loader";
import { coordinatesIn } from "@/features/bookings/components/location-picker";

const { Text } = Typography;

export interface MapCircle {
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number | null;
}

const DEFAULT_CENTER = { lat: 25.5941, lng: 85.1376 }; // Patna
const METRES_PER_DEGREE = 111_320;

const ACTIVE = { strokeColor: "#803ba3", strokeOpacity: 0.95, strokeWeight: 2, fillColor: "#803ba3", fillOpacity: 0.16, clickable: false };
const OTHER = { strokeColor: "#803ba3", strokeOpacity: 0.55, strokeWeight: 1, fillColor: "#803ba3", fillOpacity: 0.07, clickable: false };

/**
 * Every circle of one zone on one map, numbered as in the list beside it.
 *
 * One circle is being placed at a time — the selected one. A click on the map,
 * a dragged pin or a search moves that circle; tapping another pin selects it.
 */
export function ZoneCirclesMap({
  circles,
  activeIndex,
  onSelect,
  onMove,
  height = 260,
}: {
  circles: MapCircle[];
  activeIndex: number;
  onSelect: (index: number) => void;
  onMove: (index: number, latitude: number, longitude: number) => void;
  height?: number;
}) {
  const { message } = App.useApp();
  const { isLoaded, loadError } = demoMapState;
  const mapRef = useRef<google.maps.Map | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);

  const placed = circles
    .map((c, index) => ({ ...c, index }))
    .filter((c): c is { latitude: number; longitude: number; radiusMeters: number | null; index: number } =>
      c.latitude != null && c.longitude != null);

  // Reframe when the set of circles or their sizes change — not on every drag,
  // which would re-zoom under the cursor.
  const framingKey = placed.map((c) => `${c.index}:${c.radiusMeters ?? 0}`).join("|");
  const lastFrame = useRef<string | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || placed.length === 0 || lastFrame.current === framingKey) return;
    lastFrame.current = framingKey;
    const bounds = new window.google.maps.LatLngBounds();
    for (const c of placed) {
      const r = c.radiusMeters && c.radiusMeters > 0 ? c.radiusMeters : 500;
      const latDelta = r / METRES_PER_DEGREE;
      const lngDelta = r / (METRES_PER_DEGREE * Math.cos((c.latitude * Math.PI) / 180) || 1);
      bounds.extend({ lat: c.latitude - latDelta, lng: c.longitude - lngDelta });
      bounds.extend({ lat: c.latitude + latDelta, lng: c.longitude + lngDelta });
    }
    map.fitBounds(bounds, 24);
    // placed is derived each render; framingKey decides when to refit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [framingKey, mapReady]);

  const moveActive = useCallback(
    (lat: number, lng: number) => onMove(activeIndex, Number(lat.toFixed(7)), Number(lng.toFixed(7))),
    [activeIndex, onMove],
  );

  const search = async () => {
    const term = query.trim();
    if (!term) return;
    const pasted = coordinatesIn(term);
    if (pasted) {
      moveActive(pasted.lat, pasted.lng);
      mapRef.current?.panTo({ lat: pasted.lat, lng: pasted.lng });
      return;
    }
    if (!window.google) return;
    setSearching(true);
    try {
      const { results } = await new window.google.maps.Geocoder().geocode({ address: term, componentRestrictions: { country: "IN" } });
      const best = results[0];
      if (!best) {
        void message.warning("No place found for that search");
        return;
      }
      const loc = best.geometry.location;
      moveActive(loc.lat(), loc.lng());
      mapRef.current?.panTo({ lat: loc.lat(), lng: loc.lng() });
    } catch {
      void message.error("Search failed. Tap the map instead.");
    } finally {
      setSearching(false);
    }
  };

  if (loadError) return <Alert type="warning" showIcon title="The map could not be loaded" />;
  if (!isLoaded) {
    return (
      <div style={{ height, display: "grid", placeItems: "center" }}>
        <Spin />
      </div>
    );
  }

  const active = circles[activeIndex];
  const center = active?.latitude != null && active.longitude != null
    ? { lat: active.latitude, lng: active.longitude }
    : placed[0]
      ? { lat: placed[0].latitude, lng: placed[0].longitude }
      : DEFAULT_CENTER;

  return (
    <div>
      <Space.Compact style={{ width: "100%", marginBottom: 8 }}>
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onPressEnter={(e) => { e.preventDefault(); void search(); }}
          placeholder={`Place circle ${activeIndex + 1}: search, or paste a location link / coordinates`}
          prefix={<EnvironmentOutlined />}
          allowClear
        />
        <Button type="primary" loading={searching} onClick={() => void search()} icon={<AimOutlined />}>
          Find
        </Button>
      </Space.Compact>
      <GoogleMap
        mapContainerStyle={{ width: "100%", height, borderRadius: 8 }}
        center={center}
        zoom={placed.length ? 13 : 12}
        onLoad={(map) => { mapRef.current = map; setMapReady(true); }}
        onClick={(e) => { if (e.latLng) moveActive(e.latLng.lat(), e.latLng.lng()); }}
        options={{ streetViewControl: false, mapTypeControl: false, fullscreenControl: true }}
      >
        {placed.map((c) => (
          <Circle
            key={`c-${c.index}`}
            center={{ lat: c.latitude, lng: c.longitude }}
            radius={c.radiusMeters && c.radiusMeters > 0 ? c.radiusMeters : 0}
            options={c.index === activeIndex ? ACTIVE : OTHER}
          />
        ))}
        {placed.map((c) => (
          <Marker
            key={`m-${c.index}`}
            position={{ lat: c.latitude, lng: c.longitude }}
            draggable={c.index === activeIndex}
            label={{ text: String(c.index + 1), color: "#ffffff", fontSize: "12px", fontWeight: "700" }}
            opacity={c.index === activeIndex ? 1 : 0.7}
            onClick={() => onSelect(c.index)}
            onDragEnd={(e) => { if (e.latLng) onMove(c.index, Number(e.latLng.lat().toFixed(7)), Number(e.latLng.lng().toFixed(7))); }}
          />
        ))}
      </GoogleMap>
      <Text type="secondary" style={{ fontSize: 12, display: "block", marginTop: 6 }}>
        Placing circle {activeIndex + 1}: tap the map or drag its pin. Tap another numbered pin to place that one.
      </Text>
    </div>
  );
}
