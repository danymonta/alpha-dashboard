-- The trend of the business (27/12/2026, 20261227100000): the average cash per month counts only the finished
-- months, a client who renews within 30 days did not leave, an end of the last 30 days counts only when the
-- client is closed, and only the admin reads it.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path to extensions, public;

select plan(17);

create or replace function pg_temp.codice(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return 'ok'; exception when others then return sqlstate; end; $$;

-- only these sales, for numbers known by heart
delete from public.sales;

-- a month in the middle of its life: the 1st of this month
create temp table m as select date_trunc('month', public.oggi())::date as m0;
grant select on m to public;

insert into public.clients (id, nome, cognome) values
  ('a1230000-0000-4000-8000-00000000000a', 'Aldo', 'Uscito'),
  ('a1230000-0000-4000-8000-00000000000b', 'Bruno', 'Rinnova'),
  ('a1230000-0000-4000-8000-00000000000c', 'Carlo', 'Appena Finito'),
  ('a1230000-0000-4000-8000-00000000000d', 'Dario', 'Solo Upsell');

insert into public.sales (id, client_id, prodotto_personalizzato, tipo, data_vendita, data_inizio, data_fine, valore_contratto, numero_rate)
select x.id::uuid, x.cliente::uuid, 'Percorso di prova', x.tipo::public.sale_type, x.inizio, x.inizio, x.fine, x.valore, 1
from m, lateral (values
  -- left: ended on the 11th of three months ago, nothing after
  ('a1230000-0000-4000-8000-0000000000a1', 'a1230000-0000-4000-8000-00000000000a', 'nuovo', (m0 - interval '5 months')::date, (m0 - interval '3 months')::date + 10, 300),
  -- renewed 15 days later: he never left
  ('a1230000-0000-4000-8000-0000000000b1', 'a1230000-0000-4000-8000-00000000000b', 'nuovo', (m0 - interval '5 months')::date, (m0 - interval '3 months')::date + 10, 600),
  ('a1230000-0000-4000-8000-0000000000b2', 'a1230000-0000-4000-8000-00000000000b', 'rinnovo', (m0 - interval '3 months')::date + 15, m0 + 60, 400),
  -- ended yesterday: he may still renew
  ('a1230000-0000-4000-8000-0000000000c1', 'a1230000-0000-4000-8000-00000000000c', 'nuovo', (m0 - interval '2 months')::date, public.oggi() - 1, 500),
  -- an upsell alone never makes a client active
  ('a1230000-0000-4000-8000-0000000000d1', 'a1230000-0000-4000-8000-00000000000d', 'upsell', (m0 - interval '1 month')::date, m0 + 60, 100)
) as x(id, cliente, tipo, inizio, fine, valore);

update public.payments p
set stato = 'incassata', incassato_il = s.data_inizio, importo_incassato = p.importo_previsto
from public.sales s
where s.id = p.sale_id and s.tipo <> 'upsell';

create temp table a as select public.andamento_interno(null) as dati;

select is((select count(*)::integer from a, jsonb_array_elements(dati -> 'mesi')), 6, 'dal primo incasso a oggi, un mese per riga');
select is((select (dati ->> 'media_mesi')::integer from a), 5, 'la media conta solo i mesi finiti');
select is((select (dati ->> 'media_mese')::numeric from a), 360.00, 'la media: 1.800 euro in 5 mesi finiti');
select is((select dati ->> 'media_prima' from a), null, 'senza 12 mesi prima il confronto non c''è');
select is((select dati ->> 'media_delta' from a), null, 'e nemmeno la variazione');
select is(
  (select sum((y ->> 'totale')::numeric) from a, jsonb_array_elements(dati -> 'anni') y), 1800.00,
  'gli anni sommano a tutto l''incassato');
select is((select (dati ->> 'clienti_attivi')::integer from a), 1, 'attivo oggi: solo chi ha rinnovato, mai chi ha solo un upsell');
select is((select (dati ->> 'valore_cliente')::numeric from a), 600.00, 'il valore di un cliente: l''incassato diviso chi ha pagato');

create temp table r as
select (x ->> 'mese')::date as mese, (x ->> 'attivi')::integer as attivi, (x ->> 'usciti')::integer as usciti,
       (x ->> 'churn')::numeric as churn, (x ->> 'definitivo')::boolean as definitivo, (x ->> 'finito')::boolean as finito
from a, jsonb_array_elements(dati -> 'mesi') x;

select is((select array[attivi, usciti] from r, m where mese = (m0 - interval '3 months')::date), array[2, 1],
  'tre mesi fa: due attivi il primo del mese, uno è uscito e quello che ha rinnovato no');
select is((select churn from r, m where mese = (m0 - interval '3 months')::date), 0.5000, 'churn: 1 su 2');
select is((select sum(usciti)::integer from r, m where mese <> (m0 - interval '3 months')::date), 0,
  'chi ha finito ieri non è ancora uscito');
select is((select finito from r, m where mese = m0), false, 'il mese in corso non è finito');
select is(
  (select (dati ->> 'churn_medio')::numeric from a),
  (select round(public.rapporto(sum(usciti), sum(attivi)), 4) from r where definitivo),
  'il churn medio: gli usciti sugli attivi dei mesi definitivi');

-- closed with «Non rinnova»: he left at once, in the month his programme ended
insert into public.clienti_chiusure (client_id, chiuso_il) values ('a1230000-0000-4000-8000-00000000000c', public.oggi());
select is(
  (select (x ->> 'usciti')::integer from jsonb_array_elements(public.andamento_interno(null) -> 'mesi') x
   where (x ->> 'mese')::date = date_trunc('month', public.oggi() - 1)::date), 1,
  'chiuso con «Non rinnova»: è uscito subito');

-- who reads it
set local role authenticated;
set local request.jwt.claims to '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}';
select is(pg_temp.codice('select public.andamento_business(null)'), 'ok', 'lo legge l''admin');
set local request.jwt.claims to '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}';
select is(pg_temp.codice('select public.andamento_business(null)'), '42501', 'il setter no');
select is(pg_temp.codice('select public.andamento_interno(null)'), '42501', 'e la funzione interna nessuna sessione');

select * from finish();
rollback;
