"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Skeleton,
  Space,
  Switch,
  Tag,
  TimePicker,
  Tooltip,
  Typography,
  type TableProps,
} from "antd";
import { ClockCircleOutlined, EditOutlined, EnvironmentOutlined, PlusOutlined, SearchOutlined } from "@ant-design/icons";
import dayjs, { type Dayjs } from "dayjs";
import { DataTable } from "@/components/shared/data-table";
import { getApiErrorMessage } from "@/lib/utils/errors";
import { formatTime12h } from "@/lib/utils/format-time";
import type { CityFormValues, CityRecord, StateFormValues, StateRecord } from "../types";
import {
  createCity,
  createState,
  listCities,
  listStates,
  toggleCity,
  toggleState,
  updateCity,
  updateState,
} from "../services/master-service";
import { DeleteGeographyButton } from "./delete-geography-button";

const { Text, Title } = Typography;

type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";

const CSS = `
.geo-split { display: grid; grid-template-columns: 320px minmax(0, 1fr); gap: 16px; align-items: start; }
.geo-panel { border: 1px solid var(--jf-border); border-radius: 12px; background: var(--ant-color-bg-container); }
.geo-panel-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 12px 14px;
  border-bottom: 1px solid var(--jf-border); flex-wrap: wrap; }
.geo-panel-body { padding: 10px; }
.geo-state-list { display: flex; flex-direction: column; gap: 4px; max-height: calc(100vh - 330px); overflow-y: auto; }
.geo-state { display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 9px; cursor: pointer;
  border: 1px solid transparent; transition: background .12s ease, border-color .12s ease; }
.geo-state:hover { background: color-mix(in srgb, var(--jf-primary) 6%, transparent); }
.geo-state.is-on { background: color-mix(in srgb, var(--jf-primary) 12%, transparent); border-color: color-mix(in srgb, var(--jf-primary) 40%, transparent); }
.geo-state.is-off .geo-state-name { opacity: .55; }
.geo-code { flex: none; min-width: 38px; height: 26px; padding: 0 6px; border-radius: 7px; display: grid; place-items: center;
  font-size: 11px; font-weight: 700; letter-spacing: .5px; background: color-mix(in srgb, var(--jf-primary) 14%, transparent); color: var(--jf-primary); }
.geo-state-main { min-width: 0; flex: 1; display: flex; flex-direction: column; }
.geo-state-name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.geo-state-sub { font-size: 12px; color: var(--jf-text-secondary); }
.geo-state-actions { display: flex; align-items: center; gap: 2px; }
.geo-city-row-off td { opacity: .6; }
@media (max-width: 900px) { .geo-split { grid-template-columns: minmax(0, 1fr); } .geo-state-list { max-height: none; } }
`;

interface CityFormFields {
  stateId: number;
  name: string;
  bookingCutoffTime?: Dayjs | null;
}

/**
 * States on the left, the chosen state's cities on the right. Pick a state to
 * see and add its cities; "All states" lists every city.
 */
