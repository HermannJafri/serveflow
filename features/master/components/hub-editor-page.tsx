"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  App,
  Button,
  Form,
  Input,
  InputNumber,
  Select,
  Skeleton,
  Space,
  Tabs,
  Tag,
  Typography,
} from "antd";
import { AimOutlined, ArrowLeftOutlined, GlobalOutlined, LoginOutlined, PlusOutlined, SaveOutlined } from "@ant-design/icons";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { coordinatesIn } from "@/features/bookings/components/location-picker";
import { useAccess } from "@/features/access/hooks/use-access";
import type { HubFormValues, HubRecord } from "../types";
import { HubLocationMap } from "./hub-location-map";
import { createHub, listCities, listHubs, listStates, updateHub } from "../services/master-service";

const { Text, Title } = Typography;

const BACK_HREF = "/master/geography?tab=hubs";

function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const next = Number(value);
  return Number.isFinite(next) ? next : null;
}

/** The same distance in the unit people picture: 10000 is "10 km". */
function distance(value: unknown): string {
  const metres = toNumberOrNull(value);
  if (metres == null) return "—";
  return metres < 1000 ? `${metres} m` : `${(metres / 1000).toFixed(metres % 1000 === 0 ? 0 : 1)} km`;
}

const CSS = `
.hub-page-head { position: sticky; top: 0; z-index: 5; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center;
  gap: 10px; padding: 10px 0 12px; margin-bottom: 12px; background: var(--ant-color-bg-layout, var(--jf-bg)); border-bottom: 1px solid var(--jf-border); }
.hub-page-title { display: flex; align-items: center; gap: 10px; min-width: 0; }
.hub-editor { display: grid; grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.4fr); gap: 20px; align-items: start; }
.hub-editor-section { border: 1px solid var(--jf-border); border-radius: 12px; padding: 14px 16px 6px; margin-bottom: 14px;
  background: var(--ant-color-bg-container); }
.hub-editor-section > header { display: flex; flex-direction: column; gap: 2px; margin-bottom: 12px; }
.hub-editor-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 14px; }
.hub-editor-map { border: 1px solid var(--jf-border); border-radius: 12px; padding: 6px 16px 14px; background: var(--ant-color-bg-container);
  position: sticky; top: 72px; }
.hub-editor-map .jf-hub-map { height: clamp(360px, calc(100vh - 360px), 760px) !important; }
.hub-radius-row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; margin-bottom: 10px; }
.hub-area-row { display: grid; grid-template-columns: 28px minmax(0, 1fr) 170px 56px auto; gap: 8px; align-items: center; margin-bottom: 8px; }
.hub-area-no { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 700;
  background: #0EA5E9; color: #fff; }
@media (max-width: 1100px) { .hub-editor { grid-template-columns: minmax(0, 1fr); } .hub-editor-map { position: static; } }
@media (max-width: 640px) { .hub-editor-grid { grid-template-columns: minmax(0, 1fr); } .hub-area-row { grid-template-columns: 28px minmax(0, 1fr); } }
`;

/**
 * A hub on its own page: name and place on the left; on the right its service
 * area and its check-in area, each on its own tab with its own radius and map.
 * `hubId` null is a new hub (optionally in `cityId`).
 */
export function HubEditorPage({ hubId, cityId }: { hubId: number | null; cityId?: number }) {
  const { canView, ready } = useAccess();
  const { data: hubs = [], isLoading, isError } = useQuery({ queryKey: ["hubs", undefined], queryFn: () => listHubs() });
  const hub = hubId == null ? null : hubs.find((h) => h.id === hubId) ?? null;

  if (ready && !canView("/master/geography#hubs") && !canView("/master/geography")) {
    return <Alert type="warning" showIcon title="You do not have access to hubs." />;
  }
  if (hubId != null && isLoading) return <Skeleton active paragraph={{ rows: 10 }} />;
  if (hubId != null && (isError || !hub)) {
    return <Alert type="error" showIcon title="Hub not found" action={<Button href={BACK_HREF}>Back to hubs</Button>} />;
  }
  return <HubForm key={hubId ?? "new"} hub={hub} cityId={cityId} />;
}

