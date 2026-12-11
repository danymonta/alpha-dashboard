-- «Clienti già in percorso» (1.92.0, 20261212090000_clienti_gia_in_percorso.sql): the registration prepared by
-- the import, and its functions for the service role only (never a session, never an OAuth token).
begin;
create extension if not exists pgtap with schema extensions;
set local search_path to extensions, public;

select plan(11);

select has_column('public', 'onboarding_registrazioni', 'importazione', 'la registrazione sa se viene dall''importazione');
select col_default_is('public', 'onboarding_registrazioni', 'importazione', 'false', 'di base non è un''importazione');

select ok(
  not has_function_privilege('authenticated', 'public.onboarding_importa_email(text, uuid)', 'execute')
    and not has_function_privilege('anon', 'public.onboarding_importa_email(text, uuid)', 'execute'),
  'onboarding_importa_email: nessuna sessione'
);
select ok(
  not has_function_privilege('authenticated', 'public.onboarding_importa_prepara(uuid, text)', 'execute')
    and not has_function_privilege('anon', 'public.onboarding_importa_prepara(uuid, text)', 'execute'),
  'onboarding_importa_prepara: nessuna sessione'
);
select ok(
  not has_function_privilege('authenticated', 'public.onboarding_importa_completa(uuid, timestamptz, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.onboarding_importa_completa(uuid, timestamptz, jsonb)', 'execute'),
  'onboarding_importa_completa: nessuna sessione'
);
select ok(
  not has_function_privilege('authenticated', 'public.onboarding_importa_registra(uuid, uuid)', 'execute')
    and not has_function_privilege('anon', 'public.onboarding_importa_registra(uuid, uuid)', 'execute'),
  'onboarding_importa_registra: nessuna sessione (la chiama handle_new_user)'
);
select ok(has_function_privilege('service_role', 'public.onboarding_importa_email(text, uuid)', 'execute'), 'il service role controlla l''email');
select ok(has_function_privilege('service_role', 'public.onboarding_importa_prepara(uuid, text)', 'execute'), 'il service role prepara');
select ok(has_function_privilege('service_role', 'public.onboarding_importa_completa(uuid, timestamptz, jsonb)', 'execute'), 'il service role completa');

select is(public.onboarding_importa_email('', null), 'vuota', 'un''email vuota non è libera');
select throws_ok(
  $$ select public.onboarding_importa_completa(gen_random_uuid(), now(), null) $$,
  '22023',
  'Cliente non trovato',
  'un cliente che non c''è non si completa'
);

select * from finish();
rollback;
