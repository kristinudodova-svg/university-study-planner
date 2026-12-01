(() => {
  'use strict';

  const SUPABASE_URL = 'https://dnzajdonysmsrlowskdj.supabase.co';
  const SUPABASE_PUBLIC_KEY = 'sb_publishable_-cw15pNJcZGGEVKu6mBUNg_nuWhMGtC';
  const STORAGE_KEY = 'studyPlanner';
  const BUTTON_ID = 'accountButton';
  window.__supabaseConfig = window.__supabaseConfig || { url: SUPABASE_URL, key: SUPABASE_PUBLIC_KEY };
  let client;
  let syncTimer;
  let pollTimer;
  let lastRemoteUpdate = '';
  let applyingRemote = false;
  let recoveryMode = false;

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
      #accountPanel{position:fixed;z-index:1000;right:16px;top:16px;width:min(360px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow-y:auto;padding:16px;background:var(--paper2,#f8f0f3);color:var(--ink,#342632);border:3px solid currentColor;box-shadow:6px 6px 0 #9c829e;font:600 14px 'DM Sans',sans-serif}
      #accountPanel[hidden]{display:none}#accountPanel h2{margin:0 0 10px;font:22px Anton,sans-serif;text-transform:uppercase}#accountPanel p{margin:8px 0}#accountPanel label{display:block;margin:9px 0;font-weight:700}#accountPanel input{display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:9px;border:2px solid currentColor;background:white;color:#222;font-size:16px}#accountPanel button{border:2px solid currentColor;padding:9px 10px;margin:5px 5px 0 0;background:#d6bfd0;color:#342632;font-weight:800;cursor:pointer;min-height:42px}#accountPanel .account-primary{background:#a85f78;color:white}#accountPanel .account-danger{background:#a84e42!important;color:white!important}#accountPanel .account-link{border:0;background:transparent;color:#7752a4;padding:4px 0;text-decoration:underline}#accountPanel .account-close{float:right}#accountMessage{min-height:20px;overflow-wrap:anywhere}#accountPasswordEditor[hidden]{display:none}#accountPasswordEditor{margin-top:12px;padding-top:10px;border-top:2px solid currentColor}
      #accountToast{position:fixed;z-index:1200;left:50%;bottom:24px;transform:translateX(-50%);width:max-content;max-width:calc(100vw - 32px);padding:12px 18px;border:3px solid #342632;background:#d9c58f;color:#342632;box-shadow:5px 5px 0 #342632;font-weight:900;text-align:center}
      #${BUTTON_ID}{position:fixed;z-index:999;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));border:3px solid var(--ink,#342632);padding:10px 14px;background:var(--yellow,#d6bfd0);color:var(--ink,#342632);box-shadow:4px 4px 0 var(--ink,#342632);font-weight:900;cursor:pointer;min-height:44px}
      body.dark #accountPanel{background:#37303a;color:#eee4ed}body.dark #accountPanel input{background:#29242b;color:#eee4ed}body.dark #accountPanel button{background:#78617a;color:#fff}
      @media(max-width:600px){#accountPanel{top:calc(8px + env(safe-area-inset-top));right:8px;width:calc(100vw - 16px);max-height:calc(100dvh - 24px - env(safe-area-inset-top) - env(safe-area-inset-bottom));padding:14px}#${BUTTON_ID}{right:10px;bottom:calc(10px + env(safe-area-inset-bottom))}}
    `;
    document.head.append(style);
  }

  function showToast(text) {
    let toast = document.querySelector('#accountToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'accountToast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.append(toast);
    }
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toast.hideTimer);
    toast.hideTimer = setTimeout(() => { toast.hidden = true; }, 6000);
  }

  function addUI() {
    addStyles();
    const button = document.createElement('button');
    button.id = BUTTON_ID;
    button.type = 'button';
    button.textContent = 'Аккаунт';

    const panel = document.createElement('section');
    panel.id = 'accountPanel';
    panel.hidden = true;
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
      <div id="accountPasswordEditor" hidden>
        <h3>Сменить пароль</h3>
        <label>Новый пароль<input id="accountNewPassword" type="password" autocomplete="new-password" minlength="6"></label>
        <button type="button" class="account-primary" id="accountChangePassword">Сохранить новый пароль</button>
      </div>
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
    document.querySelector('#accountChangePassword').addEventListener('click', changePassword);
  }

  function message(text, isError = false) {
    const element = document.querySelector('#accountMessage');
    if (element) { element.textContent = text; element.style.color = isError ? '#b42318' : ''; }
  }

  function setSignedIn(user) {
    const form = document.querySelector('#accountForm');
    const signOutButton = document.querySelector('#accountSignOut');
    const deleteButton = document.querySelector('#accountDelete');
    const passwordEditor = document.querySelector('#accountPasswordEditor');
    const status = document.querySelector('#accountStatus');
    const button = document.querySelector(`#${BUTTON_ID}`);
    if (!form || !signOutButton || !deleteButton || !status || !button) return;
    if (recoveryMode) { form.hidden = false; signOutButton.hidden = true; deleteButton.hidden = true; passwordEditor.hidden = true; status.textContent = 'Введите новый пароль для аккаунта.'; button.textContent = 'Восстановление пароля'; return; }
    form.hidden = Boolean(user);
    signOutButton.hidden = !user;
    deleteButton.hidden = !user;
    passwordEditor.hidden = !user;
    status.textContent = user
      ? `Вошли как ${user.email}. Сохраняются расписание, дисциплины и экзамены/зачёты.`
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
    try { data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { return; }
    const now = new Date().toISOString();
    const { error } = await client.from('planner_data').upsert({ user_id: userId, data, updated_at: now }, { onConflict: 'user_id' });
    if (error) throw error;
    lastRemoteUpdate = now;
  }

  function schedulePush(userId) {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => pushData(userId).catch(error => message(`Ошибка синхронизации: ${error.message}`, true)), 900);
  }

  function mergePlannerData(localData, remoteData) {
    const merged = { ...(remoteData || {}), ...(localData || {}) };
    for (const key of ['pairs', 'subjects', 'sessions']) {
      const local = Array.isArray(localData?.[key]) ? localData[key] : [];
      const remote = Array.isArray(remoteData?.[key]) ? remoteData[key] : [];
      const byId = new Map();
      for (const item of remote) byId.set(item.id || `${key}:${JSON.stringify(item)}`, item);
      for (const item of local) byId.set(item.id || `${key}:${JSON.stringify(item)}`, item);
      merged[key] = [...byId.values()];
    }
    merged.timeSlots = { ...(remoteData?.timeSlots || {}), ...(localData?.timeSlots || {}) };
    merged.week = localData?.week || remoteData?.week || 1;
    return merged;
  }

  async function syncOnLogin(user) {
    message('Объединяем данные аккаунта и этого устройства…');
    const row = await getRow(user.id);
    let local = {};
    try { local = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { local = {}; }
    const merged = mergePlannerData(local, row?.data || {});
    const serialized = JSON.stringify(merged);
    lastRemoteUpdate = row?.updated_at || '';
    applyingRemote = true;
    localStorage.setItem(STORAGE_KEY, serialized);
    applyingRemote = false;
    await pushData(user.id);
    if (JSON.stringify(row?.data || {}) !== serialized) location.reload();
    message('Локальные и облачные данные объединены и сохранены.');
  }

  async function signIn(event) {
    event.preventDefault();
    if (recoveryMode) return updatePasswordFromRecovery();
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
    try { await syncOnLogin(data.user); setSignedIn(data.user); listenForLocalChanges(data.user.id); }
    catch (err) { message(`Не удалось загрузить данные: ${err.message}`, true); }
  }

  async function signUp() {
    const email = document.querySelector('#accountEmail').value.trim();
    const password = document.querySelector('#accountPassword').value;
    if (!email || password.length < 6) return message('Укажите email и пароль минимум из 6 символов.', true);
    message('Создаём аккаунт…');
    const { data, error } = await client.auth.signUp({ email, password, options: { emailRedirectTo: redirectUrl() } });
    if (error) return message(error.message, true);
    if (data.session && data.user) {
      try { await syncOnLogin(data.user); setSignedIn(data.user); listenForLocalChanges(data.user.id); }
      catch (err) { message(`Аккаунт создан, ошибка синхронизации: ${err.message}`, true); }
    } else {
      document.querySelector('#accountResend').hidden = false;
      message('Письмо подтверждения отправлено. Проверьте входящие и папку «Спам».');
    }
  }

  async function resendConfirmation() {
    const email = document.querySelector('#accountEmail').value.trim();
    if (!email) return message('Сначала укажите email.', true);
    const { error } = await client.auth.resend({ type: 'signup', email, options: { emailRedirectTo: redirectUrl() } });
    if (error) return message(`Не удалось отправить письмо: ${error.message}`, true);
    message('Письмо отправлено повторно. Проверьте входящие и папку «Спам».');
  }

  async function requestPasswordReset() {
    const email = document.querySelector('#accountEmail').value.trim();
    if (!email) return message('Введите email, затем нажмите «Забыли пароль?».', true);
    message('Отправляем письмо для сброса пароля…');
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: redirectUrl() });
    if (error) return message(`Не удалось отправить письмо: ${error.message}`, true);
    message('Письмо для сброса пароля отправлено. Проверьте входящие и папку «Спам».');
  }

  async function changePassword() {
    const password = document.querySelector('#accountNewPassword').value;
    if (password.length < 6) return message('Новый пароль должен содержать минимум 6 символов.', true);
    message('Сохраняем новый пароль…');
    const { error } = await client.auth.updateUser({ password });
    if (error) return message(`Не удалось сменить пароль: ${error.message}`, true);
    document.querySelector('#accountNewPassword').value = '';
    message('Новый пароль сохранён.');
  }

  async function updatePasswordFromRecovery() {
    const password = document.querySelector('#accountPassword').value;
    if (password.length < 6) return message('Новый пароль должен содержать минимум 6 символов.', true);
    const { error } = await client.auth.updateUser({ password });
    if (error) return message(`Не удалось сменить пароль: ${error.message}`, true);
    recoveryMode = false;
    document.querySelector('#accountForm').noValidate = false;
    history.replaceState({}, document.title, redirectUrl());
    document.querySelector('#accountTitle').textContent = 'Профиль и синхронизация';
    document.querySelector('#accountPasswordLabel').hidden = false;
    document.querySelector('#accountPassword').autocomplete = 'current-password';
    document.querySelector('#accountSignIn').textContent = 'Войти';
    document.querySelector('#accountSignUp').hidden = false;
    document.querySelector('#accountForgot').hidden = false;
    message('Пароль успешно изменён. Теперь войдите с новым паролем.');
    await client.auth.signOut();
  }

  function enterRecoveryMode() {
    recoveryMode = true;
    document.querySelector('#accountForm').noValidate = true;
    document.querySelector('#accountForm').hidden = false;
    document.querySelector('#accountPasswordEditor').hidden = true;
    document.querySelector('#accountSignOut').hidden = true;
    document.querySelector('#accountDelete').hidden = true;
    document.querySelector('#accountPanel').hidden = false;
    document.querySelector('#accountTitle').textContent = 'Новый пароль';
    document.querySelector('#accountStatus').textContent = 'Введите новый пароль для аккаунта.';
    document.querySelector('#accountPasswordLabel').hidden = false;
    document.querySelector('#accountPassword').value = '';
    document.querySelector('#accountPassword').autocomplete = 'new-password';
    document.querySelector('#accountSignIn').textContent = 'Сохранить пароль';
    document.querySelector('#accountSignUp').hidden = true;
    document.querySelector('#accountForgot').hidden = true;
    document.querySelector('#accountResend').hidden = true;
    message('Ссылка подтверждена. Введите новый пароль.');
  }

  async function signOut() {
    const { error } = await client.auth.signOut();
    if (error) return message(error.message, true);
    clearInterval(pollTimer);
    window.__plannerSyncListening = false;
    // Keep the local planner data when signing out; it remains available on this device.
    location.reload();
  }

  async function deleteAccount() {
    if (!confirm('Удалить аккаунт и все сохранённые данные навсегда?')) return;
    message('Удаляем аккаунт…');
    const { error } = await client.rpc('delete_own_account');
    if (error) return message(`Не удалось удалить аккаунт: ${error.message}`, true);
    await client.auth.signOut().catch(() => {});
    localStorage.removeItem(STORAGE_KEY);
    location.reload();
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
      client = window.__sb || (window.__sb = sdk.createClient(SUPABASE_URL, SUPABASE_PUBLIC_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }));
      // Subscribe before getSession so PASSWORD_RECOVERY cannot be missed.
      client.auth.onAuthStateChange((event, sessionState) => {
        if (event === 'PASSWORD_RECOVERY') enterRecoveryMode();
        if (event === 'SIGNED_IN' && sessionState?.user && !recoveryMode) {
          setSignedIn(sessionState.user); listenForLocalChanges(sessionState.user.id);
          if (sessionState.user.email_confirmed_at) { const marker = `email-confirmed:${sessionState.user.id}`; if (!sessionStorage.getItem(marker)) { sessionStorage.setItem(marker, '1'); showToast('✓ Почта подтверждена'); } }
        }
        if (event === 'SIGNED_OUT') setSignedIn(null);
      });
      const { data: { session }, error } = await client.auth.getSession();
      if (error) throw error;
      setSignedIn(session?.user || null);
      if (session?.user) {
        listenForLocalChanges(session.user.id);
        try { await syncOnLogin(session.user); } catch (err) { message(`Ошибка синхронизации: ${err.message}`, true); }
      }
    } catch (error) {
      document.querySelector('#accountStatus').textContent = 'Не удалось подключиться к сервису аккаунтов.';
      message(error.message, true);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
