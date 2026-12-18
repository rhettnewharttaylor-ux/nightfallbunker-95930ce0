CREATE TABLE public.world_chat_reads (world_id uuid NOT NULL REFERENCES public.world_saves(id) ON DELETE CASCADE, user_id uuid NOT NULL, read_at timestamptz NOT NULL, PRIMARY KEY(world_id,user_id));
GRANT SELECT ON public.world_chat_reads TO authenticated;
GRANT ALL ON public.world_chat_reads TO service_role;
ALTER TABLE public.world_chat_reads ENABLE ROW LEVEL SECURITY;
CREATE POLICY chat_reads_members ON public.world_chat_reads FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.world_saves w WHERE w.id=world_id AND w.user_id=(SELECT auth.uid())) OR EXISTS(SELECT 1 FROM public.world_members m WHERE m.world_id=world_chat_reads.world_id AND m.user_id=(SELECT auth.uid())));
CREATE OR REPLACE FUNCTION public.mark_world_chat_read(p_world_id uuid,p_message_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$ DECLARE stamp timestamptz; BEGIN
IF auth.uid() IS NULL OR NOT (EXISTS(SELECT 1 FROM public.world_saves w WHERE w.id=p_world_id AND w.user_id=auth.uid()) OR EXISTS(SELECT 1 FROM public.world_members m WHERE m.world_id=p_world_id AND m.user_id=auth.uid())) THEN RAISE EXCEPTION 'World membership required'; END IF;
SELECT created_at INTO stamp FROM public.world_messages WHERE id=p_message_id AND world_id=p_world_id;
IF stamp IS NULL THEN RAISE EXCEPTION 'Message not found'; END IF;
INSERT INTO public.world_chat_reads(world_id,user_id,read_at) VALUES(p_world_id,auth.uid(),stamp) ON CONFLICT(world_id,user_id) DO UPDATE SET read_at=EXCLUDED.read_at WHERE world_chat_reads.read_at<EXCLUDED.read_at;
END $$;
REVOKE ALL ON FUNCTION public.mark_world_chat_read(uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.mark_world_chat_read(uuid,uuid) TO authenticated;
ALTER PUBLICATION supabase_realtime ADD TABLE public.world_chat_reads;
CREATE OR REPLACE FUNCTION public.can_join_game_topic(topic text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$ DECLARE wid uuid; BEGIN
IF auth.uid() IS NULL OR topic !~ '^(world|chat):[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN RETURN false; END IF;
wid:=split_part(topic,':',2)::uuid;
RETURN EXISTS(SELECT 1 FROM public.world_saves WHERE id=wid AND user_id=auth.uid()) OR EXISTS(SELECT 1 FROM public.world_members WHERE world_id=wid AND user_id=auth.uid()); END $$;