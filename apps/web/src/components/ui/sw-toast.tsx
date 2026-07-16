"use client";

import { toast as sonnerToast } from "sonner";
import React from "react";

interface ToastOptions {
  description?: string;
  duration?: number;
}

export const toast = (message: string, options?: ToastOptions) => {
  return sonnerToast.custom(
    () => (
      <div className="flex items-center gap-3 bg-[#1B2A3C] text-white px-4 py-3 rounded-lg border border-[#E3E7EB] shadow-[0_8px_24px_-10px_rgba(27,42,60,0.14)] animate-toast-in min-w-[320px] max-w-md">
        <span className="w-2.5 h-2.5 rounded-full bg-[#1AA39A] animate-pulse-dot shrink-0" />
        <div className="flex-1 text-left">
          <p className="text-sm font-medium">{message}</p>
          {options?.description && (
            <p className="text-xs text-slate-400 mt-0.5">{options.description}</p>
          )}
        </div>
      </div>
    ),
    { duration: options?.duration || 3500 }
  );
};

toast.success = (message: string, options?: ToastOptions) => {
  return sonnerToast.custom(
    () => (
      <div className="flex items-center gap-3 bg-[#1B2A3C] text-white px-4 py-3 rounded-lg border border-[#E3E7EB] shadow-[0_8px_24px_-10px_rgba(27,42,60,0.14)] animate-toast-in min-w-[320px] max-w-md">
        <span className="w-2.5 h-2.5 rounded-full bg-[#1AA39A] shrink-0" />
        <div className="flex-1 text-left">
          <p className="text-sm font-medium">{message}</p>
          {options?.description && (
            <p className="text-xs text-slate-400 mt-0.5">{options.description}</p>
          )}
        </div>
      </div>
    ),
    { duration: options?.duration || 3500 }
  );
};

toast.error = (message: string, options?: ToastOptions) => {
  return sonnerToast.custom(
    () => (
      <div className="flex items-center gap-3 bg-[#1B2A3C] text-white px-4 py-3 rounded-lg border border-[#E3E7EB] shadow-[0_8px_24px_-10px_rgba(27,42,60,0.14)] animate-toast-in min-w-[320px] max-w-md">
        <span className="w-2.5 h-2.5 rounded-full bg-[#FF6A3D] shrink-0 animate-pulse" />
        <div className="flex-1 text-left">
          <p className="text-sm font-medium text-white">{message}</p>
          {options?.description && (
            <p className="text-xs text-slate-400 mt-0.5">{options.description}</p>
          )}
        </div>
      </div>
    ),
    { duration: options?.duration || 4000 }
  );
};

toast.warning = (message: string, options?: ToastOptions) => {
  return sonnerToast.custom(
    () => (
      <div className="flex items-center gap-3 bg-[#1B2A3C] text-white px-4 py-3 rounded-lg border border-[#E3E7EB] shadow-[0_8px_24px_-10px_rgba(27,42,60,0.14)] animate-toast-in min-w-[320px] max-w-md">
        <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
        <div className="flex-1 text-left">
          <p className="text-sm font-medium">{message}</p>
          {options?.description && (
            <p className="text-xs text-slate-400 mt-0.5">{options.description}</p>
          )}
        </div>
      </div>
    ),
    { duration: options?.duration || 3500 }
  );
};

toast.info = (message: string, options?: ToastOptions) => {
  return sonnerToast.custom(
    () => (
      <div className="flex items-center gap-3 bg-[#1B2A3C] text-white px-4 py-3 rounded-lg border border-[#E3E7EB] shadow-[0_8px_24px_-10px_rgba(27,42,60,0.14)] animate-toast-in min-w-[320px] max-w-md">
        <span className="w-2.5 h-2.5 rounded-full bg-blue-400 shrink-0" />
        <div className="flex-1 text-left">
          <p className="text-sm font-medium">{message}</p>
          {options?.description && (
            <p className="text-xs text-slate-400 mt-0.5">{options.description}</p>
          )}
        </div>
      </div>
    ),
    { duration: options?.duration || 3500 }
  );
};
