(() => {
  'use strict';

  const SUPABASE_URL = 'https://dnzajdonysmsrlowskdj.supabase.co';
  const SUPABASE_PUBLIC_KEY = 'sb_publishable_-cw15pNJcZGGEVKu6mBUNg_nuWhMGtC';
  const STORAGE_KEY = 'studyPlanner';
  const STATUS_ID = 'accountStatus';
  const BUTTON_ID = 'accountButton';
  let client;
  let syncTimer;
  let pollTimer;
  let lastRemoteUpdate = '';
  let applyingRemote = false;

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
      #accountPanel{position:fixed;z-index:1000;right:16px;top:16px;width:min(360px,calc(100vw - 32px));padding:16px;background:var(--paper2,#f8f0f3);color:var(--ink,#342632);border:3px solid currentColor;box-shadow:6px 6px 0 #9c829e;font:600 14px 'DM Sans',sans-serif}
      #accountPanel[hidden]{display:none}#accountPanel h2{margin:0 0 10px;font:22px Anton,sans-serif;text-transform:uppercase}#accountPanel p{margin:8px 0}#accountPanel label{display:block;margin:9px 0;font-weight:700}#accountPanel input{display:block;width:100%;margin-top:4px;padding:9px;border:2px solid currentColor;background:white;color:#222}#accountPanel button{border:2px solid currentColor;padding:8px 10px;margin:5px 5px 0 0;background:#d6bfd0;color:#342632;font-weight:800;cursor:pointer}#accountPanel .account-primary{background:#a85f78;color:white}#accountPanel .account-close{float:right}#accountMessage{min-height:20px;overflow-wrap:anywhere}#accountStatus{font-size:12px;opacity:.8}
      #${BUTTON_ID}{position:fixed;z-index:999;right:16px;bottom:16px;border:3px solid var(--ink,#342632);padding:10px 14px;background:var(--yellow,#d6bfd0);color:var(--ink,#342632);box-shadow:4px 4px 0 var(--ink,#342632);font-weight:900;cursor:pointer}
      body.dark #accountPanel{background:#37303a;color:#eee4ed}body.dark #accountPanel input{background:#29242b;color:#eee4ed}body.dark #accountPanel button{background:#78617a;color:#fff}
      @media(max-width:600px){#accountPanel{top:8px;right:8px;width:calc(100vw - 16px)}#${BUTTON_ID}{right:10px;bottom:10px}}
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
    button.setAttribute('aria-expanded', 'false');
    const panel = document.createElement('section');
    panel.id = 'accountPanel';
    panel.hidden = true;
    panel.setAttribute('aria-label', 'Аккаунт и синхронизация');
    panel.innerHTML = `
      <button type="button" class="account-close" id="accountClose" aria-label="Закрыть">×</button>
      <h2>Профиль и синхронизация</h2>
      <p id="accountStatus">Подключаем аккаунты…</p>
      <form id="accountForm">
        <label>Email<input id="accountEmail" type="email" autocomplete="email" required></label>
        <label>Пароль<input id="accountPassword" type="password" autocomplete="current-password" minlength="6" required></label>
        <button class="account-primary" type="submit" id="accountSignIn">Войти</button>
        <button type="button" id="accountSignUp">Создать аккаунт</button>
      </form>
      <p id="accountMessage" role="status" aria-live="polite"></p>
      <button type="button" id="accountSignOut" hidden>Выйти</button>
    `;
    document.body.append(button, panel);
    button.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      button.setAttribute('aria-expanded', String(!panel.hidden));
    });
    document.querySelector('#accountClose').addEventListener('click', () => {
      panel.hidden = true;
      button.setAttribute('aria-expanded', 'false');
    });
    document.querySelector('#accountForm').addEventListener('submit', signIn);
    document.querySelector('#accountSignUp').addEventListener('click', signUp);
    document.querySelector('#accountSignOut').addEventListener('click', signOut);
  }

  function message(text, isError = false) {
    const element = document.querySelector('#accountMessage');
    if (element) {
      element.textContent = text;
      element.style.color = isError ? '#b42318' : '';
    }
  }

  function setSignedIn(user) {
    const form = document.querySelector('#accountForm');
    const signOutButton = document.querySelector('#accountSignOut');
    const status = document.querySelector('#accountStatus');
    const button = document.querySelector(`#${BUTTON_ID}`);
    if (!form || !signOutButton || !status || !button) return;
    form.hidden = Boolean(user);
    signOutButton.hidden = !user;
    status.textContent = user ? `Вошли как ${user.email}. Данные синхронизируются между устройствами.` : 'Войдите или создайте аккаунт, чтобы включить синхронизацию.';
    button.textContent = user ? 'Мой профиль' : 'Аккаунт';
  }

  async function getRow(userId) {
    const { data, error } = await client.from('planner_data').select('data, updated_at').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function pushData(userId) {
    if (applyingRemote || !userId) return;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    let data;
    try { data = JSON.parse(raw); } catch { return; }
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
      applyingRemote = true;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(row.data));
      applyingRemote = false;
      lastRemoteUpdate = row.updated_at || '';
      location.reload();
      return;
    }
    // First sign-in imports the current browser's planner into this new profile.
    await pushData(user.id);
    lastRemoteUpdate = new Date().toISOString();
    message('Готово! Данные этого устройства сохранены в вашем профиле.');
  }

  async function signIn(event) {
    event.preventDefault();
    const email = document.querySelector('#accountEmail').value.trim();
    const password = document.querySelector('#accountPassword').value;
    message('Входим…');
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) return message(error.message, true);
    try { await syncOnLogin(data.user); setSignedIn(data.user); }
    catch (err) { message(`Не удалось загрузить данные: ${err.message}`, true); }
  }

  async function signUp() {
    const email = document.querySelector('#accountEmail').value.trim();
    const password = document.querySelector('#accountPassword').value;
    if (!email || password.length < 6) return message('Укажите email и пароль минимум из 6 символов.', true);
    message('Создаём аккаунт…');
    const { data, error } = await client.auth.signUp({ email, password });
    if (error) return message(error.message, true);
    if (data.session && data.user) {
      try { await syncOnLogin(data.user); setSignedIn(data.user); }
      catch (err) { message(`Аккаунт создан, ошибка синхронизации: ${err.message}`, true); }
    } else {
      message('Аккаунт создан. Проверьте почту и подтвердите email, затем войдите.');
    }
  }

  async function signOut() {
    const { error } = await client.auth.signOut();
    if (error) return message(error.message, true);
    clearInterval(pollTimer);
    localStorage.removeItem(STORAGE_KEY);
    location.reload();
  }

  async function pullIfNewer(userId) {
    if (applyingRemote || document.hidden) return;
    const row = await getRow(userId);
    if (!row?.data || !row.updated_at || row.updated_at <= lastRemoteUpdate) return;
    applyingRemote = true;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(row.data));
    applyingRemote = false;
    lastRemoteUpdate = row.updated_at;
    location.reload();
  }

  function listenForLocalChanges(userId) {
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
        try { await syncOnLogin(session.user); }
        catch (err) { message(`Ошибка синхронизации: ${err.message}`, true); }
        listenForLocalChanges(session.user.id);
      }
      client.auth.onAuthStateChange((event, sessionState) => {
        if (event === 'SIGNED_IN' && sessionState?.user) {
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
