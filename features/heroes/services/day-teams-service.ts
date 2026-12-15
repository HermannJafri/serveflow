import apiClient from "@/services/api/client";

/** A hero as the day-team screens show them. */
export interface DayTeamHero {
  id: number;
  name: string | null;
  phone: string;
  profilePhotoUrl: string | null;
  vehicleType: string | null;
  cityId: number | null;
}

export interface DayTeamJob {
  id: number;
  bookingNo: string;
  status: string;
  assignedHeroId: number | null;
  slotStartAt: string | null;
}

/** Two heroes working together for one day (backend hero-day-team.service.ts). */
export interface DayTeam {
  id: number;
  status: "ACTIVE" | "DISSOLVED";
  formedBy: "HERO" | "DASHBOARD";
  createdAt: string;
  dissolvedAt: string | null;
  dissolvedReason: string | null;
  lead: DayTeamHero | null;
  partner: DayTeamHero | null;
  jobs: DayTeamJob[];
}

/** A job under way that still needs another team. */
export interface BookingNeedingTeam {
  id: number;
  bookingNo: string;
  status: string;
  requiredWorkerCount: number;
  slotStartAt: string | null;
  serviceAddress: string;
  assignedHero: DayTeamHero | null;
  onJob: number;
  teamsNeeded: number;
}

export interface DayTeamsOverview {
  date: string;
  teamDispatchEnabled: boolean;
  bookingsNeedingTeams: BookingNeedingTeam[];
  teams: DayTeam[];
  /** Punched in today, work in teams, and not on one yet. */
  unpaired: DayTeamHero[];
  /** Punched in today and switched off for teams: offered work alone. */
  solo: DayTeamHero[];
}

export function getDayTeamsOverview(): Promise<DayTeamsOverview> {
  return apiClient.get<{ data: DayTeamsOverview }>("/hero-day-teams/admin").then((r) => r.data.data);
}

export function makeDayTeam(leadHeroId: number, partnerHeroId: number): Promise<DayTeam> {
  return apiClient
    .post<{ data: DayTeam }>("/hero-day-teams/admin", { leadHeroId, partnerHeroId })
    .then((r) => r.data.data);
}

/** Break a team up. With goneHomeHeroId, that hero left and the other finishes their jobs alone. */
export function dissolveDayTeam(teamId: number, goneHomeHeroId?: number): Promise<DayTeam> {
  return apiClient
    .post<{ data: DayTeam }>(`/hero-day-teams/admin/${teamId}/dissolve`, goneHomeHeroId ? { goneHomeHeroId } : {})
    .then((r) => r.data.data);
}

/** Put a free team straight onto a job; it appears in their app with no request to accept. */
export function addTeamToBooking(bookingId: number, teamId: number): Promise<unknown> {
  return apiClient
    .post<{ data: unknown }>(`/hero-day-teams/admin/bookings/${bookingId}/teams`, { teamId })
    .then((r) => r.data.data);
}
