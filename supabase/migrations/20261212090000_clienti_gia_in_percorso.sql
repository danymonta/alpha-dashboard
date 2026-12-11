-- «Clienti già in percorso» (1.92.0, CLAUDE.md section 34): the clients who entered with the old Google
-- form, before the onboarding of the app, get their client area once, as if they had already done the
-- onboarding, with the email they wrote in the form. Done once, from Impostazioni › Onboarding.
--
-- Why a migration: the user of a client is born only through handle_new_user, and its client's branch
-- wants a registration verified with a code and an invite that opens (the area open or a test invite).
-- Here nobody types a code and the area stays closed: the branch gets a second door, an import prepared by
-- the service role (onboarding_registrazioni.importazione), and the team's branch stays as it was. The rest
-- (all steps done, path completed, the onboarding tasks completed, the old answers) is one function of the
-- service role, so that it happens in one transaction.
--
-- * onboarding_registrazioni.importazione: a registration prepared by the import, not by /join.
-- * onboarding_importa_email(p_email, p_client_id): is the address free? null, or 'team', 'cliente', 'utente'.
-- * onboarding_importa_prepara(p_invito, p_email): the id reserved for the user. service_role only.
-- * handle_new_user: the import's door in the client's branch (onboarding_importa_registra, no grants).
-- * onboarding_importa_completa(p_client_id, p_inviato_il, p_risposte): steps done, path completed, tasks
--   completed, the questionnaire as sent (never in the queue of the sheet: the row is already there), the log.
--   service_role only.

-- ---------------------------------------------------------------------------
-- 1. The registration prepared by the import
-- ---------------------------------------------------------------------------
alter table public.onboarding_registrazioni add column importazione boolean not null default false;

comment on column public.onboarding_registrazioni.importazione is
  'A registration prepared by «Clienti già in percorso» (1.92.0, onboarding_importa_prepara): the user is created by the server with the email of the old form, without a code and with the client area closed. Lives a few seconds; handle_new_user deletes it.';

