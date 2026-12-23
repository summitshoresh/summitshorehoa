import { Mountain } from "lucide-react";
import { cn } from "@/lib/utils";

export function Brand({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2", className)}>
      <Mountain className="size-6 shrink-0" aria-hidden />
      <span className="font-heading text-lg leading-tight whitespace-nowrap font-semibold">Summit Shores HOA</span>
    </span>
  );
}
