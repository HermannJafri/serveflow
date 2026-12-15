export const label = (value: string) =>
  value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/^Hr$/, "HR");
export function Options({ values }: { values: readonly string[] }) {
  return values.map((v) => (
    <option key={v} value={v}>
      {label(v)}
    </option>
  ));
}

import { useQuery } from "@tanstack/react-query";
import { listEmployees } from "@/features/employees/services/employees-service";
export function StaffPicker(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const staff = useQuery({
    queryKey: ["workforce", "picker"],
    queryFn: async () => {
      const first = await listEmployees({ page: 1, limit: 100 });
      for (let page = 2; page <= Math.ceil(first.total / 100); page++)
        first.employees.push(...(await listEmployees({ page, limit: 100 })).employees);
      return first.employees;
    },
  });
  return (
    <select aria-label="Employee" {...props}>
      <option value="">All employees</option>
      {staff.data?.map((e) => (
        <option key={e.id} value={e.id}>
          {e.name} · {e.employeeCode}
        </option>
      ))}
    </select>
  );
}
