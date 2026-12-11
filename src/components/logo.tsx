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
      <LogoMark className="size-11 sm:size-12" />
      <span className="flex min-w-[7.4rem] flex-col items-center justify-center text-center leading-none">
        <span className="font-sans text-[1.42rem] font-bold leading-[1.05] tracking-[-0.055em] text-[#244783] sm:text-[1.55rem]">Estante</span>
        <span className="mt-[3px] font-sans text-[.64rem] font-semibold uppercase leading-tight tracking-[0.19em] text-[#A63D32] sm:text-[.69rem]">Compartilhada</span>
      </span>
    </span>
  );
}
