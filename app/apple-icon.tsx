import { serveFlowIcon } from "@/lib/serveflow-icon";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function Icon() {
  return serveFlowIcon(size);
}
