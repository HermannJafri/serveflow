import { useState } from "react";
import { App, Input, Modal } from "antd";

interface ReasonModalProps {
  open: boolean;
  title: string;
  actionLabel: string;
  loading: boolean;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

export function ReasonModal({
  open,
  title,
  actionLabel,
  loading,
  onConfirm,
  onCancel,
}: ReasonModalProps) {
  const { message } = App.useApp();
  const [reason, setReason] = useState("");

  return (
    <Modal
      open={open}
      title={title}
      onCancel={onCancel}
      onOk={() => {
        if (reason.trim()) {
          onConfirm(reason);
          return;
        }

        void message.warning("Please enter a reason");
      }}
      okText={actionLabel}
      okButtonProps={{ danger: true, loading }}
      afterOpenChange={(isOpen) => {
        if (!isOpen) {
          setReason("");
        }
      }}
    >
      <Input.TextArea
        rows={4}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        placeholder="Enter reason..."
        maxLength={500}
        showCount
      />
    </Modal>
  );
}
