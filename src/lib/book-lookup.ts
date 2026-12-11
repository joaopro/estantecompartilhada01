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
  category: string | null;
};

const brasilApiSchema = z.object({
  title: z.string().nullish(),
  authors: z.array(z.string()).nullish(),
  publisher: z.string().nullish(),
  year: z.number().nullish(),
  cover_url: z.string().nullish(),
  subjects: z.array(z.string()).nullish(),
});

const openLibrarySchema = z.record(
  z.string(),
  z.object({
    title: z.string().nullish(),
    authors: z.array(z.object({ name: z.string() })).nullish(),
    publishers: z.array(z.object({ name: z.string() })).nullish(),
    publish_date: z.string().nullish(),
    cover: z.object({ medium: z.string().nullish() }).nullish(),
    subjects: z.array(z.union([z.string(), z.object({ name: z.string().nullish() })])).nullish(),
  }),
);


const CATEGORY_RULES: Array<{ category: string; terms: string[] }> = [
  { category: "Fantasia", terms: ["fantasy", "fantasia", "magia", "dragões", "dragons", "mitologia", "mythology"] },
  { category: "Ficção científica", terms: ["science fiction", "ficção científica", "sci-fi", "dystopia", "distopia", "space", "espaço"] },
  { category: "Romance", terms: ["romance", "love stories", " histórias de amor", "romantic"] },
  { category: "História", terms: ["history", "história", "historical", "histórico", "guerra", "war"] },
  { category: "Filosofia", terms: ["philosophy", "filosofia", "ethics", "ética", "metaphysics"] },
  { category: "Religião", terms: ["religion", "religião", "christianity", "cristianismo", "theology", "teologia", "bible", "bíblia", "spirituality"] },
  { category: "Biografia", terms: ["biography", "biografia", "autobiography", "memórias", "memoir"] },
  { category: "Literatura clássica", terms: ["classics", "classic literature", "literatura clássica", "classic fiction"] },
  { category: "Suspense", terms: ["thriller", "suspense", "mystery", "mistério", "crime", "detective"] },
];

function inferCategory(subjects: string[]): string | null {
  const normalized = subjects.join(" ").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLocaleLowerCase("pt-BR");
  for (const rule of CATEGORY_RULES) {
    if (rule.terms.some((term) => normalized.includes(term.normalize("NFD").replace(/[\\u0300-\\u036f]/g, "").toLocaleLowerCase("pt-BR")))) {
      return rule.category;
    }
  }
  return null;
}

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
  const subjects = [...(br?.subjects ?? []), ...(ol?.subjects ?? []).map((subject) => typeof subject === "string" ? subject : subject.name ?? "")].filter(Boolean);
  const category = inferCategory(subjects);

  return {
    isbn,
    title,
    authors,
    publisher: br?.publisher?.trim() || ol?.publishers?.[0]?.name || "",
    published_year: br?.year ? String(br.year) : olYear,
    cover_url: https(ol?.cover?.medium) ?? https(br?.cover_url),
    category,
  };
}
