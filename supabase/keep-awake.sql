-- Keeps Orbio awake on Render's free plan, which sleeps after 15 minutes without visitors.
-- Supabase calls the status page every 5 minutes, so one missed call still lands in time.
-- Run once in the Supabase SQL Editor after replacing the address with your Render service's own.
-- To stop it: select cron.unschedule('keep-orbio-awake');
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'keep-orbio-awake',
  '*/5 * * * *',
  $$ select net.http_get(url := 'https://orbio.onrender.com/api/health', timeout_milliseconds := 30000) $$
);
