"use client";

import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Form, Input, InputNumber, Modal, Select, Switch, message } from "antd";
import apiClient from "@/services/api/client";
import {
  addCustomerAddress,
  updateCustomerAddress,
} from "../services/customers-service";
import type { AddressFormValues, CustomerAddress } from "../types";

const { Option } = Select;

interface City {
  id: number;
  name: string;
}

interface Props {
  customerId: number;
  address?: CustomerAddress;
  open: boolean;
  onClose: () => void;
}

export function AddressFormModal({
  customerId,
  address,
  open,
  onClose,
}: Props) {
  const [form] = Form.useForm<AddressFormValues>();
  const qc = useQueryClient();

  const { data: cities = [] } = useQuery<City[]>({
    queryKey: ["cities-all", "active"],
    queryFn: () =>
      apiClient
        .get<{ data: City[] }>("/geography/cities", { params: { active: "true" } })
        .then((r) => r.data.data),
  });

  useEffect(() => {
    if (open) {
      if (address) {
        form.setFieldsValue({
          label: address.label,
          addressLine1: address.addressLine1,
          addressLine2: address.addressLine2,
          cityId: address.city.id,
          pincode: address.pincode,
          latitude: parseFloat(address.latitude),
          longitude: parseFloat(address.longitude),
          isDefault: address.isDefault,
        });
      } else {
        form.resetFields();
      }
    }
  }, [open, address, form]);

  const { mutate, isPending } = useMutation({
    mutationFn: (values: AddressFormValues) =>
      address
        ? updateCustomerAddress(customerId, address.id, values)
        : addCustomerAddress(customerId, values),
    onSuccess: () => {
      message.success(address ? "Address updated" : "Address added");
      qc.invalidateQueries({ queryKey: ["customer", customerId] });
      onClose();
    },
    onError: () => message.error("Failed to save address"),
  });

  return (
    <Modal
      title={address ? "Edit Address" : "Add Address"}
      open={open}
      onCancel={onClose}
      onOk={() => form.submit()}
      confirmLoading={isPending}
      destroyOnClose
    >
      <Form form={form} layout="vertical" onFinish={(v) => mutate(v)}>
        <Form.Item name="label" label="Label (e.g. Home, Office)">
          <Input placeholder="Home" maxLength={50} />
        </Form.Item>

        <Form.Item
          name="addressLine1"
          label="House / Flat / Street"
          rules={[{ required: true, message: "Required" }]}
        >
          <Input placeholder="Flat / Building / Street" />
        </Form.Item>

        <Form.Item
          name="addressLine2"
          label="Area / Locality"
          rules={[{ required: true, message: "Required" }]}
        >
          <Input placeholder="Area / Locality, e.g. Humayun Nagar" />
        </Form.Item>

        <Form.Item
          name="cityId"
          label="City"
          rules={[{ required: true, message: "Select a city" }]}
        >
          <Select
            showSearch
            placeholder="Select city"
            optionFilterProp="children"
          >
            {cities.map((c) => (
              <Option key={c.id} value={c.id}>
                {c.name}
              </Option>
            ))}
          </Select>
        </Form.Item>

        <Form.Item
          name="pincode"
          label="Pincode"
          rules={[
            { required: true, message: "Required" },
            { pattern: /^\d{6}$/, message: "Enter a valid 6-digit pincode" },
          ]}
        >
          <Input placeholder="110001" maxLength={6} />
        </Form.Item>

        <div style={{ display: "flex", gap: 12 }}>
          <Form.Item
            name="latitude"
            label="Latitude (map pin)"
            style={{ flex: 1 }}
            rules={[
              { required: true, message: "Required" },
              {
                type: "number",
                min: -90,
                max: 90,
                message: "Must be -90 to 90",
              },
            ]}
          >
            <InputNumber
              style={{ width: "100%" }}
              placeholder="e.g. 25.5941"
              step={0.000001}
            />
          </Form.Item>

          <Form.Item
            name="longitude"
            label="Longitude (map pin)"
            style={{ flex: 1 }}
            rules={[
              { required: true, message: "Required" },
              {
                type: "number",
                min: -180,
                max: 180,
                message: "Must be -180 to 180",
              },
            ]}
          >
            <InputNumber
              style={{ width: "100%" }}
              placeholder="e.g. 85.1376"
              step={0.000001}
            />
          </Form.Item>
        </div>

        <Form.Item
          name="isDefault"
          label="Set as default"
          valuePropName="checked"
        >
          <Switch />
        </Form.Item>
      </Form>
    </Modal>
  );
}
