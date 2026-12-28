-- Fast reads (Dany, 27/12/2026: "il quanto più fluida possibile").
--
-- In production a list of 337 tasks took 1.5-3 seconds and the clients 2: the read policies called
-- their functions (is_admin, current_role, pm_puo_vedere…) once per row, each one reading the
-- profile, the token and the memberships again. Same rules, same answers: here the functions
-- without arguments are evaluated once per statement, `(select f())`, and the projects of a
-- person are read once, as an array. Nobody sees a row more or a row less
-- (122_letture_veloci.sql compares the two for every role).
--
-- A new policy that calls a function without arguments is written `(select public.f())`:
-- 122_letture_veloci.sql refuses the others.

-- ---------------------------------------------------------------------------
-- A. The projects of who asks, once per statement
-- ---------------------------------------------------------------------------
-- security definer: pm_membri has its own read policy, which asks this same question
create function public.pm_progetti_miei(p_solo_gestiti boolean default false)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  -- pm_livello_corrente() is null for a deactivated account and for a token of Claude outside an
  -- approved request: no project then, as in pm_puo_vedere and pm_puo_gestire
  select case
    when x.livello is null or (p_solo_gestiti and x.livello <> 'manager') then '{}'::uuid[]
    else coalesce(
      (select array_agg(m.progetto_id) from public.pm_membri m where m.profile_id = (select auth.uid())),
      '{}'::uuid[]
    )
  end
  from (select public.pm_livello_corrente() as livello) x;
$$;
comment on function public.pm_progetti_miei(boolean) is
  'The projects the caller is a member of (with true, the ones he manages as a manager), for the read policies: once per statement instead of once per row. The admin of the projects sees all of them by level.';
revoke all on function public.pm_progetti_miei(boolean) from public, anon;
grant execute on function public.pm_progetti_miei(boolean) to authenticated, service_role;

alter policy pm_progetti_select on public.pm_progetti
  using ((select public.pm_livello_corrente()) = 'admin' or id = any ((select public.pm_progetti_miei())::uuid[]));
alter policy pm_membri_select on public.pm_membri
  using ((select public.pm_livello_corrente()) = 'admin' or progetto_id = any ((select public.pm_progetti_miei())::uuid[]));
alter policy pm_tasklist_select on public.pm_tasklist
  using ((select public.pm_livello_corrente()) = 'admin' or progetto_id = any ((select public.pm_progetti_miei())::uuid[]));
-- "for all": it is read by every select too
alter policy pm_tasklist_write on public.pm_tasklist
  using ((select public.pm_livello_corrente()) = 'admin' or progetto_id = any ((select public.pm_progetti_miei(true))::uuid[]))
  with check (public.pm_puo_gestire(progetto_id));
alter policy pm_task_select on public.pm_task
  using ((select public.pm_livello_corrente()) = 'admin' or progetto_id = any ((select public.pm_progetti_miei())::uuid[]));
alter policy pm_note_select on public.pm_note
  using ((select public.pm_livello_corrente()) = 'admin' or progetto_id = any ((select public.pm_progetti_miei())::uuid[]));
alter policy pm_tempo_select on public.pm_tempo
  using (
    profile_id = (select auth.uid())
    or (minuti is not null and (
      (select public.pm_livello_corrente()) = 'admin' or progetto_id = any ((select public.pm_progetti_miei(true))::uuid[])
    ))
  );

-- ---------------------------------------------------------------------------
-- B. The functions without arguments, once per statement in every other policy
-- ---------------------------------------------------------------------------
alter policy audit_log_select_admin on public.audit_log
  using ((select public.is_admin()));
alter policy call_analisi_lettura on public.call_analisi
  using (((select public.is_admin()) OR (((select public."current_role"()) = 'closer'::public.app_role) AND (EXISTS ( SELECT 1
   FROM public.calls c
  WHERE ((c.id = call_analisi.call_id) AND (c.closer_id = (select auth.uid()))))))));
alter policy call_analisi_setter_lettura on public.call_analisi_setter
  using (((select public.is_admin()) OR (((select public."current_role"()) = 'closer'::public.app_role) AND (EXISTS ( SELECT 1
   FROM public.calls c
  WHERE ((c.id = call_analisi_setter.call_id) AND (c.closer_id = (select auth.uid())))))) OR (((select public."current_role"()) = 'setter'::public.app_role) AND (EXISTS ( SELECT 1
   FROM public.calls c
  WHERE ((c.id = call_analisi_setter.call_id) AND (c.setter_id = (select auth.uid()))))))));
