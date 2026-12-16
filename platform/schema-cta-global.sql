-- One Tour CTA per studio (Jeremy, 2026-12-15). Preserve-level CTAs (copy_pin kind 'credit', meta.type 'cta') are no
-- longer read by the runner. A studio with Preserve-level CTAs and no studio CTA gets its most recent one as the
-- studio's CTA, applied. Every Preserve that had its own CTA is published again, so it ends with the studio's.
-- Run AFTER the runner that ignores Preserve-level CTAs is live. Safe to run twice.
-- Undo: the old pins are left in place; redeploy the previous runner and republish those Preserves.
insert into studio_cta (studio_id, label, url, applied, updated_at)
select distinct on (c.studio_id) c.studio_id, left(p.body, 24), p.meta->>'url',
       jsonb_build_object('label', coalesce(nullif(left(p.body, 24), ''), 'Get in touch'), 'url', p.meta->>'url'), now()
  from copy_pin p join copy c on c.id = p.copy_id
 where p.kind = 'credit' and p.meta->>'type' = 'cta' and coalesce(p.meta->>'url', '') <> ''
   and not exists (select 1 from studio_cta s where s.studio_id = c.studio_id)
 order by c.studio_id, p.created_at desc
on conflict (studio_id) do nothing;

insert into serving_outbox (copy_id)
select distinct p.copy_id from copy_pin p join copy c on c.id = p.copy_id
 where p.kind = 'credit' and p.meta->>'type' = 'cta' and c.status <> 'failed'
on conflict (copy_id) do update set queued_at = now();
