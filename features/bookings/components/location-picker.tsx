"use client";

import { useCallback, useRef, useState } from "react";
import { Circle, GoogleMap, Marker } from "@react-google-maps/api";
import { demoMapState } from "@/lib/maps/google-maps-loader";
import { Alert, App, Button, Input, Space, Spin, Typography } from "antd";
import { AimOutlined, EnvironmentOutlined } from "@ant-design/icons";

const { Text } = Typography;

export interface PickedLocation {
  latitude: number;
  longitude: number;
  /** The address Google reports for the point, when it has one. */
  address?: string;
}

interface Props {
  latitude?: number;
  longitude?: number;
  /** Where to open when nothing is picked yet — usually the city's centre. */
  fallbackCenter?: { lat: number; lng: number };
  onChange: (picked: PickedLocation) => void;
  height?: number;
  /** Draws a circle of this radius round the pin — a service zone's reach. */
  circleRadiusMeters?: number;
  /**
   * Only coordinates place the pin: no address search, no tapping the map.
   * Once placed, the pin can still be dragged a little, onto the right door. For a booking's pin, which the hero is sent to and arrival is
   * checked against. An address search there found the nearest thing Google
   * knew — "near Sai mandir" put the pin on Shiv Kripa Mandir, 250 m from the
   * shop — and quietly replaced the customer's saved pin with it.
   */
  coordinatesOnly?: boolean;
}

const DEFAULT_CENTER = { lat: 25.5941, lng: 85.1376 }; // Patna

/**
 * Coordinates typed or pasted into the search box — "26.869463, 80.890922",
 * or a Google Maps link carrying them (…/@26.86,80.89,17z, ?q=26.86,80.89,
 * ?destination=…, ?ll=…). The customer's own shared location is the exact
 * door; a geocoded street name is not. Null when the text holds no point.
 */
export function coordinatesIn(text: string): { lat: number; lng: number } | null {
  const pair = String.raw`(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)`;
  // Bare coordinates need decimals, so "12, 45" written in an address is not read as a point.
  const decimalPair = String.raw`(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)`;
  const patterns = [
    new RegExp(`^\\s*${decimalPair}\\s*$`),
    new RegExp(`@${pair}`),
    new RegExp(`[?&](?:q|query|destination|ll|daddr|center)=(?:loc:)?${pair}`),
  ];
  const decoded = (() => {
    try { return decodeURIComponent(text); } catch { return text; }
  })();
  for (const pattern of patterns) {
    const m = decoded.match(pattern);
    if (!m) continue;
    const lat = Number(m[1]);
    const lng = Number(m[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)) {
      return { lat, lng };
    }
  }
  return null;
}

/**
 * Puts a booking on the map.
 *
 * Dispatch picks the hero nearest the job, so a booking taken over the phone
 * with no coordinates cannot be offered to anyone by distance — it falls back
 * to whatever the city-wide rules allow, which is how a hero ends up crossing
 * Patna past three colleagues. Typing an address here and dropping the pin is
 * what gives the booking a position at all.
 *
 * Search goes through the Geocoder in the Maps JS SDK rather than the Places
 * Autocomplete widget: it needs no extra library, and the dashboard's browser
 * key already carries Geocoding. Dragging the pin wins over the search result,
 * because the person on the phone usually knows the lane better than Google
 * does.
 */
