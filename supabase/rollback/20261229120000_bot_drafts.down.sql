-- Откат 20261229120000_bot_drafts: бот перестаёт создавать задачи и записи; уже созданные остаются.
begin;
drop function if exists public.bot_draft_commit(uuid, text);
drop table if exists public.bot_drafts;
commit;
