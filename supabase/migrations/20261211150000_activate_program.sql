-- Переключить активную программу на одну из своих сохранённых.
-- Одной функцией, а не двумя update с клиента: programs_one_active (уникальный индекс по user_id where is_active)
-- не даст включить новую, пока старая активна, а между двумя запросами пользователь остался бы без программы.
-- security invoker: работает под RLS вызывающего — менять можно только свои строки.
create function public.activate_program(program_id uuid, start_date date)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Нужен вход';
  end if;
  if not exists (select 1 from public.programs where id = program_id and user_id = auth.uid()) then
    raise exception 'Программа не найдена';
  end if;

  -- прежняя остаётся в базе (на неё ссылается история) и в списке «Мои программы»
  update public.programs set is_active = false where user_id = auth.uid() and is_active and id <> program_id;
  update public.programs set is_active = true, cycle_start = start_date where id = program_id;
end $$;

revoke execute on function public.activate_program(uuid, date) from public, anon;
grant execute on function public.activate_program(uuid, date) to authenticated;
