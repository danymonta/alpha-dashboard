-- La classifica degli allievi (1.93.0, 20261213090000_classifica_allievi.sql): the admin replaces a month with
-- classifica_aggiorna (from Claude, with the numbers of CoachPlus, or from a web session) and reads it back.
-- Since 1.101.0 (20261229090000) a finished week is written, planned and done, and the database gives streak,
-- points and month. Checked here: two of two is worth four of four, the streak, only the fields of the list enter
-- (never weight, measures, photos, notes or answers), the week is replaced, the excluded are skipped and removed, the filter admits only the admin's two paths, Claude's
-- token deletes nothing directly and never reads the excluded, every other role gets nothing.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path to extensions, public;

select plan(44);

-- Fixtures (as postgres). Seed: admin 1111, setter 2222, closer 3333.
insert into auth.oauth_clients (id, client_name, registration_type, client_type, redirect_uris,
  grant_types, token_endpoint_auth_method, deleted_at)
values ('9c000000-0000-4000-8000-000000000121', 'Claude', 'manual', 'public',
  'https://claude.ai/api/mcp/auth_callback', 'authorization_code,refresh_token', 'none', null);
insert into auth.sessions (id, user_id, created_at, updated_at, aal, oauth_client_id, not_after)
values
  ('9e121000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', now(), now(), 'aal1',
   '9c000000-0000-4000-8000-000000000121', null),
  ('9e121000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222', now(), now(), 'aal1',
   '9c000000-0000-4000-8000-000000000121', null);
insert into public.classifica_esclusi (coachplus_client_id, nota) values (999, 'Account di prova del coach');

create or replace function pg_temp.web(p_utente uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_utente, 'role', 'authenticated')::text, true);
  perform set_config('alpha.mcp_filtro', '', true);
  perform set_config('request.path', '', true);
  set local role authenticated;
end;
$$;

create or replace function pg_temp.come(p_utente uuid, p_sessione uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', p_utente, 'role', 'authenticated', 'client_id', '9c000000-0000-4000-8000-000000000121',
    'session_id', p_sessione)::text, true);
  perform set_config('alpha.mcp_filtro', '', true);
  perform set_config('request.path', '', true);
  set local role authenticated;
end;
$$;

create or replace function pg_temp.filtro(p_percorso text, p_metodo text) returns text language plpgsql as $$
begin
  perform set_config('alpha.mcp_filtro', '', true);
  perform set_config('request.path', p_percorso, true);
  perform set_config('request.method', p_metodo, true);
  perform set_config('request.headers', '{}', true);
  begin
    perform public.mcp_filtro_richiesta();
    return 'passa';
  exception when others then
    return sqlstate;
  end;
end;
$$;

create or replace function pg_temp.righe(p_sql text) returns integer language plpgsql as $$
declare n integer;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Claude's token of the admin: the filter, the write, the read
-- ---------------------------------------------------------------------------
select pg_temp.come('11111111-1111-4111-8111-111111111111', '9e121000-0000-4000-8000-000000000001');
select is(pg_temp.filtro('/classifica_mensile', 'GET'), 'passa', 'admin da Claude: GET della classifica');
select is(pg_temp.filtro('/rpc/classifica_aggiorna', 'POST'), 'passa', 'admin da Claude: aggiorna_classifica');
select is(pg_temp.filtro('/classifica_mensile', 'DELETE'), '42501', 'admin da Claude: mai DELETE');
select is(pg_temp.filtro('/classifica_mensile', 'POST'), '42501', 'admin da Claude: mai un POST diretto');
select is(pg_temp.filtro('/classifica_mensile', 'PATCH'), '42501', 'admin da Claude: mai PATCH');
select is(pg_temp.filtro('/classifica_esclusi', 'GET'), '42501', 'admin da Claude: gli esclusi mai');

