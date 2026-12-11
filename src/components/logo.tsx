import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={cn("size-8 shrink-0", className)} fill="none">
      <path d="M24 3.5 40.5 9v13.2c0 10.1-6.6 17.7-16.5 22.3C14.1 39.9 7.5 32.3 7.5 22.2V9L24 3.5Z" className="fill-primary/10" />
      <path d="M24 3.5 40.5 9v13.2c0 10.1-6.6 17.7-16.5 22.3C14.1 39.9 7.5 32.3 7.5 22.2V9L24 3.5Z" className="stroke-primary" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M24 17.1c-4.5-2.6-8.7-2.6-12.1-.9v15.1c3.7-1.6 7.8-1.4 12.1 1.2 4.3-2.6 8.4-2.8 12.1-1.2V16.2c-3.4-1.7-7.6-1.7-12.1.9Z" className="fill-primary/15 stroke-primary" strokeWidth="1.45" strokeLinejoin="round" />
      <path d="M24 17.2v15.2M15.8 20.5l5 1.4m-5 3.2 5 1.4m11.4-6-5 1.4m5 3.2-5 1.4" className="stroke-primary" strokeWidth="1.25" strokeLinecap="round" />
      <path d="m24 8.3 1.25 2.35 2.35 1.25-2.35 1.25L24 15.5l-1.25-2.35-2.35-1.25 2.35-1.25L24 8.3Z" className="fill-[oklch(0.68_0.105_76)]" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark className="size-8" />
      <span className="flex flex-col leading-none">
        <span className="font-display text-[1.32rem] font-semibold tracking-[-0.055em] text-foreground">Estante</span>
        <span className="mt-1 text-[8px] font-medium tracking-[0.19em] text-muted-foreground uppercase">compartilhada</span>
      </span>
    </span>
  );
}
