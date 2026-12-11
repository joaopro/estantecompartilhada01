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
      <span className="flex flex-col items-center justify-center text-center leading-none">
        <span className="font-display text-[1.55rem] font-medium leading-tight tracking-normal text-[#244783] sm:text-[1.75rem]">Estante</span>
        <span className="mt-1 font-display text-[.78rem] font-normal leading-tight tracking-[.12em] text-[#A63D32] sm:text-[.86rem]">Compartilhada</span>
      </span>
    </span>
  );
}
