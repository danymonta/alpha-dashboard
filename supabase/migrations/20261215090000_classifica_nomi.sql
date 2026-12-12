-- Two students with the same display name (Dany, 12/12/2026: «se ci sono due con lo stesso iniziale del cognome
-- aggiungi la seconda lettera del cognome o la terza in base alla differenza»). CLAUDE.md section 34.
--
-- classifica_aggiorna refuses a list with the same nome_visualizzato twice (22023, with how to fix it), so the
-- leaderboard never shows two «Andrea B.»: Claude writes «Andrea Bo.» and «Andrea Ba.».
-- classifica_cliente recognises the client's row also with two or three letters of the surname: the first word
-- is his first name and the rest, without the dot, is the start of his surname (letters only). Still only when
-- exactly one row matches.

create function public.classifica_nome_suo(p_visualizzato text, p_nome text, p_cognome text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_nome is not null and p_cognome is not null and p_cognome <> ''
     and lower(n.primo) = p_nome
     and length(n.resto) between 1 and 3
     and starts_with(p_cognome, n.resto)
  from (
    select split_part(t.v, ' ', 1) as primo,
           regexp_replace(lower(substr(t.v, length(split_part(t.v, ' ', 1)) + 1)), '[^[:alpha:]]', '', 'g') as resto
    from (select regexp_replace(btrim(p_visualizzato), '\s+', ' ', 'g') as v) t
  ) n
$$;

comment on function public.classifica_nome_suo(text, text, text) is
  'Leaderboard (1.95.0): true when a display name («Andrea Bo.») is of the client with this first name and surname (lower case, surname letters only): same first word, and 1 to 3 letters that start the surname.';

revoke all on function public.classifica_nome_suo(text, text, text) from public, anon, authenticated;

create or replace function public.classifica_aggiorna(p_mese text, p_righe jsonb)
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
  v_nome text;
  v_nomi text[] := '{}';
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
    v_nome := lower(regexp_replace(btrim(v_riga ->> 'nome_visualizzato'), '\s+', ' ', 'g'));
    if v_nome = any (v_nomi) then
      raise exception 'Allievo %: il nome «%» c''è già: aggiungi la seconda o la terza lettera del cognome (es. «Andrea Bo.» e «Andrea Ba.»).',
        v_n, btrim(v_riga ->> 'nome_visualizzato') using errcode = '22023';
    end if;
    v_nomi := v_nomi || v_nome;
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
        'tracciamenti', m.tracciamenti,
        'questionari', m.questionari,
        'settimane_complete', m.settimane_complete,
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

