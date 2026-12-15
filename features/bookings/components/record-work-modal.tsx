"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Alert, DatePicker, Form, Input, Modal, Radio, Select } from "antd";
import dayjs from "dayjs";
import { recordWorkStatus } from "../services/bookings-service";
import { listHeroes } from "@/features/heroes/services/heroes-service";
import type { Booking, BookingStatus } from "../types";
import { useAuthStore } from "@/stores/auth-store";

const { Option } = Select;

interface Props {
  booking: Booking;
  open: boolean;
  onClose: () => void;
}

/** The forward steps of a job, in the order they happen. */
const STEPS: { value: BookingStatus; label: string }[] = [
  { value: "ASSIGNED", label: "Assigned to a hero" },
  { value: "ACCEPTED", label: "Hero accepted it" },
  { value: "ON_THE_WAY", label: "Hero on the way" },
  { value: "ARRIVED", label: "Hero arrived" },
  { value: "IN_PROGRESS", label: "Work in progress" },
  { value: "COMPLETED", label: "Work completed" },
];

/**
 * What the office may write down by hand, and who may write it.
 *
 * Putting a hero's name against a job is a note about who is doing it, and
 * anyone running the day needs to make it. The steps after that are claims
 * about what the hero did — arrived, started, finished — made without the
 * start code or the photographs that normally stand behind them, and they
 * move a job to completed and its money with it. Those stay with the people
 * answerable for them.
 */
const ASSIGN_ONLY: BookingStatus[] = ["ASSIGNED"];
const FULL_ENTRY_ROLES = ["ADMIN", "SUPER_ADMIN"];

/**
 * Writing down work the hero app never saw.
 *
 * Every other way of moving a job forward is the hero doing it, with a start
 * code, a geofence and photographs behind each step. This is the office saying
 * what happened instead — for a hero who was not on the app, or a job that was
 * done before this system held it.
 *
 * The banner says so plainly, and the reason field is required, because the
 * entry is kept apart from the app's own trail: anything judging a hero on what
 * the app recorded leaves these out, and it can only do that if they are
 * honestly marked.
 */