select pg_temp.filtro('/rpc/classifica_aggiorna', 'POST');
select is(
  public.classifica_aggiorna('2026-11-30', '[
    {"coachplus_client_id": 101, "nome_visualizzato": "Due D.", "previsti": 2, "fatti": 2, "giornalieri": 7},
    {"coachplus_client_id": 102, "nome_visualizzato": "Quattro Q.", "previsti": 4, "fatti": 4, "giornalieri": 7},
    {"coachplus_client_id": 103, "nome_visualizzato": "Meta M.", "previsti": 4, "fatti": 2, "giornalieri": 0},
    {"coachplus_client_id": 104, "nome_visualizzato": "Fermo F.", "previsti": 3, "fatti": 0, "giornalieri": 0},
    {"coachplus_client_id": 999, "nome_visualizzato": "Prova C.", "previsti": 1, "fatti": 1, "giornalieri": 1}
  ]') - 'aggiornato_il',
  '{"settimana": "2026-11-30", "mese": "2026-12", "salvate": 4, "escluse": 1, "in_classifica": 3}'::jsonb,
  'aggiorna: salva la settimana, salta l''escluso, chi ha zero punti non entra'
);
select pg_temp.filtro('/classifica_mensile', 'GET');
select results_eq(
  $$ select nome_visualizzato, allenamenti, previsti, tracciamenti, giorni, settimane_complete, settimane, serie, punti::int
     from public.classifica_mensile where mese = '2026-12-01' order by punti desc, nome_visualizzato $$,
  $$ values ('Due D.'::text, 2, 2, 7, 7, 1, 1, 1, 100), ('Quattro Q.', 4, 4, 7, 7, 1, 1, 1, 100), ('Meta M.', 2, 4, 0, 7, 0, 1, 0, 35) $$,
  'due su due vale quanto quattro su quattro'
);
select pg_temp.filtro('/rpc/classifica_aggiorna', 'POST');
select public.classifica_aggiorna('2026-12-07', '[
    {"coachplus_client_id": 101, "nome_visualizzato": "Due D.", "previsti": 2, "fatti": 5, "giornalieri": 7},
    {"coachplus_client_id": 102, "nome_visualizzato": "Quattro Q.", "previsti": 4, "fatti": 2, "giornalieri": 0},
    {"coachplus_client_id": 103, "nome_visualizzato": "Meta M.", "previsti": 4, "fatti": 4, "giornalieri": 0}]');
select public.classifica_aggiorna('2026-12-14', '[
    {"coachplus_client_id": 101, "nome_visualizzato": "Due D.", "previsti": 2, "fatti": 0, "giornalieri": 0},
    {"coachplus_client_id": 102, "nome_visualizzato": "Quattro Q.", "previsti": 4, "fatti": 4, "giornalieri": 0},
    {"coachplus_client_id": 104, "nome_visualizzato": "Fermo F.", "previsti": 3, "fatti": 1, "giornalieri": 0}]');
