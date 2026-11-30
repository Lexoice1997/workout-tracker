-- Шаблоны программ: строки programs/program_days/program_exercises с user_id = null.
-- RLS «read global and own» уже отдаёт их всем, а писать в них никто не может (update/delete — только свои).
-- Клиент копирует шаблон к себе одной функцией create_program_from_template.

-- 1. Описание шаблона для экрана выбора
alter table public.programs
  add column description text,
  add column level text check (level in ('beginner', 'intermediate', 'advanced')),
  -- шаблон не может быть активной программой: иначе его подхватил бы любой запрос is_active без фильтра по user_id
  add constraint programs_template_inactive check (user_id is not null or not is_active);

-- 2. Каталог: упражнения, которых не хватает шаблонам
insert into public.exercises (user_id, name, equipment, default_step_kg) values
  (null, 'Румынская тяга со штангой',  'barbell',    2.5),
  (null, 'Становая тяга',              'barbell',    5),
  (null, 'Жим штанги стоя',            'barbell',    2.5),
  (null, 'Тяга штанги в наклоне',      'barbell',    2.5),
  (null, 'Подъём штанги на бицепс',    'barbell',    1),
  (null, 'Жим гантелей сидя',          'dumbbell',   2),
  (null, 'Жим гантелей лёжа',          'dumbbell',   2),
  (null, 'Тяга гантели в наклоне',     'dumbbell',   2),
  (null, 'Подъём гантелей на бицепс',  'dumbbell',   1),
  (null, 'Молотки с гантелями',        'dumbbell',   1),
  (null, 'Гоблет-присед',              'dumbbell',   2),
  (null, 'Румынская тяга с гантелями', 'dumbbell',   2),
  (null, 'Выпады с гантелями',         'dumbbell',   2),
  (null, 'Разведения гантелей лёжа',   'dumbbell',   1),
  (null, 'Тяга горизонтального блока', 'cable',      5),
  (null, 'Кроссовер в блоке',          'cable',      2.5),
  (null, 'Жим в тренажёре на грудь',   'machine',    5),
  (null, 'Подтягивания',               'bodyweight', null),
  (null, 'Отжимания',                  'bodyweight', null),
  (null, 'Отжимания на брусьях',       'bodyweight', null)
on conflict (user_id, name) do nothing;

-- 3. Шаблоны
do $$
declare
  t record;
  pid uuid;
  expected int;
  inserted int;
