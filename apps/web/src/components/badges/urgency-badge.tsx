"use client"

import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

const urgencyColors: Record<string, string> = {
  critical: "bg-red-100 text-red-800 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-800",
  high: "bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-900/30 dark:text-orange-400 dark:border-orange-800",
  medium: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800",
  low: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/50 dark:text-slate-400 dark:border-slate-700",
}

export function UrgencyBadge({ value, className }: { value: string; className?: string }) {
  return (
    <Badge className={cn("text-xs font-medium capitalize", urgencyColors[value] ?? "", className)}>
      {value}
    </Badge>
  )
}
