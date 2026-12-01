-- supabase/migrations/20261201120000_set_weights.sql
-- Вес каждого подхода (экран тренировки — таблица подходов, у каждого свой вес).
-- weights null — все подходы с weight_kg (старые записи). weight_kg остаётся рабочим (максимальным) весом:
-- по нему считаются прогрессия, история и графики.

alter table public.set_logs
  add column weights numeric(5,2)[];

alter table public.set_logs
  add constraint set_logs_weights_check
  check (weights is null or (cardinality(weights) = cardinality(reps) and 0 <= all (weights)));

-- новые колонки view — только в конец списка (create or replace)
create or replace view public.last_normal_set_logs
with (security_invoker = true) as
select distinct on (s.user_id, s.program_exercise_id)
  s.id,
  s.user_id,
  s.workout_id,
  s.program_exercise_id,
  s.exercise_id,
  s.rep_min,
  s.rep_max,
  s.weight_kg,
  s.reps,
  s.updated_at,
  w.date,
  s.weights
from public.set_logs s
join public.workouts w on w.id = s.workout_id
where not w.is_deload and s.program_exercise_id is not null
order by s.user_id, s.program_exercise_id, w.date desc;