alter policy call_lavori_stato_admin on public.call_lavori_stato
  using ((select public.is_admin()));
alter policy call_pitch_all_admin on public.call_pitch
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy call_pitch_delete_assigned_closer on public.call_pitch
  using ((((select public."current_role"()) = 'closer'::public.app_role) AND (EXISTS ( SELECT 1
   FROM public.calls c
  WHERE ((c.id = call_pitch.call_id) AND (c.closer_id = (select auth.uid())))))));
alter policy call_pitch_insert_assigned_closer on public.call_pitch
  with check ((((select public."current_role"()) = 'closer'::public.app_role) AND (EXISTS ( SELECT 1
   FROM public.calls c
  WHERE ((c.id = call_pitch.call_id) AND (c.closer_id = (select auth.uid())))))));
alter policy call_pitch_select_assigned_closer on public.call_pitch
  using ((((select public."current_role"()) = 'closer'::public.app_role) AND (EXISTS ( SELECT 1
   FROM public.calls c
  WHERE ((c.id = call_pitch.call_id) AND (c.closer_id = (select auth.uid())))))));
alter policy call_pitch_update_assigned_closer on public.call_pitch
  using ((((select public."current_role"()) = 'closer'::public.app_role) AND (EXISTS ( SELECT 1
   FROM public.calls c
  WHERE ((c.id = call_pitch.call_id) AND (c.closer_id = (select auth.uid())))))))
  with check ((((select public."current_role"()) = 'closer'::public.app_role) AND (EXISTS ( SELECT 1
   FROM public.calls c
  WHERE ((c.id = call_pitch.call_id) AND (c.closer_id = (select auth.uid())))))));
alter policy call_registrazioni_lettura on public.call_registrazioni
  using (((select public.is_admin()) OR (((select public."current_role"()) = 'closer'::public.app_role) AND (EXISTS ( SELECT 1
   FROM public.calls c
  WHERE ((c.id = call_registrazioni.call_id) AND (c.closer_id = (select auth.uid()))))))));
alter policy call_spunti_setter_propri on public.call_spunti_setter
  using (((setter_id = (select auth.uid())) AND ((select public."current_role"()) = ANY (ARRAY['admin'::public.app_role, 'setter'::public.app_role]))));
alter policy call_valutazioni_proprie on public.call_valutazioni
  using (((closer_id = (select auth.uid())) AND ((select public."current_role"()) = ANY (ARRAY['admin'::public.app_role, 'closer'::public.app_role]))));
alter policy calls_all_admin on public.calls
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy calls_insert_own_setter on public.calls
  with check ((((select public."current_role"()) = 'setter'::public.app_role) AND (setter_id = (select auth.uid())) AND public.lead_appartiene_al_setter(lead_id, (select auth.uid()))));
alter policy calls_select_assigned_closer on public.calls
  using ((((select public."current_role"()) = 'closer'::public.app_role) AND (closer_id = (select auth.uid()))));
alter policy calls_select_own_setter on public.calls
  using ((((select public."current_role"()) = 'setter'::public.app_role) AND (setter_id = (select auth.uid()))));
alter policy calls_update_assigned_closer on public.calls
  using ((((select public."current_role"()) = 'closer'::public.app_role) AND (closer_id = (select auth.uid()))))
  with check ((((select public."current_role"()) = 'closer'::public.app_role) AND (closer_id = (select auth.uid()))));
alter policy calls_update_own_setter on public.calls
  using ((((select public."current_role"()) = 'setter'::public.app_role) AND (setter_id = (select auth.uid()))))
  with check ((((select public."current_role"()) = 'setter'::public.app_role) AND (setter_id = (select auth.uid())) AND public.lead_appartiene_al_setter(lead_id, (select auth.uid()))));
alter policy clienti_cartelle_admin on public.clienti_cartelle
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy clienti_chiusure_admin on public.clienti_chiusure
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy clienti_chiusure_closer_lettura on public.clienti_chiusure
  using ((((select public."current_role"()) = 'closer'::public.app_role) AND (EXISTS ( SELECT 1
   FROM public.clients c
  WHERE (c.id = clienti_chiusure.client_id)))));
alter policy clienti_sospensioni_admin on public.clienti_sospensioni
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy clienti_sospensioni_closer_lettura on public.clienti_sospensioni
  using ((((select public."current_role"()) = 'closer'::public.app_role) AND (EXISTS ( SELECT 1
   FROM public.clients c
  WHERE (c.id = clienti_sospensioni.client_id)))));
