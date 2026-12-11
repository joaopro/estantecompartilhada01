import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 88 88" aria-hidden="true" className={cn("size-10 shrink-0", className)} fill="none">
      <defs>
        <linearGradient id="illuminated-blue" x1="12" y1="8" x2="75" y2="80" gradientUnits="userSpaceOnUse">
          <stop stopColor="#345B9B" />
          <stop offset="1" stopColor="#172D61" />
        </linearGradient>
        <linearGradient id="illuminated-gold" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#F4D88C" />
          <stop offset="1" stopColor="#A87528" />
        </linearGradient>
      </defs>
      <path d="M44 3C38 12 26 8 20 16 12 17 10 28 5 34c7 4 7 15 1 21 8 4 8 15 15 19 5 9 17 6 23 11 6-5 18-2 23-11 7-4 7-15 15-19-6-6-6-17 1-21-5-6-7-17-15-18C62 8 50 12 44 3Z" fill="#F1E4BF" stroke="#9B702D" strokeWidth="1.4"/>
      <path d="M44 8c-5 7-15 5-20 12-7 2-8 11-13 16 6 5 5 12 1 18 7 4 7 12 13 16 6 7 14 4 19 9 5-5 13-2 19-9 6-4 6-12 13-16-4-6-5-13 1-18-5-5-6-14-13-16C59 13 49 15 44 8Z" stroke="#C39A4B" strokeWidth="1" />
      <path d="M29 22c-7-8-13-2-11 5-7-1-9 6-3 11-5 5-1 11 5 10-2 8 5 11 10 6m29-32c7-8 13-2 11 5 7-1 9 6 3 11 5 5 1 11-5 10 2 8-5 11-10 6M29 66c-8 7-14 1-11-6-7 0-9-7-3-11m29 17c8 7 14 1 11-6 7 0 9-7 3-11" stroke="#A13E32" strokeWidth="2.2" strokeLinecap="round"/>
      <path d="M44 14c-5 6-12 5-15 12-5 4-5 11-2 16-4 8 0 16 7 18 3 6 7 8 10 10 3-2 7-4 10-10 7-2 11-10 7-18 3-5 3-12-2-16-3-7-10-6-15-12Z" fill="url(#illuminated-blue)" stroke="url(#illuminated-gold)" strokeWidth="2"/>
      <path d="M44 26c-5-5-10-3-13 1-4 4-3 10-1 13-3 7 1 13 7 15 2 4 5 6 7 7 2-1 5-3 7-7 6-2 10-8 7-15 2-3 3-9-1-13-3-4-8-6-13-1Z" stroke="#E6C77E" strokeWidth="1.1"/>
      <path d="M27 28c-5-7-10-6-13-1m3 15c-7-2-9 3-6 7m12 13c-1 7 5 10 10 7m31-41c5-7 10-6 13-1m-3 16c7-2 9 3 6 7M66 62c1 7-5 10-10 7" stroke="#31558F" strokeWidth="3" strokeLinecap="round"/>
      <path d="M44 34c-7-4-12-2-15 2v17c5-2 10-1 15 3 5-4 10-5 15-3V36c-3-4-8-6-15-2Z" fill="#EAD9B1" stroke="#D8B56C" strokeWidth="1.5"/>
      <path d="M44 35v21m-11-16 8 3m-8 3 8 3m10-9-5 3m5 3-5 3" stroke="#8E382E" strokeWidth="1.1" strokeLinecap="round"/>
      <path d="m44 16 2 4 4 2-4 2-2 4-2-4-4-2 4-2 2-4Z" fill="#E5BE65" stroke="#8E642B" strokeWidth=".8"/>
      <path d="m44 63 2 4 4 2-4 2-2 4-2-4-4-2 4-2 2-4Z" fill="#C34D3D" stroke="#E6C77E" strokeWidth=".8"/>
      <circle cx="13" cy="24" r="1.8" fill="#D7B56B"/><circle cx="75" cy="24" r="1.8" fill="#D7B56B"/><circle cx="13" cy="64" r="1.8" fill="#D7B56B"/><circle cx="75" cy="64" r="1.8" fill="#D7B56B"/>
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark className="size-10 sm:size-11" />
      <span className="flex flex-col leading-[.9]">
        <span className="font-manuscript text-[1.55rem] tracking-wide text-[#243F76] sm:text-[1.8rem]">Estante</span>
        <span className="mt-1.5 font-manuscript text-[.9rem] tracking-[.12em] text-[#9C3F32] sm:text-[1rem]">Compartilhada</span>
      </span>
    </span>
  );
}
