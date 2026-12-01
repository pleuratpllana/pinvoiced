CREATE TABLE public.studio_state (
  user_id uuid PRIMARY KEY,
  data jsonb NOT NULL,
  revision bigint NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.studio_state TO authenticated;
GRANT ALL ON public.studio_state TO service_role;
ALTER TABLE public.studio_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read their studio" ON public.studio_state FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Owners create their studio" ON public.studio_state FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Owners update their studio" ON public.studio_state FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Owners delete their studio" ON public.studio_state FOR DELETE TO authenticated USING (user_id = auth.uid());

-- Compare-and-swap save: only succeeds when the caller saw the latest revision.
CREATE OR REPLACE FUNCTION public.save_studio_state(_expected bigint, _data jsonb)
RETURNS TABLE(saved boolean, revision bigint, data jsonb)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); r public.studio_state;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Not signed in'; END IF;
  IF _expected = 0 THEN
    INSERT INTO public.studio_state(user_id, data) VALUES (uid, _data)
    ON CONFLICT (user_id) DO NOTHING RETURNING * INTO r;
  ELSE
    UPDATE public.studio_state s SET data = _data, revision = s.revision + 1, updated_at = now()
    WHERE s.user_id = uid AND s.revision = _expected RETURNING * INTO r;
  END IF;
  IF r.user_id IS NOT NULL THEN RETURN QUERY SELECT true, r.revision, r.data; RETURN; END IF;
  SELECT * INTO r FROM public.studio_state s WHERE s.user_id = uid;
  RETURN QUERY SELECT false, r.revision, r.data;
END $$;
GRANT EXECUTE ON FUNCTION public.save_studio_state(bigint, jsonb) TO authenticated;

-- Doorbell: data-free private broadcast to the owner's topic.
CREATE OR REPLACE FUNCTION public.ring_studio_state()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM realtime.send(jsonb_build_object('revision', NEW.revision), 'changed', 'studio:' || NEW.user_id::text, true);
  RETURN NULL;
END $$;
CREATE TRIGGER studio_state_ring AFTER INSERT OR UPDATE ON public.studio_state FOR EACH ROW EXECUTE FUNCTION public.ring_studio_state();

CREATE POLICY "Owners hear their studio topic" ON realtime.messages FOR SELECT TO authenticated
USING (realtime.topic() = 'studio:' || auth.uid()::text);