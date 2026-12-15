import { serveFlowIcon } from "@/lib/serveflow-icon";

export const size = { width: 128, height: 128 };
export const contentType = "image/png";

export default function Icon() {
  return serveFlowIcon(size);
}
