"use client";

import { useId } from "react";

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  id?: string;
}

export function ToggleSwitch({ checked, onChange, label, id }: ToggleSwitchProps) {
  const autoId = useId();
  const switchId = id ?? autoId;

  return (
    <label
      htmlFor={switchId}
      className="inline-flex items-center gap-2.5 cursor-pointer select-none text-[13px] font-medium"
      style={{ color: "var(--slate)" }}
    >
      <span className="relative inline-block w-9 h-5 shrink-0">
        <input
          type="checkbox"
          id={switchId}
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="sr-only peer"
          role="switch"
          aria-checked={checked}
        />
        {/* Track */}
        <span
          className="absolute inset-0 rounded-full transition-colors duration-200 ease-out peer-checked:bg-teal peer-focus-visible:ring-2 peer-focus-visible:ring-accent-soft"
          style={{ backgroundColor: checked ? "var(--teal)" : "var(--line)" }}
        />
        {/* Thumb */}
        <span
          className="absolute top-[2px] left-[2px] h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200"
          style={{
            transform: checked ? "translateX(16px)" : "translateX(0)",
            transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        />
      </span>
      {label}
    </label>
  );
}
