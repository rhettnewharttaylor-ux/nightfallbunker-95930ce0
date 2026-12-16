CREATE TABLE public.profiles (
 id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 display_name text NOT NULL DEFAULT 'Survivor' CHECK (char_length(display_name) BETWEEN 1 AND 40)
);
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY profiles_read_own ON public.profiles FOR SELECT TO authenticated USING (id = (SELECT auth.uid()));
CREATE POLICY profiles_insert_own ON public.profiles FOR INSERT TO authenticated WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY profiles_update_own ON public.profiles FOR UPDATE TO authenticated USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));
CREATE FUNCTION public.create_player_profile() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 INSERT INTO public.profiles (id, display_name) VALUES (NEW.id, left(coalesce(nullif(NEW.raw_user_meta_data->>'full_name', ''), 'Survivor'), 40));
 RETURN NEW;
END;
$$;
CREATE TRIGGER create_player_profile_after_signup AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.create_player_profile();
CREATE TABLE public.world_saves (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
 name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
 size text NOT NULL CHECK (size IN ('small', 'medium', 'large')),
 day integer NOT NULL CHECK (day >= 1),
 payload jsonb NOT NULL,
 revision integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.world_saves TO authenticated;
GRANT ALL ON public.world_saves TO service_role;
ALTER TABLE public.world_saves ENABLE ROW LEVEL SECURITY;
CREATE POLICY worlds_read_own ON public.world_saves FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY worlds_insert_own ON public.world_saves FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY worlds_update_own ON public.world_saves FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY worlds_delete_own ON public.world_saves FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE INDEX world_saves_user_updated_idx ON public.world_saves (user_id, updated_at DESC);

ALTER TABLE public.world_saves ADD COLUMN invite_code text UNIQUE;

CREATE TABLE public.world_members (
  world_id uuid NOT NULL REFERENCES public.world_saves(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid(),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (world_id, user_id)
);
GRANT SELECT, DELETE ON public.world_members TO authenticated;
GRANT ALL ON public.world_members TO service_role;
ALTER TABLE public.world_members ENABLE ROW LEVEL SECURITY;
CREATE INDEX world_members_user_idx ON public.world_members (user_id, world_id);
CREATE POLICY members_read_own ON public.world_members FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY members_leave_own ON public.world_members FOR DELETE TO authenticated USING (user_id = (select auth.uid()));

DROP POLICY worlds_read_own ON public.world_saves;
CREATE POLICY worlds_read_own ON public.world_saves FOR SELECT TO authenticated USING (
  user_id = (select auth.uid()) OR id IN (SELECT world_id FROM public.world_members WHERE user_id = (select auth.uid()))
);

CREATE OR REPLACE FUNCTION public.join_world(code text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE wid uuid; owner uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  SELECT id, user_id INTO wid, owner FROM public.world_saves WHERE invite_code = upper(trim(code));
  IF wid IS NULL THEN RAISE EXCEPTION 'Invite code not found'; END IF;
  IF owner <> auth.uid() THEN
    IF (SELECT count(*) FROM public.world_members WHERE world_id = wid) >= 7 THEN RAISE EXCEPTION 'This world is full'; END IF;
    INSERT INTO public.world_members (world_id, user_id) VALUES (wid, auth.uid()) ON CONFLICT DO NOTHING;
  END IF;
  RETURN wid;
END $$;
REVOKE EXECUTE ON FUNCTION public.join_world(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.join_world(text) TO authenticated;

CREATE TABLE public.login_names (
 user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
 username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_]{3,24}$')
);
GRANT SELECT, INSERT, UPDATE ON public.login_names TO authenticated;
GRANT ALL ON public.login_names TO service_role;
ALTER TABLE public.login_names ENABLE ROW LEVEL SECURITY;
CREATE POLICY login_names_read_own ON public.login_names FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE POLICY login_names_insert_own ON public.login_names FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY login_names_update_own ON public.login_names FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE TABLE public.login_attempts (
 bucket text PRIMARY KEY,
 started_at timestamptz NOT NULL DEFAULT now(),
 attempts integer NOT NULL DEFAULT 1
);
GRANT ALL ON public.login_attempts TO service_role;
ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.resolve_login_name(handle text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE total integer; result text;
BEGIN
 INSERT INTO public.login_attempts(bucket) VALUES (lower(handle))
 ON CONFLICT (bucket) DO UPDATE SET
 attempts = CASE WHEN login_attempts.started_at < now() - interval '15 minutes' THEN 1 ELSE login_attempts.attempts + 1 END,
 started_at = CASE WHEN login_attempts.started_at < now() - interval '15 minutes' THEN now() ELSE login_attempts.started_at END
 RETURNING attempts INTO total;
 IF total > 20 THEN RETURN NULL; END IF;
 SELECT u.email INTO result FROM public.login_names n JOIN auth.users u ON u.id = n.user_id WHERE n.username = lower(handle);
 RETURN result;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.resolve_login_name(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_login_name(text) TO service_role;

CREATE FUNCTION public.create_signup_login_name() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE handle text;
BEGIN
 SELECT lower(btrim(raw_user_meta_data->>'username')) INTO handle FROM auth.users WHERE id = NEW.id;
 IF handle IS NOT NULL AND handle <> '' THEN
 INSERT INTO public.login_names(user_id, username) VALUES (NEW.id, handle);
 END IF;
 RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_signup_login_name() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER profile_signup_login_name AFTER INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.create_signup_login_name();

CREATE TABLE public.world_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 world_id uuid NOT NULL REFERENCES public.world_saves(id) ON DELETE CASCADE,
 user_id uuid NOT NULL DEFAULT auth.uid(),
 sender_name text NOT NULL DEFAULT 'Survivor',
 body text NOT NULL CHECK (char_length(btrim(body)) BETWEEN 1 AND 240),
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.world_messages TO authenticated;
GRANT ALL ON public.world_messages TO service_role;
ALTER TABLE public.world_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY messages_read_members ON public.world_messages FOR SELECT TO authenticated USING (
 world_id IN (SELECT id FROM public.world_saves WHERE user_id = (select auth.uid())) OR
 world_id IN (SELECT world_id FROM public.world_members WHERE user_id = (select auth.uid()))
);
CREATE POLICY messages_send_members ON public.world_messages FOR INSERT TO authenticated WITH CHECK (
 user_id = (select auth.uid()) AND (
 world_id IN (SELECT id FROM public.world_saves WHERE user_id = (select auth.uid())) OR
 world_id IN (SELECT world_id FROM public.world_members WHERE user_id = (select auth.uid())))
);
CREATE INDEX world_messages_world_created_idx ON public.world_messages(world_id, created_at DESC);
CREATE INDEX world_messages_user_created_idx ON public.world_messages(user_id, created_at DESC);
CREATE FUNCTION public.validate_world_message() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 IF NEW.user_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Cannot send as another player'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text, 1));
 IF EXISTS (SELECT 1 FROM public.world_messages WHERE user_id = NEW.user_id AND created_at > clock_timestamp() - interval '1 second') THEN RAISE EXCEPTION 'Wait a second before sending another message'; END IF;
 NEW.body := btrim(NEW.body);
 NEW.created_at := clock_timestamp();
 SELECT display_name INTO NEW.sender_name FROM public.profiles WHERE id = NEW.user_id;
 NEW.sender_name := COALESCE(NULLIF(NEW.sender_name, ''), 'Survivor');
 RETURN NEW;
END;
$$;
CREATE TRIGGER validate_world_message BEFORE INSERT ON public.world_messages FOR EACH ROW EXECUTE FUNCTION public.validate_world_message();
ALTER PUBLICATION supabase_realtime ADD TABLE public.world_messages;