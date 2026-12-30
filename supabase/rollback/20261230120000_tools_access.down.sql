-- Откат 20261230120000_tools_access. ВНИМАНИЕ: все скрытые карточки снова видны команде, правила и пароли стираются.
-- Сначала вернуть прежнего бота (tg-webhook): новый спрашивает tools_for().
begin;
-- названия в старых сообщениях возвращаются до того, как исчезнет то, что их закрывало
do $$ begin if to_regprocedure('public._tools_scrub(uuid)') is not null then
  delete from public.tools_access; perform public._tools_scrub(a.id) from public.agencies a; end if; end $$;
drop trigger if exists tools_access_moved on public.tools;
drop policy if exists tools_access_read on public.tools;
drop policy if exists tools_access_edit on public.tools;
drop policy if exists tools_access_drop on public.tools;
drop function if exists public.tools_for(uuid), public.tools_access_set(uuid, text, text, uuid[], text, text), public.tools_access_list(), public.tools_open(uuid, text), public.tools_list(),
  public._tools_moved(), public._tools_scrub(uuid), public.tools_open_ids(), public._tools_see(uuid), public._tools_boss(uuid), public._tools_cat(text);
drop table if exists public._tools_tries, public._tools_unlocks, public.tools_access;
do $$ begin for i in 0..63 loop execute format('drop sequence if exists public._tools_n_%s', i); end loop; end $$;
notify pgrst, 'reload schema';
commit;
