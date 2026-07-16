"use client"

import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

const abcColors: Record<string, string> = {
  A: "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:border-emerald-800",
  B: "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:border-amber-800",
  C: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/50 dark:text-slate-400 dark:border-slate-700",
}

export function ABCBadge({ value, className }: { value: string | null; className?: string }) {
  if (!value) return <span className="text-xs text-muted-foreground">—</span>
  return (
    <Badge className={cn("text-xs font-medium", abcColors[value] ?? "", className)}>
      {value}
    </Badge>
  )
}
