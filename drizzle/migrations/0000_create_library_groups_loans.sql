-- ========== Tables ==========
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  description text NOT NULL DEFAULT '',
  invite_code text NOT NULL UNIQUE DEFAULT upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX groups_created_by_idx ON public.groups (created_by);

CREATE TABLE public.group_members (
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);
CREATE INDEX group_members_user_idx ON public.group_members (user_id, group_id);

CREATE TABLE public.books (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  isbn text NOT NULL DEFAULT '',
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 300),
  authors text NOT NULL DEFAULT '',
  publisher text NOT NULL DEFAULT '',
  published_year text NOT NULL DEFAULT '',
  cover_url text,
  lendable boolean NOT NULL DEFAULT true,
  is_lent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX books_owner_idx ON public.books (owner_id, created_at DESC);

CREATE TABLE public.loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  borrower_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  days integer NOT NULL CHECK (days BETWEEN 1 AND 365),
  purpose text NOT NULL CHECK (length(btrim(purpose)) BETWEEN 1 AND 500),
  agreed_to_care boolean NOT NULL CHECK (agreed_to_care),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled', 'returned')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  due_date date,
  returned_at timestamptz
);
CREATE INDEX loans_book_idx ON public.loans (book_id);
CREATE INDEX loans_owner_idx ON public.loans (owner_id, requested_at DESC);
CREATE INDEX loans_borrower_idx ON public.loans (borrower_id, requested_at DESC);

-- ========== Grants ==========
GRANT SELECT ON public.profiles TO authenticated;
GRANT UPDATE (display_name) ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

GRANT SELECT, DELETE ON public.groups TO authenticated;
GRANT UPDATE (name, description) ON public.groups TO authenticated;
GRANT ALL ON public.groups TO service_role;

GRANT SELECT, DELETE ON public.group_members TO authenticated;
GRANT ALL ON public.group_members TO service_role;

GRANT SELECT, DELETE ON public.books TO authenticated;
GRANT INSERT (owner_id, isbn, title, authors, publisher, published_year, cover_url, lendable) ON public.books TO authenticated;
GRANT UPDATE (isbn, title, authors, publisher, published_year, cover_url, lendable) ON public.books TO authenticated;
GRANT ALL ON public.books TO service_role;

GRANT SELECT ON public.loans TO authenticated;
GRANT INSERT (book_id, borrower_id, days, purpose, agreed_to_care) ON public.loans TO authenticated;
GRANT UPDATE (status) ON public.loans TO authenticated;
GRANT ALL ON public.loans TO service_role;

-- ========== Helper functions ==========
CREATE FUNCTION public.user_group_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT group_id FROM public.group_members WHERE user_id = auth.uid();
$$;

CREATE FUNCTION public.visible_user_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT auth.uid()
  UNION
  SELECT gm.user_id FROM public.group_members gm
  WHERE gm.group_id IN (SELECT group_id FROM public.group_members WHERE user_id = auth.uid());
$$;

REVOKE EXECUTE ON FUNCTION public.user_group_ids() FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.visible_user_ids() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.user_group_ids() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.visible_user_ids() TO authenticated, service_role;

-- ========== RLS ==========
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.books ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members see profiles of people in their groups" ON public.profiles
  FOR SELECT TO authenticated USING (id IN (SELECT public.visible_user_ids()));
CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE TO authenticated USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));

CREATE POLICY "Members see their groups" ON public.groups
  FOR SELECT TO authenticated USING (id IN (SELECT public.user_group_ids()));
CREATE POLICY "Creator edits group" ON public.groups
  FOR UPDATE TO authenticated USING (created_by = (SELECT auth.uid())) WITH CHECK (created_by = (SELECT auth.uid()));
CREATE POLICY "Creator deletes group" ON public.groups
  FOR DELETE TO authenticated USING (created_by = (SELECT auth.uid()));

CREATE POLICY "Members see members of their groups" ON public.group_members
  FOR SELECT TO authenticated USING (group_id IN (SELECT public.user_group_ids()));
CREATE POLICY "Members leave groups" ON public.group_members
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Owner and group mates see books" ON public.books
  FOR SELECT TO authenticated USING (owner_id IN (SELECT public.visible_user_ids()));
CREATE POLICY "Owner adds books" ON public.books
  FOR INSERT TO authenticated WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY "Owner edits books" ON public.books
  FOR UPDATE TO authenticated USING (owner_id = (SELECT auth.uid())) WITH CHECK (owner_id = (SELECT auth.uid()));
CREATE POLICY "Owner deletes books" ON public.books
  FOR DELETE TO authenticated USING (owner_id = (SELECT auth.uid()));

CREATE POLICY "Borrower and owner see loans" ON public.loans
  FOR SELECT TO authenticated
  USING (borrower_id = (SELECT auth.uid()) OR owner_id = (SELECT auth.uid()));
CREATE POLICY "Borrower requests loans" ON public.loans
  FOR INSERT TO authenticated WITH CHECK (borrower_id = (SELECT auth.uid()));
CREATE POLICY "Borrower and owner update loan status" ON public.loans
  FOR UPDATE TO authenticated
  USING (borrower_id = (SELECT auth.uid()) OR owner_id = (SELECT auth.uid()))
  WITH CHECK (borrower_id = (SELECT auth.uid()) OR owner_id = (SELECT auth.uid()));

