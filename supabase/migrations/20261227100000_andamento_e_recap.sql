-- A simpler dashboard (Dany, 27/12/2026: «non vedo una media di fatturato mensile… così calcoliamo un
-- churn rate»; «non mettere solo cash da nuovi clienti ma anche rinnovi e tieni un totale… un po' come in
-- panoramica»; «tieni semplice la parte di tracciamento DM»).
--
-- 1. andamento_business(p_fino): the average cash per month, the active clients, the churn and what a client
--    is worth, with every month since January 2025 (the first one with a full history). Admin only, never a Claude token.
-- 2. recap_mese(p_mese): the whole cash of the month in the four parts of the Panoramica, and the block of 1.
--    The cash of a day is now every payment of that day, so the days add up to the total of the month.
-- 3. The comment of the day is optional again: commento_da_scrivere() is always false (it was required from
--    08/10/2026 and almost never written).
-- 4. The jobs of the Insight, of the reel analyses and of the call analyses stop: their pages are gone. The
--    data stays, and so does the nightly cleanup that deletes the DMs older than 30 days.

-- ---------------------------------------------------------------------------
-- 1. The trend of the business
-- ---------------------------------------------------------------------------
create or replace function public.andamento_interno(p_fino date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_oggi date := public.oggi();
  v_fino date := least(coalesce(p_fino, public.oggi()), public.oggi());
  v_mese date;
  v_primo date;
  v_finito date;
  v_risposta jsonb;
begin
  v_mese := date_trunc('month', v_fino)::date;
  select date_trunc('month', min(p.incassato_il))::date into v_primo
  from public.payments p
  where p.stato in ('incassata', 'rimborsata');
  -- the turnover sheet starts in January 2025: a payment before it stands alone, and its empty months
  -- would lower the averages
  v_primo := least(greatest(coalesce(v_primo, v_mese), date '2025-01-01'), v_mese);
  -- the last month that is over: the averages never count the month in progress
  v_finito := case when (v_mese + interval '1 month')::date <= v_oggi then v_mese
                   else (v_mese - interval '1 month')::date end;

  with mesi as (
    select g::date as m, ((g + interval '1 month')::date - 1) as fine
    from generate_series(v_primo::timestamp, v_mese::timestamp, interval '1 month') as g
  ),
  cassa as (
    select date_trunc('month', p.incassato_il)::date as m, sum(p.importo_incassato) as cash
    from public.payments p
    where p.stato in ('incassata', 'rimborsata')
    group by 1
  ),
  -- a client's programmes: an upsell alone never makes a client active
  percorsi as (
    select s.client_id, s.data_inizio as i, s.data_fine as f
    from public.sales s
    where s.tipo in ('nuovo', 'rinnovo')
  ),
  -- the ends after which the client left: no other programme started within 30 days. An end of the last
  -- 30 days counts only when the client is closed («Non rinnova»): he may still renew
  uscite as (
    select p.client_id, p.i, p.f
    from percorsi p
    where not exists (
        select 1 from percorsi q
        where q.client_id = p.client_id and q.f > p.f and q.i <= p.f + 30)
      and p.f < v_oggi
      and (p.f + 30 < v_oggi
           or exists (select 1 from public.clienti_chiusure c where c.client_id = p.client_id))
  ),
  righe as (
    select
      mesi.m,
      coalesce(cassa.cash, 0)::numeric(12, 2) as cash,
      (select count(*) from public.sales s where s.tipo = 'nuovo' and s.data_vendita between mesi.m and mesi.fine) as nuovi,
      (select count(distinct p.client_id) from percorsi p where p.i <= mesi.m and p.f >= mesi.m) as attivi,
      (select count(distinct u.client_id) from uscite u
        where u.f between mesi.m and mesi.fine
          and exists (select 1 from percorsi p where p.client_id = u.client_id and p.i <= mesi.m and p.f >= mesi.m)) as usciti,
      (mesi.fine + 30 < v_oggi) as definitivo
    from mesi
    left join cassa on cassa.m = mesi.m
  ),
  anni as (
    select extract(year from r.m)::int as anno,
           sum(r.cash)::numeric(12, 2) as totale,
           count(*) filter (where r.m <= v_finito) as mesi,
           round(avg(r.cash) filter (where r.m <= v_finito), 2) as media
    from righe r
    group by 1
  )
  select jsonb_build_object(
      'fino', v_fino,
      'mese', v_mese,
      -- the last 12 months that are over, and the 12 before (only the months with a history)
      'media_mese', (select round(avg(r.cash), 2) from righe r
                      where r.m <= v_finito and r.m > (v_finito - interval '12 months')::date),
      'media_mesi', (select count(*) from righe r
                      where r.m <= v_finito and r.m > (v_finito - interval '12 months')::date),
      'media_prima', (select round(avg(r.cash), 2) from righe r
                       where r.m <= (v_finito - interval '12 months')::date
                         and r.m > (v_finito - interval '24 months')::date),
      'anni', (select coalesce(jsonb_agg(jsonb_build_object(
                  'anno', a.anno, 'totale', a.totale, 'mesi', a.mesi, 'media', a.media) order by a.anno desc), '[]'::jsonb)
                from anni a),
      'clienti_attivi', (select count(distinct p.client_id) from percorsi p where p.i <= v_fino and p.f >= v_fino),
      'nuovi_mese', (select r.nuovi from righe r where r.m = v_mese),
      'usciti_mese', (select r.usciti from righe r where r.m = v_mese),
      'churn_mese', (select round(public.rapporto(r.usciti, r.attivi), 4) from righe r where r.m = v_mese),
      -- the churn of the last 12 months whose 30 days are over
      'churn_medio', (select round(public.rapporto(sum(d.usciti), sum(d.attivi)), 4)
                       from (select r.usciti, r.attivi from righe r where r.definitivo order by r.m desc limit 12) d),
      -- what a client has paid on average, over every client who paid
      'valore_cliente', (select round(public.rapporto(sum(x.cash), count(*)), 2)
                          from (select s.client_id, sum(p.importo_incassato) as cash
                                  from public.payments p join public.sales s on s.id = p.sale_id
                                 where p.stato in ('incassata', 'rimborsata') and p.incassato_il <= v_fino
                                 group by 1 having sum(p.importo_incassato) > 0) x),
      'mesi', (select coalesce(jsonb_agg(jsonb_build_object(
                  'mese', r.m, 'cash', r.cash, 'nuovi', r.nuovi, 'attivi', r.attivi, 'usciti', r.usciti,
                  'churn', round(public.rapporto(r.usciti, r.attivi), 4),
                  'finito', r.m <= v_finito, 'definitivo', r.definitivo) order by r.m desc), '[]'::jsonb)
                from (select * from righe order by m desc limit 36) r))
    into v_risposta;

  return v_risposta || jsonb_build_object(
    'media_delta', round(public.rapporto(
      (v_risposta ->> 'media_mese')::numeric - (v_risposta ->> 'media_prima')::numeric,
      abs((v_risposta ->> 'media_prima')::numeric)), 4));
end;
$$;
revoke all on function public.andamento_interno(date) from public, anon, authenticated;
comment on function public.andamento_interno(date) is
  'The trend of the business up to a day (27/12/2026): average cash per month over the last 12 finished months and per year, active clients, churn, average value of a client, and every month. Internal: read it through andamento_business() or recap_mese().';

create or replace function public.andamento_business(p_fino date default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() or public.da_client_oauth() then
    raise exception 'L''andamento del business lo vede l''admin' using errcode = '42501';
  end if;
  return public.andamento_interno(p_fino);
end;
$$;
revoke all on function public.andamento_business(date) from public, anon;
grant execute on function public.andamento_business(date) to authenticated;
comment on function public.andamento_business(date) is
  'Average cash per month, active clients, churn and value of a client (andamento_interno). Admin only, never an OAuth token.';

-- ---------------------------------------------------------------------------
-- 2. The recap of the business coach: the whole cash
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.recap_mese(p_mese date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_ruolo public.app_role := public.current_role();
  v_da date;
  v_a date;
  v_prec_da date;
  v_prec_a date;
  v_base jsonb;
  v_riepilogo jsonb;
  v_riepilogo_prec jsonb;
  v_giorni jsonb;
  v_totali jsonb;
  v_cash jsonb;
  v_cash_prec jsonb;
begin
  -- the active admin and business coach, from the app; never a Claude token, never another role
  if public.da_client_oauth() or v_ruolo is null or v_ruolo not in ('admin', 'business_coach') then
    raise exception 'Il recap vendite lo leggono l''admin e il business coach.' using errcode = '42501';
  end if;
  if p_mese is null then
    raise exception 'Mese non valido' using errcode = '22023';
  end if;

  v_da := date_trunc('month', p_mese)::date;
  v_a := ((v_da + interval '1 month')::date - 1);
  v_prec_da := (v_da - interval '1 month')::date;
  v_prec_a := v_da - 1;

  -- the tiles: the recap of 1.58.0 on the whole month (it raises and lowers the flag itself)
  v_base := public.recap_sales(v_da, v_a);

  -- the ratio boxes of the Excel, with the official definitions (section 9)
  perform set_config('alpha.recap_sales', 'on', true);

  select jsonb_build_object(
      'dm_totali', m.dm_totali,
      'conversazioni', m.conversazioni,
      'call_proposte', m.call_proposte,
      'call_prenotate', m.call_prenotate,
      'call_svolte', m.call_svolte,
      'no_show', m.no_show,
      'qualificate', m.qualificate,
      'chiuse', m.chiuse,
      'vendite_nuove', m.nuovi_clienti,
      'tasso_conversazione', m.tasso_conversazione,
      'tasso_prenotazione', m.tasso_prenotazione,
      'tasso_dm_qualificate', public.rapporto(m.qualificate, m.dm_totali),
      'dm_per_call', m.dm_per_call,
      'show_rate', m.show_rate,
      'tasso_qualificazione', m.tasso_qualificazione,
      'close_rate', m.close_rate,
      'close_rate_qualificate', m.close_rate_qualificate,
      'cash_nuovi_clienti', m.cash_nuovi_clienti,
      'revenue_nuovi', m.revenue_nuovi,
      'cash_per_dm', m.cash_per_dm,
      'revenue_per_dm', m.revenue_per_dm,
      'cash_per_call_svolta', m.cash_per_call_svolta,
      'valore_medio_nuovo', m.valore_medio_nuovo,
      'cash_medio_chiusura', public.rapporto(m.cash_nuovi_clienti, m.chiuse))
    into v_riepilogo
  from public.metriche_periodo(v_da, v_a) m;

  select jsonb_build_object(
      'dm_totali', m.dm_totali,
      'conversazioni', m.conversazioni,
      'call_proposte', m.call_proposte,
      'call_prenotate', m.call_prenotate,
      'call_svolte', m.call_svolte,
      'no_show', m.no_show,
      'qualificate', m.qualificate,
      'chiuse', m.chiuse,
      'vendite_nuove', m.nuovi_clienti,
      'tasso_conversazione', m.tasso_conversazione,
      'tasso_prenotazione', m.tasso_prenotazione,
      'tasso_dm_qualificate', public.rapporto(m.qualificate, m.dm_totali),
      'dm_per_call', m.dm_per_call,
      'show_rate', m.show_rate,
      'tasso_qualificazione', m.tasso_qualificazione,
      'close_rate', m.close_rate,
      'close_rate_qualificate', m.close_rate_qualificate,
      'cash_nuovi_clienti', m.cash_nuovi_clienti,
      'revenue_nuovi', m.revenue_nuovi,
      'cash_per_dm', m.cash_per_dm,
      'revenue_per_dm', m.revenue_per_dm,
      'cash_per_call_svolta', m.cash_per_call_svolta,
      'valore_medio_nuovo', m.valore_medio_nuovo,
      'cash_medio_chiusura', public.rapporto(m.cash_nuovi_clienti, m.chiuse))
    into v_riepilogo_prec
  from public.metriche_periodo(v_prec_da, v_prec_a) m;

  -- the whole cash of the month in the four parts of the Panoramica (27/12/2026)
  select jsonb_build_object(
      'cash_incassato', m.cash_incassato,
      'cash_nuovi_clienti', m.cash_nuovi_clienti,
      'cash_rate_precedenti', m.cash_rate_precedenti,
      'cash_rinnovo', m.cash_rinnovo,
      'cash_upsell', m.cash_upsell,
      'revenue_firmata', m.revenue_firmata,
      'nuovi_clienti', m.nuovi_clienti,
      'rinnovi', m.rinnovi)
    into v_cash
  from public.metriche_periodo(v_da, v_a) m;

  select jsonb_build_object(
      'cash_incassato', m.cash_incassato,
      'cash_nuovi_clienti', m.cash_nuovi_clienti,
      'cash_rate_precedenti', m.cash_rate_precedenti,
      'cash_rinnovo', m.cash_rinnovo,
      'cash_upsell', m.cash_upsell,
      'revenue_firmata', m.revenue_firmata,
      'nuovi_clienti', m.nuovi_clienti,
      'rinnovi', m.rinnovi)
    into v_cash_prec
  from public.metriche_periodo(v_prec_da, v_prec_a) m;

  perform set_config('alpha.recap_sales', '', true);

  -- every day of the month: the setter half and the closer half of the Excel row
  with giorni as (
    select g::date as giorno
    from generate_series(v_da::timestamp, v_a::timestamp, interval '1 day') as g
  ),
  report as (
    select r.data as giorno,
           sum(r.dm_outbound) as dm_out,
           sum(r.dm_inbound) as dm_in,
           sum(r.follow_up) as fup,
           sum(r.conversazioni) as conv,
           sum(r.call_proposte) as proposte,
           sum(r.discovery_prenotate + r.strategy_prenotate) as prenotate
    from public.setter_daily_reports r
    where r.data between v_da and v_a
    group by r.data
  ),
  -- the calls booked that day, by the lead's source, as metriche_setting (never a follow-up call)
  prenotazioni as (
    select (c.created_at at time zone 'Europe/Rome')::date as giorno,
           count(*) filter (where l.fonte = 'dm_inbound') as da_in,
           count(*) filter (where l.fonte = 'dm_outbound') as da_out
    from public.calls c
    join public.leads l on l.id = c.lead_id
    where (c.created_at at time zone 'Europe/Rome')::date between v_da and v_a
      and c.setter_id is not null
      and not c.di_follow_up
    group by 1
  ),
  -- the closer's day, as giornate_closer for every closer
  chiamate as (
    select (c.programmata_il at time zone 'Europe/Rome')::date as giorno,
           count(*) filter (where c.stato = 'svolta') as svolte,
           count(*) filter (where c.stato = 'svolta' and c.qualificata) as qualif,
           count(*) filter (where c.stato = 'no_show') as noshow,
           count(*) filter (where c.stato = 'svolta' and c.esito = 'follow_up') as followup,
           count(*) filter (where c.stato = 'cancellata') as cancellate,
           count(*) filter (where c.stato = 'riprogrammata') as attesa,
           count(*) filter (where c.esito = 'chiusa') as chiuse
    from public.calls c
    where (c.programmata_il at time zone 'Europe/Rome')::date between v_da and v_a
    group by 1
  ),
  -- every payment of the day, refunds included, so the days add up to the cash of the month
  incassi as (
    select p.incassato_il as giorno, sum(p.importo_incassato) as cash
    from public.payments p
    where p.stato in ('incassata', 'rimborsata')
      and p.incassato_il between v_da and v_a
    group by 1
  ),
  firmate as (
    select s.data_vendita as giorno, sum(s.valore_contratto) as revenue
    from public.sales s
    where s.tipo = 'nuovo'
      and s.data_vendita between v_da and v_a
    group by 1
  ),
  righe as (
    select
      g.giorno,
      coalesce(r.dm_out, 0)::bigint as dm_outbound,
      coalesce(r.dm_in, 0)::bigint as dm_inbound,
      coalesce(r.fup, 0)::bigint as follow_up,
      (coalesce(r.dm_out, 0) + coalesce(r.dm_in, 0) + coalesce(r.fup, 0))::bigint as dm_totali,
      coalesce(r.conv, 0)::bigint as conversazioni,
      coalesce(r.proposte, 0)::bigint as call_proposte,
      coalesce(pg.prenotate, 0)::bigint as call_prenotate,
      coalesce(p.da_in, 0)::bigint as prenotate_inbound,
      coalesce(p.da_out, 0)::bigint as prenotate_outbound,
      coalesce(ch.svolte, 0)::bigint as call_svolte,
      coalesce(ch.qualif, 0)::bigint as qualificate,
      coalesce(ch.noshow, 0)::bigint as no_show,
      coalesce(ch.followup, 0)::bigint as call_follow_up,
      coalesce(ch.cancellate, 0)::bigint as cancellate,
      coalesce(ch.attesa, 0)::bigint as in_attesa,
      coalesce(ch.chiuse, 0)::bigint as chiuse,
      coalesce(i.cash, 0)::numeric(12, 2) as cash,
      coalesce(f.revenue, 0)::numeric(12, 2) as revenue
    from giorni g
    left join report r on r.giorno = g.giorno
    -- the booked calls: the calendar from the day it covers, the reports before (1.76.0)
    left join public.prenotate_giorni_interne(v_da, v_a) pg on pg.giorno = g.giorno
    left join prenotazioni p on p.giorno = g.giorno
    left join chiamate ch on ch.giorno = g.giorno
    left join incassi i on i.giorno = g.giorno
    left join firmate f on f.giorno = g.giorno
  )
  select
    coalesce(jsonb_agg(jsonb_build_object(
        'giorno', x.giorno,
        'dm_outbound', x.dm_outbound,
        'dm_inbound', x.dm_inbound,
        'follow_up', x.follow_up,
        'dm_totali', x.dm_totali,
        'conversazioni', x.conversazioni,
        'call_proposte', x.call_proposte,
        'call_prenotate', x.call_prenotate,
        'prenotate_inbound', x.prenotate_inbound,
        'prenotate_outbound', x.prenotate_outbound,
        'call_svolte', x.call_svolte,
        'qualificate', x.qualificate,
        'no_show', x.no_show,
        'call_follow_up', x.call_follow_up,
        'cancellate', x.cancellate,
        'in_attesa', x.in_attesa,
        'chiuse', x.chiuse,
        'cash', x.cash,
        'revenue', x.revenue,
        'show_rate', public.rapporto(x.call_svolte, x.call_svolte + x.no_show),
        'close_rate', public.rapporto(x.chiuse, x.call_svolte)
      ) order by x.giorno), '[]'::jsonb),
    jsonb_build_object(
      'dm_outbound', coalesce(sum(x.dm_outbound), 0),
      'dm_inbound', coalesce(sum(x.dm_inbound), 0),
      'follow_up', coalesce(sum(x.follow_up), 0),
      'dm_totali', coalesce(sum(x.dm_totali), 0),
      'conversazioni', coalesce(sum(x.conversazioni), 0),
      'call_proposte', coalesce(sum(x.call_proposte), 0),
      'call_prenotate', coalesce(sum(x.call_prenotate), 0),
      'prenotate_inbound', coalesce(sum(x.prenotate_inbound), 0),
      'prenotate_outbound', coalesce(sum(x.prenotate_outbound), 0),
      'call_svolte', coalesce(sum(x.call_svolte), 0),
      'qualificate', coalesce(sum(x.qualificate), 0),
      'no_show', coalesce(sum(x.no_show), 0),
      'call_follow_up', coalesce(sum(x.call_follow_up), 0),
      'cancellate', coalesce(sum(x.cancellate), 0),
      'in_attesa', coalesce(sum(x.in_attesa), 0),
      'chiuse', coalesce(sum(x.chiuse), 0),
      'cash', coalesce(sum(x.cash), 0)::numeric(12, 2),
      'revenue', coalesce(sum(x.revenue), 0)::numeric(12, 2),
      'show_rate', public.rapporto(sum(x.call_svolte), sum(x.call_svolte) + sum(x.no_show)),
      'close_rate', public.rapporto(sum(x.chiuse), sum(x.call_svolte)))
    into v_giorni, v_totali
  from righe x;

  return jsonb_build_object(
    'mese', v_da,
    'da', v_da,
    'a', v_a,
    'oggi', public.oggi(),
    'precedente_da', v_prec_da,
    'precedente_a', v_prec_a,
    'valori', v_base -> 'valori',
    'precedenti', v_base -> 'precedenti',
    'delta', v_base -> 'delta',
    'riepilogo', v_riepilogo,
    'riepilogo_precedente', v_riepilogo_prec,
    'cash', v_cash,
    'cash_precedente', v_cash_prec,
    'cash_delta', (
      select jsonb_object_agg(k, round(public.rapporto((v_cash ->> k)::numeric - (v_cash_prec ->> k)::numeric,
                                                       abs((v_cash_prec ->> k)::numeric)), 4))
      from jsonb_object_keys(v_cash) as k
    ),
    -- the monthly average, the active clients and the churn, as the Panoramica shows them
    'andamento', public.andamento_interno(v_a),
    'giorni', v_giorni,
    'totali', v_totali
  );
end;
$function$;

comment on function public.recap_mese(date) is
  'The sales recap of one month for the business coach and the admin (1.59.0, the whole cash from 27/12/2026): the tiles of recap_sales, the cash of the month in the four parts of metriche_periodo, the trend (andamento_interno), the ratio boxes, every day of the month (its cash is every payment of the day) and the totals of the days. 42501 for every other role, a deactivated account, no session and every Claude token. Never a name or a row per person.';

-- ---------------------------------------------------------------------------
-- 3. The comment of the day is optional
-- ---------------------------------------------------------------------------
create or replace function public.commento_da_scrivere(
  p_data date, p_dm_outbound integer, p_dm_inbound integer, p_follow_up integer, p_conversazioni integer,
  p_lead_in_target public.quota_in_target, p_qualita_conversazioni public.qualita_conversazioni, p_cosa_frenava text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  -- required from 08/10/2026 to 27/12/2026, optional since then: the setter's day is his numbers
  select false;
$$;

-- ---------------------------------------------------------------------------
-- 4. The jobs that called Claude stop
-- ---------------------------------------------------------------------------
select cron.unschedule(j.jobid) from cron.job j where j.jobname in ('insight-tick', 'marketing-tick', 'call-tick');
update public.insight_impostazioni set attivo = false where attivo;
update public.marketing_lavori_stato set automatiche = false where automatiche;
update public.call_lavori_stato set analisi_attive = false where analisi_attive;
