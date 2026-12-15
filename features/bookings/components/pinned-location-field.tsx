"use client";

import { LocationPicker, type PickedLocation } from "./location-picker";

/**
 * The map pin as a form field, so "pin the location" can be required and its
 * error shows where the map is rather than on a hidden input.
 *
 * antd's Form.Item hands its single child `value` and `onChange`. Here the
 * value is the latitude; the rest of the pick — longitude and Google's wording
 * of the address — goes to onPicked for the form to store.
 */
export function PinnedLocationField({
  value,
  onChange,
  longitude,
  onPicked,
}: {
  value?: number;
  onChange?: (latitude: number) => void;
  longitude?: number;
  onPicked: (picked: PickedLocation) => void;
}) {
  return (
    <LocationPicker
      coordinatesOnly
      latitude={value}
      longitude={longitude}
      onChange={(picked) => {
        onChange?.(picked.latitude);
        onPicked(picked);
      }}
    />
  );
}