-- ========== Profile on signup ==========
CREATE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    left(coalesce(
      nullif(btrim(NEW.raw_user_meta_data ->> 'display_name'), ''),
      nullif(btrim(NEW.raw_user_meta_data ->> 'full_name'), ''),
      nullif(btrim(NEW.raw_user_meta_data ->> 'name'), ''),
      split_part(coalesce(NEW.email, ''), '@', 1)
    ), 80)
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM public, anon, authenticated;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ========== Groups: create and join ==========
CREATE FUNCTION public.create_group(p_name text, p_description text DEFAULT '')
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Entre na sua conta para criar um grupo.' USING ERRCODE = 'P0001';
  END IF;
  IF length(btrim(coalesce(p_name, ''))) = 0 THEN
    RAISE EXCEPTION 'Dê um nome ao grupo.' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.groups (name, description, created_by)
  VALUES (left(btrim(p_name), 80), left(btrim(coalesce(p_description, '')), 500), v_uid)
  RETURNING id INTO v_id;
  INSERT INTO public.group_members (group_id, user_id) VALUES (v_id, v_uid);
  RETURN v_id;
END;
$$;

CREATE FUNCTION public.join_group(p_code text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Entre na sua conta para participar de um grupo.' USING ERRCODE = 'P0001';
  END IF;
  SELECT id INTO v_id FROM public.groups WHERE invite_code = upper(btrim(coalesce(p_code, '')));
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Código de convite não encontrado.' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.group_members (group_id, user_id) VALUES (v_id, v_uid)
  ON CONFLICT DO NOTHING;
  RETURN v_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_group(text, text) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.join_group(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_group(text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.join_group(text) TO authenticated, service_role;

-- ========== Loan rules ==========
CREATE FUNCTION public.loans_before_insert()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_book public.books%ROWTYPE;
BEGIN
  SELECT * INTO v_book FROM public.books WHERE id = NEW.book_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Livro não encontrado.' USING ERRCODE = 'P0001';
  END IF;
  IF v_book.owner_id = NEW.borrower_id THEN
    RAISE EXCEPTION 'Este livro já é seu.' USING ERRCODE = 'P0001';
  END IF;
  IF NOT v_book.lendable THEN
    RAISE EXCEPTION 'O dono não empresta este livro.' USING ERRCODE = 'P0001';
  END IF;
  IF v_book.is_lent THEN
    RAISE EXCEPTION 'Este livro já está emprestado.' USING ERRCODE = 'P0001';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.group_members a
    JOIN public.group_members b ON b.group_id = a.group_id
    WHERE a.user_id = NEW.borrower_id AND b.user_id = v_book.owner_id
  ) THEN
    RAISE EXCEPTION 'Você precisa estar em um grupo com o dono do livro.' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.loans
    WHERE book_id = NEW.book_id AND borrower_id = NEW.borrower_id AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'Você já tem um pedido pendente para este livro.' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.agreed_to_care IS NOT TRUE THEN
    RAISE EXCEPTION 'É preciso concordar em cuidar do livro e repor em caso de dano ou perda.' USING ERRCODE = 'P0001';
  END IF;

  NEW.owner_id := v_book.owner_id;
  NEW.status := 'pending';
  NEW.requested_at := now();
  NEW.decided_at := NULL;
  NEW.due_date := NULL;
  NEW.returned_at := NULL;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.loans_before_update()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN OLD;
  END IF;

  IF OLD.status = 'pending' AND NEW.status IN ('approved', 'rejected') THEN
    IF v_uid IS DISTINCT FROM OLD.owner_id THEN
      RAISE EXCEPTION 'Só o dono do livro pode responder a este pedido.' USING ERRCODE = 'P0001';
    END IF;
    NEW.decided_at := now();
    IF NEW.status = 'approved' THEN
      IF (SELECT is_lent FROM public.books WHERE id = OLD.book_id) THEN
        RAISE EXCEPTION 'Este livro já está emprestado.' USING ERRCODE = 'P0001';
      END IF;
      NEW.due_date := current_date + OLD.days;
      UPDATE public.books SET is_lent = true WHERE id = OLD.book_id;
    END IF;
  ELSIF OLD.status = 'pending' AND NEW.status = 'cancelled' THEN
    IF v_uid IS DISTINCT FROM OLD.borrower_id THEN
      RAISE EXCEPTION 'Só quem fez o pedido pode cancelar.' USING ERRCODE = 'P0001';
    END IF;
    NEW.decided_at := now();
  ELSIF OLD.status = 'approved' AND NEW.status = 'returned' THEN
    IF v_uid IS DISTINCT FROM OLD.owner_id THEN
      RAISE EXCEPTION 'Só o dono do livro pode confirmar a devolução.' USING ERRCODE = 'P0001';
    END IF;
    NEW.returned_at := now();
    UPDATE public.books SET is_lent = false WHERE id = OLD.book_id;
  ELSE
    RAISE EXCEPTION 'Esta mudança de situação não é permitida.' USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.loans_before_insert() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.loans_before_update() FROM public, anon, authenticated;

CREATE TRIGGER loans_before_insert_trg
  BEFORE INSERT ON public.loans
  FOR EACH ROW EXECUTE FUNCTION public.loans_before_insert();

CREATE TRIGGER loans_before_update_trg
  BEFORE UPDATE ON public.loans
  FOR EACH ROW EXECUTE FUNCTION public.loans_before_update();
