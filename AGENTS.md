<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Signed-in pages live under `src/routes/_authenticated/` and read/write through the browser Supabase client; RLS is the access control. Why: no privileged work is needed, so no server functions.
- Query definitions live in `src/lib/queries.ts`; routes load them with `ensureQueryData` + `useSuspenseQuery`. Why: one place for keys to invalidate.
- Loan rules (who may approve, cancel, return; lendable/lent checks) are enforced by triggers on `public.loans`; `src/lib/loan-rules.ts` mirrors them only to decide which buttons to show. Why: the UI must never be the authority.
- `books.is_lent` is written only by the loan triggers (no client grant). Why: availability must follow approved loans.
- Groups are created and joined only through the `create_group` / `join_group` database functions. Why: non-members cannot read a group to join it.
- User-facing database errors are raised with code `P0001` and a Portuguese message; `friendlyError` shows those and hides everything else.
- Barcode lookup (`src/lib/book-lookup.ts`) runs in the browser against BrasilAPI and Open Library. Why: Google Books' keyless quota is exhausted on shared server addresses.
- Camera scanning (`@zxing/browser`) is imported dynamically inside an effect. Why: it is browser-only and routes are evaluated during SSR.
