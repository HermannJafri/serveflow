"use client";

import { Typography } from "antd";

const { Text } = Typography;

export interface CustomerRef {
  id: number;
  name: string | null;
  phone: string | null;
}

/** The name to show in text and exports: what is on file, or "Name not given" for a sign-up with none. */
export function customerName(customer: Pick<CustomerRef, "name"> | null | undefined): string {
  if (!customer) return "Anonymous";
  return customer.name?.trim() || "Name not given";
}

/** Name over phone number: who this is and the number to call, in one cell. */
export function CustomerCell({ customer, anonymousText = "Anonymous" }: { customer: CustomerRef | null; anonymousText?: string }) {
  if (!customer) return <Text type="secondary">{anonymousText}</Text>;
  const named = Boolean(customer.name?.trim());
  return (
    <div>
      <div>{named ? customer.name!.trim() : <Text type="secondary">Name not given</Text>}</div>
      <Text type="secondary" style={{ fontSize: 12 }} copyable={customer.phone ? { text: customer.phone } : false}>
        {customer.phone ?? `Customer #${customer.id}`}
      </Text>
    </div>
  );
}
