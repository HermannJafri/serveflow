"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, App, Button, InputNumber, Segmented, Select, Space, Spin, Typography } from "antd";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { formatTime12h } from "@/lib/utils/format-time";
import {
  getHeroWorkSetup,
  saveHeroWorkSetup,
  type HeroWorkSetup,
  type WorkScheduleOption,
} from "../services/heroes-service";

const { Text } = Typography;

interface Draft {
  scheduleId: number | null;
  earningsType: "SALARY" | "COMMISSION";
  monthlySalary: number | null;
  commissionPercentage: number | null;
}

const draftOf = (setup: HeroWorkSetup): Draft => ({
  scheduleId: setup.scheduleId,
  earningsType: setup.earningsType ?? "SALARY",
  monthlySalary: setup.monthlySalary,
  commissionPercentage: setup.commissionPercentage,
});

const scheduleOption = (schedule: WorkScheduleOption) => ({
  value: schedule.id,
  label: `${schedule.name} · ${formatTime12h(schedule.shiftStart)}–${formatTime12h(schedule.shiftEnd)} · ${schedule.label}`,
});

/**
 * The hero's work schedule and pay, set right here — while verifying, say —
 * instead of on Work Schedule and Payroll separately. Saves to the same rows
 * those screens do.
 */
export function HeroWorkSetupPanel({ heroId, canEdit }: { heroId: number; canEdit: boolean }) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["hero-work-setup", heroId],
    queryFn: () => getHeroWorkSetup(heroId),
  });
  // Only what was changed; the rest reads from the server.
  const [edits, setEdits] = useState<Partial<Draft>>({});
  const set = (patch: Partial<Draft>) => setEdits((current) => ({ ...current, ...patch }));

  const save = useMutation({
    mutationFn: () => saveHeroWorkSetup(heroId, edits),
    onSuccess: (saved) => {
      queryClient.setQueryData(["hero-work-setup", heroId], saved);
      setEdits({});
      void message.success("Schedule and salary saved");
      void queryClient.invalidateQueries({ queryKey: ["heroes"] });
      void queryClient.invalidateQueries({ queryKey: ["hero-work"] });
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not save"), 6),
  });

  if (isLoading) {
    return <div style={{ textAlign: "center", padding: 32 }}><Spin /></div>;
  }
  if (isError || !data) {
    return <Alert type="error" showIcon message={getApiErrorMessage(error, "Could not load the schedule and salary")} />;
  }

  const current: Draft = { ...draftOf(data), ...edits };
  const dirty = Object.keys(edits).length > 0;
  const forHero = data.schedules.filter((schedule) => schedule.forHero);
  const others = data.schedules.filter((schedule) => !schedule.forHero);
  const options = [
    ...(forHero.length ? [{ label: "For this hero's hub / state", options: forHero.map(scheduleOption) }] : []),
    ...(others.length ? [{ label: "Other schedules", options: others.map(scheduleOption) }] : []),
  ];

  return (
    <Space direction="vertical" size={18} style={{ width: "100%" }}>
      <div>
        <Text strong>Work schedule</Text>
        <div style={{ marginTop: 6 }}>
          <Select<number>
            style={{ width: "100%" }}
            placeholder="Choose the shift this hero works"
            value={current.scheduleId ?? undefined}
            onChange={(value) => set({ scheduleId: value ?? null })}
            allowClear
            showSearch
            optionFilterProp="label"
            options={options}
            disabled={!canEdit}
          />
        </div>
        {current.scheduleId == null && (
          <Text type="warning" style={{ fontSize: 12 }}>
            No work schedule — the hero cannot punch in or get bookings until one is set.
          </Text>
        )}
      </div>

      <div>
        <Text strong>Pay</Text>
        <div style={{ marginTop: 6 }}>
          <Segmented
            value={current.earningsType}
            onChange={(value) => set({ earningsType: value as Draft["earningsType"] })}
            options={[
              { label: "Salary", value: "SALARY" },
              { label: "Commission", value: "COMMISSION" },
            ]}
            disabled={!canEdit}
          />
        </div>
        <Space wrap size={16} style={{ marginTop: 10 }}>
          <Space direction="vertical" size={2}>
            <Text type="secondary" style={{ fontSize: 12 }}>Monthly salary</Text>
            <InputNumber
              prefix="₹"
              min={0}
              max={10000000}
              step={500}
              value={current.monthlySalary}
              onChange={(value) => set({ monthlySalary: value ?? null })}
              style={{ width: 180 }}
              disabled={!canEdit}
            />
          </Space>
          {current.earningsType === "COMMISSION" && (
            <Space direction="vertical" size={2}>
              <Text type="secondary" style={{ fontSize: 12 }}>Commission</Text>
              <InputNumber
                suffix="%"
                min={0}
                max={100}
                step={0.5}
                value={current.commissionPercentage}
                onChange={(value) => set({ commissionPercentage: value ?? null })}
                style={{ width: 140 }}
                disabled={!canEdit}
              />
            </Space>
          )}
        </Space>
      </div>

      {canEdit ? (
        <Space>
          <Button type="primary" disabled={!dirty} loading={save.isPending} onClick={() => save.mutate()}>
            Save
          </Button>
          {dirty && (
            <Button type="text" onClick={() => setEdits({})}>
              Discard
            </Button>
          )}
        </Space>
      ) : (
        <Text type="secondary" style={{ fontSize: 12 }}>You can see this but not change it.</Text>
      )}
    </Space>
  );
}
