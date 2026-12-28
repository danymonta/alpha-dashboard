-- Lighter reads (Dany, 28/12/2026: «alcune cose non me le carica»). On 28/12/2026 at 22:01 the pages timed out:
-- opening Clienti asked the same heavy function four times, and every call of a new connection spends its time
-- planning the row policies of views inside views, many times over. A few pages in a row filled the small server.
--
-- 1. The admin's reads that check legge_come_admin() as their first statement read as their owner: the check stays
--    exactly where it was (42501 for everyone else, a deactivated account and a Claude token outside an approved
--    request), only the per-row policies, always true for the admin, are not planned again.
-- 2. clienti_conteggi(): how many clients in each state, in one call.

alter function public.metriche_periodo(date, date) security definer;
alter function public.metriche_setting(date, date) security definer;
alter function public.cash_mensile(integer, date) security definer;
alter function public.da_incassare() security definer;
alter function public.previsione_cassa(integer) security definer;
alter function public.avanzamento_obiettivi(date) security definer;
alter function public.metriche_per_fonte(date, date) security definer;
alter function public.oggi_team() security definer;
alter function public.clienti_elenco(public.client_status[]) security definer;
alter function public.provvigioni_riepilogo(integer) security definer;
alter function public.provvigioni_per_vendita(uuid) security definer;

create function public.clienti_conteggi()
returns table (stato public.client_status, clienti integer, con_percorso integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not public.is_admin() or public.da_client_oauth() then
    raise exception 'I clienti li conta solo l''admin' using errcode = '42501';
  end if;
  return query
  select st.stato, count(*)::integer, count(*) filter (where st.numero_vendite > 0)::integer
  from public.v_client_status st
  group by st.stato
  order by st.stato;
end;
$$;
revoke all on function public.clienti_conteggi() from public, anon;
grant execute on function public.clienti_conteggi() to authenticated;
comment on function public.clienti_conteggi() is
  'How many clients in each state, and how many of them have a programme (the rows of clienti_elenco): the tabs and the filters of Clienti in one call. Admin only, never an OAuth token.';
