# Настройка аккаунтов, синхронизации и удаления профиля

## 1. Таблица данных

В Supabase откройте **SQL Editor** и выполните:

```sql
create table if not exists public.planner_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.planner_data enable row level security;
grant select, insert, update, delete on public.planner_data to authenticated;

create policy if not exists "Users can read their own planner"
on public.planner_data for select to authenticated
using ((select auth.uid()) = user_id);

create policy if not exists "Users can create their own planner"
on public.planner_data for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy if not exists "Users can update their own planner"
on public.planner_data for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy if not exists "Users can delete their own planner"
on public.planner_data for delete to authenticated
using ((select auth.uid()) = user_id);
```

## 2. Безопасное удаление собственного аккаунта

Выполните следующий SQL. Функция доступна только авторизованному пользователю и удаляет только его собственный аккаунт.

```sql
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Not authenticated';
  end;

  delete from public.planner_data where user_id = current_user_id;
  delete from auth.users where id = current_user_id;
end;
$$;

revoke all on function public.delete_own_account() from public;
grant execute on function public.delete_own_account() to authenticated;
```

## 3. Подтверждение почты

В **Authentication → URL Configuration** установите:

- **Site URL:** `https://kristinudodova-svg.github.io/university-study-planner/`
- **Redirect URLs:** тот же адрес со завершающим `/`.

Для тестирования можно отключить подтверждение email в **Authentication → Providers → Email → Confirm email**. Для рабочей системы лучше оставить подтверждение включённым и настроить SMTP.

## 4. Что сохраняется

В таблице `planner_data.data` хранятся все данные приложения из `localStorage.studyPlanner`: расписание, пары и их время, дисциплины, лабораторные работы и оценки, экзамены/зачёты. Редактирование сохраняется автоматически через облачную синхронизацию.

Кнопка **«Удалить аккаунт»** удаляет запись с данными и самого пользователя из Supabase Auth. Используйте publishable key только в браузере; `service_role` и пароль базы никогда не добавляйте в код сайта.
