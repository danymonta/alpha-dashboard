-- Fast reads (1.99.0, 20261227090000_letture_veloci.sql): the read policies evaluate their functions
-- once per statement. Checked here: who reads what has not changed (the projects area, row by row,
-- against pm_puo_vedere and pm_puo_gestire, for every kind of person), and no policy goes back to
-- calling a function without arguments once per row.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path to extensions, public;

select plan(10);

-- Seed: admin 1111, setter 2222. A manager with one project, an employee with another, a manager
-- deactivated, one in no project.
create temp table persone (chi text primary key, id uuid, livello public.pm_livello, attivo boolean);
insert into persone values
  ('admin', '11111111-1111-4111-8111-111111111111', 'admin', true),
  ('manager', '7a122000-0000-4000-8000-000000000001', 'manager', true),
  ('employee', '7a122000-0000-4000-8000-000000000002', 'employee', true),
  ('disattivato', '7a122000-0000-4000-8000-000000000003', 'manager', false),
  ('senza progetti', '7a122000-0000-4000-8000-000000000004', 'manager', true);
insert into public.invites (email, ruolo)
select 'p' || right(id::text, 1) || '@letture.test', 'coach' from persone where chi <> 'admin';
insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated',
       'p' || right(id::text, 1) || '@letture.test', '{}', jsonb_build_object('full_name', chi), now(), now()
from persone where chi <> 'admin';
update public.profiles p set livello_pm = x.livello from persone x where x.id = p.id and x.chi <> 'admin';

create temp table prog as
select id, row_number() over (order by created_at, id) as n from public.pm_progetti;
insert into public.pm_membri (progetto_id, profile_id)
select g.id, x.id from prog g join persone x on (x.chi in ('manager', 'disattivato') and g.n = 1) or (x.chi = 'employee' and g.n = 2)
on conflict do nothing;
update public.profiles p set attivo = x.attivo from persone x where x.id = p.id and x.chi <> 'admin';
insert into public.pm_tempo (progetto_id, profile_id, data, minuti)
select g.id, '11111111-1111-4111-8111-111111111111', public.oggi(), 30 from prog g where g.n in (1, 2);
insert into public.pm_note (progetto_id, autore_id, data, testo)
select g.id, '11111111-1111-4111-8111-111111111111', public.oggi(), 'Nota di prova' from prog g where g.n in (1, 2);
grant select on persone to authenticated;

-- what each person reads, and what the functions of always say row by row
create temp table letto (chi text, cosa text, righe bigint, attese bigint);
create function pg_temp.confronta() returns void language plpgsql as $$
declare
  p record;
  t record;
  v_righe bigint;
  v_attese bigint;
begin
  for p in select * from persone loop
    perform set_config('request.jwt.claims', json_build_object('sub', p.id, 'role', 'authenticated')::text, true);
    for t in
      select * from (values
        ('pm_progetti', 'public.pm_puo_vedere(x.id)'),
        ('pm_membri', 'public.pm_puo_vedere(x.progetto_id)'),
        ('pm_tasklist', 'public.pm_puo_vedere(x.progetto_id)'),
        ('pm_task', 'public.pm_puo_vedere(x.progetto_id)'),
        ('pm_note', 'public.pm_puo_vedere(x.progetto_id)'),
        ('pm_tempo', '(x.profile_id = auth.uid() or (x.minuti is not null and public.pm_puo_gestire(x.progetto_id)))')
      ) as v(tabella, regola)
    loop
      -- the owner reads every row: the rule is applied by hand
      execute format('select count(*) from public.%I x where %s', t.tabella, t.regola) into v_attese;
      set local role authenticated;
      execute format('select count(*) from public.%I x', t.tabella) into v_righe;
      reset role;
      insert into letto values (p.chi, t.tabella, v_righe, v_attese);
    end loop;
  end loop;
end $$;
select pg_temp.confronta();

select is((select count(*) from letto), 30::bigint, 'cinque persone, sei tabelle');
select is_empty($$ select chi, cosa, righe, attese from letto where righe <> attese $$,
  'ognuno legge le righe di prima, né una in più né una in meno');
select ok((select bool_and(righe > 0) from letto where chi = 'admin'), 'l’admin legge tutto');
select ok((select bool_and(righe > 0) from letto where chi in ('manager', 'employee') and cosa in ('pm_progetti', 'pm_membri', 'pm_task', 'pm_note')),
  'manager ed employee leggono il loro progetto');
select is((select sum(righe) from letto where chi in ('disattivato', 'senza progetti')), 0::numeric,
  'un account disattivato e chi non è in nessun progetto non leggono niente');
select ok((select righe from letto where chi = 'manager' and cosa = 'pm_tempo') > 0
      and (select righe from letto where chi = 'employee' and cosa = 'pm_tempo') = 0,
  'il tempo degli altri lo legge chi gestisce il progetto, mai un employee');

-- the function itself
select set_config('request.jwt.claims', '{"sub":"7a122000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select is(cardinality(public.pm_progetti_miei()), 1, 'pm_progetti_miei: i progetti di cui è membro');
select is(cardinality(public.pm_progetti_miei(true)), 0, 'con true solo un manager ne ha');
select ok(not has_function_privilege('anon', 'public.pm_progetti_miei(boolean)', 'execute'), 'anon non la chiama');

-- a function without arguments in a policy is written `(select public.f())`: called bare it runs once
-- per row, and 337 tasks took three seconds in production
select is(
  (select coalesce(string_agg(tablename || '.' || policyname, ', ' order by tablename, policyname), '')
   from pg_policies
   where schemaname = 'public'
     and regexp_replace(coalesce(qual, '') || ' ' || coalesce(with_check, ''),
           '\( SELECT ([a-z_]+\.)?"?[a-z_]+"?\(\) AS "?[a-z_]+"?\)', '', 'g')
         ~ '(is_admin|"current_role"|legge_come_admin|vede_marketing|insight_puo_leggere|pm_livello_corrente|oggi|uid|da_client_oauth|pm_progetti_miei)\(\)'),
  '',
  'nessuna policy chiama una funzione senza argomenti a ogni riga'
);

select * from finish();
rollback;
