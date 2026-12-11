-- The introduction of an Aula module (Dany, 11/12/2026: the library of the exercises explained needs a
-- text before the videos: the logic behind each exercise, what to feel, and that the coach's indications
-- come first). A Markdown text the client reads before the lessons, written by the admin in
-- Settings › Onboarding › Aula; the same rights as the rest of the module (aula_moduli: only the admin
-- writes, the client reads it from campo_base_cliente()).
--
-- * aula_moduli.introduzione: Markdown, at most 5000 characters, optional.
-- * campo_base_di: the copy of 20261112090000_campo_base.sql, word for word, with 'introduzione' in the
--   document of each module.
-- * The text of the module «Come eseguire gli esercizi», only if it has none yet.

alter table public.aula_moduli
  add column introduzione text check (char_length(introduzione) <= 5000);

comment on column public.aula_moduli.introduzione is
  'The introduction the client reads before the lessons of the module (Markdown, at most 5000 characters).';

create or replace function public.campo_base_di(p_client_id uuid, p_team boolean)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_versione integer;
  v_lanciato boolean;
  v_imp public.onboarding_impostazioni;
  v_coach jsonb;
  v_prossima jsonb;
  v_aula jsonb;
  v_checkup jsonb;
  v_home jsonb;
  v_regole jsonb;
  v_regole_passo jsonb;
  v_community jsonb;
  v_gruppo text;
begin
  select coalesce(max(p.versione_flusso), 1) into v_versione from public.onboarding_percorsi p where p.client_id = p_client_id;
  v_lanciato := exists (
      select 1 from public.onboarding_passi s where s.client_id = p_client_id and s.passo = 'programma' and s.stato = 'fatto'
    ) or exists (select 1 from public.onboarding_percorsi p where p.client_id = p_client_id and p.stato = 'completato');
  select * into v_imp from public.onboarding_impostazioni;

  -- the blocks of a page of the home base (no video counts here: a video is shown, never recorded)
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', b.id, 'tipo', b.tipo, 'titolo', b.titolo, 'corpo', b.corpo,
           'youtube_id', b.youtube_id, 'url', b.url, 'obbligatorio', b.obbligatorio
         ) order by b.ordine, b.created_at) filter (where b.pagina = 'home'), '[]'::jsonb),
         coalesce(jsonb_agg(jsonb_build_object(
           'id', b.id, 'tipo', b.tipo, 'titolo', b.titolo, 'corpo', b.corpo,
           'youtube_id', b.youtube_id, 'url', b.url, 'obbligatorio', b.obbligatorio
         ) order by b.ordine, b.created_at) filter (where b.pagina = 'regole'), '[]'::jsonb),
         coalesce(jsonb_agg(jsonb_build_object(
           'id', b.id, 'tipo', b.tipo, 'titolo', b.titolo, 'corpo', b.corpo,
           'youtube_id', b.youtube_id, 'url', b.url, 'obbligatorio', b.obbligatorio
         ) order by b.ordine, b.created_at) filter (where b.pagina = 'community'), '[]'::jsonb)
    into v_home, v_regole, v_community
  from public.contenuti_blocchi b
  where b.versione_flusso = v_versione and b.pagina in ('home', 'regole', 'community') and b.pubblicato;

  -- the rules the client accepted in the onboarding: all in one place
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', b.id, 'tipo', b.tipo, 'titolo', b.titolo, 'corpo', b.corpo,
           'youtube_id', b.youtube_id, 'url', b.url, 'obbligatorio', b.obbligatorio
         ) order by b.ordine, b.created_at), '[]'::jsonb)
    into v_regole_passo
  from public.contenuti_blocchi b
  where b.versione_flusso = v_versione and b.pagina = 'passo' and b.passo = 'regole' and b.pubblicato and b.tipo = 'regola';

  -- the reference coach: the coach of the onboarding, else the coach of the project (name, photo and role only)
  select jsonb_build_object('nome', pr.nome, 'foto_url', pr.foto_url, 'ruolo', 'Fitness Coach')
    into v_coach
  from public.profiles pr
  where pr.id = coalesce(
          (select i.coach_id from public.onboarding_incarichi i where i.client_id = p_client_id),
          (select g.coach_id from public.pm_progetti g where g.client_id = p_client_id limit 1)
        )
    and pr.attivo;

  -- the next call booked with the team (the onboarding call or a checkpoint)
  select jsonb_build_object(
           'tipo', c.tipo,
           'giorno', (c.inizio at time zone 'Europe/Rome')::date,
           'ora', to_char(c.inizio at time zone 'Europe/Rome', 'HH24:MI'),
           'inizio', c.inizio,
           'meet_url', c.meet_url
         )
    into v_prossima
  from public.clienti_call c
  where c.client_id = p_client_id and c.stato = 'prenotata' and c.inizio > now() - interval '1 hour'
  order by c.inizio
  limit 1;

  select t.gruppo_privato_url into v_gruppo from public.clienti_telegram t where t.client_id = p_client_id;

  -- the Aula: never a draft; a module opens when published and (launched, or open during the onboarding);
  -- the content of a lesson only in an open module
  select coalesce(jsonb_agg(m.doc order by m.ordine, m.created_at), '[]'::jsonb)
    into v_aula
  from (
    select mo.ordine, mo.created_at,
           jsonb_build_object(
             'id', mo.id,
             'titolo', mo.titolo,
             'descrizione', mo.descrizione,
             'introduzione', mo.introduzione,
             'copertina_url', mo.copertina_url,
             'icona', mo.icona,
             'stato', mo.stato,
             'durante_onboarding', mo.durante_onboarding,
             'aperto', mo.stato = 'pubblicato' and (v_lanciato or mo.durante_onboarding),
             'lezioni_totali', (select count(*) from public.aula_lezioni l where l.modulo_id = mo.id and l.pubblicata),
             'lezioni_completate', (
               select count(*) from public.aula_lezioni l
               join public.aula_progressi g on g.lezione_id = l.id and g.client_id = p_client_id
               where l.modulo_id = mo.id and l.pubblicata and g.completata_il is not null),
             'lezioni', (
               select coalesce(jsonb_agg(
                        jsonb_build_object(
                          'id', l.id,
                          'titolo', l.titolo,
                          'tipo', l.tipo,
                          'obbligatoria', l.obbligatoria,
                          'completata_il', g.completata_il,
                          'percentuale', case when g.durata is null then 0
                                              else round(bit_count(g.visti)::numeric * 100 / g.durata, 2) end
                        )
                        || case when mo.stato = 'pubblicato' and (v_lanciato or mo.durante_onboarding or p_team)
                             then jsonb_build_object('corpo', l.corpo, 'youtube_id', l.youtube_id, 'url', l.url)
                             else '{}'::jsonb end
                        order by l.ordine, l.created_at), '[]'::jsonb)
               from public.aula_lezioni l
               left join public.aula_progressi g on g.lezione_id = l.id and g.client_id = p_client_id
               where l.modulo_id = mo.id and l.pubblicata)
           ) as doc
    from public.aula_moduli mo
    where mo.stato <> 'bozza'
  ) m;

  -- the check-ups, the most recent first; the team reads the notes too
  select coalesce(jsonb_agg(
           jsonb_build_object(
             'id', k.id,
             'giorno', k.giorno,
             'argomento', k.argomento,
             'resoconto', k.resoconto,
             'compiti', k.compiti,
             'fathom_url', k.fathom_url
           )
           || case when p_team then jsonb_build_object(
                'appunti', (select a.testo from public.clienti_checkup_appunti a where a.checkup_id = k.id),
                'coach', (select pr.nome from public.profiles pr where pr.id = k.coach_id),
                'call_id', k.call_id,
                'importato', k.notion_rif is not null)
              else '{}'::jsonb end
           order by k.giorno desc, k.created_at desc), '[]'::jsonb)
    into v_checkup
  from public.clienti_checkup k
  where k.client_id = p_client_id;

  return jsonb_build_object(
    'nome', public.onboarding_nome_cliente(p_client_id),
    'lanciato', v_lanciato,
    'home', v_home,
    'regole', v_regole,
    'regole_percorso', v_regole_passo,
    'community', v_community,
    'link_community', v_imp.link_community,
    'gruppo_privato_url', v_gruppo,
    'coach', v_coach,
    'prossima_call', v_prossima,
    'aula', v_aula,
    'checkup', v_checkup
  );
