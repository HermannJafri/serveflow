"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Avatar, Button, Card, Col, Empty, Modal, Popconfirm, Radio, Row, Select, Space, Statistic, Tag, Typography, type TableProps } from "antd";
import { UserOutlined, UsergroupAddOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import { useAccess } from "@/features/access/hooks/use-access";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { VEHICLE_LABELS } from "../constants";
import {
  addTeamToBooking,
  dissolveDayTeam,
  getDayTeamsOverview,
  makeDayTeam,
  type BookingNeedingTeam,
  type DayTeam,
  type DayTeamHero,
} from "../services/day-teams-service";

const { Text } = Typography;

const ENDED_BECAUSE: Record<string, string> = {
  PUNCHED_OUT: "A hero punched out",
  PUNCH_OUT_MISSED: "Missed punch-out",
  EARLY_PUNCH_OUT: "Left early (approved)",
  LOGGED_OUT_BY_OFFICE: "Logged out by the office",
  BROKEN_BY_LEAD: "Broken up by the lead",
  BROKEN_BY_OFFICE: "Broken up by the office",
  WENT_HOME: "A hero went home",
  NOT_TEAM_ELIGIBLE: "Switched to working alone",
};

function HeroCell({ hero }: { hero: DayTeamHero | null }) {
  if (!hero) return <Text type="secondary">—</Text>;
  return (
    <Space>
      <Avatar size={32} src={hero.profilePhotoUrl ?? undefined} icon={<UserOutlined />} />
      <div>
        <Text strong style={{ fontSize: 13 }}>{hero.name ?? `Hero #${hero.id}`}</Text>
        <div>
          <Text type="secondary" style={{ fontSize: 11 }}>
            {hero.phone}
            {hero.vehicleType ? ` · ${VEHICLE_LABELS[hero.vehicleType] ?? hero.vehicleType}` : ""}
          </Text>
        </div>
      </div>
    </Space>
  );
}

const heroOption = (hero: DayTeamHero) => ({
  value: hero.id,
  label: `${hero.name ?? `Hero #${hero.id}`} · ${hero.phone}${hero.vehicleType ? ` · ${VEHICLE_LABELS[hero.vehicleType] ?? hero.vehicleType}` : ""}`,
});

/**
 * Heroes → Hero Team: today's two-hero teams, who has punched in and is still
 * without one, and who works alone. Heroes make their own teams in the app
 * after punching in; the office can pair them here, break a team up, or
 * record that one of them went home — the other then finishes their jobs.
 */
export function HeroTeamTab() {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canManage = can("heroes.team.manage");
  const [leadId, setLeadId] = useState<number | undefined>();
  const [partnerId, setPartnerId] = useState<number | undefined>();
  const [goneHome, setGoneHome] = useState<{ team: DayTeam; heroId?: number } | null>(null);
  const [teamFor, setTeamFor] = useState<Record<number, number | undefined>>({});

  const { data, isLoading } = useQuery({
    queryKey: ["day-teams"],
    queryFn: getDayTeamsOverview,
    refetchInterval: 20_000,
    refetchIntervalInBackground: false,
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["day-teams"] });
  const failed = (fallback: string) => (error: unknown) => void message.error(getApiErrorMessage(error, fallback), 6);

  const make = useMutation({
    mutationFn: () => makeDayTeam(leadId!, partnerId!),
    onSuccess: () => {
      void message.success("Team made");
      setLeadId(undefined);
      setPartnerId(undefined);
      refresh();
    },
    onError: failed("Could not make the team"),
  });
  const dissolve = useMutation({
    mutationFn: (v: { teamId: number; goneHomeHeroId?: number }) => dissolveDayTeam(v.teamId, v.goneHomeHeroId),
    onSuccess: (_d, v) => {
      void message.success(v.goneHomeHeroId ? "Recorded — the other hero now holds the team's jobs" : "Team broken up");
      setGoneHome(null);
      refresh();
    },
    onError: failed("Could not break up the team"),
  });

  const addTeam = useMutation({
    mutationFn: (v: { bookingId: number; teamId: number }) => addTeamToBooking(v.bookingId, v.teamId),
    onSuccess: (_d, v) => {
      void message.success("Team added — the job is in their app now");
      setTeamFor((current) => ({ ...current, [v.bookingId]: undefined }));
      refresh();
    },
    onError: failed("Could not add the team"),
  });

  const teams = data?.teams ?? [];
  const active = teams.filter((team) => team.status === "ACTIVE");
  // Free to be sent: working today with nothing in hand.
  const freeTeams = active.filter((team) => team.jobs.length === 0);
  const waitingJobs = data?.bookingsNeedingTeams ?? [];
  const ended = teams.filter((team) => team.status !== "ACTIVE");
  const unpaired = data?.unpaired ?? [];
  const solo = data?.solo ?? [];

  const columns: TableProps<DayTeam>["columns"] = [
    { title: "Lead", render: (_, team) => <HeroCell hero={team.lead} /> },
    { title: "Partner", render: (_, team) => <HeroCell hero={team.partner} /> },
    {
      title: "Made",
      width: 150,
      render: (_, team) => (
        <Space direction="vertical" size={0}>
          <Text style={{ fontSize: 12 }}>{team.formedBy === "DASHBOARD" ? "By the office" : "In the hero app"}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>{dayjs(team.createdAt).format("HH:mm")}</Text>
        </Space>
      ),
    },
    {
      title: "Jobs in hand",
      render: (_, team) =>
        team.jobs.length === 0 ? (
          <Text type="secondary" style={{ fontSize: 12 }}>Free</Text>
        ) : (
          <Space size={[4, 4]} wrap>
            {team.jobs.map((job) => (
              <Tag key={job.id} color={job.status === "IN_PROGRESS" ? "green" : "blue"} style={{ margin: 0 }}>
                {job.bookingNo} · {job.status.replace(/_/g, " ").toLowerCase()}
              </Tag>
            ))}
          </Space>
        ),
    },
    ...(canManage
      ? [{
          title: "",
          width: 220,
          render: (_: unknown, team: DayTeam) => (
            <Space>
              <Popconfirm
                title="Break up this team?"
                description="Both heroes are free to make a new team today."
                okText="Break up"
                onConfirm={() => dissolve.mutate({ teamId: team.id })}
              >
                <Button size="small" loading={dissolve.isPending}>Break up</Button>
              </Popconfirm>
              <Button size="small" danger onClick={() => setGoneHome({ team })}>Went home…</Button>
            </Space>
          ),
        }]
      : []),
  ];

  const waitingColumns: TableProps<BookingNeedingTeam>["columns"] = [
    {
      title: "Booking",
      render: (_, job) => (
        <Space direction="vertical" size={0}>
          <Text strong style={{ fontSize: 13 }}>{job.bookingNo}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {job.slotStartAt ? dayjs(job.slotStartAt).format("HH:mm") : "—"} · {job.status.replace(/_/g, " ").toLowerCase()}
          </Text>
        </Space>
      ),
    },
    { title: "Lead", render: (_, job) => <HeroCell hero={job.assignedHero} /> },
    {
      title: "Heroes",
      width: 130,
      render: (_, job) => (
        <Tag color="orange" style={{ margin: 0 }}>{job.onJob} of {job.requiredWorkerCount} on the job</Tag>
      ),
    },
    ...(canManage
      ? [{
          title: "Add a free team",
          width: 380,
          render: (_: unknown, job: BookingNeedingTeam) => (
            <Space>
              <Select
                placeholder={freeTeams.length ? "Pick a free team" : "No free team right now"}
                style={{ width: 240 }}
                disabled={freeTeams.length === 0}
                value={teamFor[job.id]}
                onChange={(teamId: number) => setTeamFor((current) => ({ ...current, [job.id]: teamId }))}
                options={freeTeams.map((team) => ({
                  value: team.id,
                  label: `${team.lead?.name ?? `Hero #${team.lead?.id}`} + ${team.partner?.name ?? "partner"}`,
                }))}
              />
              <Button
                type="primary"
                disabled={!teamFor[job.id]}
                loading={addTeam.isPending}
                onClick={() => addTeam.mutate({ bookingId: job.id, teamId: teamFor[job.id]! })}
              >
                Add team
              </Button>
            </Space>
          ),
        }]
      : []),
  ];

  const endedColumns: TableProps<DayTeam>["columns"] = [
    { title: "Lead", render: (_, team) => <HeroCell hero={team.lead} /> },
    { title: "Partner", render: (_, team) => <HeroCell hero={team.partner} /> },
    {
      title: "Ended",
      width: 240,
      render: (_, team) => (
        <Space direction="vertical" size={0}>
          <Text style={{ fontSize: 12 }}>{ENDED_BECAUSE[team.dissolvedReason ?? ""] ?? team.dissolvedReason ?? "—"}</Text>
          <Text type="secondary" style={{ fontSize: 12 }}>
            {dayjs(team.createdAt).format("HH:mm")}–{team.dissolvedAt ? dayjs(team.dissolvedAt).format("HH:mm") : "—"}
          </Text>
        </Space>
      ),
    },
  ];

  return (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      {data && !data.teamDispatchEnabled ? (
        <Alert
          type="info"
          showIcon
          message="Team dispatch is off"
          description="Jobs are still offered to every hero on their own. Turn on Settings → Booking → “Team dispatch” once the hero app that makes teams has reached every hero; from then on only team leads, and heroes who work alone, are offered jobs."
        />
      ) : null}

      <Row gutter={[16, 16]}>
        <Col xs={12} md={8}>
          <Card size="small"><Statistic title="Teams working today" value={active.length} /></Card>
        </Col>
        <Col xs={12} md={8}>
          <Card size="small">
            <Statistic
              title="Punched in, no team yet"
              value={unpaired.length}
              valueStyle={unpaired.length > 0 ? { color: "#D97706" } : undefined}
            />
          </Card>
        </Col>
        <Col xs={12} md={8}>
          <Card size="small"><Statistic title="Work alone" value={solo.length} /></Card>
        </Col>
      </Row>

      {canManage ? (
        <Card size="small" title="Make a team">
          <Space wrap>
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Lead (usually the one with the bike)"
              style={{ width: 320 }}
              value={leadId}
              onChange={setLeadId}
              options={unpaired.filter((hero) => hero.id !== partnerId).map(heroOption)}
            />
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Partner"
              style={{ width: 320 }}
              value={partnerId}
              onChange={setPartnerId}
              options={unpaired.filter((hero) => hero.id !== leadId).map(heroOption)}
            />
            <Button
              type="primary"
              icon={<UsergroupAddOutlined />}
              disabled={!leadId || !partnerId}
              loading={make.isPending}
              onClick={() => make.mutate()}
            >
              Make team
            </Button>
          </Space>
        </Card>
      ) : null}

      {waitingJobs.length > 0 ? (
        <Card
          size="small"
          title={`Jobs waiting for another team (${waitingJobs.length})`}
          extra={<Text type="secondary" style={{ fontSize: 12 }}>The lead could not get a team to accept. The team you add gets the job straight away.</Text>}
        >
          <DataTable rowKey="id" columns={waitingColumns} dataSource={waitingJobs} pagination={false} />
        </Card>
      ) : null}

      <Card size="small" title={`Today's teams (${active.length})`}>
        <DataTable
          rowKey="id"
          loading={isLoading}
          columns={columns}
          dataSource={active}
          pagination={false}
          locale={{ emptyText: <Empty description="No teams yet today" /> }}
        />
      </Card>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card size="small" title={`Punched in, no team yet (${unpaired.length})`}>
            {unpaired.length === 0 ? (
              <Text type="secondary">Everyone who punched in is on a team.</Text>
            ) : (
              <Space direction="vertical" style={{ width: "100%" }}>
                {unpaired.map((hero) => <HeroCell key={hero.id} hero={hero} />)}
              </Space>
            )}
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card size="small" title={`Work alone (${solo.length})`}>
            {solo.length === 0 ? (
              <Text type="secondary">Nobody who works alone has punched in.</Text>
            ) : (
              <Space direction="vertical" style={{ width: "100%" }}>
                {solo.map((hero) => <HeroCell key={hero.id} hero={hero} />)}
              </Space>
            )}
          </Card>
        </Col>
      </Row>

      {ended.length > 0 ? (
        <Card size="small" title={`Ended today (${ended.length})`}>
          <DataTable rowKey="id" columns={endedColumns} dataSource={ended} pagination={false} />
        </Card>
      ) : null}

      <Modal
        open={goneHome != null}
        title="Who went home?"
        okText="Record"
        okButtonProps={{ danger: true, disabled: !goneHome?.heroId, loading: dissolve.isPending }}
        onCancel={() => setGoneHome(null)}
        onOk={() => goneHome?.heroId && dissolve.mutate({ teamId: goneHome.team.id, goneHomeHeroId: goneHome.heroId })}
      >
        <Space direction="vertical" size={12}>
          <Text type="secondary">
            The team ends. The hero who stayed takes over the team&apos;s jobs in hand and finishes them alone;
            the one who left gets no share of them.
          </Text>
          <Radio.Group
            value={goneHome?.heroId}
            onChange={(event) => goneHome && setGoneHome({ ...goneHome, heroId: event.target.value as number })}
          >
            <Space direction="vertical">
              {[goneHome?.team.lead, goneHome?.team.partner].filter((hero): hero is DayTeamHero => hero != null).map((hero) => (
                <Radio key={hero.id} value={hero.id}>{hero.name ?? `Hero #${hero.id}`}</Radio>
              ))}
            </Space>
          </Radio.Group>
        </Space>
      </Modal>
    </Space>
  );
}
