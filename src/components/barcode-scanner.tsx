import { useEffect, useRef, useState } from "react";

import { isValidIsbn, normalizeIsbn } from "@/lib/isbn";

/** Live camera view that reports the first book barcode it reads. */
export function BarcodeScanner({ onDetected }: { onDetected: (isbn: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let stop: (() => void) | undefined;

    void (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const video = videoRef.current;
        if (cancelled || !video) return;
        const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: "environment" } },
          video,
          (result) => {
            const text = result?.getText();
            if (!text || !isValidIsbn(text)) return;
            controls.stop();
            onDetectedRef.current(normalizeIsbn(text));
          },
        );
        stop = () => controls.stop();
        if (cancelled) controls.stop();
      } catch {
        if (!cancelled) {
          setError(
            "Não consegui abrir a câmera. Libere o acesso à câmera no navegador ou digite o código.",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  if (error) {
    return (
      <p role="alert" className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground">
        {error}
      </p>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-lg border bg-foreground">
      <video ref={videoRef} muted playsInline className="aspect-video w-full object-cover" />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-ember"
      />
      <p className="absolute inset-x-0 bottom-0 bg-foreground/70 px-3 py-1.5 text-center text-xs text-background">
        Aponte para o código de barras atrás do livro
      </p>
    </div>
  );
}
