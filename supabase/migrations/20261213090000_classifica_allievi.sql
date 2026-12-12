-- La classifica degli allievi (Dany, 12/12/2026: «Database e strumento MCP per la classifica allievi»; CLAUDE.md
-- section 34, «Classifica degli allievi»). Claude reads the month's numbers of each student on CoachPlus (its own
-- connector) and writes them here with the MCP tool aggiorna_classifica of Alpha Management; leggi_classifica
-- reads them back. Nothing of the body enters: no weight, measure, photo, note or answer to a questionnaire,
-- only the counts of the month and the points.
--
-- * classifica_mensile: one row per student and month (mese is the first day of the month, like obiettivi_mese
--   and commission_payouts; the tools speak AAAA-MM). Unique (mese, coachplus_client_id). The rows are never
--   updated: aggiorna_classifica deletes the month and writes it again, so aggiornato_il is the row's only
--   timestamp (no created_at, no updated_at, on purpose).
-- * classifica_esclusi: the CoachPlus clients that never enter (the coach's test account, the team, a student who
--   asked not to appear). A before-insert trigger drops them from every write; adding one deletes his rows.
-- * classifica_aggiorna(p_mese, p_righe): replaces the month, the admin only (security invoker: RLS and the
--   restrictive policies decide); refuses every field that is not in the list.
--
-- Claude connected (section 28): the admin's token reaches classifica_mensile in GET and rpc/classifica_aggiorna
-- in POST, nothing else. The table loses nothing: it is born with four restrictive policies <table>_claude_*
-- (read as admin; insert and delete only inside rpc/classifica_aggiorna; update never). classifica_esclusi has
-- its _mai_da_oauth: Claude never reads or writes it.

-- ---------------------------------------------------------------------------
-- 1. The tables
-- ---------------------------------------------------------------------------
create table public.classifica_mensile (
  id uuid primary key default gen_random_uuid(),
  mese date not null check (mese = date_trunc('month', mese)::date),
  coachplus_client_id bigint not null check (coachplus_client_id > 0),
  nome_visualizzato text not null
    check (char_length(btrim(nome_visualizzato)) between 1 and 60 and nome_visualizzato !~ '[[:cntrl:]]'),
  allenamenti integer not null default 0 check (allenamenti between 0 and 10000),
  tracciamenti integer not null default 0 check (tracciamenti between 0 and 10000),
  questionari integer not null default 0 check (questionari between 0 and 10000),
  settimane_complete integer not null default 0 check (settimane_complete between 0 and 6),
  punti numeric(10, 2) not null default 0 check (punti between 0 and 99999999),
  aggiornato_il timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null
);

comment on table public.classifica_mensile is
  'The students'' leaderboard (1.93.0): one row per CoachPlus client and month, written by aggiorna_classifica (Claude, from CoachPlus). Only counts and points: never weight, measures, photos, notes or answers. Rows are never updated: the month is rewritten, aggiornato_il is the timestamp.';
comment on column public.classifica_mensile.mese is 'The first day of the month (the tools speak AAAA-MM).';

create unique index classifica_mensile_mese_cliente on public.classifica_mensile (mese, coachplus_client_id);
create index classifica_mensile_mese_punti on public.classifica_mensile (mese, punti desc);

