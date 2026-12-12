-- The students' leaderboard in the client's Community tab (1.94.0, Dany, 12/12/2026: «così gli allievi entrano e
-- vedono»; detail chosen: position, name, points and the four counts). CLAUDE.md section 34, «Classifica degli
-- allievi».
--
-- classifica_cliente(): the client's own function (security definer, search_path '', cliente_corrente() first:
-- 42501 for a session with a profile, an OAuth token of Claude or an account that is not active). It gives the
-- leaderboard of the month of Rome, or of the latest month before it that has rows: the position (rank on the
-- points), the display name («Stefano T.»), the four counts and the points of every student, and «mia» on the
-- client's own row. Never the CoachPlus id, never anything else of another client. The own row is recognised by
-- the client's first name and the initial of his surname, and only when exactly one row matches (two «Andrea B.»
-- mark none). At most 200 rows.

create function public.classifica_cliente()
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
  v_chiave text;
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

  -- «Stefano T.» from Stefano Turci: the first word of the name and the initial of the surname, lower case
  select lower(split_part(btrim(c.nome), ' ', 1)) || ' ' || lower(left(btrim(coalesce(c.cognome, '')), 1)) || '.'
    into v_chiave
  from public.clients c
  where c.id = v_cliente;

  select count(*) into v_mie
  from public.classifica_mensile m
  where m.mese = v_mese
    and lower(regexp_replace(btrim(m.nome_visualizzato), '\s+', ' ', 'g')) = v_chiave;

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
        'mia', v_mie = 1 and lower(regexp_replace(btrim(m.nome_visualizzato), '\s+', ' ', 'g')) = v_chiave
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
  'The students'' leaderboard for the client (1.94.0): { mese (AAAA-MM), aggiornato_il, righe [{ posizione, nome, allenamenti, tracciamenti, questionari, settimane_complete, punti, mia }] } of the month of Rome or of the latest month before it with rows, at most 200. Never the CoachPlus id. Only for the caller''s own client (cliente_corrente(), else 42501).';

revoke all on function public.classifica_cliente() from public, anon;
grant execute on function public.classifica_cliente() to authenticated;
