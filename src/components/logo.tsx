import { cn } from "@/lib/utils";

const BRAND_IMAGE = "/Imagem%20do%20ChatGPT%2010%20de%20dez.%20de%202026,%2023_54_28.png";

export function LogoMark({ className }: { className?: string }) {
  return (
    <img
      src={BRAND_IMAGE}
      alt="Emblema iluminado da Estante Compartilhada"
      className={cn("size-10 shrink-0 object-contain", className)}
    />
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark className="size-10 sm:size-11" />
      <span className="flex flex-col leading-[.9]">
        <span className="font-display text-[1.55rem] tracking-wide text-[#243F76] sm:text-[1.8rem]">Estante</span>
        <span className="mt-1.5 font-display text-[.9rem] tracking-[.12em] text-[#9C3F32] sm:text-[1rem]">Compartilhada</span>
      </span>
    </span>
  );
}
