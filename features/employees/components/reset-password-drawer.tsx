import { Button, Drawer, Form, Input } from "antd";
import type { Employee } from "../types";

interface ResetPasswordDrawerProps {
  open: boolean;
  employee: Employee | null;
  loading: boolean;
  onClose: () => void;
  onSubmit: (newPassword: string) => void;
}

interface PasswordFormValues {
  newPassword: string;
  confirm: string;
}

export function ResetPasswordDrawer({
  open,
  employee,
  loading,
  onClose,
  onSubmit,
}: ResetPasswordDrawerProps) {
  const [form] = Form.useForm<PasswordFormValues>();

  return (
    <Drawer
      title={`Reset Password - ${employee?.name ?? ""}`}
      open={open}
      size={400}
      onClose={() => {
        onClose();
        form.resetFields();
      }}
      extra={
        <Button type="primary" danger loading={loading} onClick={() => form.submit()}>
          Reset Password
        </Button>
      }
      forceRender
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={(values) => {
          onSubmit(values.newPassword);
        }}
      >
        <Form.Item
          name="newPassword"
          label="New Password"
          rules={[
            { required: true, min: 8 },
            { pattern: /[A-Z]/, message: "Must contain an uppercase letter" },
            { pattern: /[0-9]/, message: "Must contain a number" },
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          name="confirm"
          label="Confirm Password"
          dependencies={["newPassword"]}
          rules={[
            { required: true },
            ({ getFieldValue }) => ({
              validator(_, value: string) {
                return !value || getFieldValue("newPassword") === value
                  ? Promise.resolve()
                  : Promise.reject(new Error("Passwords do not match"));
              },
            }),
          ]}
        >
          <Input.Password autoComplete="new-password" />
        </Form.Item>
      </Form>
    </Drawer>
  );
}
