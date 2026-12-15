"use client";

import { Button, Dropdown } from "antd";
import { DesktopOutlined, MoonOutlined, SunOutlined } from "@ant-design/icons";
import { useThemeStore } from "@/stores/theme-store";

const themes = [
  { key: "light", label: "Light", icon: <SunOutlined /> },
  { key: "dark", label: "Dark", icon: <MoonOutlined /> },
  { key: "system", label: "System", icon: <DesktopOutlined /> },
] as const;

export function ThemeSwitcher() {
  const preference = useThemeStore((state) => state.preference);
  const setPreference = useThemeStore((state) => state.setPreference);
  const current = themes.find((item) => item.key === preference)!;

  return (
    <Dropdown
      trigger={["click"]}
      placement="bottomRight"
      classNames={{ root: "jf-desk-popup" }}
      menu={{
        selectable: true,
        selectedKeys: [preference],
        items: themes.map((item) => ({ ...item, onClick: () => setPreference(item.key) })),
      }}
    >
      <Button
        className="dashboard-header-icon-btn"
        type="text"
        aria-label={`Theme, ${current.label}`}
        title="Change theme"
        icon={current.icon}
      />
    </Dropdown>
  );
}
