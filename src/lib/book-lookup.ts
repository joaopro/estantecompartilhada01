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
  const normalized = subjects.join(" ").toLocaleLowerCase("pt-BR");
  for (const rule of CATEGORY_RULES) {
    if (rule.terms.some((term) => normalized.includes(term.toLocaleLowerCase("pt-BR")))) {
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


/** Finds a missing cover using public book catalogues, preferring the exact ISBN. */
export async function findBookCover(book: Pick<BookDraft, "isbn" | "title" | "authors">): Promise<string | null> {
  const queries = book.isbn
    ? [`https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(book.isbn)}&maxResults=5`]
    : [];
  if (book.title.trim()) {
    const terms = [`intitle:${book.title.trim()}`, book.authors.trim() ? `inauthor:${book.authors.trim()}` : ""].filter(Boolean).join("+");
    queries.push(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(terms)}&maxResults=5`);
  }

  for (const url of queries) {
    const raw = await getJson(url);
    const parsed = z.object({
      items: z.array(z.object({
        volumeInfo: z.object({
          industryIdentifiers: z.array(z.object({ identifier: z.string() })).nullish(),
          imageLinks: z.object({
            thumbnail: z.string().nullish(),
            smallThumbnail: z.string().nullish(),
          }).nullish(),
        }).nullish(),
      })).nullish(),
    }).safeParse(raw);
    if (!parsed.success) continue;
    const items = parsed.data.items ?? [];
    const exact = book.isbn
      ? items.find((item) => item.volumeInfo?.industryIdentifiers?.some((id) => normalizeIsbn(id.identifier) === normalizeIsbn(book.isbn)))
      : undefined;
    const candidate = exact?.volumeInfo?.imageLinks?.thumbnail
      ?? items.find((item) => item.volumeInfo?.imageLinks?.thumbnail || item.volumeInfo?.imageLinks?.smallThumbnail)?.volumeInfo?.imageLinks?.thumbnail
      ?? items.find((item) => item.volumeInfo?.imageLinks?.smallThumbnail)?.volumeInfo?.imageLinks?.smallThumbnail;
    if (candidate) return https(candidate);
  }

  const searchUrl = book.isbn
    ? `https://openlibrary.org/search.json?isbn=${encodeURIComponent(book.isbn)}&limit=5`
    : `https://openlibrary.org/search.json?title=${encodeURIComponent(book.title)}&author=${encodeURIComponent(book.authors)}&limit=5`;
  const raw = await getJson(searchUrl);
  const parsed = z.object({
    docs: z.array(z.object({
      isbn: z.array(z.string()).nullish(),
      cover_i: z.number().nullish(),
    })).nullish(),
  }).safeParse(raw);
  if (!parsed.success) return null;
  const docs = parsed.data.docs ?? [];
  const exact = book.isbn ? docs.find((doc) => doc.isbn?.includes(book.isbn)) : undefined;
  const coverId = exact?.cover_i ?? docs.find((doc) => doc.cover_i)?.cover_i;
  return coverId ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg` : null;
}
