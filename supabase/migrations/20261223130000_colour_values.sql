-- Цвет агентства и цвет сотрудника — только цвет: «#» и 3–8 шестнадцатеричных знаков.
-- Владелец меняет accent, сотрудник — свой color; кабинет ставит их в стиль страницы, в том числе у администратора.
-- Раньше туда проходила любая строка, а значит, и чужой код. Повторный запуск не падает.
update public.agencies set accent = null where accent is not null and accent !~* '^(#[0-9a-f]{3,8})?$';
update public.profiles set color = null where color is not null and color !~* '^(#[0-9a-f]{3,8})?$';
alter table public.agencies drop constraint if exists agencies_accent_colour;
alter table public.agencies add constraint agencies_accent_colour check (accent is null or accent ~* '^(#[0-9a-f]{3,8})?$');
alter table public.profiles drop constraint if exists profiles_color_colour;
alter table public.profiles add constraint profiles_color_colour check (color is null or color ~* '^(#[0-9a-f]{3,8})?$');