end;
$$;
revoke all on function public.campo_base_di(uuid, boolean) from public, anon, authenticated;

comment on function public.campo_base_di(uuid, boolean) is
  'The document of the home base for the client (p_team false) and the team (true): the Aula modules carry their introduzione from 1.91.0. Internal, no grants.';

update public.aula_moduli
set introduzione = E'## Prima di guardare i video\n\nQui trovi come eseguire ogni esercizio del percorso. Non solo i movimenti: ti spiego la logica che c''è dietro, perché un esercizio fatto bene è quello in cui senti lavorare il muscolo giusto, ripetizione dopo ripetizione.\n\n**In ogni video trovi**\n\n- la posizione di partenza e il movimento, passo per passo;\n- quali muscoli devi sentire lavorare, e dove;\n- gli errori più comuni e come accorgertene;\n- come rendere l''esercizio più facile o più difficile.\n\n**Un punto di riferimento, non una regola fissa**\n\nIl modo in cui eseguo io ogni esercizio è il riferimento per capire come si muovono i muscoli e cosa devi sentire. Il tuo programma però è costruito su di te: il tuo coach può chiederti una variante, un''ampiezza diversa, un altro tempo o un altro appoggio, in base al tuo corpo, ai tuoi test e ai tuoi progressi. **Vale sempre quello che ti indica il tuo coach**: salvo diverse indicazioni, segui il video.\n\n**Come usare questi video**\n\n1. Guarda il video dell''esercizio prima di farlo la prima volta.\n2. Eseguilo con calma e cerca la sensazione sul muscolo che ti indico.\n3. Se senti lavorare un''altra zona o senti un fastidio, fermati e scrivilo nel tuo gruppo Telegram, con il video della tua serie.\n4. Tornaci ogni volta che hai un dubbio: la tecnica si affina nel tempo.'
where titolo = 'Come eseguire gli esercizi' and introduzione is null;

-- the short description of the card, only if it is still the one of 20261130090000_aula_moduli_segnaposto.sql
update public.aula_moduli
set descrizione = 'La logica dietro ogni esercizio: come si esegue, cosa devi sentire lavorare e gli errori da evitare.'
where titolo = 'Come eseguire gli esercizi'
  and descrizione = 'La tecnica di ogni esercizio, passo per passo: cosa fare, cosa evitare e come renderlo più facile o più difficile.';
