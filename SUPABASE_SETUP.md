# Настройка аккаунтов, синхронизации и сброса пароля

## Таблица данных и RLS

Выполните SQL в Supabase SQL Editor. Скрипт можно запускать повторно: политики предварительно удаляются, затем создаются заново.

```sql
create table if not exists public.planner_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.planner_data enable row level security;
grant select, insert, update, delete on public.planner_data to authenticated;

drop policy if exists "Users can read their own planner" on public.planner_data;
drop policy if exists "Users can create their own planner" on public.planner_data;
drop policy if exists "Users can update their own planner" on public.planner_data;
drop policy if exists "Users can delete their own planner" on public.planner_data;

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
create policy "Users can delete their own planner"
  on public.planner_data for delete to authenticated
  using ((select auth.uid()) = user_id);
```

## Удаление аккаунта

Функция позволяет удалить только аккаунт текущего пользователя. Запустите её в SQL Editor, если используете кнопку удаления аккаунта.

```sql
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
```

## Сброс пароля

Кнопка «Забыли пароль?» вызывает Supabase `resetPasswordForEmail` и отправляет письмо со ссылкой восстановления.

В **Authentication → URL Configuration** добавьте:

- Site URL: `https://kristinudodova-svg.github.io/university-study-planner/`
- Redirect URL: `https://kristinudodova-svg.github.io/university-study-planner/`

В шаблоне **Reset Password** ссылка должна использовать `{{ .ConfirmationURL }}`. Пароль должен содержать минимум 6 символов.

## Изображение профиля

Не записывайте base64 изображение в `user_metadata`: оно увеличивает размер JWT. Для аватаров используйте приватный bucket Supabase Storage и сохраняйте в metadata только URL/путь к объекту. Перед включением upload настройте политики Storage для владельца объекта.