function HubForm({ hub, cityId }: { hub: HubRecord | null; cityId?: number }) {
  const { message } = App.useApp();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<HubFormValues>();
  const [areaTab, setAreaTab] = useState<"service" | "checkin">("service");
  const [pasteError, setPasteError] = useState<string | null>(null);

  const { data: states = [] } = useQuery({ queryKey: ["states"], queryFn: listStates });
  const { data: allCities = [] } = useQuery({ queryKey: ["cities"], queryFn: () => listCities() });
  const initialCity = allCities.find((c) => c.id === (hub?.cityId ?? cityId));
  const [formStateId, setFormStateId] = useState<number | undefined>(hub?.city.stateId);
  const stateForCities = formStateId ?? initialCity?.stateId;

  const initialValues = useMemo<Partial<HubFormValues>>(
    () =>
      hub
        ? {
            cityId: hub.cityId,
            name: hub.name,
            address: hub.address,
            latitude: hub.latitude,
            longitude: hub.longitude,
            checkinRadiusMeters: hub.checkinRadiusMeters,
            serviceRadiusMeters: hub.serviceRadiusMeters,
            serviceAreas: (hub.serviceAreas ?? []).map((area) => ({
              label: area.label,
              latitude: String(area.latitude),
              longitude: String(area.longitude),
              radiusMeters: area.radiusMeters,
            })),
          }
        : { cityId, checkinRadiusMeters: 500, serviceRadiusMeters: 10000, serviceAreas: [] },
    [hub, cityId],
  );

  // Watched so the map keeps up with what is being typed.
  const watchedLatitude = Form.useWatch("latitude", form);
  const watchedLongitude = Form.useWatch("longitude", form);
  const watchedCheckinRadius = Form.useWatch("checkinRadiusMeters", form);
  const watchedServiceRadius = Form.useWatch("serviceRadiusMeters", form);
  const watchedServiceAreas = Form.useWatch("serviceAreas", form);

  const goBack = () => router.push(BACK_HREF);

  const save = useMutation({
    mutationFn: (values: HubFormValues) => (hub ? updateHub(hub.id, values) : createHub(values)),
    onSuccess: () => {
      void message.success(hub ? "Hub updated" : "Hub created");
      void queryClient.invalidateQueries({ queryKey: ["hubs"] });
      void queryClient.invalidateQueries({ queryKey: ["cities"] });
      goBack();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not save the hub")),
  });

  const stateOptions = states.map((state) => ({ value: state.id, label: state.name }));
  const formCityOptions = (stateForCities ? allCities.filter((c) => c.stateId === stateForCities) : allCities)
    .map((city) => ({ value: city.id, label: `${city.name} · ${city.state.code}` }));

  const pasteLocation = (text: string) => {
    const point = coordinatesIn(text);
    if (!point) {
      setPasteError(text.trim() ? "No coordinates found. Paste \"26.86, 80.89\" or a Google Maps link that has them." : null);
      return;
    }
    setPasteError(null);
    form.setFieldsValue({ latitude: String(point.lat), longitude: String(point.lng) });
  };

  const mapProps = {
    latitude: toNumberOrNull(watchedLatitude),
    longitude: toNumberOrNull(watchedLongitude),
    checkinRadiusMeters: toNumberOrNull(watchedCheckinRadius),
    serviceRadiusMeters: toNumberOrNull(watchedServiceRadius),
    onPick: (latitude: number, longitude: number) =>
      form.setFieldsValue({ latitude: String(latitude), longitude: String(longitude) }),
  };

  return (
    <div>
      <style>{CSS}</style>
      <div className="hub-page-head">
        <div className="hub-page-title">
          <Button icon={<ArrowLeftOutlined />} onClick={goBack}>Hubs</Button>
          <Title level={4} style={{ margin: 0 }} ellipsis>
            {hub ? `Edit hub · ${hub.name}` : "Add hub"}
          </Title>
        </div>
        <Space>
          <Button onClick={goBack}>Cancel</Button>
          <Button type="primary" icon={<SaveOutlined />} loading={save.isPending} onClick={() => form.submit()}>
            {hub ? "Save hub" : "Create hub"}
          </Button>
        </Space>
      </div>

      <Form
        form={form}
        layout="vertical"
        requiredMark="optional"
        initialValues={initialValues}
        onFinish={(values) => save.mutate(values)}
      >
        <div className="hub-editor">
          <div>
            <section className="hub-editor-section">
              <header>
                <Text strong>Hub</Text>
                <Text type="secondary" style={{ fontSize: 12 }}>Its name, where it is, and the city it serves</Text>
              </header>
              <div className="hub-editor-grid">
                <Form.Item label="State">
                  <Select
                    allowClear
                    placeholder="Narrows the cities"
                    options={stateOptions}
                    value={stateForCities}
                    onChange={(value) => {
                      setFormStateId(value);
                      form.setFieldValue("cityId", undefined);
                    }}
                  />
                </Form.Item>
                <Form.Item name="cityId" label="City" rules={[{ required: true, message: "City is required" }]}>
                  <Select showSearch optionFilterProp="label" options={formCityOptions} placeholder="Select city" />
                </Form.Item>
              </div>
              <Form.Item name="name" label="Hub name" rules={[{ required: true, message: "Name the hub" }]}>
                <Input placeholder="e.g. Boring Road Hub" />
              </Form.Item>
              <Form.Item name="address" label="Address" rules={[{ required: true, message: "Address is required" }]}>
                <Input.TextArea rows={2} placeholder="Full address" />
              </Form.Item>
            </section>

            <section className="hub-editor-section">
              <header>
                <Text strong>Location</Text>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Click or drag on the map, or paste a Google Maps link / coordinates
                </Text>
              </header>
              <Form.Item validateStatus={pasteError ? "warning" : undefined} help={pasteError ?? undefined}>
                <Input
                  allowClear
                  prefix={<AimOutlined />}
                  placeholder="Paste a location link or “25.5941, 85.1376”"
                  onChange={(e) => pasteLocation(e.target.value)}
                />
              </Form.Item>
              <div className="hub-editor-grid">
                <Form.Item name="latitude" label="Latitude" rules={[{ required: true, message: "Required" }]}>
                  <Input placeholder="e.g. 25.5941337" />
                </Form.Item>
                <Form.Item name="longitude" label="Longitude" rules={[{ required: true, message: "Required" }]}>
                  <Input placeholder="e.g. 85.1375645" />
                </Form.Item>
              </div>
            </section>
          </div>

          <div className="hub-editor-map">
            <Tabs
              activeKey={areaTab}
              onChange={(key) => setAreaTab(key as "service" | "checkin")}
              indicator={{ size: (origin) => origin - 16, align: "center" }}
              items={[
                {
                  key: "service",
                  forceRender: true,
                  label: (
                    <Space size={6}>
                      <GlobalOutlined />
                      Service area
                      <Tag color="cyan" style={{ marginInlineEnd: 0 }}>{distance(watchedServiceRadius)}</Tag>
                    </Space>
                  ),
                  children: (
                    <div>
                      <div className="hub-radius-row">
                        <Form.Item
                          name="serviceRadiusMeters"
                          label="Service radius"
                          tooltip="Bookings inside this radius (and the extra areas) are served from this hub. Service groups with their own zones (Services → Service zones) ignore it."
                          rules={[{ required: true, message: "Required" }]}
                          style={{ marginBottom: 0, width: 220 }}
                        >
                          <InputNumber style={{ width: "100%" }} min={500} max={200000} step={500} suffix="m" />
                        </Form.Item>
                        <Text type="secondary" style={{ paddingBottom: 6 }}>= {distance(watchedServiceRadius)}</Text>
                      </div>
                      {/* One radius draws a disc, and a city is not a disc:
                          each extra area is its own circle with its own centre. */}
                      <Form.List name="serviceAreas">
                        {(fields, { add, remove }) => (
                          <div style={{ marginBottom: 10 }}>
                            {fields.map((field, index) => (
                              <div key={field.key} className="hub-area-row">
                                <span className="hub-area-no">{index + 1}</span>
                                <Form.Item name={[field.name, "label"]} rules={[{ required: true, message: "Name it" }]} style={{ marginBottom: 0 }}>
                                  <Input placeholder="Area name e.g. Danapur" />
                                </Form.Item>
                                <Form.Item name={[field.name, "radiusMeters"]} rules={[{ required: true, message: "Radius" }]} style={{ marginBottom: 0 }}>
                                  <InputNumber style={{ width: "100%" }} min={100} max={200000} step={500} suffix="m" />
                                </Form.Item>
                                {/* Registered so the map sees where each circle is. */}
                                <Form.Item name={[field.name, "latitude"]} hidden noStyle><Input type="hidden" /></Form.Item>
                                <Form.Item name={[field.name, "longitude"]} hidden noStyle><Input type="hidden" /></Form.Item>
                                <Text type="secondary" style={{ fontSize: 12 }}>
                                  {distance(watchedServiceAreas?.[field.name]?.radiusMeters)}
                                </Text>
                                <Button type="text" danger onClick={() => remove(field.name)}>Remove</Button>
                              </div>
                            ))}
                            <Button
                              type="dashed"
                              size="small"
                              icon={<PlusOutlined />}
                              // Dropped on the hub, then dragged where it belongs.
                              onClick={() =>
                                add({
                                  label: "",
                                  latitude: form.getFieldValue("latitude") ?? "",
                                  longitude: form.getFieldValue("longitude") ?? "",
                                  radiusMeters: 5000,
                                })
                              }
                            >
                              Add an extra service area
                            </Button>
                          </div>
                        )}
                      </Form.List>
                      {areaTab === "service" ? (
                        <HubLocationMap
                          {...mapProps}
                          mode="service"
                          serviceAreas={watchedServiceAreas}
                          onPickArea={(index, latitude, longitude) => {
                            const areas = [...(form.getFieldValue("serviceAreas") ?? [])];
                            if (!areas[index]) return;
                            areas[index] = { ...areas[index], latitude: String(latitude), longitude: String(longitude) };
                            form.setFieldsValue({ serviceAreas: areas });
                          }}
                        />
                      ) : null}
                    </div>
                  ),
                },
                {
                  key: "checkin",
                  forceRender: true,
                  label: (
                    <Space size={6}>
                      <LoginOutlined />
                      Check-in area
                      <Tag color="purple" style={{ marginInlineEnd: 0 }}>{distance(watchedCheckinRadius)}</Tag>
                    </Space>
                  ),
                  children: (
                    <div>
                      <div className="hub-radius-row">
                        <Form.Item
                          name="checkinRadiusMeters"
                          label="Check-in radius"
                          tooltip="How close a hero must be to the hub to punch in."
                          rules={[{ required: true, message: "Required" }]}
                          style={{ marginBottom: 0, width: 220 }}
                        >
                          <InputNumber style={{ width: "100%" }} min={100} step={50} suffix="m" />
                        </Form.Item>
                        <Text type="secondary" style={{ paddingBottom: 6 }}>= {distance(watchedCheckinRadius)}</Text>
                      </div>
                      {areaTab === "checkin" ? <HubLocationMap {...mapProps} mode="checkin" /> : null}
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </div>
      </Form>
    </div>
  );
}
