"use client";

import { type ReactNode } from "react";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between mb-6">
      <div
        className="animate-slide-up"
        style={{ animationDelay: "0ms" }}
      >
        <h1
          className="font-display text-[28px] sm:text-[32px] font-bold tracking-tight leading-tight"
          style={{ color: "var(--ink)" }}
        >
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-sm" style={{ color: "var(--slate)" }}>
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div
          className="flex flex-wrap items-center gap-3 animate-slide-up"
          style={{ animationDelay: "60ms" }}
        >
          {actions}
        </div>
      )}
    </div>
  );
}