alter policy clients_all_admin on public.clients
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy clients_insert_own_closer on public.clients
  with check ((((select public."current_role"()) = 'closer'::public.app_role) AND (closer_id = (select auth.uid()))));
alter policy clients_select_own_closer on public.clients
  using ((((select public."current_role"()) = 'closer'::public.app_role) AND ((closer_id = (select auth.uid())) OR (EXISTS ( SELECT 1
   FROM public.calls c
  WHERE ((c.lead_id = clients.lead_id) AND (c.closer_id = (select auth.uid()))))))));
alter policy commission_payouts_all_admin on public.commission_payouts
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy commission_rules_all_admin on public.commission_rules
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy expenses_all_admin on public.expenses
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy fathom_collegamento_admin on public.fathom_collegamento
  using ((select public.is_admin()));
alter policy insight_esecuzioni_admin_lettura on public.insight_esecuzioni
  using ((select public.is_admin()));
alter policy insight_fatto_inserimento on public.insight_fatto
  with check ((select public.insight_puo_leggere()));
alter policy insight_fatto_lettura on public.insight_fatto
  using ((select public.insight_puo_leggere()));
alter policy insight_fatto_modifica on public.insight_fatto
  using ((select public.insight_puo_leggere()))
  with check ((select public.insight_puo_leggere()));
alter policy insight_impostazioni_admin_lettura on public.insight_impostazioni
  using ((select public.is_admin()));
alter policy insight_recap_lettura on public.insight_recap
  using ((select public.insight_puo_leggere()));
alter policy instagram_collegamento_admin_lettura on public.instagram_collegamento
  using ((select public.is_admin()));
alter policy instagram_collegamento_admin_modifica on public.instagram_collegamento
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy instagram_esclusi_admin on public.instagram_esclusi
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy invites_all_admin on public.invites
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy lead_contenuto_admin on public.lead_contenuto
  using ((select public.is_admin()));
alter policy leads_all_admin on public.leads
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy leads_insert_own_setter on public.leads
  with check ((((select public."current_role"()) = 'setter'::public.app_role) AND (setter_id = (select auth.uid()))));
alter policy leads_select_assigned_closer on public.leads
  using ((((select public."current_role"()) = 'closer'::public.app_role) AND (EXISTS ( SELECT 1
   FROM public.calls c
  WHERE ((c.lead_id = leads.id) AND (c.closer_id = (select auth.uid())))))));
alter policy leads_select_own_setter on public.leads
  using ((((select public."current_role"()) = 'setter'::public.app_role) AND (setter_id = (select auth.uid()))));
alter policy leads_update_own_setter on public.leads
  using ((((select public."current_role"()) = 'setter'::public.app_role) AND (setter_id = (select auth.uid()))))
  with check ((((select public."current_role"()) = 'setter'::public.app_role) AND (setter_id = (select auth.uid()))));
alter policy marketing_lavori_stato_admin on public.marketing_lavori_stato
  using ((select public.is_admin()));
alter policy messenger_collegamento_admin_lettura on public.messenger_collegamento
  using ((select public.is_admin()));
alter policy messenger_esclusi_admin on public.messenger_esclusi
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy obiettivi_mese_admin on public.obiettivi_mese
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy payments_all_admin on public.payments
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy payments_select_own_closer on public.payments
  using ((((select public."current_role"()) = 'closer'::public.app_role) AND (EXISTS ( SELECT 1
   FROM public.sales s
  WHERE ((s.id = payments.sale_id) AND (s.closer_id = (select auth.uid())))))));
alter policy payments_update_own_closer on public.payments
  using ((((select public."current_role"()) = 'closer'::public.app_role) AND (EXISTS ( SELECT 1
   FROM public.sales s
  WHERE ((s.id = payments.sale_id) AND (s.closer_id = (select auth.uid())))))))
  with check ((((select public."current_role"()) = 'closer'::public.app_role) AND (EXISTS ( SELECT 1
   FROM public.sales s
  WHERE ((s.id = payments.sale_id) AND (s.closer_id = (select auth.uid())))))));
alter policy pm_modelli_select on public.pm_modelli
  using (((select public.pm_livello_corrente()) IS NOT NULL));
alter policy pm_modelli_write on public.pm_modelli
  using (((select public.pm_livello_corrente()) = 'admin'::public.pm_livello))
  with check (((select public.pm_livello_corrente()) = 'admin'::public.pm_livello));
alter policy pm_modelli_voci_select on public.pm_modelli_voci
  using (((select public.pm_livello_corrente()) IS NOT NULL));
