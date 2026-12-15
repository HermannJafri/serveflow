export interface TelesalesCity {
  id: number;
  name: string;
  state: { id: number; name: string; code: string };
}

export interface TelesalesService {
  id: number;
  name: string;
  duration: number | null;
  workerCount: number | null;
  price: string | number | null;
  serviceGroup: { id: number; name: string } | null;
}

/** Why a pincode can or cannot be served. Mirrors the server's own reasons. */
export type CoverageReason =
  | "COVERED"
  | "OUTSIDE_SERVICE_RADIUS"
  | "NO_HUB_FOR_SERVICE"
  | "PINCODE_UNKNOWN";

export interface Coverage {
  pincode: string;
  location: {
    latitude: number;
    longitude: number;
    source: "PROVIDED" | "KNOWN_ADDRESSES";
  } | null;
  covered: boolean;
  reason: CoverageReason;
  hub: { id: number; name: string; serviceRadiusMeters: number } | null;
  distanceMeters: number | null;
  /** Which circle reached — the main radius, or a named extra area. */
  coveredBy: string | null;
  /** How many of this pincode's known addresses fall inside coverage. */
  coveredAddressCount: number;
  /** How many addresses we already serve in this pincode. */
  knownAddressCount: number;
}

export interface TelesalesSlot {
  time: string;
  endTime?: string;
  timeLabel?: string;
  available?: boolean;
  isAvailable?: boolean;
  remainingCapacity?: number;
  blockedReason?: string | null;
  overtimeCharge?: number | null;
}

export interface TelesalesAvailability {
  coverage: Coverage;
  availability: {
    service?: { id: number; name: string; duration?: number; workerCount?: number };
    slots?: TelesalesSlot[];
    hub?: { id: number; cityId: number } | null;
  } | null;
}

/** One booking standing in the way of a slot. */
export interface SlotBooking {
  id: number;
  bookingNo: string;
  status: string;
  customerName: string;
  /** The hours it actually holds — what it was matched on, not its label. */
  fromTime: string;
  toTime: string;
  requiredWorkerCount?: number | null;
  servicePincode?: string | null;
  serviceAddress?: string | null;
  heroName?: string | null;
  services: string;
}

export interface SlotBookingsResult {
  hub: { id: number; name: string } | null;
  group: { id: number; name: string } | null;
  slot: { time: string; endTime: string | null; durationMinutes?: number };
  bookings: SlotBooking[];
}
