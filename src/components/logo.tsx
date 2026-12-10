import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("size-8", className)}>
      <rect width="64" height="64" rx="14" className="fill-primary" />
      <rect x="14" y="16" width="9" height="32" rx="2" className="fill-primary-foreground" />
      <rect x="26" y="22" width="9" height="26" rx="2" className="fill-ember" />
      <rect
        x="38.5"
        y="17"
        width="9"
        height="32"
        rx="2"
        className="fill-spine-4"
        transform="rotate(12 43 33)"
      />
      <rect x="11" y="49" width="42" height="3" rx="1.5" className="fill-primary-foreground" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="font-display text-xl font-semibold tracking-tight text-foreground">
        Estante
      </span>
    </span>
  );
}