begin
  for t in
    select * from (values
      ('full-body', 'Всё тело — 3 дня', 'beginner',
       'Всё тело за тренировку, 3 раза в неделю. Базовые упражнения со штангой и тренажёры — лучший старт на первый год.'),
      ('home', 'Дома с гантелями — 3 дня', 'beginner',
       'Гантели и свой вес, 3 раза в неделю. Нужны разборные гантели и скамья — можно и на полу.'),
      ('ppl', 'Жим / тяга / ноги — 3 дня', 'intermediate',
       'Жимы, тяги и ноги в разные дни. Каждая мышца раз в неделю, но большим объёмом.'),
      ('upper-lower', 'Верх / низ — 4 дня', 'intermediate',
       'Верх и низ по два раза в неделю: один день тяжёлый, другой объёмный. Для тех, кто тренируется больше года.')
    ) as v(key, title, level, description)
  loop
    if exists (select 1 from public.programs where user_id is null and title = t.title) then
      continue; -- миграцию можно прогнать повторно
    end if;

    insert into public.programs (user_id, title, description, level, is_active)
    values (null, t.title, t.description, t.level, false)
    returning id into pid;

    insert into public.program_days (user_id, program_id, code, title, weekday, sort)
    select null, pid, d.code, d.title, d.weekday, d.sort
    from (values
      ('full-body',   'a', 'Всё тело A',        1, 1),
      ('full-body',   'b', 'Всё тело B',        3, 2),
      ('full-body',   'c', 'Всё тело C',        5, 3),
      ('home',        'a', 'Дом A',             1, 1),
      ('home',        'b', 'Дом B',             3, 2),
      ('home',        'c', 'Дом C',             5, 3),
      ('ppl',         'push', 'Жим',            1, 1),
      ('ppl',         'pull', 'Тяга',           3, 2),
      ('ppl',         'legs', 'Ноги',           5, 3),
      ('upper-lower', 'lower-a', 'Низ A (тяжёлый)', 1, 1),
      ('upper-lower', 'upper-a', 'Верх A (тяжёлый)', 2, 2),
      ('upper-lower', 'lower-b', 'Низ B (объём)',   4, 3),
      ('upper-lower', 'upper-b', 'Верх B (объём)',  5, 4)
    ) as d(tpl, code, title, weekday, sort)
    where d.tpl = t.key;

    with slots(tpl, code, name, sets, rep_min, rep_max, is_main, sort) as (values
      -- Всё тело
      ('full-body', 'a', 'Присед со штангой',             3,  8, 10, true,  1),
      ('full-body', 'a', 'Жим штанги лёжа',               3,  8, 10, true,  2),
      ('full-body', 'a', 'Тяга верхнего блока к груди',   3, 10, 12, false, 3),
      ('full-body', 'a', 'Жим гантелей сидя',             3, 10, 12, false, 4),
      ('full-body', 'a', 'Сгибания ног лёжа',             3, 10, 12, false, 5),
      ('full-body', 'a', 'Ролик или планка',              3, 10, 10, false, 6),
      ('full-body', 'b', 'Румынская тяга со штангой',     3,  8, 10, true,  1),
      ('full-body', 'b', 'Жим гантелей на наклонной 30°', 3,  8, 10, false, 2),
      ('full-body', 'b', 'Тяга горизонтального блока',    3, 10, 12, false, 3),
      ('full-body', 'b', 'Жим ногами',                    3, 10, 12, false, 4),
      ('full-body', 'b', 'Махи гантелями в стороны',      3, 12, 15, false, 5),
      ('full-body', 'b', 'Подъёмы ног в висе',            3, 10, 12, false, 6),
      ('full-body', 'c', 'Болгарские выпады',             3,  8, 10, false, 1),
      ('full-body', 'c', 'Жим штанги стоя',               3,  8, 10, true,  2),
      ('full-body', 'c', 'Тяга штанги в наклоне',         3,  8, 10, false, 3),
      ('full-body', 'c', 'Разгибания ног',                3, 12, 15, false, 4),
      ('full-body', 'c', 'Подъём гантелей на бицепс',     3, 10, 12, false, 5),
      ('full-body', 'c', 'Трицепс в блоке, канат',        3, 10, 12, false, 6),
      -- Дома
      ('home', 'a', 'Гоблет-присед',                      3, 10, 12, true,  1),
      ('home', 'a', 'Жим гантелей лёжа',                  3,  8, 12, true,  2),
      ('home', 'a', 'Тяга гантели в наклоне',             3, 10, 12, false, 3),
      ('home', 'a', 'Махи гантелями в стороны',           3, 12, 15, false, 4),
      ('home', 'a', 'Ролик или планка',                   3, 10, 10, false, 5),
      ('home', 'b', 'Румынская тяга с гантелями',         3, 10, 12, true,  1),
      ('home', 'b', 'Отжимания',                          3,  8, 15, false, 2),
      ('home', 'b', 'Выпады с гантелями',                 3, 10, 12, false, 3),
      ('home', 'b', 'Подъём гантелей на бицепс',          3, 10, 12, false, 4),
      ('home', 'b', 'Разведения гантелей лёжа',           3, 12, 15, false, 5),
      ('home', 'c', 'Болгарские выпады',                  3,  8, 10, false, 1),
      ('home', 'c', 'Жим гантелей сидя',                  3, 10, 12, true,  2),
      ('home', 'c', 'Тяга гантели в наклоне',             3, 10, 12, false, 3),
      ('home', 'c', 'Молотки с гантелями',                3, 10, 12, false, 4),
      ('home', 'c', 'Отжимания',                          3,  8, 15, false, 5),
      ('home', 'c', 'Ролик или планка',                   3, 10, 10, false, 6),
      -- Жим / тяга / ноги
      ('ppl', 'push', 'Жим штанги лёжа',                  4,  6,  8, true,  1),
      ('ppl', 'push', 'Жим гантелей на наклонной 30°',    3,  8, 10, false, 2),
      ('ppl', 'push', 'Жим гантелей сидя',                3,  8, 10, false, 3),
      ('ppl', 'push', 'Бабочка (пек-дек)',                3, 12, 15, false, 4),
      ('ppl', 'push', 'Махи гантелями в стороны',         4, 12, 15, false, 5),
      ('ppl', 'push', 'Трицепс в блоке, канат',           3, 10, 12, false, 6),
      ('ppl', 'pull', 'Подтягивания',                     4,  6, 10, false, 1),
      ('ppl', 'pull', 'Тяга штанги в наклоне',            4,  6,  8, true,  2),
      ('ppl', 'pull', 'Тяга горизонтального блока',       3, 10, 12, false, 3),
      ('ppl', 'pull', 'Тяга каната к лицу',               3, 15, 15, false, 4),
      ('ppl', 'pull', 'Подъём штанги на бицепс',          3,  8, 10, false, 5),
      ('ppl', 'pull', 'Молотки с гантелями',              3, 10, 12, false, 6),
      ('ppl', 'legs', 'Присед со штангой',                4,  6,  8, true,  1),
      ('ppl', 'legs', 'Румынская тяга со штангой',        3,  8, 10, false, 2),
      ('ppl', 'legs', 'Жим ногами',                       3, 10, 12, false, 3),
      ('ppl', 'legs', 'Сгибания ног сидя',                3, 10, 12, false, 4),
      ('ppl', 'legs', 'Подъёмы на носки стоя',            4, 12, 15, false, 5),
      ('ppl', 'legs', 'Подъёмы ног в висе',               3, 10, 12, false, 6),
      -- Верх / низ
      ('upper-lower', 'lower-a', 'Присед со штангой',             4,  5,  6, true,  1),
      ('upper-lower', 'lower-a', 'Румынская тяга со штангой',     3,  6,  8, false, 2),
      ('upper-lower', 'lower-a', 'Жим ногами',                    3, 10, 12, false, 3),
      ('upper-lower', 'lower-a', 'Сгибания ног лёжа',             3, 10, 12, false, 4),
      ('upper-lower', 'lower-a', 'Подъёмы на носки стоя',         4, 12, 15, false, 5),
      ('upper-lower', 'upper-a', 'Жим штанги лёжа',               4,  5,  6, true,  1),
      ('upper-lower', 'upper-a', 'Тяга штанги в наклоне',         4,  6,  8, false, 2),
      ('upper-lower', 'upper-a', 'Жим штанги стоя',               3,  6,  8, false, 3),
      ('upper-lower', 'upper-a', 'Тяга верхнего блока к груди',   3,  8, 10, false, 4),
      ('upper-lower', 'upper-a', 'Подъём штанги на бицепс',       3,  8, 10, false, 5),
      ('upper-lower', 'upper-a', 'Трицепс в блоке, канат',        3, 10, 12, false, 6),
      ('upper-lower', 'lower-b', 'Становая тяга',                 3,  4,  6, true,  1),
      ('upper-lower', 'lower-b', 'Болгарские выпады',             3,  8, 10, false, 2),
      ('upper-lower', 'lower-b', 'Разгибания ног',                3, 12, 15, false, 3),
      ('upper-lower', 'lower-b', 'Сгибания ног сидя',             3, 12, 15, false, 4),
      ('upper-lower', 'lower-b', 'Подъёмы ног в висе',            3, 10, 12, false, 5),
      ('upper-lower', 'upper-b', 'Жим гантелей на наклонной 30°', 3,  8, 10, false, 1),
      ('upper-lower', 'upper-b', 'Тяга горизонтального блока',    3, 10, 12, false, 2),
      ('upper-lower', 'upper-b', 'Жим гантелей сидя',             3, 10, 12, false, 3),
      ('upper-lower', 'upper-b', 'Тяга верхнего блока узким',     3, 10, 12, false, 4),
      ('upper-lower', 'upper-b', 'Махи гантелями в стороны',      4, 12, 15, false, 5),
      ('upper-lower', 'upper-b', 'Тяга каната к лицу',            3, 15, 15, false, 6)
    ),
    mine as (select * from slots where slots.tpl = t.key)
    insert into public.program_exercises (user_id, day_id, exercise_id, sets, rep_min, rep_max, is_main, sort)
    select null, d.id, e.id, s.sets, s.rep_min, s.rep_max, s.is_main, s.sort
    from mine s
    join public.program_days d on d.program_id = pid and d.code = s.code
    join public.exercises e on e.user_id is null and e.name = s.name;

    get diagnostics inserted = row_count;
    expected := case t.key when 'full-body' then 18 when 'home' then 16 when 'ppl' then 18 else 22 end;
    if inserted <> expected then
      raise exception 'Шаблон «%»: вставилось % упражнений из % — название не совпало с каталогом', t.title, inserted, expected;
    end if;
  end loop;
