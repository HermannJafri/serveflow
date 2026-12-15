import { Tag, Typography } from "antd";
import { LEAD_SOURCE_COLOR, LEAD_SOURCE_LABEL, isLeadSource } from "../lib/lead-source";

/** A source as a tag; a dash when nobody recorded one (older rows). */
export function LeadSourceTag({ source }: { source?: string | null }) {
  if (!isLeadSource(source)) return <Typography.Text type="secondary">—</Typography.Text>;
  return <Tag color={LEAD_SOURCE_COLOR[source]}>{LEAD_SOURCE_LABEL[source]}</Tag>;
}
