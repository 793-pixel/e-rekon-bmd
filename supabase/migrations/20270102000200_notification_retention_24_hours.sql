create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule(
  'erekon-notification-retention-24h',
  '*/5 * * * *',
  $$delete from public.erekon_notifications n
    where exists (
      select 1 from public.erekon_notification_reads r
      where r.notification_id = n.id
        and r.read_at < now() - interval '24 hours'
    )$$
);