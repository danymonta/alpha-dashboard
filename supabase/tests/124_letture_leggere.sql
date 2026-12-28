-- The admin's reads that read as their owner (1.100.1): the same rows as the views under his row policies,
-- nothing for everyone else; clienti_conteggi() counts what Clienti shows.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path to extensions, public;

select plan(9);

create function pg_temp.entra(p_id text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;
create function pg_temp.codice(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate;
end;
$$;

select is(
  (select coalesce(string_agg(p.proname::text, ', ' order by p.proname::text), '')
   from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.prolang = (select oid from pg_language where lanname = 'plpgsql')
     and p.proname in ('metriche_periodo', 'metriche_setting', 'cash_mensile', 'da_incassare', 'previsione_cassa',
       'avanzamento_obiettivi', 'metriche_per_fonte', 'oggi_team', 'clienti_elenco', 'provvigioni_riepilogo', 'provvigioni_per_vendita')
     -- the first statement of the body is the check
     and p.prosrc !~ 'begin\s+if not public\.legge_come_admin\(\) then\s+raise exception'),
  '', 'ogni lettura comincia dal controllo del ruolo');

select pg_temp.entra('11111111-1111-4111-8111-111111111111');
select results_eq(
  $$ select stato, clienti, con_percorso from public.clienti_conteggi() $$,
  $$ select stato, count(*)::integer, count(*) filter (where numero_vendite > 0)::integer from public.v_client_status group by 1 order by 1 $$,
  'admin: i conteggi sono quelli degli stati');
select is((select sum(con_percorso)::bigint from public.clienti_conteggi()), (select count(*) from public.clienti_elenco()),
  'admin: con un percorso, quanti ne elenca clienti_elenco');
select is((select sum(totale) from public.da_incassare()),
  (select sum(importo_previsto)::numeric(12, 2) from public.payments where stato = 'prevista'),
  'admin: il da incassare è la somma delle rate previste');
reset role;

select pg_temp.entra('22222222-2222-4222-8222-222222222222');
select is(array[pg_temp.codice('select * from public.clienti_conteggi()'), pg_temp.codice('select * from public.clienti_elenco()'),
    pg_temp.codice('select * from public.metriche_periodo(public.oggi(), public.oggi())'), pg_temp.codice('select * from public.da_incassare()'),
    pg_temp.codice('select * from public.provvigioni_riepilogo()'), pg_temp.codice('select * from public.oggi_team()')],
  array_fill('42501'::text, array[6]), 'il setter non legge niente');
reset role;
select pg_temp.entra('33333333-3333-4333-8333-333333333333');
select is(array[pg_temp.codice('select * from public.clienti_conteggi()'), pg_temp.codice('select * from public.clienti_elenco()'),
    pg_temp.codice('select * from public.metriche_periodo(public.oggi(), public.oggi())'), pg_temp.codice('select * from public.da_incassare()'),
    pg_temp.codice('select * from public.provvigioni_riepilogo()'), pg_temp.codice('select * from public.cash_mensile()')],
  array_fill('42501'::text, array[6]), 'il closer non legge niente');
reset role;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true), set_config('role', 'authenticated', true);
select is(pg_temp.codice('select * from public.clienti_elenco()'), '42501', 'senza persona: niente');
reset role;
update public.profiles set attivo = false where id = '11111111-1111-4111-8111-111111111111';
select pg_temp.entra('11111111-1111-4111-8111-111111111111');
select is(array[pg_temp.codice('select * from public.clienti_conteggi()'), pg_temp.codice('select * from public.clienti_elenco()')],
  array['42501', '42501'], 'un admin disattivato: niente');
reset role;
select is(has_function_privilege('anon', 'public.clienti_conteggi()', 'execute'), false, 'chi non è entrato non conta i clienti');

select * from finish();
rollback;
