"use client";

import { useCallback, useRef } from "react";
import { GoogleMap, Marker, Circle, InfoWindow } from "@react-google-maps/api";
import { demoMapState } from "@/lib/maps/google-maps-loader";
import { useState } from "react";
import { Spin, Typography } from "antd";
import { EnvironmentOutlined } from "@ant-design/icons";
import type { HubRecord } from "../types";

const { Text } = Typography;

const MAP_STYLE: React.CSSProperties = { width: "100%", height: "100%" };

export const CHECKIN_CIRCLE = {
  strokeColor: "#803BA3",
  strokeOpacity: 0.9,
  strokeWeight: 2,
  fillColor: "#803BA3",
  fillOpacity: 0.18,
};

export const SERVICE_CIRCLE = {
  strokeColor: "#0EA5E9",
  strokeOpacity: 0.7,
  strokeWeight: 2,
  fillColor: "#0EA5E9",
  fillOpacity: 0.06,
};

interface Props {
  hubs: HubRecord[];
}

export function HubMap({ hubs }: Props) {
  const { isLoaded, loadError } = demoMapState;

  const mapRef = useRef<google.maps.Map | null>(null);
  const [selectedHub, setSelectedHub] = useState<HubRecord | null>(null);

  const onLoad = useCallback(
    (map: google.maps.Map) => {
      mapRef.current = map;
      if (hubs.length === 0) return;
      if (hubs.length === 1) {
        map.setCenter({ lat: Number(hubs[0].latitude), lng: Number(hubs[0].longitude) });
        map.setZoom(14);
        return;
      }
      const bounds = new window.google.maps.LatLngBounds();
      hubs.forEach((h) => bounds.extend({ lat: Number(h.latitude), lng: Number(h.longitude) }));
      map.fitBounds(bounds, 80);
    },
    [hubs],
  );

  if (loadError) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%", color: "var(--jf-text-secondary)" }}>
        <EnvironmentOutlined style={{ marginRight: 8 }} /> Failed to load map
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%" }}>
        <Spin tip="Loading map..." />
      </div>
    );
  }

  // Default center — Patna, India (shows all 3 cities roughly)
  const defaultCenter = { lat: 25.5, lng: 84.5 };

  return (
    <GoogleMap
      mapContainerStyle={MAP_STYLE}
      center={defaultCenter}
      zoom={6}
      onLoad={onLoad}
      options={{
        streetViewControl: false,
        mapTypeControl: false,
        fullscreenControl: true,
        zoomControl: true,
      }}
    >
      {hubs.map((hub) => {
        const lat = Number(hub.latitude);
        const lng = Number(hub.longitude);
        if (isNaN(lat) || isNaN(lng)) return null;
        return (
          <div key={hub.id}>
            <Marker
              position={{ lat, lng }}
              title={hub.name}
              onClick={() => setSelectedHub(hub)}
            />
            <Circle
              center={{ lat, lng }}
              radius={hub.serviceRadiusMeters}
              options={SERVICE_CIRCLE}
            />
            <Circle
              center={{ lat, lng }}
              radius={hub.checkinRadiusMeters}
              options={CHECKIN_CIRCLE}
            />
            {/* The rest of what this hub covers. Drawn here too, or the map
                would show a disc while dispatch used a different shape. */}
            {(hub.serviceAreas ?? []).map((area) => {
              const areaLat = Number(area.latitude);
              const areaLng = Number(area.longitude);
              if (isNaN(areaLat) || isNaN(areaLng)) return null;
              return (
                <Circle
                  key={`area-${area.id}`}
                  center={{ lat: areaLat, lng: areaLng }}
                  radius={area.radiusMeters}
                  options={SERVICE_CIRCLE}
                />
              );
            })}
            {selectedHub?.id === hub.id && (
              <InfoWindow
                position={{ lat, lng }}
                onCloseClick={() => setSelectedHub(null)}
              >
                <div style={{ padding: "4px 2px", minWidth: 160 }}>
                  <Text strong style={{ display: "block", marginBottom: 4 }}>{hub.name}</Text>
                  <Text type="secondary" style={{ fontSize: 12 }}>{hub.address}</Text>
                  <br />
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {hub.city.name} · {hub.city.state.code}
                  </Text>
                  <br />
                  <Text style={{ fontSize: 12 }}>
                    Check-in: {hub.checkinRadiusMeters}m · Service: {(hub.serviceRadiusMeters / 1000).toFixed(1)}km
                  </Text>
                  <br />
                  <Text style={{ fontSize: 12 }}>Heroes: {hub._count.heroes}</Text>
                </div>
              </InfoWindow>
            )}
          </div>
        );
      })}
    </GoogleMap>
  );
}
