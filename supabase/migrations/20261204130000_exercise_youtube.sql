-- supabase/migrations/20261204130000_exercise_youtube.sql — видео техники (русскоязычные) для каталога.
-- Подобраны по поиску, по названию ролика; не понравилось — поменяй id (запасной — в комментарии справа).
-- Фронт показывает ролик для ru/uz/kaa, для en — поиск по YouTube на английском.
update public.exercises e set youtube_id = v.yt
from (values
  ('pull-up', 'K5UVjeNCKmY'), -- Техника подтягиваний на турнике. Делай правильно! · запасной: PbLOup8qGM8
  ('lat-pulldown', 'TXg-sfZYUm8'), -- Тяга верхнего блока к груди — как делать правильно · запасной: ZBcxKhbjp_4
  ('close-grip-pulldown', 'QwMv0ljavqw'), -- Тяга верхнего блока узким хватом, подробное объяснение · запасной: TydHi0g_3YE
  ('one-arm-dumbbell-row', 'DLpIrbhR3X8'), -- Тяга гантели в наклоне — техника · запасной: PVSWvmL6wPw
  ('seated-cable-row', '9job4APnoac'), -- Тяга нижнего блока. Правильная техника · запасной: hUV6XDtNTLU
  ('machine-row', 'tj2O7HCv6qU'), -- Тяга горизонтальная одной рукой в тренажёре · запасной: 1NUEC607iiM
  ('chest-supported-row', 'Gn2cBFq2FSQ'), -- Тяга гантелей с упором грудью в скамью · запасной: NGXNQDAc0tM
  ('barbell-row', 'njGz6T135lQ'), -- Тяга штанги в наклоне — делаем правильно · запасной: sl625ModgUU
  ('hammer-curl', 'Pd4WUV-boGA'), -- Сгибание рук с гантелями «молот»: техника и нюансы · запасной: -XakeIwkNZA
  ('dumbbell-curl', 'H_JMAU1NKB8'), -- Подъём на бицепс с гантелями стоя — техника · запасной: gND6TO9zbZc
  ('barbell-curl', 'MTEtGEHwUNQ'), -- Подъём штанги на бицепс стоя. Правильная техника · запасной: Hrrbn9ym3Gg
  ('preacher-curl', 'G5UpVDvq5pQ'), -- Сгибания рук на скамье Скотта — техника · запасной: A-x6vLy6RiE
  ('standing-calf-raise', '-5mLbj55tq0'), -- Подъёмы на носки в тренажёре стоя · запасной: zBOHoKIK0Eg
  ('pec-deck', '21QYTOJXy7A'), -- Сведение рук в тренажёре «бабочка». Правильная техника · запасной: flAaoH4PpO0
  ('machine-chest-press', 'GlWwDq4Rvsw'), -- Жим для груди в тренажёре сидя — правильное выполнение · запасной: nKAJeGPkv-M
  ('dumbbell-bench-press', 'dIJ9DbqULcU'), -- Как правильно делать жим гантелей лёжа · запасной: UtuKZZm4QRA
  ('incline-dumbbell-press', 'ZixeFw_iHVY'), -- Жим гантелей лёжа на наклонной скамье · запасной: Vr6g2jgcB7k
  ('barbell-bench-press', 'nWo_m0REGMA'), -- Жим штанги лёжа. Правильная техника · запасной: rIZirGYcbD8
  ('cable-crossover', '9fk7dXIjKus'), -- Сведение рук в кроссовере — техника · запасной: RQvHOhq1PQs
  ('push-up', 'PiG-gkXvIV8'), -- Отжимания от пола. Правильная техника · запасной: c902b5g8w0A
  ('dumbbell-fly', 'q7DoKfJR14A'), -- Разведение гантелей на горизонтальной скамье · запасной: bLbpRovwSnE
  ('hanging-leg-raise', 'oWbow6-4XPo'), -- Подъём ног в висе на турнике · запасной: B59MMvDpa2g
  ('ab-wheel', '7uLQv8ZCsek'), -- Как правильно катать ролик и не убить поясницу · запасной: pV_9xt6Tzts
  ('decline-crunch', 'd2P7x7M56fw'), -- Скручивания на наклонной скамье — техника · запасной: tybsifU4Kc0
  ('back-extension', 'NMZouTidfJ8'), -- Гиперэкстензии с весом — техника · запасной: b5xKWsrAjxM
  ('dumbbell-rdl', 'w8618QnyZi8'), -- Румынская тяга с гантелями. Техника и ошибки · запасной: xgFjiqa8qJ0
  ('romanian-deadlift', 'bnuDUDfaUOM'), -- Румынская тяга со штангой. Правильная техника · запасной: lrZufaQ_HT8
  ('lying-leg-curl', 'BXXaYSW2Ozw'), -- Сгибание ног лёжа в тренажёре. Правильная техника · запасной: TCLEM7xjdb0
  ('seated-leg-curl', '_SRfJsiqIM8'), -- Сгибание ног сидя в тренажёре · запасной: MOE6nBmmpdU
  ('deadlift', 'KddlE57Yjt0'), -- Становая тяга — техника выполнения · запасной: nfI7KOsA2R4
  ('bulgarian-split-squat', 'alM4hjqfOoE'), -- Болгарские приседания (выпады). Правильная техника · запасной: 6fOOCDSV04k
  ('dumbbell-lunge', 'vNrkKOiksCs'), -- Выпады с гантелями — на месте и в движении · запасной: KaovFFQZvwQ
  ('goblet-squat', 'pdo5s6oHimY'), -- Гоблет-приседания (кубковые) · запасной: 5HlHpBGSvsU
  ('leg-press', 'ZD0-VB6x1rA'), -- Жим ногами в тренажёре. Техника и ошибки · запасной: aGXleX5AOsA
  ('barbell-squat', 'KObsXIFReeA'), -- Техника приседаний со штангой от Юрия Белкина · запасной: kFA7pk9ZZqg
  ('leg-extension', '90q3AHfoAaw'), -- Разгибание ног в тренажёре — техника · запасной: xDFRj3E1rIo
  ('seated-dumbbell-press', 'X5bgyaiWoJI'), -- Жим гантелей сидя — техника выполнения · запасной: dyCjPco52MA
  ('overhead-press', 'rLTulc8Gbe8'), -- Жим штанги стоя (армейский). Правильная техника · запасной: RCiXiRpInyo
  ('lateral-raise', 'baR_rjv8DyQ'), -- Разведение гантелей в стороны стоя (махи) · запасной: MjFicf5dkqg
  ('reverse-pec-deck', 'Iww1W9LSOio'), -- Обратная бабочка — техника выполнения
  ('face-pull', '1tyeCkHmA1k'), -- Высокая тяга к лицу с канатом · запасной: WN6rdPYbcPk
  ('dips', 'Tmma4AEolpk'), -- Как правильно делать отжимания на брусьях для трицепса · запасной: XSmkKGKk-IA
  ('rope-pushdown', 'vtUk-6uPWt4') -- Разгибания с канатом в кроссовере. Правильная техника · запасной: hnYFBwsyA6c
) as v(slug, yt)
where e.user_id is null and e.media_slug = v.slug;
