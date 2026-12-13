-- Откат 20261213080000_bot_fin_trust. После него бот (с проверкой подтверждения) о деньгах не отвечает никому —
-- откатывать вместе с функцией tg-webhook или после неё.
begin;
drop trigger if exists bot_fin_trust_tg_changed_trg on public.profiles;
drop function if exists public.bot_fin_trust_tg_changed();
drop function if exists public.bot_fin_trust_state();
drop function if exists public.bot_fin_trust_off();
drop function if exists public.bot_fin_trust_redeem(text, text);
drop function if exists public.bot_fin_trust_code();
drop function if exists public.bot_fin_trust_me();
drop function if exists public.bot_fin_trust_can();
drop table if exists public.bot_fin_trust_code;
drop table if exists public.bot_fin_trust;
commit;