export function RecordWorkModal({ booking, open, onClose }: Props) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm();
  const role = useAuthStore((state) => state.user?.role);
  const canRecordEveryStep = FULL_ENTRY_ROLES.includes(role ?? "");
  const steps = canRecordEveryStep
    ? STEPS
    : STEPS.filter((step) => ASSIGN_ONLY.includes(step.value));
  // Opening on "completed" is right for somebody writing up a finished job.
  // For everyone else that step is not on the list, so the form would open on
  // a choice it does not offer.
  const [status, setStatus] = useState<BookingStatus>(
    canRecordEveryStep ? "COMPLETED" : "ASSIGNED",
  );

  // Only active (verified, switched on) heroes of the booking's city: nobody
  // pending, suspended or from another city did the
  // job. Whoever is already on it stays on the list even if their city
  // differs, so the form still shows them and saving does not drop them.
  const { data: heroResult } = useQuery({
    queryKey: ["heroes-for-work-record", booking.cityId],
    queryFn: () => listHeroes({ accountState: "ACTIVE", limit: 500, ...(booking.cityId ? { cityId: booking.cityId } : {}) }),
    enabled: open,
  });
  const heroes = useMemo(() => {
    const list: { id: number; name?: string | null; phone: string }[] = [...(heroResult?.heroes ?? [])];
    const onJob = [booking.assignedHero, ...(booking.teamMembers ?? []).map((m) => m.hero)];
    for (const h of onJob) {
      if (h && !list.some((x) => x.id === h.id)) list.push(h);
    }
    return list;
  }, [heroResult, booking.assignedHero, booking.teamMembers]);

  // Who is on the team now, so the field opens showing it and saving without
  // touching it changes nothing.
  const currentTeamIds = (booking.teamMembers ?? [])
    .filter((member) => member.status === "ACTIVE")
    .map((member) => member.hero.id);
  const leadHeroId = Form.useWatch("assignedHeroId", form) as number | undefined;
  const teamSlots = Math.max(0, (booking.requiredWorkerCount ?? 1) - 1);

  const mutation = useMutation({
    mutationFn: (values: Record<string, unknown>) =>
      recordWorkStatus(booking.id, {
        status: values["status"] as BookingStatus,
        assignedHeroId: (values["assignedHeroId"] as number) || undefined,
        completedAt: values["completedAt"]
          ? dayjs(values["completedAt"] as string).toISOString()
          : undefined,
        reason: values["reason"] as string,
        teamHeroIds: (values["teamHeroIds"] as number[] | undefined) ?? [],
        cashCollected: values["status"] === "COMPLETED" && values["payment"] === "CASH",
      }),
    onSuccess: () => {
      void message.success("Task allotted");
      void queryClient.invalidateQueries({ queryKey: ["booking", booking.id] });
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["booking-stats"] });
      onClose();
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      void message.error(msg ?? "Could not record this");
    },
  });

  const needsHero = status === "COMPLETED" && !booking.assignedHeroId;
  // Finishing an unpaid job has to say where the money went. Left out, a cash
  // job finished from here read unpaid and its cash showed against nobody.
  const alreadyPaid = booking.paymentStatus === "PAID";
  const askPayment = status === "COMPLETED" && !alreadyPaid;

  return (
    <Modal
      title={`Manual task allot · ${booking.bookingNo}`}
      open={open}
      onCancel={onClose}
      okText="Save"
      okButtonProps={{ loading: mutation.isPending }}
      onOk={() => form.submit()}
      destroyOnHidden
    >
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 16 }}
        message="This is an office entry, not the hero app"
        description="Use it for work that really happened without the app — a hero who was not on it, or a job done before this system held it. It is recorded as entered by the office, so hero performance and photo proof can tell it apart."
      />

      <Form
        form={form}
        layout="vertical"
        initialValues={{
          status: canRecordEveryStep ? "COMPLETED" : "ASSIGNED",
          assignedHeroId: booking.assignedHeroId,
          completedAt: booking.completedAt ? dayjs(booking.completedAt) : dayjs(),
          teamHeroIds: currentTeamIds,
        }}
        onFinish={(values) => mutation.mutate(values)}
      >
        <Form.Item name="status" label="What happened" rules={[{ required: true }]}>
          <Select onChange={(value: BookingStatus) => setStatus(value)}>
            {steps.map((step) => (
              <Option key={step.value} value={step.value}>{step.label}</Option>
            ))}
          </Select>
        </Form.Item>

        <Form.Item
          name="assignedHeroId"
          label="Hero who did the work"
          rules={[{ required: needsHero, message: "Required to complete a job" }]}
          extra={
            booking.assignedHeroId
              ? "Already assigned. Change it only if somebody else actually did the job."
              : undefined
          }
        >
          <Select
            showSearch
            allowClear
            optionFilterProp="children"
            placeholder="Pick the hero"
            onChange={(value?: number) => {
              // Nobody is both the lead and their own helper.
              const team = (form.getFieldValue("teamHeroIds") as number[] | undefined) ?? [];
              if (value && team.includes(value)) {
                form.setFieldValue("teamHeroIds", team.filter((id) => id !== value));
              }
            }}
          >
            {heroes.map((h) => (
              <Option key={h.id} value={h.id}>
                {h.name} · {h.phone}
              </Option>
            ))}
          </Select>
        </Form.Item>

        {/* The heroes who worked beside the lead. Added here they join the
            team straight away, with no invitation for them to accept — the
            office is recording who came, not asking who can. */}
        <Form.Item
          name="teamHeroIds"
          label="Team members"
          extra={
            teamSlots > 0
              ? `This job takes ${teamSlots + 1} heroes: the lead and ${teamSlots === 1 ? "one" : teamSlots} more. No more than ${teamSlots} can be added.`
              : "This job takes one hero, so there is no team to add."
          }
          rules={[
            {
              validator: (_, value?: number[]) =>
                (value?.length ?? 0) > teamSlots
                  ? Promise.reject(new Error(`At most ${teamSlots} team member${teamSlots === 1 ? "" : "s"} for this job.`))
                  : Promise.resolve(),
            },
          ]}
        >
          <Select
            mode="multiple"
            // The job's size is the limit, here and on the server: a three-hero
            // job is the lead and two more, never the lead and three.
            maxCount={teamSlots}
            disabled={teamSlots === 0 && currentTeamIds.length === 0}
            showSearch
            allowClear
            optionFilterProp="children"
            placeholder="Pick the heroes who worked with the lead"
          >
            {heroes
              .filter((h) => h.id !== leadHeroId)
              .map((h) => (
                <Option key={h.id} value={h.id}>
                  {h.name} · {h.phone}
                </Option>
              ))}
          </Select>
        </Form.Item>

        {status === "COMPLETED" && (
          <Form.Item
            name="completedAt"
            label="Finished at"
            rules={[{ required: true, message: "Required" }]}
          >
            <DatePicker
              showTime={{ format: "HH:mm" }}
              format="DD MMM YYYY HH:mm"
              style={{ width: "100%" }}
              disabledDate={(d) => d.isAfter(dayjs(), "day")}
            />
          </Form.Item>
        )}

        {askPayment && (
          <Form.Item
            name="payment"
            label="How did the customer pay?"
            rules={[{ required: true, message: "Say whether the hero collected cash" }]}
            extra="Cash goes against the hero in Cash Collection until it is handed over. Online money is recorded from Record payment."
          >
            <Radio.Group optionType="button" buttonStyle="solid">
              <Radio.Button value="CASH">
                Cash to the hero · ₹{Number(booking.payableTotal ?? 0).toLocaleString("en-IN")}
              </Radio.Button>
              <Radio.Button value="NONE">Not paid yet</Radio.Button>
            </Radio.Group>
          </Form.Item>
        )}

        <Form.Item
          name="reason"
          label="Why this is being recorded by hand"
          rules={[{ required: true, message: "Required" }]}
          extra="Kept on the booking's history, so the entry can be explained later."
        >
          <Input.TextArea
            rows={2}
            placeholder="e.g. Hero was not on the app that day — confirmed with the customer on the phone"
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
