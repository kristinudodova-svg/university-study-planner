# Настройка аккаунтов и синхронизации Supabase

Для аккаунтов нужно создать таблицу профилей данных и включить защиту строк (RLS). В Supabase откройте **SQL Editor**, выполните:

```sql
create table if not exists public.planner_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.planner_data enable row level security;

grant select, insert, update on public.planner_data to authenticated;

create policy "Users can read their own planner"
on public.planner_data for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can create their own planner"
on public.planner_data for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy "Users can update their own planner"
on public.planner_data for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
```

В **Authentication → URL Configuration** добавьте в список Redirect URLs адрес сайта GitHub Pages:
`https://kristinudodova-svg.github.io/university-study-planner/`

Аккаунты регистрируются по email и паролю (минимум 6 символов). Если подтверждение email включено, сначала перейдите по ссылке из письма, затем войдите. При первом входе локальные данные этого браузера загрузятся в профиль; на других устройствах используйте тот же аккаунт. Выход удаляет данные планировщика из этого браузера, но не удаляет облачную копию.

В клиентском коде используется только Supabase publishable key. Секретный `service_role` key не нужен и никогда не должен добавляться в статический сайт.