export function LocationPicker({ latitude, longitude, fallbackCenter, onChange, height = 260, circleRadiusMeters, coordinatesOnly = false }: Props) {
  const { message } = App.useApp();
  const { isLoaded, loadError } = demoMapState;

  const mapRef = useRef<google.maps.Map | null>(null);
  // null shows the pin itself, so a customer's saved coordinates appear in the
  // box the moment their address fills in.
  const [query, setQuery] = useState<string | null>(coordinatesOnly ? null : "");
  const [searching, setSearching] = useState(false);
  // Set when the last search found only an area (a colony, a road, a
  // locality) rather than the building. A pin there is the middle of the
  // area, and the hero is sent to it; the office has to move it to the door.
  const [approximate, setApproximate] = useState<string | null>(null);

  const hasPoint = latitude != null && longitude != null && Number.isFinite(latitude) && Number.isFinite(longitude);
  const center = hasPoint
    ? { lat: Number(latitude), lng: Number(longitude) }
    : fallbackCenter ?? DEFAULT_CENTER;

  const place = useCallback(
    (lat: number, lng: number, address?: string) => {
      onChange({ latitude: Number(lat.toFixed(7)), longitude: Number(lng.toFixed(7)), address });
      mapRef.current?.panTo({ lat, lng });
    },
    [onChange],
  );

  /** Reverse geocode, so a dropped pin still produces a readable address. */
  const describe = useCallback(async (lat: number, lng: number) => {
    if (!window.google) return place(lat, lng);
    try {
      const geocoder = new window.google.maps.Geocoder();
      const { results } = await geocoder.geocode({ location: { lat, lng } });
      place(lat, lng, results[0]?.formatted_address);
    } catch {
      place(lat, lng);
    }
  }, [place]);

  const search = useCallback(async () => {
    const term = (query ?? "").trim();
    if (!term) return;
    // A pasted location is used as it is: it is already the exact point.
    const pasted = coordinatesIn(term);
    if (pasted) {
      setApproximate(null);
      await describe(pasted.lat, pasted.lng);
      mapRef.current?.setZoom(18);
      if (coordinatesOnly) setQuery(null);
      return;
    }
    if (coordinatesOnly) {
      message.error("Enter the customer's location coordinates, like 25.608250, 85.087166 — not an address.");
      return;
    }
    if (!window.google) return;
    setSearching(true);
    try {
      const geocoder = new window.google.maps.Geocoder();
      const { results } = await geocoder.geocode({ address: term, componentRestrictions: { country: "IN" } });
      const best = results[0];
      if (!best) {
        message.warning("No place found for that search");
        return;
      }
      const loc = best.geometry.location;
      place(loc.lat(), loc.lng(), best.formatted_address);
      // ROOFTOP is the building itself; anything else is a centre or an
      // estimate along a road, which can be hundreds of metres out.
      const exact = best.geometry.location_type === "ROOFTOP";
      setApproximate(exact ? null : best.formatted_address);
      mapRef.current?.setZoom(exact ? 18 : 16);
    } catch {
      message.error("Search failed. Drop the pin by hand instead.");
    } finally {
      setSearching(false);
    }
  }, [query, place, describe, message, coordinatesOnly]);

  const pinText = hasPoint ? `${Number(latitude).toFixed(6)}, ${Number(longitude).toFixed(6)}` : "";


  if (loadError) return <Alert type="warning" showIcon message="Map could not be loaded — enter coordinates by hand" />;
  if (!isLoaded) {
    return (
      <div style={{ height, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Spin />
      </div>
    );
  }

  return (
    <div>
      <Space.Compact style={{ width: "100%", marginBottom: 8 }}>
        <Input
          value={query ?? pinText}
          onChange={(e) => setQuery(e.target.value)}
          onPressEnter={(e) => { e.preventDefault(); void search(); }}
          placeholder={coordinatesOnly ? "25.608250, 85.087166" : "Search an address, or paste the customer's location link / coordinates"}
          prefix={<EnvironmentOutlined />}
          allowClear
        />
        <Button type="primary" loading={searching} onClick={() => void search()} icon={<AimOutlined />}>
          Find
        </Button>
      </Space.Compact>

      {approximate ? (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 8 }}
          title="Only the area was found, not the house"
          description={`The pin is at the middle of "${approximate}". Drag it onto the customer's door, or paste the location the customer shares on WhatsApp — the hero is sent to this pin and can only start within 50 m of it.`}
        />
      ) : null}

      <GoogleMap
        mapContainerStyle={{ width: "100%", height, borderRadius: 8 }}
        center={center}
        zoom={hasPoint ? (circleRadiusMeters ? (circleRadiusMeters > 8000 ? 11 : circleRadiusMeters > 3000 ? 12 : circleRadiusMeters > 1000 ? 13 : 15) : 16) : 12}
        onLoad={(map) => { mapRef.current = map; }}
        onClick={(e) => { if (!coordinatesOnly && e.latLng) { setApproximate(null); void describe(e.latLng.lat(), e.latLng.lng()); } }}
        options={{ streetViewControl: false, mapTypeControl: false, fullscreenControl: false }}
      >
        {hasPoint && circleRadiusMeters ? (
          <Circle
            center={center}
            radius={circleRadiusMeters}
            options={{ strokeColor: "#803ba3", strokeOpacity: 0.9, strokeWeight: 2, fillColor: "#803ba3", fillOpacity: 0.12, clickable: false }}
          />
        ) : null}
        {hasPoint && (
          <Marker
            position={center}
            draggable
            onDragEnd={(e) => {
              if (!e.latLng) return;
              setApproximate(null);
              // The box follows the pin, so it always shows where the hero goes.
              if (coordinatesOnly) setQuery(null);
              void describe(e.latLng.lat(), e.latLng.lng());
            }}
          />
        )}
      </GoogleMap>

      <Text type="secondary" style={{ fontSize: 12, display: "block", marginTop: 6 }}>
        {coordinatesOnly
          ? hasPoint
            ? `Pin at ${pinText} — drag it onto the right door if it is a little off. The hero is sent here, and "I've arrived" is checked against it.`
            : "Only enter the customer's location coordinates — from their saved address, or the location they share on WhatsApp — and press Find."
          : hasPoint
            ? `Pin at ${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)} — drag it or tap the map to move it.`
            : "Search, or tap the map, to place the booking. Without a pin the job cannot be offered to the nearest hero."}
      </Text>
    </div>
  );
}
