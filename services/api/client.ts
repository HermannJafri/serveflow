import axios, { AxiosError } from "axios";
import { requireDemo } from "@/lib/app-mode";
import { demoAdapter, base } from "@/services/demo/adapter";

requireDemo();
const apiClient = axios.create({ baseURL: base, adapter: demoAdapter });

// Axios permits an individual call to replace its transport. Refuse even a
// built-in fetch/xhr override before dispatch can reach that transport.
apiClient.interceptors.request.use(config => {
  requireDemo();
  if (config.adapter !== demoAdapter || config.baseURL !== base || config.auth) {
    throw new AxiosError("Only local demo requests are available.", "DEMO_ONLY", config);
  }
  config.headers.delete("Authorization");
  return config;
});

export default apiClient;