create table public.classifica_esclusi (
  coachplus_client_id bigint primary key check (coachplus_client_id > 0),
  nota text check (nota is null or char_length(nota) <= 200),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.classifica_esclusi is
  'The CoachPlus clients that never enter the leaderboard (1.93.0): the coach''s test account, the team, a student who asked not to appear. The admin only; never Claude.';

create trigger classifica_esclusi_set_updated_at before update on public.classifica_esclusi
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. RLS: the admin only
-- ---------------------------------------------------------------------------
alter table public.classifica_mensile enable row level security;
alter table public.classifica_esclusi enable row level security;

create policy classifica_mensile_admin_lettura on public.classifica_mensile
  for select to authenticated using ((select public.is_admin()));
create policy classifica_mensile_admin_inserimento on public.classifica_mensile
  for insert to authenticated with check ((select public.is_admin()));
create policy classifica_mensile_admin_eliminazione on public.classifica_mensile
  for delete to authenticated using ((select public.is_admin()));

-- Claude connected: read as admin; insert and delete only inside aggiorna_classifica's function; update never
do $$
declare
  v_ruolo constant text := '(select public.current_role())';
  v_mai constant text := '(not (select public.da_client_oauth()))';
  v_percorso constant text := '(select ltrim(coalesce(current_setting(''request.path'', true), ''''), ''/''))';
  v_funzione text;
begin
  v_funzione := format('(%s or (%s = ''admin'' and %s = ''rpc/classifica_aggiorna''))', v_mai, v_ruolo, v_percorso);
  execute format('create policy classifica_mensile_claude_lettura on public.classifica_mensile as restrictive for select to authenticated using (%s or %s = ''admin'')', v_mai, v_ruolo);
  execute format('create policy classifica_mensile_claude_inserimento on public.classifica_mensile as restrictive for insert to authenticated with check %s', v_funzione);
  execute format('create policy classifica_mensile_claude_modifica on public.classifica_mensile as restrictive for update to authenticated using %s with check %s', v_mai, v_mai);
  execute format('create policy classifica_mensile_claude_eliminazione on public.classifica_mensile as restrictive for delete to authenticated using %s', v_funzione);
end $$;

create policy classifica_esclusi_admin_lettura on public.classifica_esclusi
  for select to authenticated using ((select public.is_admin()));
create policy classifica_esclusi_admin_inserimento on public.classifica_esclusi
  for insert to authenticated with check ((select public.is_admin()));
create policy classifica_esclusi_admin_modifica on public.classifica_esclusi
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy classifica_esclusi_admin_eliminazione on public.classifica_esclusi
  for delete to authenticated using ((select public.is_admin()));
create policy classifica_esclusi_mai_da_oauth on public.classifica_esclusi
  as restrictive for all to authenticated
  using (not (select public.da_client_oauth())) with check (not (select public.da_client_oauth()));

revoke all on public.classifica_mensile from anon, authenticated;
revoke all on public.classifica_esclusi from anon, authenticated;
grant select, insert, delete on public.classifica_mensile to authenticated;
grant select, insert, update, delete on public.classifica_esclusi to authenticated;

-- ---------------------------------------------------------------------------
-- 3. The excluded never enter: a write skips them, and excluding someone deletes his rows
-- ---------------------------------------------------------------------------
create function public.classifica_salta_esclusi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.classifica_esclusi e where e.coachplus_client_id = new.coachplus_client_id) then
    return null;
  end if;
  return new;
end;
$$;

comment on function public.classifica_salta_esclusi() is
  'Before insert on classifica_mensile: a row of an excluded CoachPlus client (classifica_esclusi) is not written. Security definer: Claude''s token never reads classifica_esclusi.';

create trigger classifica_mensile_salta_esclusi before insert on public.classifica_mensile
  for each row execute function public.classifica_salta_esclusi();

create function public.classifica_togli_escluso()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.classifica_mensile m where m.coachplus_client_id = new.coachplus_client_id;
  return null;
end;
$$;

comment on function public.classifica_togli_escluso() is
  'After a CoachPlus client is excluded from the leaderboard: his rows of every month go away at once.';

create trigger classifica_esclusi_togli after insert or update of coachplus_client_id on public.classifica_esclusi
  for each row execute function public.classifica_togli_escluso();

revoke all on function public.classifica_salta_esclusi() from public, anon, authenticated;
revoke all on function public.classifica_togli_escluso() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. aggiorna_classifica: the month replaced. The admin only, security invoker
-- ---------------------------------------------------------------------------
create function public.classifica_aggiorna(p_mese text, p_righe jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_mese date;
  v_campi constant text[] := array['coachplus_client_id', 'nome_visualizzato', 'allenamenti', 'tracciamenti',
                                   'questionari', 'settimane_complete', 'punti'];
  v_riga jsonb;
  v_chiave text;
  v_numero text;
  v_n integer := 0;
  v_ids bigint[] := '{}';
  v_id bigint;
  v_salvate integer;
  v_ora timestamptz := now();
begin
  if public.current_role() is distinct from 'admin' then
    raise exception 'La classifica la aggiorna solo l''admin.' using errcode = '42501';
  end if;
  if p_mese is null or p_mese !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'Mese non valido: scrivilo come AAAA-MM.' using errcode = '22023';
  end if;
  v_mese := (p_mese || '-01')::date;
  if p_righe is null or jsonb_typeof(p_righe) <> 'array' or jsonb_array_length(p_righe) = 0 then
    raise exception 'Serve la lista degli allievi del mese, almeno uno.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_righe) > 1000 then
    raise exception 'Al massimo 1000 allievi per mese.' using errcode = '22023';
  end if;

  for v_riga in select e from jsonb_array_elements(p_righe) e loop
    v_n := v_n + 1;
    if jsonb_typeof(v_riga) <> 'object' then
      raise exception 'Allievo %: serve un oggetto con i campi della classifica.', v_n using errcode = '22023';
    end if;
    for v_chiave in select jsonb_object_keys(v_riga) loop
      if not v_chiave = any (v_campi) then
        raise exception 'Allievo %: il campo «%» non è ammesso nella classifica.', v_n, v_chiave using errcode = '22023';
      end if;
    end loop;
    foreach v_chiave in array v_campi loop
      if not v_riga ? v_chiave or jsonb_typeof(v_riga -> v_chiave) = 'null' then
        raise exception 'Allievo %: manca il campo «%».', v_n, v_chiave using errcode = '22023';
      end if;
      if v_chiave = 'nome_visualizzato' then
        if jsonb_typeof(v_riga -> v_chiave) <> 'string' then
          raise exception 'Allievo %: nome_visualizzato è un testo.', v_n using errcode = '22023';
        end if;
      else
        if jsonb_typeof(v_riga -> v_chiave) <> 'number' then
          raise exception 'Allievo %: «%» è un numero.', v_n, v_chiave using errcode = '22023';
        end if;
        v_numero := v_riga ->> v_chiave;
        if v_chiave <> 'punti' and v_numero::numeric <> trunc(v_numero::numeric) then
          raise exception 'Allievo %: «%» è un numero intero.', v_n, v_chiave using errcode = '22023';
        end if;
        if v_numero::numeric < 0 then
          raise exception 'Allievo %: «%» non può essere negativo.', v_n, v_chiave using errcode = '22023';
        end if;
      end if;
    end loop;
    v_id := (v_riga ->> 'coachplus_client_id')::numeric::bigint;
    if v_id = any (v_ids) then
      raise exception 'L''allievo % (coachplus_client_id %) è nella lista due volte.', v_n, v_id using errcode = '22023';
    end if;
    v_ids := v_ids || v_id;
  end loop;

  delete from public.classifica_mensile m where m.mese = v_mese;

  insert into public.classifica_mensile (mese, coachplus_client_id, nome_visualizzato, allenamenti, tracciamenti,
    questionari, settimane_complete, punti, aggiornato_il)
  select v_mese,
         (e ->> 'coachplus_client_id')::numeric::bigint,
         btrim(e ->> 'nome_visualizzato'),
         (e ->> 'allenamenti')::numeric::integer,
         (e ->> 'tracciamenti')::numeric::integer,
         (e ->> 'questionari')::numeric::integer,
         (e ->> 'settimane_complete')::numeric::integer,
         round((e ->> 'punti')::numeric, 2),
         v_ora
  from jsonb_array_elements(p_righe) e;
  get diagnostics v_salvate = row_count;

  return jsonb_build_object(
    'mese', p_mese,
    'salvate', v_salvate,
    'escluse', v_n - v_salvate,
    'aggiornato_il', v_ora
  );
end;
$$;

comment on function public.classifica_aggiorna(text, jsonb) is
  'aggiorna_classifica (1.93.0): replaces the month (AAAA-MM) of classifica_mensile with the list, every row with aggiornato_il = now(). Each student has exactly coachplus_client_id, nome_visualizzato, allenamenti, tracciamenti, questionari, settimane_complete, punti: any other field is refused (22023). The excluded are skipped. Returns { mese, salvate, escluse, aggiornato_il }. The admin only (42501); security invoker.';

revoke all on function public.classifica_aggiorna(text, jsonb) from public, anon;
grant execute on function public.classifica_aggiorna(text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. The Data API filter: the body of 20261101090000 with the leaderboard's two paths, the admin only
-- ---------------------------------------------------------------------------
create or replace function public.mcp_filtro_richiesta()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_percorso text;
  v_metodo text;
  v_intestazioni jsonb;
  v_lettura boolean;
  v_ruolo public.app_role;
begin
  if not public.da_client_oauth() then
    return;
  end if;
  -- the business coach sees only the sales recap, in the app (23/10/2026): no Claude for him. The
  -- route's question passes, so mcp_chi_sono() answers «ruolo» and the route says 403, not 503
  if exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.ruolo = 'business_coach')
     and ltrim(coalesce(current_setting('request.path', true), ''), '/') <> 'rpc/mcp_chi_sono' then
    raise exception 'Il business coach non collega Claude: legge il recap vendite nell''app.' using errcode = '42501';
  end if;
  perform set_config('alpha.mcp_filtro', 'on', true);
  v_percorso := ltrim(coalesce(current_setting('request.path', true), ''), '/');
  v_metodo := upper(coalesce(current_setting('request.method', true), ''));
  v_intestazioni := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  v_lettura := v_metodo in ('GET', 'HEAD');
  -- the person behind a live token (null for a closed session or a deactivated account)
  v_ruolo := public.mcp_ruolo();
  if coalesce(v_intestazioni ->> 'accept-profile', 'public') = 'public'
     and coalesce(v_intestazioni ->> 'content-profile', 'public') = 'public'
     and (
          -- the content calendar (1.34.0)
          (v_percorso = 'marketing_contenuti' and v_metodo in ('GET', 'HEAD', 'POST', 'PATCH', 'DELETE'))
       or (v_percorso = 'marketing_opzioni' and v_lettura)   -- the labels: read only
       or (v_percorso = 'rpc/salva_sezione_contenuto' and v_metodo = 'POST')   -- volatile: POST only
       or (v_percorso = 'rpc/spunti_per_claude' and v_metodo in ('GET', 'POST'))
       or (v_percorso = 'rpc/mcp_chi_sono' and v_metodo in ('GET', 'POST'))
          -- projects, lists, tasks, notes and time (phase 1 of 4, 22/10/2026): never DELETE
       or (v_percorso in ('profiles', 'pm_reparti', 'pm_modelli', 'pm_task_assegnatari', 'pm_tempo',
                          'v_pm_progetti', 'v_pm_task', 'v_pm_tasklist') and v_lettura)
       or (v_percorso = 'pm_progetti' and v_metodo in ('GET', 'HEAD', 'PATCH'))
       or (v_percorso = 'pm_membri' and v_metodo in ('GET', 'HEAD', 'POST'))
       or (v_percorso in ('pm_tasklist', 'pm_task') and v_metodo in ('GET', 'HEAD', 'POST', 'PATCH'))
       or (v_percorso = 'pm_note' and v_metodo in ('GET', 'HEAD', 'POST'))
       or (v_percorso in ('rpc/pm_crea_progetto', 'rpc/pm_scegli_coach', 'rpc/pm_imposta_assegnatari',
                          'rpc/pm_registra_tempo', 'rpc/pm_modifica_tempo', 'rpc/pm_avvia_timer',
                          'rpc/pm_ferma_timer') and v_metodo = 'POST')
       or (v_percorso in ('rpc/pm_mio_tempo_per_task', 'rpc/pm_riepilogo_tempo', 'rpc/pm_tempo_per_persona',
                          'rpc/pm_timer_attivo') and v_metodo in ('GET', 'POST'))
          -- calls, leads and outcomes (phase 2 of 4, 23/10/2026): by role, never DELETE, never a direct
          -- insert; the setter reads the calls only through call_per_claude (never the link)
       or (v_ruolo in ('admin', 'setter', 'closer')
           and ((v_percorso = 'leads' and v_lettura)
                or (v_percorso = 'rpc/call_per_claude' and v_metodo in ('GET', 'POST'))))
       or (v_ruolo in ('admin', 'closer') and v_percorso = 'products' and v_lettura)
       or (v_ruolo in ('admin', 'closer')
           and ((v_percorso in ('calls', 'call_registrazioni') and v_lettura)
                -- the outcome (registraEsito) writes the call's own columns
                or (v_percorso = 'calls' and v_metodo = 'PATCH')
                or (v_percorso in ('rpc/dettagli_call', 'rpc/fissa_follow_up', 'rpc/collega_registrazione')
                    and v_metodo = 'POST')))
       or (v_ruolo in ('admin', 'setter', 'closer')
           and v_percorso in ('rpc/sposta_call', 'rpc/modifica_call', 'rpc/aggiorna_stato_lead')
           and v_metodo = 'POST')
       or (v_ruolo in ('admin', 'setter') and v_percorso = 'rpc/fissa_call' and v_metodo = 'POST')
          -- clients, sales, instalments and cash-ins (phase 3 of 4, 23/10/2026): by role, never DELETE
          -- (riapri_cliente, riattiva_cliente and interrompi_percorso delete what the app deletes)
       or (v_ruolo = 'admin'
           and ((v_percorso in ('clients', 'sales', 'payments', 'v_clienti', 'v_vendite', 'v_rate',
                                'v_clienti_chiusi', 'clienti_chiusure', 'clienti_sospensioni',
                                'clienti_cartelle', 'vendite_contratti') and v_lettura)
                or (v_percorso in ('rpc/clienti_elenco', 'rpc/da_incassare') and v_metodo in ('GET', 'POST'))))
          -- the closer: his sales and their instalments (the clients only embedded: name and surname)
       or (v_ruolo = 'closer'
           and ((v_percorso in ('sales', 'payments', 'v_vendite') and v_lettura)
                or (v_percorso = 'rpc/da_incassare_closer' and v_metodo in ('GET', 'POST'))))
       or (v_ruolo in ('admin', 'closer')
           and ((v_percorso = 'payments' and v_metodo = 'PATCH')
                or (v_percorso in ('rpc/registra_vendita', 'rpc/segna_rata_incassata') and v_metodo = 'POST')))
       or (v_ruolo = 'admin'
           and ((v_percorso = 'clients' and v_metodo in ('POST', 'PATCH'))
                or (v_percorso = 'sales' and v_metodo = 'PATCH')
                -- «Non rinnova» and «Sospendi» are an upsert (POST), the archive an update
                or (v_percorso in ('clienti_chiusure', 'clienti_sospensioni') and v_metodo = 'POST')
                or (v_percorso = 'clienti_chiusure' and v_metodo = 'PATCH')
                or (v_percorso in ('rpc/interrompi_percorso', 'rpc/registra_rimborso', 'rpc/aggiungi_rata',
                                   'rpc/riapri_cliente', 'rpc/riattiva_cliente') and v_metodo = 'POST')))
          -- the setter: his clients and his commission, only through his two functions
       or (v_ruolo = 'setter'
           and v_percorso in ('rpc/mie_vendite_setter', 'rpc/incassi_clienti_setter')
           and v_metodo in ('GET', 'POST'))
          -- costs, commissions, goals, the Panoramica's economics and the team (phase 4 of 4,
          -- 23/10/2026): by role, never DELETE, the sums always from the SQL functions of the pages
       or (v_ruolo = 'admin'
           and ((v_percorso in ('expenses', 'commission_rules', 'commission_payouts', 'obiettivi_mese', 'invites')
                 and v_lettura)
                or (v_percorso in ('rpc/metriche_periodo', 'rpc/kpi_periodo', 'rpc/funnel_periodo',
                                   'rpc/cash_mensile', 'rpc/previsione_cassa', 'rpc/avanzamento_obiettivi',
                                   'rpc/metriche_per_fonte', 'rpc/provvigioni_riepilogo',
                                   'rpc/provvigioni_per_vendita')
                    and v_metodo in ('GET', 'POST'))))
       or (v_ruolo = 'admin'
           and ((v_percorso in ('expenses', 'commission_payouts') and v_metodo in ('POST', 'PATCH'))
                or (v_percorso = 'commission_rules' and v_metodo = 'PATCH')
                -- the goals are an upsert (POST), as the Panoramica saves them
                or (v_percorso = 'obiettivi_mese' and v_metodo in ('POST', 'PATCH'))
                or (v_percorso in ('rpc/nuova_regola_provvigione', 'rpc/chiudi_regola_provvigione',
                                   'rpc/copia_costi_ricorrenti') and v_metodo = 'POST')))
          -- the setter: his own commissions, only through his numbers (security definer, his uid)
       or (v_ruolo = 'setter' and v_percorso = 'rpc/miei_numeri_periodo' and v_metodo in ('GET', 'POST'))
          -- the students' leaderboard (1.93.0): the admin reads it and replaces a month, never DELETE
       or (v_ruolo = 'admin'
           and ((v_percorso = 'classifica_mensile' and v_lettura)
                or (v_percorso = 'rpc/classifica_aggiorna' and v_metodo = 'POST')))
     ) then
    return;
  end if;
  raise exception 'Questa parte del gestionale non è raggiungibile da Claude.' using errcode = '42501';
end;
$$;

comment on function public.mcp_filtro_richiesta() is
  'PostgREST pre-request: an OAuth token (Claude) reaches only the MCP allow-list: the content calendar (marketing_contenuti, marketing_opzioni GET and HEAD, salva_sezione_contenuto, spunti_per_claude), projects, lists, tasks, notes and time (20261027110000, never DELETE), calls, leads and outcomes by role (20261029090000, never DELETE), clients, sales, instalments and cash-ins by role (20261030090000, never DELETE), costs, commissions, goals, the economics of the Panoramica and the team by role (20261031090000, never DELETE), the students'' leaderboard for the admin (20261213090000: classifica_mensile GET, classifica_aggiorna POST), and mcp_chi_sono. The business coach''s token is refused first of all (20261101090000). It raises the transaction-local flag alpha.mcp_filtro that current_role() and mcp_chi_sono read. A later MCP tool adds its path here, in 00_schema.sql and in its pgTAP test.';