end $$;

-- 4. Скопировать шаблон себе и сделать активной программой.
-- security invoker: работает под RLS вызывающего — читает общий шаблон, пишет только свои строки (user_id = auth.uid() по умолчанию).
create function public.create_program_from_template(template_id uuid, start_date date)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Нужен вход';
  end if;
  if not exists (select 1 from public.programs where id = template_id and user_id is null) then
    raise exception 'Шаблон не найден';
  end if;

  -- прежняя программа остаётся в базе (на неё ссылается история), просто перестаёт быть активной
  update public.programs set is_active = false where user_id = auth.uid() and is_active;

  insert into public.programs (title, is_active, cycle_start, deload_every)
  select title, true, start_date, deload_every
  from public.programs where id = template_id
  returning id into new_id;

  insert into public.program_days (program_id, code, title, weekday, sort)
  select new_id, code, title, weekday, sort
  from public.program_days where program_id = template_id;

  insert into public.program_exercises (day_id, exercise_id, sets, rep_min, rep_max, step_kg, start_kg, is_main, sort)
  select nd.id, pe.exercise_id, pe.sets, pe.rep_min, pe.rep_max, pe.step_kg, pe.start_kg, pe.is_main, pe.sort
  from public.program_exercises pe
  join public.program_days td on td.id = pe.day_id and td.program_id = template_id
  join public.program_days nd on nd.program_id = new_id and nd.code = td.code;

  return new_id;
end $$;

revoke execute on function public.create_program_from_template(uuid, date) from public, anon;
grant execute on function public.create_program_from_template(uuid, date) to authenticated;
