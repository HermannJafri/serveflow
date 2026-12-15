export interface StateRecord {
  id: number;
  name: string;
  code: string;
  isActive: boolean;
  _count: { cities: number };
}

export interface CityRecord {
  id: number;
  stateId: number;
  name: string;
  isActive: boolean;
  bookingCutoffTime: string | null;
  state: { id: number; name: string; code: string };
  _count: { hubs: number };
}

export interface HubRecord {
  id: number;
  cityId: number;
  name: string;
  address: string;
  latitude: string;
  longitude: string;
  checkinRadiusMeters: number;
  serviceRadiusMeters: number;
  isActive: boolean;
  city: CityRecord & { state: StateRecord };
  manager: { id: number; name: string; username: string } | null;
  serviceAreas?: HubServiceArea[];
  _count: { heroes: number };
}

export interface StateFormValues {
  name: string;
  code: string;
}

export interface CityFormValues {
  stateId: number;
  name: string;
  bookingCutoffTime?: string | null;
}

export interface HubServiceArea {
  id?: number;
  label: string;
  latitude: string;
  longitude: string;
  radiusMeters: number;
}

export interface HubFormValues {
  cityId: number;
  name: string;
  address: string;
  latitude: string;
  longitude: string;
  checkinRadiusMeters: number;
  serviceRadiusMeters: number;
  /**
   * Extra circles this hub covers, each with its own centre.
   *
   * One radius can only draw a disc, and a city is not a disc. Sent whole and
   * replaced whole; left out entirely, the hub keeps the areas it has.
   */
  serviceAreas?: HubServiceArea[];
}
