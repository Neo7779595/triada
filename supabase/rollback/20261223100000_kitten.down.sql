-- Откат 20261223100000_kitten: котёнок убирается вместе с рыбками, покупками и журналом начислений.
-- Кабинет без этих функций работает: Нусайба остаётся с новостями, без маркета и заданий.
begin;

drop function if exists public.kitten_home(), public.kitten_act(text, text), public.kitten_claim(text), public.kitten_buy(text),
  public.kitten_use(text), public.kitten_freq(text), public._kitten_state(uuid, integer), public._kitten_today_state(uuid),
  public._kitten_week(uuid), public._kitten_settle(uuid), public._kitten_done(uuid, timestamptz), public._kitten_owns(uuid, text), public._kitten_me(),
  public._kitten_sets(), public._kitten_goods(), public._kitten_level(integer), public._kitten_today();
drop table if exists public.kitten_days, public.kitten_awards, public.kitten_items, public.kitten_pets;

commit;
