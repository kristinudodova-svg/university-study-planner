# Настройка аккаунтов и синхронизации Supabase

## Одноразовая настройка Supabase

В Supabase откройте **SQL Editor** и выполните SQL ниже, чтобы создать таблицу данных и включить Row Level Security:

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

## Настройка подтверждения почты

В **Authentication → URL Configuration**:

- установите **Site URL** в `https://kristinudodova-svg.github.io/university-study-planner/`;
- добавьте этот же адрес в **Redirect URLs** (важен завершающий `/`).

Приложение теперь явно указывает этот URL для ссылки подтверждения. После нажатия на письмо Supabase должен вернуть пользователя на сайт. На сайте откройте «Аккаунт» и войдите с тем же email и паролем.

Если письмо вообще не приходит или не попадает во входящие/спам, проверьте **Authentication → Providers → Email** и лимиты отправки. Встроенный почтовый отправитель Supabase предназначен для тестирования и может иметь ограничения; для надёжной доставки настройте SMTP в **Project Settings → Authentication → SMTP Settings**. Проверьте также шаблон **Authentication → Email Templates → Confirm signup**: ссылка должна использовать `{{ .ConfirmationURL }}` (или корректный `{{ .SiteURL }}`/redirect), а не устаревший адрес.

Кнопка «Отправить письмо ещё раз» запрашивает повторную отправку для введённого email. Не нажимайте её много раз подряд: у Supabase действуют лимиты.

Аккаунты регистрируются по email и паролю (минимум 6 символов). При первом входе локальные данные браузера сохраняются в облачный профиль; на других устройствах используйте тот же аккаунт. Выход удаляет локальную копию данных на текущем устройстве, но не удаляет облачные данные.

В клиентском коде используется только Supabase publishable key. Секретный `service_role` key не добавляйте в статический сайт.
