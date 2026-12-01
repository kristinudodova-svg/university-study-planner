(() => {
  'use strict';

  const SUPABASE_URL = 'https://dnzajdonysmsrlowskdj.supabase.co';
  const SUPABASE_PUBLIC_KEY = 'sb_publishable_-cw15pNJcZGGEVKu6mBUNg_nuWhMGtC';
  const STORAGE_KEY = 'studyPlanner';
  const BUTTON_ID = 'accountButton';
  let client;
  let syncTimer;
  let pollTimer;
  let lastRemoteUpdate = '';
  let applyingRemote = false;
  let passwordRecovery = false;

  const redirectUrl = () => `${location.origin}${location.pathname}`;
  const loadSupabase = () => new Promise((resolve, reject) => {
    if (window.supabase?.createClient) return resolve(window.supabase);
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
    script.onload = () => window.supabase?.createClient ? resolve(window.supabase) : reject(new Error('Не удалось загрузить библиотеку Supabase.'));
    script.onerror = () => reject(new Error('Не удалось загрузить библиотеку Supabase. Проверьте подключение к интернету.'));
    document.head.append(script);
  });

  function addStyles() {
    const style = document.createElement('style');
    style.textContent = `
      #accountPanel{position:fixed;z-index:1000;right:16px;top:16px;width:min(360px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow-y:auto;padding:16px;background:var(--paper2,#f8f0f3);color:var(--ink,#342632);border:3px solid currentColor;box-shadow:6px 6px 0 #9c829e;font:600 14px 'DM Sans',sans-serif;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}
      #accountPanel[hidden]{display:none}#accountPanel h2{margin:0 0 10px;font:22px Anton,sans-serif;text-transform:uppercase}#accountPanel p{margin:8px 0}#accountPanel label{display:block;margin:9px 0;font-weight:700}#accountPanel input{display:block;width:100%;margin-top:4px;padding:9px;border:2px solid currentColor;background:white;color:#222;font-size:16px}#accountPanel button{border:2px solid currentColor;padding:9px 10px;margin:5px 5px 0 0;background:#d6bfd0;color:#342632;font-weight:800;cursor:pointer;min-height:42px;touch-action:manipulation}#accountPanel .account-primary{background:#a85f78;color:white}#accountPanel .account-danger{background:#a84e42!important;color:white!important}#accountPanel .account-link{border:0;background:transparent;color:#7752a4;padding:4px 0;min-height:auto;text-decoration:underline}#accountPanel .account-close{float:right}#accountMessage{min-height:20px;overflow-wrap:anywhere}#accountStatus{font-size:12px;opacity:.8}
      #${BUTTON_ID}{position:fixed;z-index:999;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));border:3px solid var(--ink,#342632);padding:10px 14px;background:var(--yellow,#d6bfd0);color:var(--ink,#342632);box-shadow:4px 4px 0 var(--ink,#342632);font-weight:900;cursor:pointer;min-height:44px;touch-action:manipulation}
      body.dark #accountPanel{background:#37303a;color:#eee4ed}body.dark #accountPanel input{background:#29242b;color:#eee4ed}body.dark #accountPanel button{background:#78617a;color:#fff}
      @media(max-width:600px){#accountPanel{top:calc(8px + env(safe-area-inset-top));right:8px;width:calc(100vw - 16px);max-height:calc(100dvh - 24px - env(safe-area-inset-top) - env(safe-area-inset-bottom));padding:14px}#${BUTTON_ID}{right:10px;bottom:calc(10px + env(safe-area-inset-bottom))}}
    `;
    document.head.append(style);
  }

  function addUI() {
    addStyles();
    const button = document.createElement('button');
    button.id = BUTTON_ID;
    button.type = 'button';
    button.textContent = 'Аккаунт';
    button.setAttribute('aria-controls', 'accountPanel');

    const panel = document.createElement('section');
    panel.id = 'accountPanel';
    panel.hidden = true;
    panel.setAttribute('aria-label', 'Аккаунт и синхронизация');
    panel.innerHTML = `
      <button type="button" class="account-close" id="accountClose" aria-label="Закрыть">×</button>
      <h2 id="accountTitle">Профиль и синхронизация</h2>
      <p id="accountStatus">Подключаем аккаунты…</p>
      <form id="accountForm">
        <label>Email<input id="accountEmail" type="email" autocomplete="email" required></label>
        <label id="accountPasswordLabel">Пароль<input id="accountPassword" type="password" autocomplete="current-password" minlength="6" required></label>
        <button class="account-primary" type="submit" id="accountSignIn">Войти</button>
        <button type="button" id="accountSignUp">Создать аккаунт</button>
        <button type="button" class="account-link" id="accountForgot">Забыли пароль?</button>
        <button type="button" id="accountResend" hidden>Отправить письмо ещё раз</button>
      </form>
      <p id="accountMessage" role="status" aria-live="polite"></p>
      <button type="button" id="accountSignOut" hidden>Выйти</button>
      <button type="button" class="account-danger" id="accountDelete" hidden>Удалить аккаунт</button>
    `;
    document.body.append(button, panel);

    button.addEventListener('click', () => { panel.hidden = !panel.hidden; });
    document.querySelector('#accountClose').addEventListener('click', () => { panel.hidden = true; });
    document.querySelector('#accountForm').addEventListener('submit', signIn);
    document.querySelector('#accountSignUp').addEventListener('click', signUp);
    document.querySelector('#accountForgot').addEventListener('click', requestPasswordReset);
    document.querySelector('#accountResend').addEventListener('click', resendConfirmation);
    document.querySelector('#accountSignOut').addEventListener('click', signOut);
    document.querySelector('#accountDelete').addEventListener('click', deleteAccount);
  }

  function message(text, isError = false) {
    const element = document.querySelector('#accountMessage');
    if (element) { element.textContent = text; element.style.color = isError ? '#b42318' : ''; }
  }

  function setSignedIn(user) {
    const form = document.querySelector('#accountForm');
    const signOutButton = document.querySelector('#accountSignOut');
    const deleteButton = document.querySelector('#accountDelete');
    const status = document.querySelector('#accountStatus');
    const button = document.querySelector(`#${BUTTON_ID}`);
    const resend = document.querySelector('#accountResend');
    const forgot = document.querySelector('#accountForgot');
    if (!form || !signOutButton || !deleteButton || !status || !button) return;
    form.hidden = Boolean(user);
    signOutButton.hidden = !user;
    deleteButton.hidden = !user;
    if (resend) resend.hidden = true;
    if (forgot) forgot.hidden = Boolean(user);
    status.textContent = user
      ? `Вошли как ${user.email}. Сохраняются: расписание, дисциплины и экзамены/зачёты.`
      : 'Войдите или создайте аккаунт для синхронизации данных.';
    button.textContent = user ? 'Мой профиль' : 'Аккаунт';
  }

  async function getRow(userId) {
    const { data, error } = await client.from('planner_data').select('data, updated_at').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function pushData(userId) {
    if (applyingRemote || !userId) return;
    let data;
    try { data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); }
    catch { return; }
    const now = new Date().toISOString();
    const { error } = await client.from('planner_data').upsert({ user_id: userId, data, updated_at: now }, { onConflict: 'user_id' });
    if (error) throw error;
    lastRemoteUpdate = now;
  }

  function schedulePush(userId) {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => pushData(userId).catch(error => message(`Ошибка синхронизации: ${error.message}`, true)), 900);
  }

  async function syncOnLogin(user) {
    message('Загружаем данные аккаунта…');
    const row = await getRow(user.id);
    if (row?.data && typeof row.data === 'object') {
      const remote = JSON.stringify(row.data);
      if (remote !== localStorage.getItem(STORAGE_KEY)) {
        applyingRemote = true;
        localStorage.setItem(STORAGE_KEY, remote);
        applyingRemote = false;
        location.reload();
        return;
      }
      lastRemoteUpdate = row.updated_at || '';
      message('Данные профиля загружены: расписание, дисциплины и сессия.');
      return;
    }
    await pushData(user.id);
    message('Готово! Локальные данные сохранены в профиле.');
  }

  async function signIn(event) {
    event.preventDefault();
    if (passwordRecovery) return updatePassword();
    const email = document.querySelector('#accountEmail').value.trim();
    const password = document.querySelector('#accountPassword').value;
    message('Входим…');
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) {
      const lower = error.message.toLowerCase();
      if (lower.includes('email not confirmed') || lower.includes('not confirmed')) {
        message('Почта ещё не подтверждена. Проверьте входящие и папку «Спам».', true);
        document.querySelector('#accountResend').hidden = false;
      } else message(error.message, true);
      return;
    }
    try {
      await syncOnLogin(data.user);
      setSignedIn(data.user);
      listenForLocalChanges(data.user.id);
    } catch (err) { message(`Не удалось загрузить данные: ${err.message}`, true); }
  }

  async function signUp() {
    const email = document.querySelector('#accountEmail').value.trim();
    const password = document.querySelector('#accountPassword').value;
    if (!email || password.length < 6) return message('Укажите email и пароль минимум из 6 символов.', true);
    message('Создаём аккаунт…');
    const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: redirectUrl() } });
    if (error) return message(error.message, true);
    if (data.session && data.user) {
      try {
        await syncOnLogin(data.user);
        setSignedIn(data.user);
        listenForLocalChanges(data.user.id);
      } catch (err) { message(`Аккаунт создан, ошибка синхронизации: ${err.message}`, true); }
    } else {
      document.querySelector('#accountResend').hidden = false;
      message('Письмо подтверждения отправлено. Проверьте входящие и папку «Спам».');
    }
  }

  async function requestPasswordReset() {
    const email = document.querySelector('#accountEmail').value.trim();
    if (!email) return message('Введите email, затем нажмите «Забыли пароль?».', true);
    message('Отправляем письмо для сброса пароля…');
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: redirectUrl() });
    if (error) return message(`Не удалось отправить письмо: ${error.message}`, true);
    message('Если аккаунт существует, письмо для сброса пароля отправлено. Проверьте входящие и папку «Спам».');
  }

  async function updatePassword() {
    const password = document.querySelector('#accountPassword').value;
    if (password.length < 6) return message('Новый пароль должен содержать минимум 6 символов.', true);
    message('Меняем пароль…');
    const { error } = await client.auth.updateUser({ password });
    if (error) return message(`Не удалось сменить пароль: ${error.message}`, true);
    passwordRecovery = false;
    history.replaceState({}, document.title, redirectUrl());
    document.querySelector('#accountTitle').textContent = 'Профиль и синхронизация';
    document.querySelector('#accountPasswordLabel').hidden = false;
    document.querySelector('#accountPassword').autocomplete = 'current-password';
    document.querySelector('#accountSignIn').textContent = 'Войти';
    document.querySelector('#accountSignUp').hidden = false;
    document.querySelector('#accountForgot').hidden = false;
    message('Пароль успешно изменён. Теперь войдите с новым паролем.');
    const { data: { session } } = await client.auth.getSession();
    if (session?.user) await client.auth.signOut();
  }

  function startPasswordRecovery() {
    passwordRecovery = true;
    document.querySelector('#accountPanel').hidden = false;
    document.querySelector('#accountTitle').textContent = 'Новый пароль';
    document.querySelector('#accountStatus').textContent = 'Введите новый пароль для вашего аккаунта.';
    document.querySelector('#accountPasswordLabel').hidden = false;
    document.querySelector('#accountPassword').value = '';
    document.querySelector('#accountPassword').autocomplete = 'new-password';
    document.querySelector('#accountSignIn').textContent = 'Сохранить пароль';
    document.querySelector('#accountSignUp').hidden = true;
    document.querySelector('#accountForgot').hidden = true;
    document.querySelector('#accountResend').hidden = true;
    message('Ссылка для сброса подтверждена. Введите новый пароль.');
  }

  async function resendConfirmation() {
    const email = document.querySelector('#accountEmail').value.trim();
    if (!email) return message('Сначала укажите email.', true);
    const { error } = await client.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectUrl() } });
    if (error) return message(`Не удалось отправить письмо: ${error.message}`, true);
    message('Письмо отправлено повторно. Проверьте входящие и папку «Спам».');
  }

  async function signOut() {
    const { error } = await client.auth.signOut();
    if (error) return message(error.message, true);
    clearInterval(pollTimer);
    window.__plannerSyncListening = false;
    localStorage.removeItem(STORAGE_KEY);
    location.reload();
  }

  async function deleteAccount() {
    if (!client) return;
    if (!confirm('Удалить аккаунт навсегда вместе с расписанием, дисциплинами и сессиями?')) return;
    if (!confirm('Это действие необратимо. Подтвердите удаление ещё раз.')) return;
    message('Удаляем аккаунт и облачные данные…');
    const { error } = await client.rpc('delete_own_account');
    if (error) return message(`Не удалось удалить аккаунт: ${error.message}`, true);
    await client.auth.signOut().catch(() => {});
    clearInterval(pollTimer);
    window.__plannerSyncListening = false;
    localStorage.removeItem(STORAGE_KEY);
    setSignedIn(null);
    message('Аккаунт и все сохранённые данные удалены.');
  }

  async function pullIfNewer(userId) {
    if (applyingRemote || document.hidden) return;
    const row = await getRow(userId);
    if (!row?.data || !row.updated_at || row.updated_at <= lastRemoteUpdate) return;
    const remote = JSON.stringify(row.data);
    lastRemoteUpdate = row.updated_at;
    if (remote === localStorage.getItem(STORAGE_KEY)) return;
    applyingRemote = true;
    localStorage.setItem(STORAGE_KEY, remote);
    applyingRemote = false;
    location.reload();
  }

  function listenForLocalChanges(userId) {
    if (window.__plannerSyncListening) return;
    window.__plannerSyncListening = true;
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function(key, value) {
      originalSetItem.call(this, key, value);
      if (this === localStorage && key === STORAGE_KEY && !applyingRemote) schedulePush(userId);
    };
    pollTimer = setInterval(() => pullIfNewer(userId).catch(error => message(`Ошибка синхронизации: ${error.message}`, true)), 20000);
    window.addEventListener('focus', () => pullIfNewer(userId).catch(error => message(error.message, true)));
  }

  async function init() {
    addUI();
    try {
      const sdk = await loadSupabase();
      client = sdk.createClient(SUPABASE_URL, SUPABASE_PUBLIC_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
      const { data: { session }, error } = await client.auth.getSession();
      if (error) throw error;
      setSignedIn(session?.user || null);
      if (session?.user) {
        listenForLocalChanges(session.user.id);
        try { await syncOnLogin(session.user); } catch (err) { message(`Ошибка синхронизации: ${err.message}`, true); }
      }
      client.auth.onAuthStateChange((event, sessionState) => {
        if (event === 'PASSWORD_RECOVERY') startPasswordRecovery();
        if (event === 'SIGNED_IN' && sessionState?.user && !passwordRecovery) {
          setSignedIn(sessionState.user);
          listenForLocalChanges(sessionState.user.id);
        }
        if (event === 'SIGNED_OUT') setSignedIn(null);
      });
    } catch (error) {
      document.querySelector('#accountStatus').textContent = 'Не удалось подключиться к сервису аккаунтов.';
      message(error.message, true);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
