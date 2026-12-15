"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  App,
  Button,
  Col,
  DatePicker,
  Drawer,
  Form,
  Input,
  Radio,
  Row,
  Select,
  Space,
  Typography,
} from "antd";
import { EnvironmentOutlined, MailOutlined, PhoneOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { getApiErrorMessage } from "@/lib/utils/errors";
import type { Hero, HeroFormValues } from "../types";
import {
  createHero,
  listHeroCities,
  listHeroHubs,
  listHeroStates,
  updateHero,
} from "../services/heroes-service";
import { listActiveJobRoles } from "../services/job-roles-service";

const { Title } = Typography;

interface HeroFormDrawerProps {
  open: boolean;
  hero?: Hero;
  onClose: () => void;
  onSaved: () => void;
}

export function HeroFormDrawer({ open, hero, onClose, onSaved }: HeroFormDrawerProps) {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<HeroFormValues>();
  const [selectedStateId, setSelectedStateId] = useState<number | undefined>();
  const [selectedCityId, setSelectedCityId] = useState<number | undefined>();

  // Active states, cities, hubs and job roles only (heroes-service asks for active).
  const { data: states = [] } = useQuery({ queryKey: ["hero-form", "states"], queryFn: listHeroStates });
  const { data: cities = [] } = useQuery({
    queryKey: ["hero-form", "cities", selectedStateId],
    queryFn: () => listHeroCities(selectedStateId!),
    enabled: Boolean(selectedStateId),
  });
  const { data: hubs = [] } = useQuery({
    queryKey: ["hero-form", "hubs", selectedCityId],
    queryFn: () => listHeroHubs(selectedCityId!),
    enabled: Boolean(selectedCityId),
  });
  const { data: jobRoles = [] } = useQuery({
    queryKey: ["job-roles", "active"],
    queryFn: listActiveJobRoles,
  });

  const saveMutation = useMutation({
    mutationFn: (values: HeroFormValues) => {
      // Strip null/undefined/empty-string so optional enum validators don't reject them
      const clean = (v: unknown) => (v === null || v === undefined || v === "" ? undefined : v);

      const payload: Record<string, unknown> = {
        ...values,
        stateId: undefined,
        gender: clean(values.gender),
        language: clean(values.language),
        workType: clean(values.workType),
        vehicleType: clean(values.vehicleType),
        earningsType: clean(values.earningsType),
        alternatePhone: clean(values.alternatePhone),
        email: clean(values.email),
        dateOfBirth: values.dateOfBirth?.format("YYYY-MM-DD"),
        onboardingSource: hero ? values.onboardingSource : "DASHBOARD",
      };
      return hero ? updateHero(hero.id, payload) : createHero(payload);
    },
    onSuccess: () => {
      void message.success(hero ? "Hero updated" : "Hero created");
      void queryClient.invalidateQueries({ queryKey: ["heroes"] });
      onSaved();
      form.resetFields();
    },
    onError: (error) => {
      void message.error(getApiErrorMessage(error, "Failed to save"));
    },
  });

  const hydrateForm = () => {
    if (hero) {
      setSelectedStateId(hero.city?.stateId);
      setSelectedCityId(hero.cityId);
      form.setFieldsValue({
        ...hero,
        stateId: hero.city?.stateId,
        jobRoleIds: hero.jobRoles?.map((r) => r.id) ?? [],
        dateOfBirth: hero.dateOfBirth ? dayjs(hero.dateOfBirth) : undefined,
      });
      return;
    }
    form.resetFields();
    setSelectedStateId(undefined);
    setSelectedCityId(undefined);
  };

  const closeModal = () => {
    onClose();
    form.resetFields();
  };

  return (
    <Drawer
      title={hero ? `Edit Hero — ${hero.name ?? hero.phone}` : "Add Hero"}
      open={open}
      size={480}
      onClose={closeModal}
      destroyOnHidden
      afterOpenChange={(isOpen) => { if (isOpen) hydrateForm(); }}
      extra={
        <Space>
          <Button onClick={closeModal}>Cancel</Button>
          <Button type="primary" loading={saveMutation.isPending} onClick={() => form.submit()}>
            {hero ? "Save Changes" : "Create Hero"}
          </Button>
        </Space>
      }
      forceRender
    >
        <Form
          form={form}
          className="hero-form-grid"
          layout="vertical"
          onFinish={(values) => saveMutation.mutate(values)}
        >
          <Title level={5} style={{ marginBottom: 16, marginTop: 8 }}>Basic Info</Title>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="phone"
                label="Phone"
                rules={[
                  { required: true, message: "Phone required" },
                  { pattern: /^[6-9]\d{9}$/, message: "Invalid number" },
                ]}
              >
                <Input prefix={<PhoneOutlined />} placeholder="10-digit mobile" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="alternatePhone" label="Alternate Phone">
                <Input prefix={<PhoneOutlined />} placeholder="Optional" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="name" label="Full Name">
                <Input placeholder="Hero's full name" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="fatherName" label="Father's Name">
                <Input placeholder="Father's name" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="email" label="Email">
                <Input prefix={<MailOutlined />} placeholder="email@example.com" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="dateOfBirth" label="Date of Birth">
                <DatePicker style={{ width: "100%" }} format="DD/MM/YYYY" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="gender" label="Gender">
                <Radio.Group>
                  <Radio value="MALE">Male</Radio>
                  <Radio value="FEMALE">Female</Radio>
                  <Radio value="OTHER">Other</Radio>
                </Radio.Group>
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="language" label="Preferred Language">
                <Select
                  placeholder="Select language"
                  allowClear
                  options={[
                    { value: "HINDI", label: "Hindi" },
                    { value: "ENGLISH", label: "English" },
                    { value: "HINGLISH", label: "Hinglish" },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>

          <Title level={5} style={{ marginBottom: 16 }}>Work Details</Title>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="jobRoleIds" label="Job Roles">
                <Select
                  mode="multiple"
                  placeholder="Select job roles"
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  options={jobRoles.map((r) => ({ value: r.id, label: r.name }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="workType" label="Work Type">
                <Select
                  placeholder="Select"
                  allowClear
                  options={[
                    { value: "HELPER", label: "Helper" },
                    { value: "BIKE_RIDER", label: "Bike Rider" },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="vehicleType" label="Vehicle">
                <Select
                  placeholder="Select"
                  allowClear
                  options={[
                    { value: "CYCLE", label: "Cycle" },
                    { value: "BIKE", label: "Bike" },
                    { value: "ELECTRIC_BIKE", label: "Electric Bike" },
                    { value: "NO_VEHICLE", label: "No Vehicle" },
                    { value: "COMPANY_EV", label: "Want EV from Company" },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="earningsType" label="Earnings Type">
                <Select
                  placeholder="Select"
                  allowClear
                  options={[
                    { value: "SALARY", label: "Salary-Based" },
                    { value: "COMMISSION", label: "Commission-Based" },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>

          <Title level={5} style={{ marginBottom: 16 }}>Assignment</Title>
          <Row gutter={16}>
            <Col xs={24} md={8}>
              <Form.Item name="stateId" label="State">
                <Select
                  placeholder="Select state"
                  allowClear
                  options={states.map((s) => ({ value: s.id, label: s.name }))}
                  onChange={(value) => {
                    setSelectedStateId(value);
                    setSelectedCityId(undefined);
                    form.setFieldValue("cityId", undefined);
                    form.setFieldValue("hubId", undefined);
                  }}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="cityId" label="City">
                <Select
                  placeholder="Select city"
                  allowClear
                  disabled={!selectedStateId && !hero}
                  options={cities.map((c) => ({ value: c.id, label: c.name }))}
                  onChange={(value) => {
                    setSelectedCityId(value);
                    form.setFieldValue("hubId", undefined);
                  }}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="hubId" label="Hub">
                <Select
                  placeholder="Select hub"
                  allowClear
                  disabled={!selectedCityId}
                  options={hubs.map((h) => ({ value: h.id, label: h.name }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Title level={5} style={{ marginBottom: 16 }}>Address</Title>
          <Row gutter={16}>
            <Col xs={24} sm={16}>
              <Form.Item name="addressLine1" label="Address Line 1">
                <Input prefix={<EnvironmentOutlined />} placeholder="Street, locality" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="pincode" label="Pincode">
                <Input placeholder="6-digit" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="addressLine2" label="Address Line 2">
            <Input placeholder="Landmark (optional)" />
          </Form.Item>

          <Title level={5} style={{ marginBottom: 16 }}>Bank & UPI</Title>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="bankAccountName" label="Account Name">
                <Input placeholder="Name as per bank" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="upiId" label="UPI ID">
                <Input placeholder="name@upi" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item name="bankAccountNumber" label="Account Number">
                <Input placeholder="Account number" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="bankIfsc" label="IFSC Code">
                <Input placeholder="e.g. SBIN0001234" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
    </Drawer>
  );
}
