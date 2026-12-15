"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Empty,
  Input,
  Row,
  Modal,
  Select,
  Skeleton,
  Table,
  Tag,
  Typography,
} from "antd";
import { EnvironmentOutlined, SearchOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { ServiceSlotGrid, type ServiceSlot } from "@/features/bookings/components/service-slot-grid";
import {
  checkAvailability,
  listSlotBookings,
  listTelesalesCities,
  listTelesalesServices,
} from "../services/telesales-service";
import type { Coverage, SlotBooking } from "../types";

const { Title, Text } = Typography;

/** What each refusal means to somebody with a customer on the line. */
const COVERAGE_COPY: Record<Coverage["reason"], { type: "success" | "warning" | "error"; title: string }> = {
  COVERED: { type: "success", title: "We serve this pincode" },
  OUTSIDE_SERVICE_RADIUS: { type: "error", title: "Outside our service area" },
  NO_HUB_FOR_SERVICE: { type: "warning", title: "No hub in this city does this service" },
  PINCODE_UNKNOWN: { type: "warning", title: "We have never delivered to this pincode" },
};

/** "14:30" as "2:30 PM" — the way the slot chips read. */
function clock12(time: string): string {
  const [h = "0", m = "00"] = time.split(":");
  const hour = Number(h);
  const suffix = hour >= 12 ? "PM" : "AM";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve}:${m} ${suffix}`;
}

function km(metres: number | null): string {
  if (metres == null) return "—";
  return metres < 1000 ? `${metres} m` : `${(metres / 1000).toFixed(1)} km`;
}

/**
 * The question a telesales call actually asks, in the order it is asked.
 *
 * Date, service, pincode — then either the free slots or a plain "we do not
 * go there". It reads and books nothing: the point is that a caller can answer
 * the customer while they are still on the phone, instead of taking a booking
 * that dispatch later cannot serve.
 *
 * Cities come from the caller's own regions, so a branch desk sees its own
 * city and no other.
 */
export function TelesalesView() {
  const [cityId, setCityId] = useState<number | undefined>();
  const [serviceId, setServiceId] = useState<number | undefined>();
  const [date, setDate] = useState<Dayjs>(dayjs());
  const [pincode, setPincode] = useState("");
  const [blockedSlot, setBlockedSlot] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{
    cityId: number;
    serviceId: number;
    date: string;
    pincode: string;
  } | null>(null);

  const citiesQuery = useQuery({
    queryKey: ["telesales-cities"],
    queryFn: listTelesalesCities,
    staleTime: 5 * 60_000,
  });

  // A desk with one city should not have to pick it every morning. Derived
  // rather than written back into state: the one city is not a choice the
  // caller made, and storing it as one would survive their regions changing.
  const cities = citiesQuery.data;
  const effectiveCityId = cityId ?? (cities?.length === 1 ? cities[0]!.id : undefined);

  const servicesQuery = useQuery({
    queryKey: ["telesales-services", effectiveCityId],
    queryFn: () => listTelesalesServices(effectiveCityId!),
    enabled: effectiveCityId != null,
    staleTime: 5 * 60_000,
  });

  const availabilityQuery = useQuery({
    queryKey: ["telesales-availability", submitted],
    queryFn: () => checkAvailability(submitted!),
    enabled: submitted != null,
  });

  const serviceOptions = useMemo(
    () =>
      (servicesQuery.data ?? []).map((service) => ({
        value: service.id,
        label: service.serviceGroup ? `${service.name} · ${service.serviceGroup.name}` : service.name,
      })),
    [servicesQuery.data],
  );

  const canCheck = effectiveCityId != null && serviceId != null && /^\d{6}$/.test(pincode.trim());

  const coverage = availabilityQuery.data?.coverage;
  const slots = (availabilityQuery.data?.availability?.slots ?? []) as ServiceSlot[];

  // Which Full slot is being asked about. The work holding it is fetched only
  // when one is pressed — most checks never ask.
  const slotBookingsQuery = useQuery({
    queryKey: ["telesales-slot-bookings", submitted, blockedSlot],
    queryFn: () => listSlotBookings({ ...submitted!, time: blockedSlot! }),
    enabled: submitted != null && blockedSlot != null,
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <Title level={4} style={{ marginBottom: 2 }}>Telesales</Title>
        <Text type="secondary">
          Check whether we cover a pincode and what times are free, before promising anything.
        </Text>
      </div>

      <Card size="small">
        <Row gutter={[12, 12]} align="bottom">
          <Col xs={24} sm={12} md={5}>
            <Text type="secondary" style={{ fontSize: 12 }}>City</Text>
            <Select
              style={{ width: "100%", marginTop: 4 }}
              placeholder="City"
              loading={citiesQuery.isLoading}
              value={effectiveCityId}
              // The service list is per city, so a service chosen for the old
              // one may not exist in the new. Cleared here, where the change
              // happens, rather than from an effect watching for the mismatch.
              onChange={(value) => { setCityId(value); setServiceId(undefined); setSubmitted(null); }}
              options={(citiesQuery.data ?? []).map((city) => ({
                value: city.id,
                label: `${city.name} · ${city.state.code}`,
              }))}
            />
          </Col>
          <Col xs={24} sm={12} md={5}>
            <Text type="secondary" style={{ fontSize: 12 }}>Date</Text>
            <DatePicker
              style={{ width: "100%", marginTop: 4 }}
              value={date}
              allowClear={false}
              disabledDate={(current) => current && current < dayjs().startOf("day")}
              onChange={(value) => { if (value) setDate(value); setSubmitted(null); }}
            />
          </Col>
          <Col xs={24} md={8}>
            <Text type="secondary" style={{ fontSize: 12 }}>Service</Text>
            <Select
              style={{ width: "100%", marginTop: 4 }}
              showSearch
              optionFilterProp="label"
              placeholder={effectiveCityId == null ? "Pick a city first" : "Search a service"}
              disabled={effectiveCityId == null}
              loading={servicesQuery.isLoading}
              value={serviceId}
              onChange={(value) => { setServiceId(value); setSubmitted(null); }}
              options={serviceOptions}
            />
          </Col>
          <Col xs={16} sm={12} md={4}>
            <Text type="secondary" style={{ fontSize: 12 }}>Pincode</Text>
            <Input
              style={{ marginTop: 4 }}
              placeholder="6 digits"
              maxLength={6}
              value={pincode}
              onChange={(event) => {
                setPincode(event.target.value.replace(/\D/g, ""));
                setSubmitted(null);
              }}
              onPressEnter={() => {
                if (canCheck) {
                  setSubmitted({ cityId: effectiveCityId!, serviceId: serviceId!, date: date.format("YYYY-MM-DD"), pincode: pincode.trim() });
                }
              }}
            />
          </Col>
          <Col xs={8} sm={12} md={2}>
            <Button
              type="primary"
              icon={<SearchOutlined />}
              style={{ width: "100%" }}
              disabled={!canCheck}
              loading={availabilityQuery.isFetching}
              onClick={() =>
                setSubmitted({
                  cityId: effectiveCityId!,
                  serviceId: serviceId!,
                  date: date.format("YYYY-MM-DD"),
                  pincode: pincode.trim(),
                })
              }
            >
              Check
            </Button>
          </Col>
        </Row>
      </Card>

      {submitted == null ? (
        <Card size="small">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Pick a date, a service and a pincode, then press Check."
          />
        </Card>
      ) : availabilityQuery.isLoading ? (
        <Card size="small"><Skeleton active paragraph={{ rows: 3 }} /></Card>
      ) : availabilityQuery.isError ? (
        <Alert type="error" showIcon message="Could not check this pincode" />
      ) : coverage ? (
        <>
          <Alert
            type={COVERAGE_COPY[coverage.reason].type}
            showIcon
            icon={<EnvironmentOutlined />}
            message={
              <span>
                {COVERAGE_COPY[coverage.reason].title}
                {" · "}
                <Tag>{coverage.pincode}</Tag>
              </span>
            }
            description={
              coverage.reason === "PINCODE_UNKNOWN" ? (
                <Text type="secondary">
                  No address we have served carries this pincode, so we cannot place it on the map.
                  Take the street address instead and check it on the booking screen.
                </Text>
              ) : coverage.reason === "NO_HUB_FOR_SERVICE" ? (
                <Text type="secondary">
                  No hub in this city is set up for this service. Another service may still be available here.
                </Text>
              ) : (
                <Text type="secondary">
                  {coverage.hub?.name} is {km(coverage.distanceMeters)} away.
                  {/* A hub may reach an address through an extra area rather
                      than its main radius, and saying which one explains a
                      yes that the plain distance would seem to contradict. */}
                  {coverage.coveredBy && coverage.coveredBy !== "Main radius"
                    ? ` Covered by its "${coverage.coveredBy}" area.`
                    : ` It serves up to ${km(coverage.hub?.serviceRadiusMeters ?? null)}.`}
                  {/* The count, not an average: a pincode is an area, and how
                      much of it we reach is the honest answer. */}
                  {coverage.location?.source === "KNOWN_ADDRESSES" && coverage.knownAddressCount > 0
                    ? ` ${coverage.coveredAddressCount} of ${coverage.knownAddressCount} address${coverage.knownAddressCount === 1 ? "" : "es"} we already serve in this pincode fall inside.`
                    : ""}
                </Text>
              )
            }
          />

          {coverage.covered && (
            <Card size="small" title={`Free slots · ${date.format("DD MMM YYYY")}`}>
              <ServiceSlotGrid
                cityId={submitted.cityId}
                date={submitted.date}
                serviceId={submitted.serviceId}
                slots={slots}
                readOnly
                onBlockedClick={(slot) => setBlockedSlot(slot.time)}
              />
            </Card>
          )}
        </>
      ) : null}

      {/* What took the time. Read-only and deliberately not a link: the caller
          is cross-checking against the Bookings screen, not being sent there
          mid-call. One long job can close a whole day for a city, and seeing
          that it is one job is the point. */}
      <Modal
        title={blockedSlot ? `Booked at ${clock12(blockedSlot)}` : "Booked"}
        open={blockedSlot != null}
        onCancel={() => setBlockedSlot(null)}
        footer={<Button onClick={() => setBlockedSlot(null)}>Close</Button>}
        width={720}
      >
        {slotBookingsQuery.isLoading ? (
          <Skeleton active paragraph={{ rows: 4 }} />
        ) : slotBookingsQuery.isError ? (
          <Alert type="error" showIcon message="Could not load what is booked at this time" />
        ) : (slotBookingsQuery.data?.bookings.length ?? 0) === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="Nothing is booked over this slot — the heroes for this service are simply not free."
          />
        ) : (
          <>
            <Text type="secondary" style={{ fontSize: 12, display: "block", marginBottom: 10 }}>
              {slotBookingsQuery.data!.bookings.length} booking
              {slotBookingsQuery.data!.bookings.length === 1 ? "" : "s"} running over{" "}
              {clock12(slotBookingsQuery.data!.slot.time)}
              {slotBookingsQuery.data!.slot.endTime ? `–${clock12(slotBookingsQuery.data!.slot.endTime)}` : ""}
              {slotBookingsQuery.data!.hub ? ` at ${slotBookingsQuery.data!.hub.name}` : ""}.
            </Text>
            <Table<SlotBooking>
              size="small"
              rowKey="id"
              pagination={false}
              scroll={{ y: 320 }}
              dataSource={slotBookingsQuery.data!.bookings}
              columns={[
                {
                  title: "Booking",
                  render: (_, row) => (
                    <div>
                      <Text strong style={{ fontSize: 12 }}>{row.bookingNo}</Text>
                      <br />
                      <Text type="secondary" style={{ fontSize: 12 }}>{row.customerName}</Text>
                    </div>
                  ),
                },
                {
                  title: "Time",
                  width: 120,
                  render: (_, row) => (
                    <Text style={{ fontSize: 12 }}>
                      {clock12(row.fromTime)} – {clock12(row.toTime)}
                    </Text>
                  ),
                },
                {
                  title: "Service",
                  render: (_, row) => <Text style={{ fontSize: 12 }}>{row.services || "—"}</Text>,
                },
                {
                  title: "Hero",
                  width: 130,
                  render: (_, row) =>
                    row.heroName
                      ? <Text style={{ fontSize: 12 }}>{row.heroName}</Text>
                      : <Text type="secondary" style={{ fontSize: 12 }}>Not assigned</Text>,
                },
                {
                  title: "Status",
                  width: 150,
                  render: (_, row) => <Tag>{row.status.replace(/_/g, " ")}</Tag>,
                },
              ]}
            />
          </>
        )}
      </Modal>
    </div>
  );
}