alter policy pm_modelli_voci_write on public.pm_modelli_voci
  using (((select public.pm_livello_corrente()) = 'admin'::public.pm_livello))
  with check (((select public.pm_livello_corrente()) = 'admin'::public.pm_livello));
alter policy pm_note_delete on public.pm_note
  using (((autore_id = (select auth.uid())) OR ((select public.pm_livello_corrente()) = 'admin'::public.pm_livello)));
alter policy pm_note_update on public.pm_note
  using (((autore_id = (select auth.uid())) OR ((select public.pm_livello_corrente()) = 'admin'::public.pm_livello)))
  with check (public.pm_puo_vedere(progetto_id));
alter policy pm_progetti_delete on public.pm_progetti
  using (((select public.pm_livello_corrente()) = 'admin'::public.pm_livello));
alter policy pm_reparti_select on public.pm_reparti
  using (((select public.pm_livello_corrente()) IS NOT NULL));
alter policy pm_reparti_write on public.pm_reparti
  using (((select public.pm_livello_corrente()) = 'admin'::public.pm_livello))
  with check (((select public.pm_livello_corrente()) = 'admin'::public.pm_livello));
alter policy pm_tempo_delete on public.pm_tempo
  using (((profile_id = (select auth.uid())) OR ((select public.pm_livello_corrente()) = 'admin'::public.pm_livello)));
alter policy pm_tempo_update on public.pm_tempo
  using (((profile_id = (select auth.uid())) OR ((select public.pm_livello_corrente()) = 'admin'::public.pm_livello)))
  with check ((((profile_id = (select auth.uid())) AND public.pm_puo_vedere(progetto_id)) OR ((select public.pm_livello_corrente()) = 'admin'::public.pm_livello)));
alter policy products_select_economics on public.products
  using (COALESCE(((select public."current_role"()) = ANY (ARRAY['admin'::public.app_role, 'setter'::public.app_role, 'closer'::public.app_role])), false));
alter policy products_write_admin on public.products
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy profiles_insert_admin on public.profiles
  with check ((select public.is_admin()));
alter policy profiles_update_admin on public.profiles
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy promemoria_percorso_admin_lettura on public.promemoria_percorso
  using ((select public.is_admin()));
alter policy report_proposte_instagram_admin_decide on public.report_proposte_instagram
  using (((select public.is_admin()) AND (stato = 'da_confermare'::public.proposta_stato)))
  with check ((select public.is_admin()));
alter policy report_proposte_instagram_admin_lettura on public.report_proposte_instagram
  using ((select public.is_admin()));
alter policy report_proposte_instagram_setter_decide on public.report_proposte_instagram
  using ((((select public."current_role"()) = 'setter'::public.app_role) AND (setter_id = (select auth.uid())) AND (stato = 'da_confermare'::public.proposta_stato)))
  with check ((((select public."current_role"()) = 'setter'::public.app_role) AND (setter_id = (select auth.uid()))));
alter policy report_proposte_instagram_setter_lettura on public.report_proposte_instagram
  using ((((select public."current_role"()) = 'setter'::public.app_role) AND (setter_id = (select auth.uid()))));
alter policy sales_all_admin on public.sales
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy sales_insert_own_closer on public.sales
  with check ((((select public."current_role"()) = 'closer'::public.app_role) AND (closer_id = (select auth.uid()))));
alter policy sales_select_own_closer on public.sales
  using ((((select public."current_role"()) = 'closer'::public.app_role) AND (closer_id = (select auth.uid()))));
alter policy setter_daily_reports_all_admin on public.setter_daily_reports
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
alter policy setter_daily_reports_insert_own on public.setter_daily_reports
  with check ((((select public."current_role"()) = 'setter'::public.app_role) AND (setter_id = (select auth.uid())) AND (data <= (select public.oggi()))));
alter policy setter_daily_reports_select_own on public.setter_daily_reports
  using ((((select public."current_role"()) = 'setter'::public.app_role) AND (setter_id = (select auth.uid()))));
alter policy setter_daily_reports_update_own on public.setter_daily_reports
  using ((((select public."current_role"()) = 'setter'::public.app_role) AND (setter_id = (select auth.uid()))))
  with check ((((select public."current_role"()) = 'setter'::public.app_role) AND (setter_id = (select auth.uid())) AND (data <= (select public.oggi()))));
alter policy vendite_contratti_admin on public.vendite_contratti
  using ((select public.is_admin()))
  with check ((select public.is_admin()));
