ALTER TABLE public.world_saves DROP CONSTRAINT IF EXISTS world_saves_size_check;
ALTER TABLE public.world_saves ADD CONSTRAINT world_saves_size_check CHECK (size IN ('small', 'medium', 'large', 'huge', 'colossal'));

CREATE OR REPLACE FUNCTION public.save_world(p_id uuid, p_name text, p_size text, p_day integer, p_payload jsonb)
RETURNS TABLE(revision integer, updated_at timestamptz)
LANGUAGE sql
SECURITY INVOKER
SET search_path = public
AS $$
  INSERT INTO public.world_saves (id, user_id, name, size, day, payload, revision, updated_at)
  VALUES (p_id, (select auth.uid()), p_name, p_size, p_day, p_payload, 1, now())
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    size = EXCLUDED.size,
    day = EXCLUDED.day,
    payload = EXCLUDED.payload,
    revision = world_saves.revision + 1,
    updated_at = now()
  WHERE world_saves.user_id = (select auth.uid())
  RETURNING world_saves.revision, world_saves.updated_at;
$$;
REVOKE EXECUTE ON FUNCTION public.save_world(uuid, text, text, integer, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_world(uuid, text, text, integer, jsonb) TO authenticated;