-- ---------------------------------------------------------------------------
-- 2. Is the address free for the access of a client? null, or why not. service_role only.
-- ---------------------------------------------------------------------------
create function public.onboarding_importa_email(p_email text, p_client_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when nullif(btrim(coalesce(p_email, '')), '') is null then 'vuota'
    when public.email_del_team(p_email) then 'team'
    when exists (
      select 1
      from auth.users u
      join public.clienti_account a on a.user_id = u.id
      where lower(u.email) = lower(btrim(p_email)) and a.client_id is distinct from p_client_id
    ) then 'cliente'
    when exists (select 1 from auth.users u where lower(u.email) = lower(btrim(p_email))) then 'utente'
    else null
  end;
$$;

comment on function public.onboarding_importa_email(text, uuid) is
  'Whether an address can be the access of a client imported by «Clienti già in percorso»: null when free, otherwise vuota, team (a profile or an invite of the team), cliente (another client''s access) or utente (a user of Auth already has it). service_role only.';

revoke all on function public.onboarding_importa_email(text, uuid) from public, anon, authenticated;
grant execute on function public.onboarding_importa_email(text, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 3. The id reserved for the user of an imported client. service_role only.
-- ---------------------------------------------------------------------------
create function public.onboarding_importa_prepara(p_invito uuid, p_email text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_cliente uuid;
  v_utente uuid;
begin
  select i.client_id into v_cliente
  from public.onboarding_inviti i
  where i.id = p_invito and i.stato in ('in_attesa_pagamento', 'attivo')
  for update;
  if not found then
    raise exception 'Invito non valido' using errcode = '22023';
  end if;
  if exists (select 1 from public.clienti_account a where a.client_id = v_cliente) then
    raise exception 'Il cliente ha già un accesso al percorso.' using errcode = '22023';
  end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or char_length(v_email) > 320 then
    raise exception 'Email non valida' using errcode = '22023';
  end if;
  if public.onboarding_importa_email(v_email, v_cliente) is not null then
    raise exception 'Questo indirizzo non si può usare per l''accesso del cliente.' using errcode = '22023';
  end if;

  delete from public.onboarding_registrazioni r where r.invito_id = p_invito;

  insert into public.onboarding_registrazioni (
    invito_id, chiave_hash, chiave_scade_il, email, verificato_il, importazione
  )
  values (
    p_invito,
    encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8')), 'hex'),
    now() + interval '10 minutes',
    v_email,
    now(),
    true
  )
  returning utente_id into v_utente;

  return v_utente;
end;
$$;

comment on function public.onboarding_importa_prepara(uuid, text) is
  'The id reserved for the user of a client imported by «Clienti già in percorso» (1.92.0), with the email of the old form: the invite alive, the client without an access, the address free. The server then creates the user with this id; handle_new_user writes the account. service_role only.';

revoke all on function public.onboarding_importa_prepara(uuid, text) from public, anon, authenticated;
grant execute on function public.onboarding_importa_prepara(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- 4. The account of an imported client, inside the creation of its user. No grants: only handle_new_user.
--    Never a notification, never an email; the address of the card stays as it is.
-- ---------------------------------------------------------------------------
create function public.onboarding_importa_registra(p_user_id uuid, p_invito uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cliente uuid;
begin
  select i.client_id into v_cliente from public.onboarding_inviti i where i.id = p_invito;

  insert into public.clienti_account (user_id, client_id) values (p_user_id, v_cliente);

  update public.onboarding_inviti i set stato = 'usato' where i.id = p_invito;

  insert into public.onboarding_eventi (client_id, tipo, attore, dettagli)
  values (v_cliente, 'importato', 'sistema', jsonb_build_object('invito_id', p_invito));

  delete from public.onboarding_registrazioni r where r.invito_id = p_invito;
end;
$$;

comment on function public.onboarding_importa_registra(uuid, uuid) is
  'The account of a client imported by «Clienti già in percorso» (1.92.0), inside the creation of its user: the account, the invite used, the log. No notification, no email, the card''s address untouched. No grants.';

revoke all on function public.onboarding_importa_registra(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. handle_new_user: the body of 20261109090000_clienti_account.sql, with the import's door in the client's
--    branch. The team's branch is unchanged.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(new.email);
  v_ruolo public.app_role;
  v_nome text;
  v_reg public.onboarding_registrazioni;
begin
  -- The client's branch: only a user born with the id a verified registration reserved. It never falls
  -- through to the team's branch: whatever is missing, the user is not created.
  select * into v_reg from public.onboarding_registrazioni r where r.utente_id = new.id for update;
  if found then
    -- «Clienti già in percorso» (1.92.0): a registration prepared by the server, without a code
    if v_reg.importazione then
      if v_reg.verificato_il is null
         or v_reg.verificato_il < now() - interval '10 minutes'
         or v_reg.email is null
         or v_email is distinct from v_reg.email
         or public.email_del_team(v_email)
         or public.email_di_cliente(v_email, new.id)
         or not exists (
           select 1 from public.onboarding_inviti i
           where i.id = v_reg.invito_id and i.stato in ('in_attesa_pagamento', 'attivo')
         )
         or exists (
           select 1 from public.onboarding_inviti i
           join public.clienti_account a on a.client_id = i.client_id
           where i.id = v_reg.invito_id
         ) then
        raise exception 'Registrazione non valida' using errcode = '42501';
      end if;

      perform public.onboarding_importa_registra(new.id, v_reg.invito_id);
      return new;
    end if;

    if not public.onboarding_invito_apribile(v_reg.invito_id)
       or v_reg.verificato_il is null
       or v_reg.verificato_il < now() - interval '10 minutes'
       or v_reg.email is null
       or v_email is distinct from v_reg.email
       or public.email_del_team(v_email)
       or public.email_di_cliente(v_email, new.id) then
      raise exception 'Registrazione non valida' using errcode = '42501';
    end if;

    perform public.onboarding_registra_cliente(new.id, v_reg.invito_id);
    return new;
  end if;

  -- The team's branch, as it was
  select i.ruolo into v_ruolo
  from public.invites i
  where i.email = v_email
    and not i.revocato;

  if v_ruolo is null then
    raise exception 'Accesso su invito: l''indirizzo % non è stato invitato', v_email
      using errcode = '42501';
  end if;

  v_nome := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    initcap(replace(split_part(v_email, '@', 1), '.', ' '))
  );

  insert into public.profiles (id, email, nome, ruolo, foto_url)
  values (new.id, v_email, v_nome, v_ruolo, public.foto_google(new.raw_user_meta_data))
  on conflict (id) do nothing;

  update public.invites
  set usato_at = coalesce(usato_at, now())
  where email = v_email;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. The imported client as if the onboarding were done: every step done, the path completed, the
--    onboarding tasks of the project completed (nothing else of the project), the old answers as a sent
--    questionnaire, the notification of the payment the start may have written taken away. Idempotent: a
--    second call finds everything done. service_role only.
-- ---------------------------------------------------------------------------
create function public.onboarding_importa_completa(p_client_id uuid, p_inviato_il timestamptz, p_risposte jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_inizio timestamptz := clock_timestamp();
  v_progetto uuid;
  v_passi integer;
  v_task integer;
  v_questionario boolean := false;
begin
  perform 1 from public.clients c where c.id = p_client_id for update;
  if not found then
    raise exception 'Cliente non trovato' using errcode = '22023';
  end if;
  if not exists (select 1 from public.clienti_account a where a.client_id = p_client_id) then
    raise exception 'Il cliente non ha ancora il suo accesso.' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.onboarding_eventi e where e.client_id = p_client_id and e.tipo = 'importato'
  ) then
    raise exception 'Questo cliente non è stato importato dal vecchio modulo.' using errcode = '22023';
  end if;

  update public.onboarding_passi s
  set stato = 'fatto',
      iniziato_il = coalesce(s.iniziato_il, now()),
      completato_il = coalesce(s.completato_il, now())
  where s.client_id = p_client_id and s.stato <> 'fatto';
  get diagnostics v_passi = row_count;

  update public.onboarding_percorsi p
  set stato = 'completato',
      giorno_zero = coalesce(p.giorno_zero, now()),
      completato_il = coalesce(p.completato_il, now())
  where p.client_id = p_client_id;

  -- the tasks of the list «Onboarding» the start added; the other tasks, the people and the time stay
  select p.id into v_progetto from public.pm_progetti p where p.client_id = p_client_id;
  if v_progetto is not null then
    update public.pm_task t
    set stato = 'completato'
    where t.progetto_id = v_progetto and t.chiave_onboarding is not null and t.stato <> 'completato';
    get diagnostics v_task = row_count;
  end if;

  -- the old answers, as a questionnaire sent on the day of the form; the row is already on the sheet
  if p_risposte is not null and jsonb_typeof(p_risposte) = 'object'
     and not exists (select 1 from public.onboarding_questionari q where q.client_id = p_client_id) then
    insert into public.onboarding_questionari (client_id, risposte, versione, schermata, inviato_il)
    values (p_client_id, p_risposte, 1, 4, coalesce(p_inviato_il, now()));
    v_questionario := true;
  end if;
  delete from public.onboarding_foglio f where f.client_id = p_client_id;

  -- what the completed tasks and the start wrote for a path that is not happening now
  delete from public.onboarding_eventi e
  where e.client_id = p_client_id and e.tipo = 'telegram_gruppo_creato' and e.created_at >= v_inizio;
  delete from public.notifiche n
  where n.tipo = 'onboarding_pagamento'
    and (n.chiave like 'onboarding/' || p_client_id::text || '/%' or n.link = '/onboarding/' || p_client_id::text);

  if v_passi > 0 or coalesce(v_task, 0) > 0 or v_questionario then
    insert into public.onboarding_eventi (client_id, tipo, attore, dettagli)
    values (p_client_id, 'onboarding_completato', 'sistema', jsonb_build_object('importato', true));
  end if;

  return jsonb_build_object(
    'client_id', p_client_id,
    'passi', v_passi,
    'task', coalesce(v_task, 0),
    'questionario', v_questionario
  );
end;
$$;

comment on function public.onboarding_importa_completa(uuid, timestamptz, jsonb) is
  'A client imported by «Clienti già in percorso» (1.92.0) as if the onboarding were done: steps done, path completed, the onboarding tasks of the project completed (nothing else of the project), the old answers as a questionnaire sent on the day of the form (never queued for the sheet), the notification of the payment taken away, the log. Idempotent. Returns { client_id, passi, task, questionario }. service_role only.';

revoke all on function public.onboarding_importa_completa(uuid, timestamptz, jsonb) from public, anon, authenticated;
grant execute on function public.onboarding_importa_completa(uuid, timestamptz, jsonb) to service_role;
