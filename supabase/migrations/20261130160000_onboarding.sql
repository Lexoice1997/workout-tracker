-- Знакомство: цель, опыт и дни в неделю → готовая программа.
-- 2–3 дня — «Всё тело», 4 — «Верх / низ», 5 — «Верх / низ + руки».

-- 1. Ответы знакомства — в профиль (пригодятся для калорий и советов)
alter table public.profiles
  add column if not exists goal text check (goal in ('muscle', 'strength', 'lean', 'fit')),
  add column if not exists experience text check (experience in ('new', 'mid', 'pro')),
  add column if not exists days_per_week smallint check (days_per_week between 2 and 5);

-- 2. Стабильный ключ шаблона: клиент выбирает по нему, а не по названию
alter table public.programs add column if not exists template_key text;
create unique index if not exists programs_template_key on public.programs (template_key) where user_id is null;

update public.programs set template_key = case title
  when 'Всё тело — 3 дня' then 'full-body-3'
  when 'Дома с гантелями — 3 дня' then 'home-3'
  when 'Жим / тяга / ноги — 3 дня' then 'ppl-3'
  when 'Верх / низ — 4 дня' then 'upper-lower-4'
end
where user_id is null and template_key is null;

-- 3. Новые шаблоны собираем из существующих дней: одни и те же упражнения не дублируем в SQL
do $$
declare
  src uuid;
  pid uuid;
  arms uuid;
begin
  -- Всё тело — 2 дня: дни A и B из трёхдневной, Пн и Чт
  if not exists (select 1 from public.programs where user_id is null and template_key = 'full-body-2') then
    select id into src from public.programs where user_id is null and template_key = 'full-body-3';
    insert into public.programs (user_id, title, description, level, is_active, template_key)
    values (null, 'Всё тело — 2 дня', 'Две тренировки на всё тело в неделю — когда времени мало, а прогресс нужен.', 'beginner', false, 'full-body-2')
    returning id into pid;
    insert into public.program_days (user_id, program_id, code, title, weekday, sort)
    select null, pid, code, title, case code when 'a' then 1 else 4 end, sort
    from public.program_days where program_id = src and code in ('a', 'b');
    insert into public.program_exercises (user_id, day_id, exercise_id, sets, rep_min, rep_max, step_kg, start_kg, is_main, sort)
    select null, nd.id, pe.exercise_id, pe.sets, pe.rep_min, pe.rep_max, pe.step_kg, pe.start_kg, pe.is_main, pe.sort
    from public.program_exercises pe
    join public.program_days od on od.id = pe.day_id and od.program_id = src
    join public.program_days nd on nd.program_id = pid and nd.code = od.code;
  end if;

  -- Верх / низ + руки — 5 дней: четыре дня из «Верх / низ» + день рук и плеч в четверг
  if not exists (select 1 from public.programs where user_id is null and template_key = 'upper-lower-arms-5') then
    select id into src from public.programs where user_id is null and template_key = 'upper-lower-4';
    insert into public.programs (user_id, title, description, level, is_active, template_key)
    values (null, 'Верх / низ + руки — 5 дней', 'Для опытных: верх и низ по два раза, пятый день — руки и плечи.', 'advanced', false, 'upper-lower-arms-5')
    returning id into pid;
    insert into public.program_days (user_id, program_id, code, title, weekday, sort)
    select null, pid, code, title,
           case code when 'lower-a' then 1 when 'upper-a' then 2 when 'lower-b' then 5 else 6 end,
           case code when 'lower-a' then 1 when 'upper-a' then 2 when 'lower-b' then 4 else 5 end
    from public.program_days where program_id = src;
    insert into public.program_exercises (user_id, day_id, exercise_id, sets, rep_min, rep_max, step_kg, start_kg, is_main, sort)
    select null, nd.id, pe.exercise_id, pe.sets, pe.rep_min, pe.rep_max, pe.step_kg, pe.start_kg, pe.is_main, pe.sort
    from public.program_exercises pe
    join public.program_days od on od.id = pe.day_id and od.program_id = src
    join public.program_days nd on nd.program_id = pid and nd.code = od.code;

    insert into public.program_days (user_id, program_id, code, title, weekday, sort)
    values (null, pid, 'arms', 'Руки и плечи', 4, 3)
    returning id into arms;
    insert into public.program_exercises (user_id, day_id, exercise_id, sets, rep_min, rep_max, is_main, sort)
    select null, arms, e.id, s.sets, s.rep_min, s.rep_max, s.is_main, s.sort
    from (values
      ('Жим гантелей сидя',          3,  8, 10, true,  1),
      ('Махи гантелями в стороны',   4, 12, 15, false, 2),
      ('Подъём штанги на бицепс',    3,  8, 10, false, 3),
      ('Отжимания на брусьях',       3,  8, 12, false, 4),
      ('Молотки с гантелями',        3, 10, 12, false, 5),
      ('Трицепс в блоке, канат',     3, 10, 12, false, 6)
    ) as s(name, sets, rep_min, rep_max, is_main, sort)
    join public.exercises e on e.user_id is null and e.name = s.name;
  end if;

  if (select count(*) from public.programs where user_id is null and template_key is not null) <> 6 then
    raise exception 'Ожидалось 6 шаблонов с ключом';
  end if;
end $$;