select pg_temp.filtro('/classifica_mensile', 'GET');
select results_eq(
  $$ select nome_visualizzato, allenamenti, previsti, settimane, serie, punti::int
     from public.classifica_mensile where mese = '2026-12-01' order by punti desc $$,
  $$ values ('Quattro Q.'::text, 10, 12, 3, 2, 215), ('Due D.', 4, 6, 3, 0, 210), ('Meta M.', 6, 8, 2, 1, 105), ('Fermo F.', 1, 6, 2, 0, 23) $$,
  'la serie: la settimana dopo una piena vale 10 in più, a metà resta ferma, sotto la metà riparte, gli allenamenti in più non contano'
);
select pg_temp.filtro('/rpc/classifica_aggiorna', 'POST');
select is(
  (public.classifica_aggiorna('2026-12-07', '[
    {"coachplus_client_id": 101, "nome_visualizzato": "Due D.", "fatti": 1, "giornalieri": 7}
  ]') ->> 'salvate')::int,
  1,
  'la settimana riscritta: i previsti già salvati restano, chi non è nella lista ne esce'
);
select pg_temp.filtro('/classifica_mensile', 'GET');
select results_eq(
  $$ select nome_visualizzato, allenamenti, previsti, punti::int from public.classifica_mensile
     where mese = '2026-12-01' and coachplus_client_id in (101, 103) order by 1 $$,
  $$ values ('Due D.'::text, 3, 6, 165), ('Meta M.', 2, 4, 35) $$,
  'il mese si ricalcola dalle settimane'
);
select pg_temp.filtro('/rpc/classifica_aggiorna', 'POST');
select throws_ok(
  $$ select public.classifica_aggiorna('2026-12-14', '[{"coachplus_client_id": 104, "nome_visualizzato": "X Y.", "previsti": 1, "fatti": 1, "giornalieri": 1, "peso": 80}]') $$,
  '22023', 'Allievo 1: il campo «peso» non è ammesso nella classifica.',
  'un campo fuori dalla lista è rifiutato'
);
select throws_ok(
  $$ select public.classifica_aggiorna('2026-12-14', '[{"coachplus_client_id": 104, "nome_visualizzato": "X Y.", "previsti": 1, "fatti": 1, "giornalieri": 1, "punti": 500}]') $$,
  '22023', 'Allievo 1: il campo «punti» non è ammesso nella classifica.',
  'i punti non si scrivono: li calcola il database'
);
select throws_ok(
  $$ select public.classifica_aggiorna('2026-12-14', '[{"coachplus_client_id": 777, "nome_visualizzato": "X Y.", "fatti": 1, "giornalieri": 1}]') $$,
  '22023', 'Allievo 1: manca il campo «previsti».',
  'i previsti servono per una settimana nuova'
);
select throws_ok(
  $$ select public.classifica_aggiorna('2026-12-14', '[{"coachplus_client_id": 104, "nome_visualizzato": "X Y.", "previsti": 3, "fatti": 1.5, "giornalieri": 1}]') $$,
  '22023', 'Allievo 1: «fatti» è un numero intero.',
  'un conteggio con la virgola è rifiutato'
);
select throws_ok(
  $$ select public.classifica_aggiorna('2026-12-14', '[{"coachplus_client_id": 104, "nome_visualizzato": "X Y.", "previsti": 3, "fatti": 1, "giornalieri": 8}]') $$,
  '22023', null, 'più di sette giornalieri sono rifiutati'
);
select throws_ok(
  $$ select public.classifica_aggiorna('2026-12-14', '[
    {"coachplus_client_id": 104, "nome_visualizzato": "X Y.", "previsti": 1, "fatti": 1, "giornalieri": 1},
    {"coachplus_client_id": 104, "nome_visualizzato": "X Y.", "previsti": 1, "fatti": 1, "giornalieri": 1}]') $$,
  '22023', null, 'lo stesso allievo due volte è rifiutato'
);
select throws_ok($$ select public.classifica_aggiorna('2026-12-08', '[]') $$, '22023', 'La settimana si indica con il suo lunedì.', 'solo un lunedì');
select throws_ok($$ select public.classifica_aggiorna('2026-02-30', '[]') $$, '22023', null, 'un giorno che non esiste è rifiutato');
select throws_ok($$ select public.classifica_aggiorna('2026-11-23', '[]') $$, '22023', null, 'niente settimane prima di dicembre');
select throws_ok(
  format('select public.classifica_aggiorna(%L, %L)', date_trunc('week', public.oggi())::date, '[]'), '22023',
  'Questa settimana non è ancora finita: si scrive dal lunedì dopo.', 'la settimana in corso aspetta');
select is((select count(*)::int from public.classifica_settimane where settimana = '2026-12-07'), 1, 'dentro la funzione il token legge le settimane');

select pg_temp.filtro('/classifica_mensile', 'GET');
select is((select count(*)::int from public.classifica_settimane), 0, 'fuori dalla funzione il token non legge le settimane');
select is(pg_temp.filtro('/classifica_settimane', 'GET'), '42501', 'admin da Claude: le settimane non sono nel filtro');
select pg_temp.filtro('/classifica_mensile', 'GET');
select is(pg_temp.righe($$ delete from public.classifica_mensile where mese = '2026-12-01' $$), 0,
  'il token non elimina niente fuori da aggiorna_classifica');
select is((select count(*)::int from public.classifica_esclusi), 0, 'il token non legge gli esclusi');

-- ---------------------------------------------------------------------------
-- Every other role: nothing
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.come('22222222-2222-4222-8222-222222222222', '9e121000-0000-4000-8000-000000000002');
select is(pg_temp.filtro('/classifica_mensile', 'GET'), '42501', 'setter da Claude: niente classifica');
select is(pg_temp.filtro('/rpc/classifica_aggiorna', 'POST'), '42501', 'setter da Claude: niente aggiornamento');

reset role;
select pg_temp.web('22222222-2222-4222-8222-222222222222');
select throws_ok(
  $$ select public.classifica_aggiorna('2026-12-14', '[{"coachplus_client_id": 105, "nome_visualizzato": "X Y.", "previsti": 1, "fatti": 1, "giornalieri": 1}]') $$,
  '42501', 'La classifica la aggiorna solo l''admin.', 'il setter non aggiorna'
);
select is((select count(*)::int from public.classifica_mensile) + (select count(*)::int from public.classifica_settimane), 0, 'il setter non legge la classifica');

reset role;
select pg_temp.web('33333333-3333-4333-8333-333333333333');
select is((select count(*)::int from public.classifica_mensile), 0, 'il closer non legge la classifica');

-- ---------------------------------------------------------------------------
-- The admin from the app, and an exclusion added later
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.web('11111111-1111-4111-8111-111111111111');
select is((select count(*)::int from public.classifica_mensile where mese = '2026-12-01'), 4, 'l''admin legge la classifica');
insert into public.classifica_esclusi (coachplus_client_id, nota) values (103, 'Ha chiesto di non comparire');
select is((select count(*)::int from public.classifica_mensile where coachplus_client_id = 103)
  + (select count(*)::int from public.classifica_settimane where coachplus_client_id = 103), 0,
  'escluderlo toglie subito le sue righe');
select throws_ok(
  $$ update public.classifica_mensile set punti = 1 $$, '42501', null,
  'nessuno corregge una riga: il mese si riscrive'
);

-- ---------------------------------------------------------------------------
-- The client (1.94.0): classifica_cliente(), his row marked, never the CoachPlus id
-- ---------------------------------------------------------------------------
reset role;
set local request.jwt.claims to '{}';
delete from public.classifica_mensile where mese = date_trunc('month', public.oggi())::date;
insert into public.classifica_mensile (mese, coachplus_client_id, nome_visualizzato, allenamenti, punti)
select date_trunc('month', public.oggi())::date, 121001,
       split_part(btrim(c.nome), ' ', 1) || ' ' || left(btrim(c.cognome), 1) || '.', 5, 50
from public.clients c where c.id = '0b0b0000-0000-4000-8000-000000000001';
insert into public.classifica_mensile (mese, coachplus_client_id, nome_visualizzato, allenamenti, punti)
values (date_trunc('month', public.oggi())::date, 121002, 'Altro A.', 9, 90);

select pg_temp.web('0b0b0000-0000-4000-8000-000000000031');
select is(public.classifica_cliente() ->> 'mese', to_char(public.oggi(), 'YYYY-MM'), 'il cliente legge la classifica del mese');
select is(jsonb_array_length(public.classifica_cliente() -> 'righe'), 2, 'tutti gli allievi del mese');
select is(
  (select r ->> 'posizione' from jsonb_array_elements(public.classifica_cliente() -> 'righe') r where (r ->> 'mia')::boolean),
  '2', 'la sua riga è segnata, al secondo posto');
select ok(
  not exists (select 1 from jsonb_array_elements(public.classifica_cliente() -> 'righe') r where r ? 'coachplus_client_id'),
  'mai l''id di CoachPlus');
select is((select count(*)::int from public.classifica_mensile), 0, 'il cliente non legge la tabella');

reset role;
select pg_temp.web('11111111-1111-4111-8111-111111111111');
select throws_ok($$ select public.classifica_cliente() $$, '42501', null, 'chi ha un profilo non usa la funzione del cliente');

-- Two students with the same name (1.95.0): the second letter of the surname, and never twice the same name
reset role;
set local request.jwt.claims to '{}';
select ok(public.classifica_nome_suo('Andrea Bo.', 'andrea', 'bocchini'), 'Andrea Bo. è Andrea Bocchini');
select ok(not public.classifica_nome_suo('Andrea Ba.', 'andrea', 'bocchini'), 'Andrea Ba. non è Andrea Bocchini');
update public.classifica_mensile m
set nome_visualizzato = split_part(btrim(c.nome), ' ', 1) || ' ' || left(btrim(c.cognome), 2) || '.'
from public.clients c
where c.id = '0b0b0000-0000-4000-8000-000000000001' and m.coachplus_client_id = 121001;
insert into public.classifica_mensile (mese, coachplus_client_id, nome_visualizzato, allenamenti, punti)
select date_trunc('month', public.oggi())::date, 121003,
       split_part(btrim(c.nome), ' ', 1) || ' ' || left(btrim(c.cognome), 1) || 'zz.', 1, 10
from public.clients c where c.id = '0b0b0000-0000-4000-8000-000000000001';

select pg_temp.web('0b0b0000-0000-4000-8000-000000000031');
select is(
  (select count(*)::int from jsonb_array_elements(public.classifica_cliente() -> 'righe') r where (r ->> 'mia')::boolean),
  1, 'con due lettere del cognome la sua riga è ancora segnata, e una sola');

reset role;
select pg_temp.web('11111111-1111-4111-8111-111111111111');
select throws_ok(
  $$ select public.classifica_aggiorna('2026-12-14', '[
    {"coachplus_client_id": 1, "nome_visualizzato": "Andrea B.", "previsti": 1, "fatti": 1, "giornalieri": 0},
    {"coachplus_client_id": 2, "nome_visualizzato": "andrea  b.", "previsti": 1, "fatti": 1, "giornalieri": 0}
  ]'::jsonb) $$,
  '22023', null, 'due allievi con lo stesso nome: rifiutati');

select * from finish();
rollback;
