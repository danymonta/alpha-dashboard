-- La classifica degli allievi (1.93.0, 20261213090000_classifica_allievi.sql): the admin replaces a month with
-- classifica_aggiorna (from Claude, with the numbers of CoachPlus, or from a web session) and reads it back.
-- Checked here: only the fields of the list enter (never weight, measures, photos, notes or answers), the month
-- is replaced, the excluded are skipped and removed, the filter admits only the admin's two paths, Claude's
-- token deletes nothing directly and never reads the excluded, every other role gets nothing.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path to extensions, public;

select plan(34);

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
  public.classifica_aggiorna('2026-11', '[
    {"coachplus_client_id": 101, "nome_visualizzato": "Stefano T.", "allenamenti": 12, "tracciamenti": 20, "questionari": 4, "settimane_complete": 4, "punti": 88.5},
    {"coachplus_client_id": 102, "nome_visualizzato": "Marco R.", "allenamenti": 8, "tracciamenti": 10, "questionari": 3, "settimane_complete": 2, "punti": 50},
    {"coachplus_client_id": 999, "nome_visualizzato": "Prova C.", "allenamenti": 1, "tracciamenti": 1, "questionari": 1, "settimane_complete": 1, "punti": 1}
  ]') - 'aggiornato_il',
  '{"mese": "2026-11", "salvate": 2, "escluse": 1}'::jsonb,
  'aggiorna: salva gli allievi, salta l''escluso'
);
select is(
  (public.classifica_aggiorna('2026-11', '[
    {"coachplus_client_id": 103, "nome_visualizzato": "Luca B.", "allenamenti": 2, "tracciamenti": 2, "questionari": 1, "settimane_complete": 1, "punti": 10}
  ]') ->> 'salvate')::int,
  1,
  'aggiorna di nuovo: il mese è sostituito'
);
select throws_ok(
  $$ select public.classifica_aggiorna('2026-11', '[{"coachplus_client_id": 104, "nome_visualizzato": "X Y.", "allenamenti": 1, "tracciamenti": 1, "questionari": 1, "settimane_complete": 1, "punti": 1, "peso": 80}]') $$,
  '22023', 'Allievo 1: il campo «peso» non è ammesso nella classifica.',
  'un campo fuori dalla lista è rifiutato'
);
select throws_ok(
  $$ select public.classifica_aggiorna('2026-11', '[{"coachplus_client_id": 104, "nome_visualizzato": "X Y.", "allenamenti": 1, "tracciamenti": 1, "questionari": 1, "settimane_complete": 1}]') $$,
  '22023', 'Allievo 1: manca il campo «punti».',
  'un campo che manca è rifiutato'
);
select throws_ok(
  $$ select public.classifica_aggiorna('2026-11', '[{"coachplus_client_id": 104, "nome_visualizzato": "X Y.", "allenamenti": 1.5, "tracciamenti": 1, "questionari": 1, "settimane_complete": 1, "punti": 1}]') $$,
  '22023', 'Allievo 1: «allenamenti» è un numero intero.',
  'un conteggio con la virgola è rifiutato'
);
select throws_ok(
  $$ select public.classifica_aggiorna('2026-11', '[
    {"coachplus_client_id": 104, "nome_visualizzato": "X Y.", "allenamenti": 1, "tracciamenti": 1, "questionari": 1, "settimane_complete": 1, "punti": 1},
    {"coachplus_client_id": 104, "nome_visualizzato": "X Y.", "allenamenti": 1, "tracciamenti": 1, "questionari": 1, "settimane_complete": 1, "punti": 1}]') $$,
  '22023', null, 'lo stesso allievo due volte è rifiutato'
);
select throws_ok($$ select public.classifica_aggiorna('2026-13', '[]') $$, '22023', null, 'un mese che non esiste è rifiutato');

select pg_temp.filtro('/classifica_mensile', 'GET');
select results_eq(
  $$ select coachplus_client_id, nome_visualizzato, punti from public.classifica_mensile where mese = '2026-11-01' $$,
  $$ values (103::bigint, 'Luca B.'::text, 10.00::numeric(10, 2)) $$,
  'il token legge il mese salvato'
);
select is(pg_temp.righe($$ delete from public.classifica_mensile where mese = '2026-11-01' $$), 0,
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
  $$ select public.classifica_aggiorna('2026-11', '[{"coachplus_client_id": 105, "nome_visualizzato": "X Y.", "allenamenti": 1, "tracciamenti": 1, "questionari": 1, "settimane_complete": 1, "punti": 1}]') $$,
  '42501', 'La classifica la aggiorna solo l''admin.', 'il setter non aggiorna'
);
select is((select count(*)::int from public.classifica_mensile), 0, 'il setter non legge la classifica');

reset role;
select pg_temp.web('33333333-3333-4333-8333-333333333333');
select is((select count(*)::int from public.classifica_mensile), 0, 'il closer non legge la classifica');

-- ---------------------------------------------------------------------------
-- The admin from the app, and an exclusion added later
-- ---------------------------------------------------------------------------
reset role;
select pg_temp.web('11111111-1111-4111-8111-111111111111');
select is((select count(*)::int from public.classifica_mensile where mese = '2026-11-01'), 1, 'l''admin legge la classifica');
insert into public.classifica_esclusi (coachplus_client_id, nota) values (103, 'Ha chiesto di non comparire');
select is((select count(*)::int from public.classifica_mensile where coachplus_client_id = 103), 0,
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
  $$ select public.classifica_aggiorna('2026-11', '[
    {"coachplus_client_id": 1, "nome_visualizzato": "Andrea B.", "allenamenti": 1, "tracciamenti": 0, "questionari": 0, "settimane_complete": 0, "punti": 10},
    {"coachplus_client_id": 2, "nome_visualizzato": "andrea  b.", "allenamenti": 1, "tracciamenti": 0, "questionari": 0, "settimane_complete": 0, "punti": 10}
  ]'::jsonb) $$,
  '22023', null, 'due allievi con lo stesso nome: rifiutati');

select * from finish();
rollback;
