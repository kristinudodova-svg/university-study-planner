# Настройка аккаунтов, синхронизации и сброса пароля

## Таблица данных

Выполните в Supabase SQL Editor:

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

## Сброс и смена пароля

Кнопка «Забыли пароль?» вызывает Supabase `resetPasswordForEmail` и отправляет письмо со ссылкой восстановления.

В **Authentication → URL Configuration** добавьте:

- Site URL: `https://kristinudodova-svg.github.io/university-study-planner/`
- Redirect URL: `https://kristinudodova-svg.github.io/university-study-planner/`

В шаблоне **Reset Password** ссылка должна использовать `{{ .ConfirmationURL }}`.

После перехода по ссылке откроется режим «Новый пароль». Новый пароль должен содержать минимум 6 символов. После сохранения приложение выйдет из сессии восстановления и предложит обычный вход.
