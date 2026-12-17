CREATE OR REPLACE FUNCTION public.save_shared_world(p_id uuid, p_name text, p_size text, p_day integer, p_payload jsonb, p_revision integer)
RETURNS TABLE(revision integer, updated_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $function$
DECLARE caller uuid := auth.uid(); existing public.world_saves%ROWTYPE; personal jsonb; progress jsonb; merged jsonb;
BEGIN
 IF caller IS NULL THEN RAISE EXCEPTION 'Sign in to save'; END IF;
 IF length(btrim(p_name)) NOT BETWEEN 1 AND 60 OR p_size NOT IN ('small','medium','large','huge','colossal') OR p_day < 1 OR p_payload->>'version' <> '1' OR jsonb_typeof(p_payload->'blocks') <> 'array' THEN RAISE EXCEPTION 'Invalid world snapshot'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_id::text, 2));
 SELECT * INTO existing FROM public.world_saves WHERE id = p_id FOR UPDATE;
 IF FOUND THEN
   IF existing.user_id <> caller AND NOT EXISTS (SELECT 1 FROM public.world_members WHERE world_id=p_id AND user_id=caller) THEN RAISE EXCEPTION 'Only world members can save'; END IF;
   IF existing.revision <> p_revision OR (p_payload->>'time')::numeric < (existing.payload->>'time')::numeric THEN RAISE EXCEPTION 'World changed; sync and try saving again'; END IF;
 ELSIF p_revision <> 0 THEN RAISE EXCEPTION 'This world no longer exists'; END IF;
 SELECT COALESCE(jsonb_object_agg(key,value),'{}'::jsonb) INTO personal FROM jsonb_each(p_payload) WHERE key = ANY(ARRAY['p','inv','tools','kills','selected','hotbar','air','digMode','buildMode','sandbox','infinite','invincible','instantDig','creative','extendedSandbox','flight','invisible','radar','mini','mirror','mobLoadout','keypadPin']);
 progress := COALESCE(existing.payload->'playerProgress','{}'::jsonb) || jsonb_build_object(caller::text, personal);
 IF existing.id IS NOT NULL AND NOT progress ? existing.user_id::text THEN
   SELECT progress || jsonb_build_object(existing.user_id::text,COALESCE(jsonb_object_agg(key,value),'{}'::jsonb)) INTO progress FROM jsonb_each(existing.payload) WHERE key = ANY(ARRAY['p','inv','tools','kills','selected','hotbar','air','digMode','buildMode','sandbox','infinite','invincible','instantDig','creative','extendedSandbox','flight','invisible','radar','mini','mirror','mobLoadout','keypadPin']);
 END IF;
 merged := (p_payload - 'playerProgress') || jsonb_build_object('playerProgress',progress);
 IF existing.id IS NOT NULL AND existing.user_id <> caller THEN
   merged := merged || (progress->existing.user_id::text);
 END IF;
 INSERT INTO public.world_saves AS w (id,user_id,name,size,day,payload,revision,updated_at)
 VALUES (p_id,caller,btrim(p_name),p_size,p_day,merged,1,now())
 ON CONFLICT (id) DO UPDATE SET name=CASE WHEN w.user_id=caller THEN EXCLUDED.name ELSE w.name END,size=EXCLUDED.size,day=EXCLUDED.day,payload=EXCLUDED.payload,revision=w.revision+1,updated_at=now()
 RETURNING w.revision,w.updated_at INTO revision,updated_at;
 RETURN NEXT;
END $function$;
REVOKE ALL ON FUNCTION public.save_shared_world(uuid,text,text,integer,jsonb,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_shared_world(uuid,text,text,integer,jsonb,integer) TO authenticated;