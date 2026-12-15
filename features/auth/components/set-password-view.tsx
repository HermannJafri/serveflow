"use client";

import { ProductWordmark } from "@/components/layout/product-wordmark";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { App, Button, Card, Form, Input, Typography } from "antd";
import { setOwnPassword } from "../services/auth-service";
import { useAuthStore } from "@/stores/auth-store";
import { getApiErrorMessage } from "@/lib/utils/errors";

const { Title, Text } = Typography;

// Blocking screen for a dashboard user imported with a temporary password
// (schema-completion-plan.md §C — mustResetPassword=true for every legacy
// admin import). No other dashboard route is reachable until this succeeds —
// enforced both immediately after login (login-view.tsx) and on every
// subsequent navigation (dashboard-shell.tsx).
export function SetPasswordView() {
  const router = useRouter();
  const { message } = App.useApp();
  const [loading, setLoading] = useState(false);
  const { user, accessToken, refreshToken, setAuth } = useAuthStore();
  const [form] = Form.useForm<{ newPassword: string; confirm: string }>();

  const onFinish = async (values: { newPassword: string; confirm: string }) => {
    if (values.newPassword !== values.confirm) {
      form.setFields([{ name: "confirm", errors: ["Passwords do not match"] }]);
      return;
    }
    setLoading(true);
    try {
      await setOwnPassword(values.newPassword);
      if (user && accessToken && refreshToken) {
        setAuth({ ...user, mustResetPassword: false }, accessToken, refreshToken);
      }
      void message.success("Password updated");
      router.replace("/");
    } catch (error) {
      void message.error(getApiErrorMessage(error, "Could not update password"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <Card style={{ width: 400, maxWidth: "100%" }}>
        <ProductWordmark />
        <Title level={4}>Set a new password</Title>
        <Text type="secondary">
          Your account was imported from the legacy system with a temporary
          password. Set a new password to continue.
        </Text>
        <Form form={form} layout="vertical" style={{ marginTop: 20 }} onFinish={onFinish}>
          <Form.Item
            name="newPassword"
            label="New password"
            rules={[
              { required: true, message: "Required" },
              { min: 8, message: "At least 8 characters" },
            ]}
          >
            <Input.Password autoFocus />
          </Form.Item>
          <Form.Item
            name="confirm"
            label="Confirm new password"
            rules={[{ required: true, message: "Required" }]}
          >
            <Input.Password />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={loading} block>
            Set password
          </Button>
        </Form>
      </Card>
    </div>
  );
}