export function StatesAndCitiesView({ hideHeader = false }: { hideHeader?: boolean } = {}) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [selectedStateId, setSelectedStateId] = useState<number | null>(null);
  const [stateSearch, setStateSearch] = useState("");
  const [citySearch, setCitySearch] = useState("");
  const [cityStatus, setCityStatus] = useState<StatusFilter>("ALL");
  const [stateModal, setStateModal] = useState<{ open: boolean; editing: StateRecord | null }>({ open: false, editing: null });
  const [cityModal, setCityModal] = useState<{ open: boolean; editing: CityRecord | null }>({ open: false, editing: null });
  const [stateForm] = Form.useForm<StateFormValues>();
  const [cityForm] = Form.useForm<CityFormFields>();

  const { data: states = [], isLoading: loadingStates } = useQuery({ queryKey: ["states"], queryFn: listStates });
  const { data: cities = [], isLoading: loadingCities } = useQuery({ queryKey: ["cities"], queryFn: () => listCities() });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["states"] });
    void qc.invalidateQueries({ queryKey: ["cities"] });
  };

  // ── States ──
  const saveState = useMutation({
    mutationFn: (values: StateFormValues) =>
      stateModal.editing ? updateState(stateModal.editing.id, values) : createState(values),
    onSuccess: () => {
      void message.success(stateModal.editing ? "State updated" : "State added");
      setStateModal({ open: false, editing: null });
      stateForm.resetFields();
      refresh();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not save the state")),
  });
  const toggleStateMut = useMutation({
    mutationFn: toggleState,
    onSuccess: refresh,
    onError: () => void message.error("Toggle failed"),
  });
  const openState = (state: StateRecord | null) => {
    stateForm.resetFields();
    if (state) stateForm.setFieldsValue({ name: state.name, code: state.code });
    setStateModal({ open: true, editing: state });
  };

  // ── Cities ──
  const saveCity = useMutation({
    mutationFn: (values: CityFormFields) => {
      const payload: CityFormValues = {
        stateId: values.stateId,
        name: values.name,
        bookingCutoffTime: values.bookingCutoffTime ? values.bookingCutoffTime.format("HH:mm") : null,
      };
      return cityModal.editing ? updateCity(cityModal.editing.id, payload) : createCity(payload);
    },
    onSuccess: () => {
      void message.success(cityModal.editing ? "City updated" : "City added");
      setCityModal({ open: false, editing: null });
      cityForm.resetFields();
      refresh();
    },
    onError: (err) => void message.error(getApiErrorMessage(err, "Could not save the city")),
  });
  const toggleCityMut = useMutation({
    mutationFn: toggleCity,
    onSuccess: refresh,
    onError: () => void message.error("Toggle failed"),
  });
  const openCity = (city: CityRecord | null) => {
    cityForm.resetFields();
    if (city) {
      cityForm.setFieldsValue({
        stateId: city.stateId,
        name: city.name,
        bookingCutoffTime: city.bookingCutoffTime ? dayjs(city.bookingCutoffTime, "HH:mm") : null,
      });
    } else if (selectedStateId) {
      cityForm.setFieldsValue({ stateId: selectedStateId });
    }
    setCityModal({ open: true, editing: city });
  };

  const visibleStates = useMemo(() => {
    const q = stateSearch.trim().toLowerCase();
    return q ? states.filter((s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase().includes(q)) : states;
  }, [states, stateSearch]);

  const selectedState = states.find((s) => s.id === selectedStateId) ?? null;
  const visibleCities = useMemo(() => {
    const q = citySearch.trim().toLowerCase();
    return cities.filter((city) => {
      if (selectedStateId && city.stateId !== selectedStateId) return false;
      if (cityStatus === "ACTIVE" && !city.isActive) return false;
      if (cityStatus === "INACTIVE" && city.isActive) return false;
      return !q || city.name.toLowerCase().includes(q);
    });
  }, [cities, selectedStateId, citySearch, cityStatus]);

  const cityColumns: TableProps<CityRecord>["columns"] = [
    {
      title: "City",
      render: (_, city) => (
        <Space size={10}>
          <EnvironmentOutlined style={{ color: "var(--jf-primary)" }} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <Text strong>{city.name}</Text>
            <Text type="secondary" style={{ fontSize: 12 }}>{city.state.name}</Text>
          </div>
        </Space>
      ),
    },
    {
      title: "Hubs",
      width: 90,
      align: "center",
      render: (_, city) => (city._count.hubs > 0 ? <Tag color="cyan">{city._count.hubs}</Tag> : <Text type="secondary">0</Text>),
    },
    {
      title: "Booking cutoff",
      dataIndex: "bookingCutoffTime",
      width: 160,
      render: (cutoff: string | null) =>
        cutoff ? (
          <Tag color="orange" icon={<ClockCircleOutlined />}>{formatTime12h(cutoff)}</Tag>
        ) : (
          <Tooltip title="Using the global default from Settings → Booking">
            <Text type="secondary" style={{ fontSize: 12 }}>Global default</Text>
          </Tooltip>
        ),
    },
    {
      title: "Status",
      dataIndex: "isActive",
      width: 110,
      render: (isActive: boolean, city) => (
        <Popconfirm
          title={`${isActive ? "Deactivate" : "Activate"} ${city.name}?`}
          onConfirm={() => toggleCityMut.mutate(city.id)}
        >
          <Space size={6} style={{ cursor: "pointer" }}>
            <Switch checked={isActive} size="small" />
            <Text type={isActive ? "success" : "secondary"} style={{ fontSize: 12 }}>{isActive ? "Active" : "Off"}</Text>
          </Space>
        </Popconfirm>
      ),
    },
    {
      title: "",
      width: 90,
      align: "right",
      render: (_, city) => (
        <span style={{ display: "inline-flex", gap: 2 }}>
          <Tooltip title="Edit city">
            <Button type="text" icon={<EditOutlined />} onClick={() => openCity(city)} />
          </Tooltip>
          <DeleteGeographyButton kind="cities" id={city.id} name={city.name} />
        </span>
      ),
    },
  ];

  const stateOptions = states.map((s) => ({ value: s.id, label: `${s.name} (${s.code})` }));

  return (
    <div>
      <style>{CSS}</style>
      {!hideHeader ? <Title level={4} style={{ marginBottom: 16 }}>States &amp; Cities</Title> : null}

      <div className="geo-split">
        {/* States */}
        <div className="geo-panel">
          <div className="geo-panel-head">
            <Text strong>States <Text type="secondary">({states.length})</Text></Text>
            <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => openState(null)}>Add state</Button>
          </div>
          <div className="geo-panel-body">
            <Input
              allowClear
              size="small"
              prefix={<SearchOutlined />}
              placeholder="Search state or code"
              value={stateSearch}
              onChange={(e) => setStateSearch(e.target.value)}
              style={{ marginBottom: 8 }}
            />
            {loadingStates ? (
              <Skeleton active paragraph={{ rows: 5 }} />
            ) : (
              <div className="geo-state-list" role="listbox" aria-label="States">
                <div
                  role="option"
                  aria-selected={selectedStateId == null}
                  tabIndex={0}
                  className={`geo-state${selectedStateId == null ? " is-on" : ""}`}
                  onClick={() => setSelectedStateId(null)}
                  onKeyDown={(e) => { if (e.key === "Enter") setSelectedStateId(null); }}
                >
                  <span className="geo-code">ALL</span>
                  <div className="geo-state-main">
                    <span className="geo-state-name">All states</span>
                    <span className="geo-state-sub">{cities.length} cities</span>
                  </div>
                </div>
                {visibleStates.map((state) => (
                  <div
                    key={state.id}
                    role="option"
                    aria-selected={selectedStateId === state.id}
                    tabIndex={0}
                    className={`geo-state${selectedStateId === state.id ? " is-on" : ""}${state.isActive ? "" : " is-off"}`}
                    onClick={() => setSelectedStateId(state.id)}
                    onKeyDown={(e) => { if (e.key === "Enter") setSelectedStateId(state.id); }}
                  >
                    <span className="geo-code">{state.code}</span>
                    <div className="geo-state-main">
                      <span className="geo-state-name">{state.name}</span>
                      <span className="geo-state-sub">
                        {state._count.cities} cit{state._count.cities === 1 ? "y" : "ies"}{state.isActive ? "" : " · off"}
                      </span>
                    </div>
                    <div className="geo-state-actions" onClick={(e) => e.stopPropagation()}>
                      <Popconfirm
                        title={`${state.isActive ? "Deactivate" : "Activate"} ${state.name}?`}
                        onConfirm={() => toggleStateMut.mutate(state.id)}
                      >
                        <Switch size="small" checked={state.isActive} />
                      </Popconfirm>
                      <Tooltip title="Edit state">
                        <Button type="text" size="small" icon={<EditOutlined />} onClick={() => openState(state)} />
                      </Tooltip>
                      <DeleteGeographyButton
                        kind="states"
                        id={state.id}
                        name={state.name}
                        onDeleted={() => { if (selectedStateId === state.id) setSelectedStateId(null); }}
                      />
                    </div>
                  </div>
                ))}
                {visibleStates.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No state matches" /> : null}
              </div>
            )}
          </div>
        </div>

        {/* Cities */}
        <div className="geo-panel">
          <div className="geo-panel-head">
            <Space size={8} wrap>
              <Text strong>
                {selectedState ? `Cities in ${selectedState.name}` : "All cities"}{" "}
                <Text type="secondary">({visibleCities.length})</Text>
              </Text>
              <Input
                allowClear
                size="small"
                prefix={<SearchOutlined />}
                placeholder="Search city"
                value={citySearch}
                onChange={(e) => setCitySearch(e.target.value)}
                style={{ width: 180 }}
              />
              <Segmented<StatusFilter>
                size="small"
                value={cityStatus}
                onChange={setCityStatus}
                options={[
                  { value: "ALL", label: "All" },
                  { value: "ACTIVE", label: "Active" },
                  { value: "INACTIVE", label: "Inactive" },
                ]}
              />
            </Space>
            <Button size="small" type="primary" icon={<PlusOutlined />} onClick={() => openCity(null)}>
              Add city{selectedState ? ` in ${selectedState.code}` : ""}
            </Button>
          </div>
          <div className="geo-panel-body">
            <DataTable
              rowKey="id"
              dataSource={visibleCities}
              loading={loadingCities}
              size="middle"
              pagination={false}
              columns={cityColumns}
              rowClassName={(city) => (city.isActive ? "" : "geo-city-row-off")}
              onRow={(city) => ({ onDoubleClick: () => openCity(city), style: { cursor: "pointer" } })}
              locale={{
                emptyText: (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description={selectedState ? `No cities in ${selectedState.name} yet` : "No cities"}
                  />
                ),
              }}
            />
          </div>
        </div>
      </div>

      {/* State form */}
      <Modal
        title={stateModal.editing ? `Edit state · ${stateModal.editing.name}` : "Add state"}
        open={stateModal.open}
        onCancel={() => { setStateModal({ open: false, editing: null }); stateForm.resetFields(); }}
        onOk={() => stateForm.submit()}
        okText={stateModal.editing ? "Save" : "Add state"}
        confirmLoading={saveState.isPending}
        destroyOnHidden
        forceRender
      >
        <Form form={stateForm} layout="vertical" requiredMark="optional" onFinish={(values) => saveState.mutate({ ...values, code: values.code.toUpperCase() })}>
          <Form.Item name="name" label="State name" rules={[{ required: true, message: "Name is required" }]}>
            <Input placeholder="e.g. Bihar" />
          </Form.Item>
          <Form.Item
            name="code"
            label="Short code"
            extra="2 to 5 letters, shown on cities and hubs."
            rules={[
              { required: true, message: "Code is required" },
              { min: 2, max: 5, message: "2 to 5 characters" },
            ]}
          >
            <Input placeholder="e.g. BR" style={{ textTransform: "uppercase" }} maxLength={5} />
          </Form.Item>
        </Form>
      </Modal>

      {/* City form */}
      <Modal
        title={cityModal.editing ? `Edit city · ${cityModal.editing.name}` : "Add city"}
        open={cityModal.open}
        onCancel={() => { setCityModal({ open: false, editing: null }); cityForm.resetFields(); }}
        onOk={() => cityForm.submit()}
        okText={cityModal.editing ? "Save" : "Add city"}
        confirmLoading={saveCity.isPending}
        destroyOnHidden
        forceRender
      >
        <Form form={cityForm} layout="vertical" requiredMark="optional" onFinish={(values) => saveCity.mutate(values)}>
          <Form.Item name="stateId" label="State" rules={[{ required: true, message: "State is required" }]}>
            <Select showSearch optionFilterProp="label" options={stateOptions} placeholder="Select state" />
          </Form.Item>
          <Form.Item name="name" label="City name" rules={[{ required: true, message: "Name is required" }]}>
            <Input placeholder="e.g. Patna" />
          </Form.Item>
          <Form.Item
            name="bookingCutoffTime"
            label="Booking cutoff (optional)"
            extra="No new bookings for this city after this time. Leave empty to use the global default in Settings → Booking."
          >
            <TimePicker format="h:mm A" minuteStep={15} style={{ width: "100%" }} placeholder="Use global default" allowClear />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
