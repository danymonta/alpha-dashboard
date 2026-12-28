-- The leaderboard on constancy (Dany, 28/12/2026: «se uno si allena di più prende più punti… deve essere una cosa a
-- livello di streak perché se uno ha 2 allenamenti settimanali e uno 4 allora farà sempre più punti»). CLAUDE.md
-- section 34, «Classifica sulla costanza».
--
-- Until 1.100.1 a workout was worth 10 points, whoever had more in the programme won. Now the unit is the week,
-- Monday to Sunday, measured on the student's own programme, and it is worth the same for everybody:
--   * 70 points for the workouts of his programme (done / planned, never more than all of them: 2 of 2 = 4 of 4);
--   * 30 points for the daily check-in (days filled in / 7);
--   * the streak: a complete week (every planned workout done) in a row with the one before adds 10, then 20, 30
--     and at most 40. A week done at least by half keeps the streak where it is; under a half it starts again.
-- A week belongs to the month its Sunday falls in; the month is the sum of its weeks.
--
-- Claude no longer writes points: it writes the facts of a finished week (planned, done, days filled in) and the
-- database computes streak, points and month (classifica_aggiorna). A week without a programme and without
-- workouts is simply not in the list: it neither gives nor takes.
--
-- * classifica_settimane: one row per student and week, with streak and points computed by the function only.
-- * classifica_mensile: gains previsti, giorni, settimane and serie; still rewritten month by month.
-- * the excluded (classifica_esclusi) never enter the new table either.

-- ---------------------------------------------------------------------------
-- 1. The weeks
-- ---------------------------------------------------------------------------
create table public.classifica_settimane (
  id uuid primary key default gen_random_uuid(),
  settimana date not null check (extract(isodow from settimana) = 1),
  coachplus_client_id bigint not null check (coachplus_client_id > 0),
  nome_visualizzato text not null
    check (char_length(btrim(nome_visualizzato)) between 1 and 60 and nome_visualizzato !~ '[[:cntrl:]]'),
  previsti integer not null check (previsti between 1 and 14),
  fatti integer not null check (fatti between 0 and 50),
  giornalieri integer not null check (giornalieri between 0 and 7),
  serie integer not null default 0 check (serie >= 0),
  punti integer not null default 0 check (punti between 0 and 140),
  aggiornato_il timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null
);

comment on table public.classifica_settimane is
  'The leaderboard''s weeks (1.101.0): one row per CoachPlus client and finished week (its Monday): workouts planned by his programme, done, days of daily check-in. serie and punti are computed by classifica_aggiorna, never given. Never weight, measures, photos, notes or answers.';

create unique index classifica_settimane_cliente on public.classifica_settimane (coachplus_client_id, settimana);
create index classifica_settimane_settimana on public.classifica_settimane (settimana);

alter table public.classifica_settimane enable row level security;

create policy classifica_settimane_admin_lettura on public.classifica_settimane
  for select to authenticated using ((select public.is_admin()));
create policy classifica_settimane_admin_inserimento on public.classifica_settimane
  for insert to authenticated with check ((select public.is_admin()));
create policy classifica_settimane_admin_modifica on public.classifica_settimane
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy classifica_settimane_admin_eliminazione on public.classifica_settimane
  for delete to authenticated using ((select public.is_admin()));

