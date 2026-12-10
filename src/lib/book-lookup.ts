import { z } from "zod";

import { normalizeIsbn } from "./isbn";

// Runs in the browser: the public book catalogues allow it, and it keeps their
// per-address limits on the reader instead of on the app's server.

export type BookDraft = {
  isbn: string;
  title: string;
  authors: string;
  publisher: string;
  published_year: string;
  cover_url: string | null;
};

const brasilApiSchema = z.object({
  title: z.string().nullish(),
  authors: z.array(z.string()).nullish(),
  publisher: z.string().nullish(),
  year: z.number().nullish(),
  cover_url: z.string().nullish(),
});

const openLibrarySchema = z.record(
  z.string(),
  z.object({
    title: z.string().nullish(),
    authors: z.array(z.object({ name: z.string() })).nullish(),
    publishers: z.array(z.object({ name: z.string() })).nullish(),
    publish_date: z.string().nullish(),
    cover: z.object({ medium: z.string().nullish() }).nullish(),
  }),
);

async function getJson(url: string): Promise<unknown> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function https(url: string | null | undefined): string | null {
  if (!url) return null;
  return url.replace(/^http:\/\//, "https://");
}

/** Looks a barcode up in the public catalogues; null when none of them knows it. */
export async function lookupIsbn(raw: string): Promise<BookDraft | null> {
  const isbn = normalizeIsbn(raw);
  const [brRaw, olRaw] = await Promise.all([
    getJson(`https://brasilapi.com.br/api/isbn/v1/${isbn}`),
    getJson(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`),
  ]);

  const brParsed = brasilApiSchema.safeParse(brRaw);
  const br = brParsed.success ? brParsed.data : null;
  const olParsed = openLibrarySchema.safeParse(olRaw);
  const ol = olParsed.success ? (Object.values(olParsed.data)[0] ?? null) : null;

  const title = br?.title?.trim() || ol?.title?.trim() || "";
  if (!title) return null;

  const olAuthors = (ol?.authors ?? []).map((a) => a.name);
  const authors = (olAuthors.length > 0 ? olAuthors : (br?.authors ?? [])).join(", ");
  const olYear = ol?.publish_date?.match(/\d{4}/)?.[0] ?? "";

  return {
    isbn,
    title,
    authors,
    publisher: br?.publisher?.trim() || ol?.publishers?.[0]?.name || "",
    published_year: br?.year ? String(br.year) : olYear,
    cover_url: https(ol?.cover?.medium) ?? https(br?.cover_url),
  };
}
