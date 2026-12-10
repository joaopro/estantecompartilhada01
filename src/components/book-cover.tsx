import { useState } from "react";

import { cn } from "@/lib/utils";

const SPINES = [
  "bg-spine-1 text-primary-foreground",
  "bg-spine-2 text-primary-foreground",
  "bg-spine-3 text-primary-foreground",
  "bg-spine-4 text-foreground",
  "bg-spine-5 text-primary-foreground",
] as const;

function spineFor(title: string): string {
  let hash = 0;
  for (let i = 0; i < title.length; i++) hash = (hash * 31 + title.charCodeAt(i)) % 997;
  return SPINES[hash % SPINES.length] ?? SPINES[0];
}

export function BookCover({
  title,
  coverUrl,
  className,
}: {
  title: string;
  coverUrl: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const showImage = coverUrl && !failed;

  return (
    <div
      className={cn(
        "relative aspect-[2/3] w-full overflow-hidden rounded-sm shadow-book",
        !showImage && spineFor(title),
        className,
      )}
    >
      {showImage ? (
        <img
          src={coverUrl}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      ) : (
        <div className="flex size-full flex-col justify-between border-l-4 border-foreground/15 p-3">
          <span className="line-clamp-5 font-display text-sm leading-snug font-semibold">
            {title}
          </span>
          <span className="h-px w-8 bg-current opacity-50" />
        </div>
      )}
    </div>
  );
}
