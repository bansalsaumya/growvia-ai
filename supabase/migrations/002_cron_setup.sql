-- Optional Supabase pg_cron + pg_net scheduled daily automation
-- Run this in Supabase SQL Editor after enabling pg_cron and pg_net extensions
-- and replacing YOUR_APP_URL and YOUR_CRON_SECRET.

-- SELECT cron.schedule(
--   'growvia-daily-automation',
--   '0 9 * * *', -- Every day at 09:00 UTC
--   $$
--   SELECT net.http_post(
--     url := 'https://YOUR_APP_URL/api/automation/cron',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer YOUR_CRON_SECRET'
--     ),
--     body := jsonb_build_object('trigger', 'supabase_cron')
--   );
--   $$
-- );

