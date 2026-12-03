-- supabase/migrations/20261204120000_exercise_media.sql — медиа и вспомогательные мышцы упражнений.
-- media_slug → /exercises/<slug>-0.webp и -1.webp (старт/финиш, статика фронтенда; фото — free-exercise-db, Unlicense).
-- youtube_id — подобранное видео (пока пусто: фронт даёт поиск по YouTube), video_url — свои ролики потом.
alter table public.exercises
  add column if not exists media_slug text,
  add column if not exists youtube_id text,
  add column if not exists video_url text,
  add column if not exists secondary_muscles text[] not null default '{}';

alter table public.exercises drop constraint if exists exercises_secondary_muscles_check;
alter table public.exercises add constraint exercises_secondary_muscles_check check (
  secondary_muscles <@ array['chest','back','shoulders','quads','hamstrings','biceps','triceps','calves','core','glutes','forearms']::text[]
);

update public.exercises e set media_slug = v.slug, secondary_muscles = array_remove(v.sec, e.muscle) -- основная группа — не «вспомогательная»
from (values
  ('Подтягивания', 'pull-up', array['biceps', 'back']::text[]),
  ('Тяга верхнего блока к груди', 'lat-pulldown', array['biceps', 'back', 'shoulders']::text[]),
  ('Тяга верхнего блока узким', 'close-grip-pulldown', array['biceps', 'back', 'shoulders']::text[]),
  ('Тяга гантели в наклоне', 'one-arm-dumbbell-row', array['biceps', 'back', 'shoulders']::text[]),
  ('Тяга горизонтального блока', 'seated-cable-row', array['biceps', 'back', 'shoulders']::text[]),
  ('Тяга одной рукой в тренажёре', 'machine-row', array['biceps', 'back']::text[]),
  ('Тяга с упором грудью', 'chest-supported-row', array['biceps', 'forearms', 'back', 'shoulders']::text[]),
  ('Тяга штанги в наклоне', 'barbell-row', array['biceps', 'back', 'shoulders']::text[]),
  ('Молотки с гантелями', 'hammer-curl', array['forearms']::text[]),
  ('Подъём гантелей на бицепс', 'dumbbell-curl', array['forearms']::text[]),
  ('Подъём штанги на бицепс', 'barbell-curl', array['forearms']::text[]),
  ('Скотт EZ', 'preacher-curl', array[]::text[]),
  ('Подъёмы на носки стоя', 'standing-calf-raise', array[]::text[]),
  ('Бабочка (пек-дек)', 'pec-deck', array['shoulders']::text[]),
  ('Жим в тренажёре на грудь', 'machine-chest-press', array['shoulders', 'triceps']::text[]),
  ('Жим гантелей лёжа', 'dumbbell-bench-press', array['shoulders', 'triceps']::text[]),
  ('Жим гантелей на наклонной 30°', 'incline-dumbbell-press', array['shoulders', 'triceps']::text[]),
  ('Жим штанги лёжа', 'barbell-bench-press', array['shoulders', 'triceps']::text[]),
  ('Кроссовер в блоке', 'cable-crossover', array['shoulders']::text[]),
  ('Отжимания', 'push-up', array['shoulders', 'triceps']::text[]),
  ('Разведения гантелей лёжа', 'dumbbell-fly', array['shoulders']::text[]),
  ('Подъёмы ног в висе', 'hanging-leg-raise', array['forearms']::text[]),
  ('Ролик или планка', 'ab-wheel', array['shoulders']::text[]),
  ('Скручивания на наклонной скамье', 'decline-crunch', array[]::text[]),
  ('Гиперэкстензия с весом', 'back-extension', array['glutes', 'hamstrings']::text[]),
  ('Румынская тяга с гантелями', 'dumbbell-rdl', array['glutes', 'back']::text[]),
  ('Румынская тяга со штангой', 'romanian-deadlift', array['calves', 'glutes', 'back']::text[]),
  ('Сгибания ног лёжа', 'lying-leg-curl', array[]::text[]),
  ('Сгибания ног сидя', 'seated-leg-curl', array[]::text[]),
  ('Становая тяга', 'deadlift', array['calves', 'forearms', 'glutes', 'hamstrings', 'back', 'quads']::text[]),
  ('Болгарские выпады', 'bulgarian-split-squat', array['glutes', 'hamstrings']::text[]),
  ('Выпады с гантелями', 'dumbbell-lunge', array['calves', 'glutes', 'hamstrings']::text[]),
  ('Гоблет-присед', 'goblet-squat', array['calves', 'glutes', 'hamstrings', 'shoulders']::text[]),
  ('Жим ногами', 'leg-press', array['calves', 'glutes', 'hamstrings']::text[]),
  ('Присед со штангой', 'barbell-squat', array['calves', 'glutes', 'hamstrings', 'back']::text[]),
  ('Разгибания ног', 'leg-extension', array[]::text[]),
  ('Жим гантелей сидя', 'seated-dumbbell-press', array['triceps']::text[]),
  ('Жим штанги стоя', 'overhead-press', array['triceps']::text[]),
  ('Махи гантелями в стороны', 'lateral-raise', array[]::text[]),
  ('Обратная бабочка', 'reverse-pec-deck', array['back']::text[]),
  ('Тяга каната к лицу', 'face-pull', array['back']::text[]),
  ('Отжимания на брусьях', 'dips', array['chest', 'shoulders']::text[]),
  ('Трицепс в блоке, канат', 'rope-pushdown', array[]::text[])
) as v(name, slug, sec)
where e.user_id is null and e.name = v.name;
