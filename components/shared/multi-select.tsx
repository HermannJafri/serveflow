"use client";

import { Select, Divider, Button } from "antd";
import type { SelectProps } from "antd";

type OptionValue = string | number;

interface MultiSelectOption {
  value: OptionValue;
  label?: React.ReactNode;
  [key: string]: unknown;
}

type MultiSelectProps = Omit<SelectProps, "mode">;

/**
 * Drop-in replacement for <Select mode="multiple"> that adds
 * "Select All" and "Clear" buttons at the top of the dropdown.
 */
export function MultiSelect({ options = [], value, onChange, dropdownRender, ...props }: MultiSelectProps) {
  const allOptionValues = (options as MultiSelectOption[])
    .filter((o) => o?.value !== undefined && o?.value !== null)
    .map((o) => o.value);

  const currentValues: OptionValue[] = Array.isArray(value) ? (value as OptionValue[]) : [];
  const allSelected = allOptionValues.length > 0 && allOptionValues.every((v) => currentValues.includes(v));
  const noneSelected = currentValues.length === 0;

  const handleSelectAll = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onChange?.(allOptionValues, options as never);
  };

  const handleClear = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onChange?.([], []);
  };

  const renderDropdown = (menu: React.ReactElement) => (
    <>
      <div className="multi-select-toolbar">
        <Button
          type="link"
          size="small"
          onMouseDown={handleSelectAll}
          disabled={allSelected || allOptionValues.length === 0}
          className="multi-select-btn"
        >
          Select All
        </Button>
        <Button
          type="link"
          size="small"
          danger
          onMouseDown={handleClear}
          disabled={noneSelected}
          className="multi-select-btn"
        >
          Clear
        </Button>
      </div>
      <Divider style={{ margin: "4px 0" }} />
      {menu}
    </>
  );

  return (
    <Select
      mode="multiple"
      options={options}
      value={value}
      onChange={onChange}
      dropdownRender={dropdownRender ?? renderDropdown}
      {...props}
    />
  );
}
