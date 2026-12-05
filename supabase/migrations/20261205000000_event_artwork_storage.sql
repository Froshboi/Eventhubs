INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'event-artwork',
  'event-artwork',
  TRUE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE
SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Organizers upload event artwork" ON storage.objects;
CREATE POLICY "Organizers upload event artwork"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'event-artwork'
  AND (storage.foldername(name))[1] = auth.uid()::TEXT
  AND EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role = 'organizer'
  )
);

DROP POLICY IF EXISTS "Organizers update event artwork" ON storage.objects;
CREATE POLICY "Organizers update event artwork"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'event-artwork'
  AND (storage.foldername(name))[1] = auth.uid()::TEXT
  AND EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role = 'organizer'
  )
)
WITH CHECK (
  bucket_id = 'event-artwork'
  AND (storage.foldername(name))[1] = auth.uid()::TEXT
  AND EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role = 'organizer'
  )
);

DROP POLICY IF EXISTS "Organizers delete event artwork" ON storage.objects;
CREATE POLICY "Organizers delete event artwork"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'event-artwork'
  AND (storage.foldername(name))[1] = auth.uid()::TEXT
  AND EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role = 'organizer'
  )
);
