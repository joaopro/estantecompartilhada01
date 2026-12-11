import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("size-8", className)} fill="none">
      <rect x="3" y="3" width="58" height="58" rx="17" className="fill-primary" />
      <path d="M32 13.5c-7-4-14-3.7-20-1v34c6-2.7 13-3 20 1 7-4 14-3.7 20-1v-34c-6-2.7-13-3-20 1Z" className="stroke-primary-foreground" strokeWidth="2" strokeLinejoin="round"/>
      <path d="M32 14v33" className="stroke-primary-foreground/70" strokeWidth="1.7"/>
      <path d="m17 21 9 2m-9 6 9 2m12-8 9-2m-9 8 9-2" className="stroke-primary-foreground/65" strokeWidth="1.5" strokeLinecap="round"/>
      <path d="m32 8 1.8 3.2L37 13l-3.2 1.8L32 18l-1.8-3.2L27 13l3.2-1.8L32 8Z" className="fill-[oklch(0.78_0.11_82)]"/>
      <path d="M13 52h38" className="stroke-[oklch(0.78_0.11_82)]" strokeWidth="1.6" strokeLinecap="round"/>
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark className="size-9" />
      <span className="flex flex-col leading-none">
        <span className="font-display text-[1.45rem] font-semibold tracking-[-0.045em] text-foreground">Estante</span>
        <span className="mt-1 text-[8px] font-semibold tracking-[0.23em] text-muted-foreground uppercase">biblioteca viva</span>
      </span>
    </span>
  );
}