-- Claude connected: only inside classifica_aggiorna, as the admin (the table is not in mcp_filtro_richiesta)
do $$
declare
  v_funzione constant text :=
    '((not (select public.da_client_oauth())) or ((select public.current_role()) = ''admin'' and (select ltrim(coalesce(current_setting(''request.path'', true), ''''), ''/'')) = ''rpc/classifica_aggiorna''))';
begin
  execute format('create policy classifica_settimane_claude_lettura on public.classifica_settimane as restrictive for select to authenticated using %s', v_funzione);
  execute format('create policy classifica_settimane_claude_inserimento on public.classifica_settimane as restrictive for insert to authenticated with check %s', v_funzione);
  execute format('create policy classifica_settimane_claude_modifica on public.classifica_settimane as restrictive for update to authenticated using %s with check %s', v_funzione, v_funzione);
  execute format('create policy classifica_settimane_claude_eliminazione on public.classifica_settimane as restrictive for delete to authenticated using %s', v_funzione);
end $$;

revoke all on public.classifica_settimane from anon, authenticated;
grant select, insert, update, delete on public.classifica_settimane to authenticated;

create trigger classifica_settimane_salta_esclusi before insert on public.classifica_settimane
  for each row execute function public.classifica_salta_esclusi();

create or replace function public.classifica_togli_escluso()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.classifica_mensile m where m.coachplus_client_id = new.coachplus_client_id;
  delete from public.classifica_settimane s where s.coachplus_client_id = new.coachplus_client_id;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. The month: what the weeks add up to
-- ---------------------------------------------------------------------------
alter table public.classifica_mensile
  add column previsti integer not null default 0 check (previsti >= 0),
  add column giorni integer not null default 0 check (giorni >= 0),
  add column settimane integer not null default 0 check (settimane between 0 and 6),
  add column serie integer not null default 0 check (serie >= 0);

comment on column public.classifica_mensile.allenamenti is
  'Workouts of the programme done in the month''s weeks (never more than planned, week by week; until 1.100.1 the sessions of the month).';
comment on column public.classifica_mensile.previsti is 'Workouts planned by his programme in the month''s weeks.';
comment on column public.classifica_mensile.giorni is 'Days of the month''s weeks (7 for each): tracciamenti is out of these.';
comment on column public.classifica_mensile.settimane is 'Weeks counted in the month (Monday to Sunday, the Sunday in the month).';
comment on column public.classifica_mensile.serie is 'The streak of complete weeks at the end of his last week of the month.';
comment on column public.classifica_mensile.questionari is 'No longer counted since 1.101.0 (0): the coach does not send the same ones to everybody.';

-- ---------------------------------------------------------------------------
-- 3. The points of a week
-- ---------------------------------------------------------------------------
create function public.classifica_punti_settimana(p_previsti integer, p_fatti integer, p_giornalieri integer, p_serie integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select (round(70.0 * least(p_fatti, p_previsti) / p_previsti)
        + round(30.0 * p_giornalieri / 7)
        + case when p_fatti >= p_previsti then 10 * least(greatest(p_serie - 1, 0), 4) else 0 end)::integer
$$;

comment on function public.classifica_punti_settimana(integer, integer, integer, integer) is
  'The points of a week (1.101.0): 70 for the workouts planned, 30 for the daily check-in, and in a complete week 10 more for each complete week in a row before it, at most 40.';

revoke all on function public.classifica_punti_settimana(integer, integer, integer, integer) from public, anon;
grant execute on function public.classifica_punti_settimana(integer, integer, integer, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. aggiorna_classifica: a finished week written, then streaks, points and months again
-- ---------------------------------------------------------------------------
drop function public.classifica_aggiorna(text, jsonb);

create function public.classifica_aggiorna(p_settimana text, p_righe jsonb)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  -- the first week of the new count: the leaderboard was born in December 2026
  c_prima constant date := date '2026-11-30';
  v_lunedi date;
  v_campi constant text[] := array['coachplus_client_id', 'nome_visualizzato', 'previsti', 'fatti', 'giornalieri'];
  v_riga jsonb;
  v_chiave text;
  v_valore numeric;
  v_n integer := 0;
  v_ids bigint[] := '{}';
  v_id bigint;
  v_nome text;
  v_nomi text[] := '{}';
  v_salvate integer;
  v_ora timestamptz := now();
  v_mese date;
  v_cliente bigint;
  v_serie integer := 0;
  v_punti integer;
  s record;
begin
  if public.current_role() is distinct from 'admin' then
    raise exception 'La classifica la aggiorna solo l''admin.' using errcode = '42501';
  end if;
  if p_settimana is null or p_settimana !~ '^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$' then
    raise exception 'Settimana non valida: scrivi il suo lunedì come AAAA-MM-GG.' using errcode = '22023';
  end if;
  begin
    v_lunedi := p_settimana::date;
  exception when others then
    raise exception 'Settimana non valida: scrivi il suo lunedì come AAAA-MM-GG.' using errcode = '22023';
  end;
  if extract(isodow from v_lunedi) <> 1 then
    raise exception 'La settimana si indica con il suo lunedì.' using errcode = '22023';
  end if;
  if v_lunedi < c_prima then
    raise exception 'La classifica conta le settimane dal 30/11/2026.' using errcode = '22023';
  end if;
  if v_lunedi + 6 >= public.oggi() then
    raise exception 'Questa settimana non è ancora finita: si scrive dal lunedì dopo.' using errcode = '22023';
  end if;
  if p_righe is null or jsonb_typeof(p_righe) <> 'array' or jsonb_array_length(p_righe) = 0 then
    raise exception 'Serve la lista degli allievi della settimana, almeno uno.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_righe) > 1000 then
    raise exception 'Al massimo 1000 allievi per settimana.' using errcode = '22023';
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
        -- the planned workouts of a week already saved stay as they are
        if v_chiave = 'previsti' and exists (
          select 1 from public.classifica_settimane c
          where c.settimana = v_lunedi and c.coachplus_client_id = (v_riga ->> 'coachplus_client_id')::numeric::bigint
        ) then
          continue;
        end if;
        raise exception 'Allievo %: manca il campo «%».', v_n, v_chiave using errcode = '22023';
      end if;
      if v_chiave = 'nome_visualizzato' then
        if jsonb_typeof(v_riga -> v_chiave) <> 'string' then
          raise exception 'Allievo %: nome_visualizzato è un testo.', v_n using errcode = '22023';
        end if;
        continue;
      end if;
      if jsonb_typeof(v_riga -> v_chiave) <> 'number' then
        raise exception 'Allievo %: «%» è un numero.', v_n, v_chiave using errcode = '22023';
      end if;
      v_valore := (v_riga ->> v_chiave)::numeric;
      if v_valore <> trunc(v_valore) then
        raise exception 'Allievo %: «%» è un numero intero.', v_n, v_chiave using errcode = '22023';
      end if;
      if v_valore < 0 then
        raise exception 'Allievo %: «%» non può essere negativo.', v_n, v_chiave using errcode = '22023';
      end if;
      if v_chiave = 'previsti' and v_valore not between 1 and 14 then
        raise exception 'Allievo %: gli allenamenti previsti vanno da 1 a 14.', v_n using errcode = '22023';
      end if;
      if v_chiave = 'fatti' and v_valore > 50 then
        raise exception 'Allievo %: troppi allenamenti in una settimana, controlla.', v_n using errcode = '22023';
      end if;
      if v_chiave = 'giornalieri' and v_valore > 7 then
        raise exception 'Allievo %: i giornalieri di una settimana sono al massimo 7.', v_n using errcode = '22023';
      end if;
    end loop;
    v_id := (v_riga ->> 'coachplus_client_id')::numeric::bigint;
    if v_id = any (v_ids) then
      raise exception 'L''allievo % (coachplus_client_id %) è nella lista due volte.', v_n, v_id using errcode = '22023';
    end if;
    v_ids := v_ids || v_id;
    v_nome := lower(regexp_replace(btrim(v_riga ->> 'nome_visualizzato'), '\s+', ' ', 'g'));
    if v_nome = any (v_nomi) then
      raise exception 'Allievo %: il nome «%» c''è già: aggiungi la seconda o la terza lettera del cognome (es. «Andrea Bo.» e «Andrea Ba.»).',
        v_n, btrim(v_riga ->> 'nome_visualizzato') using errcode = '22023';
    end if;
    v_nomi := v_nomi || v_nome;
  end loop;

  -- the week is the list: who is no longer in it leaves it
  delete from public.classifica_settimane c where c.settimana = v_lunedi and not c.coachplus_client_id = any (v_ids);

  insert into public.classifica_settimane as c (settimana, coachplus_client_id, nome_visualizzato, previsti, fatti, giornalieri, aggiornato_il)
  select v_lunedi,
         r.id,
         btrim(r.e ->> 'nome_visualizzato'),
         coalesce((r.e ->> 'previsti')::numeric::integer, gia.previsti),
         (r.e ->> 'fatti')::numeric::integer,
         (r.e ->> 'giornalieri')::numeric::integer,
         v_ora
  from (select e, (e ->> 'coachplus_client_id')::numeric::bigint as id from jsonb_array_elements(p_righe) e) r
  left join public.classifica_settimane gia on gia.settimana = v_lunedi and gia.coachplus_client_id = r.id
  on conflict (coachplus_client_id, settimana) do update
    set nome_visualizzato = excluded.nome_visualizzato,
        previsti = excluded.previsti,
        fatti = excluded.fatti,
        giornalieri = excluded.giornalieri,
        aggiornato_il = excluded.aggiornato_il;
  get diagnostics v_salvate = row_count;

  -- streak and points, student by student, week after week (a week that is not there neither adds nor breaks)
  for s in
    select c.id, c.coachplus_client_id, c.previsti, c.fatti, c.giornalieri, c.serie, c.punti
    from public.classifica_settimane c
    order by c.coachplus_client_id, c.settimana
  loop
    if v_cliente is distinct from s.coachplus_client_id then
      v_cliente := s.coachplus_client_id;
      v_serie := 0;
    end if;
    if s.fatti >= s.previsti then
      v_serie := v_serie + 1;
    elsif s.fatti * 2 < s.previsti then
      v_serie := 0;
    end if;
    v_punti := public.classifica_punti_settimana(s.previsti, s.fatti, s.giornalieri, v_serie);
    if s.serie <> v_serie or s.punti <> v_punti then
      update public.classifica_settimane c set serie = v_serie, punti = v_punti where c.id = s.id;
    end if;
  end loop;

  -- the months from this week's on: a streak goes over the end of a month
  v_mese := date_trunc('month', v_lunedi + 6)::date;
  delete from public.classifica_mensile m where m.mese >= v_mese;
  insert into public.classifica_mensile (mese, coachplus_client_id, nome_visualizzato, allenamenti, previsti, tracciamenti,
    giorni, settimane, settimane_complete, serie, punti, aggiornato_il)
  select date_trunc('month', c.settimana + 6)::date,
         c.coachplus_client_id,
         (array_agg(c.nome_visualizzato order by c.settimana desc))[1],
         sum(least(c.fatti, c.previsti)),
         sum(c.previsti),
         sum(c.giornalieri),
         count(*) * 7,
         count(*),
         count(*) filter (where c.fatti >= c.previsti),
         (array_agg(c.serie order by c.settimana desc))[1],
         sum(c.punti),
         v_ora
  from public.classifica_settimane c
  where date_trunc('month', c.settimana + 6)::date >= v_mese
  group by 1, 2
  having sum(c.punti) > 0;

  return jsonb_build_object(
    'settimana', p_settimana,
    'mese', to_char(v_mese, 'YYYY-MM'),
    'salvate', v_salvate,
    'escluse', v_n - v_salvate,
    'in_classifica', (select count(*) from public.classifica_mensile m where m.mese = v_mese),
    'aggiornato_il', v_ora
  );
end;
$$;

comment on function public.classifica_aggiorna(text, jsonb) is
  'aggiorna_classifica (1.101.0): writes a finished week (its Monday, AAAA-MM-GG, from 30/11/2026) of classifica_settimane, replacing it, then computes every streak and the points and rewrites the months from that week''s on. Each student has exactly coachplus_client_id, nome_visualizzato, previsti, fatti, giornalieri: any other field is refused (22023); previsti may be left out for a week already saved. The excluded are skipped. The admin only (42501); security invoker.';

revoke all on function public.classifica_aggiorna(text, jsonb) from public, anon;
grant execute on function public.classifica_aggiorna(text, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. The client's leaderboard, with the streak and what is out of what
-- ---------------------------------------------------------------------------
create or replace function public.classifica_cliente()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cliente uuid := public.cliente_corrente();
  v_mese date;
  v_aggiornato timestamptz;
  v_nome text;
  v_cognome text;
  v_mie integer;
  v_righe jsonb;
begin
  if v_cliente is null then
    raise exception 'Accesso non valido: entra di nuovo.' using errcode = '42501';
  end if;

  select max(m.mese) into v_mese
  from public.classifica_mensile m
  where m.mese <= date_trunc('month', public.oggi())::date;

  if v_mese is null then
    return jsonb_build_object('mese', null, 'aggiornato_il', null, 'righe', '[]'::jsonb);
  end if;

  select max(m.aggiornato_il) into v_aggiornato from public.classifica_mensile m where m.mese = v_mese;

  -- the client's first name and his surname, lower case, letters only («d'andrea» -> «dandrea»)
  select lower(split_part(btrim(c.nome), ' ', 1)),
         lower(regexp_replace(coalesce(c.cognome, ''), '[^[:alpha:]]', '', 'g'))
    into v_nome, v_cognome
  from public.clients c
  where c.id = v_cliente;

  -- a row is his when the first word is his first name and what follows, without the dot, is the start of his
  -- surname: «Andrea B.», «Andrea Bo.», «Andrea Boc.» are all Andrea Bocchini
  select count(*) into v_mie
  from public.classifica_mensile m
  where m.mese = v_mese
    and public.classifica_nome_suo(m.nome_visualizzato, v_nome, v_cognome);

  select coalesce(jsonb_agg(r.riga order by r.posizione, r.nome), '[]'::jsonb) into v_righe
  from (
    select
      rank() over (order by m.punti desc) as posizione,
      m.nome_visualizzato as nome,
      jsonb_build_object(
        'posizione', rank() over (order by m.punti desc),
        'nome', m.nome_visualizzato,
        'allenamenti', m.allenamenti,
        'previsti', m.previsti,
        'tracciamenti', m.tracciamenti,
        'giorni', m.giorni,
        'settimane_complete', m.settimane_complete,
        'settimane', m.settimane,
        'serie', m.serie,
        'punti', m.punti,
        'mia', v_mie = 1 and public.classifica_nome_suo(m.nome_visualizzato, v_nome, v_cognome)
      ) as riga
    from public.classifica_mensile m
    where m.mese = v_mese
    order by m.punti desc, m.nome_visualizzato
    limit 200
  ) r;

  return jsonb_build_object('mese', to_char(v_mese, 'YYYY-MM'), 'aggiornato_il', v_aggiornato, 'righe', v_righe);
end;
$$;

comment on function public.classifica_cliente() is
  'The students'' leaderboard for the client (1.94.0; on constancy since 1.101.0): { mese (AAAA-MM), aggiornato_il, righe [{ posizione, nome, allenamenti, previsti, tracciamenti, giorni, settimane_complete, settimane, serie, punti, mia }] } of the month of Rome or of the latest month before it with rows, at most 200. Never the CoachPlus id. Only for the caller''s own client (cliente_corrente(), else 42501).';
