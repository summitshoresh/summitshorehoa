import { cn } from "@/lib/utils";

/** A dark panel with the ridge and shoreline of the Summit Shores mark. */
export function LandscapePanel({ urgent, className, children }: { urgent?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("relative isolate overflow-hidden rounded-xl text-white", urgent ? "bg-[#7d1f1c]" : "bg-sidebar", className)}>
      <svg aria-hidden viewBox="0 0 800 320" preserveAspectRatio="xMaxYMax slice" className="absolute inset-0 -z-10 size-full" fill="white">
        <circle cx="668" cy="78" r="30" opacity=".12" />
        <path opacity=".06" d="M250 262 360 178l48 34 104-112 62 70 44-36 182 128Z" />
        <path opacity=".08" d="M400 262 520 172l44 30 98-88 60 62 78-34v120Z" />
        <g fill="none" stroke="white" strokeWidth="1.5" strokeLinecap="round" opacity=".22">
          <path d="M380 276h420M470 290h210M700 290h100M540 304h120M690 304h70" />
        </g>
      </svg>
      {children}
    </div>
  );
}
