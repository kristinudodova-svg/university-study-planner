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
  let recoveryMode = false;
  let pollingInProgress = false;

  const redirectUrl = () => `${location.origin}${location.pathname}`;
  const loadSupabase = () => new Promise((resolve, reject) => {
    if (window.supabase?.createClient) return resolve(window.supabase);
    const existing = document.querySelector('script[data-account-supabase]');
    const script = existing || document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
    script.dataset.accountSupabase = 'true';
    script.onload = () => window.supabase?.createClient ? resolve(window.supabase) : reject(new Error('Не удалось загрузить библиотеку Supabase.'));
    script.onerror = () => reject(new Error('Не удалось загрузить библиотеку Supabase. Проверьте подключение к интернету.'));
    if (!existing) document.head.append(script);
  });

  function addStyles() {
    const style = document.createElement('style');
    style.textContent = `
      #accountPanel{position:fixed;z-index:1000;right:16px;top:16px;width:min(360px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow-y:auto;padding:16px;background:var(--paper2,#f8f0f3);color:var(--ink,#342632);border:3px solid var(--ink,#342632);box-shadow:6px 6px 0 var(--ink,#342632);font:15px/1.45 system-ui,sans-serif}
      #accountPanel[hidden]{display:none}#accountPanel h2{margin:0 0 10px;font-size:22px;text-transform:uppercase}#accountPanel p{margin:8px 0}#accountPanel label{display:block;margin:10px 0;font-weight:700}#accountPanel input{box-sizing:border-box;width:100%;margin-top:4px;padding:10px;border:2px solid currentColor;font:inherit}#accountPanel button{min-height:40px;margin:4px 4px 4px 0;padding:7px 11px;border:2px solid currentColor;font:inherit;font-weight:700;cursor:pointer}#accountPanel .account-close{float:right}#accountPanel .account-danger{color:#a22}
      #accountToast{position:fixed;z-index:1200;left:50%;bottom:24px;transform:translateX(-50%);width:max-content;max-width:calc(100vw - 32px);padding:12px 18px;border:3px solid #342632;background:#d6bfd0;color:#342632;font-weight:800}#accountToast[hidden]{display:none}
      #${BUTTON_ID}{position:fixed;z-index:999;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));border:3px solid var(--ink,#342632);padding:10px 14px;background:var(--yellow,#d6bfd0);color:var(--ink,#342632);font-weight:900;cursor:pointer}
      @media(max-width:600px){#accountPanel{top:calc(8px + env(safe-area-inset-top));right:8px;width:calc(100vw - 16px);max-height:calc(100dvh - 24px - env(safe-area-inset-top) - env(safe-area-inset-bottom));padding:12px}#${BUTTON_ID}{right:12px;bottom:calc(12px + env(safe-area-inset-bottom))}}
    `;
    document.head.append(style);
  }

  function showToast(text) {
    let toast = document.querySelector('#accountToast');
    if (!toast) { toast = document.createElement('div'); toast.id = 'accountToast'; toast.setAttribute('role','status'); toast.setAttribute('aria-live','polite'); document.body.append(toast); }
    toast.textContent = text; toast.hidden = false; clearTimeout(toast.hideTimer); toast.hideTimer = setTimeout(() => { toast.hidden = true; }, 6000);
  }

  function addUI() {
    addStyles();
    const button = document.createElement('button'); button.id = BUTTON_ID; button.type = 'button'; button.textContent = 'Аккаунт';
    const panel = document.createElement('section'); panel.id = 'accountPanel'; panel.hidden = true;
    panel.innerHTML = `
      <button type="button" class="account-close" id="accountClose" aria-label="Закрыть">×</button>
      <h2 id="accountTitle">Профиль и синхронизация</h2><p id="accountStatus">Подключаем аккаунты…</p>
      <form id="accountForm"><label>Email<input id="accountEmail" type="email" autocomplete="email" required></label><label id="accountPasswordLabel">Пароль<input id="accountPassword" type="password" autocomplete="current-password" minlength="6" required></label><button type="submit" id="accountSignIn">Войти</button><button type="button" id="accountSignUp">Создать аккаунт</button><button type="button" id="accountForgot">Забыли пароль?</button><button type="button" id="accountResend" hidden>Отправить письмо ещё раз</button></form>
      <div id="accountPasswordEditor" hidden><h3>Сменить пароль</h3><label>Новый пароль<input id="accountNewPassword" type="password" autocomplete="new-password" minlength="6"></label><button type="button" id="accountChangePassword">Сохранить новый пароль</button></div>
      <p id="accountMessage" role="status" aria-live="polite"></p><button type="button" id="accountSignOut" hidden>Выйти</button><button type="button" class="account-danger" id="accountDelete" hidden>Удалить аккаунт</button>`;
    document.body.append(button,panel);
    button.addEventListener('click',()=>{panel.hidden=!panel.hidden});
    $('#accountClose').addEventListener('click',()=>{panel.hidden=true});
    $('#accountForm').addEventListener('submit',signIn);$('#accountSignUp').addEventListener('click',signUp);$('#accountForgot').addEventListener('click',requestPasswordReset);$('#accountResend').addEventListener('click',resendConfirmation);$('#accountSignOut').addEventListener('click',signOut);$('#accountDelete').addEventListener('click',deleteAccount);$('#accountChangePassword').addEventListener('click',changePassword);
  }

  function message(text,isError=false){const element=$('#accountMessage');if(element){element.textContent=text;element.style.color=isError?'#b42318':''}}
  function setSignedIn(user){const form=$('#accountForm'),signOutButton=$('#accountSignOut'),deleteButton=$('#accountDelete'),passwordEditor=$('#accountPasswordEditor'),status=$('#accountStatus'),button=$(`#${BUTTON_ID}`);if(!form||!signOutButton||!deleteButton||!status||!button)return;form.hidden=Boolean(user);signOutButton.hidden=!user;deleteButton.hidden=!user;if(passwordEditor)passwordEditor.hidden=true;status.textContent=user?`Вошли как ${user.email}. Синхронизация данных включена.`:'Войдите или создайте аккаунт для синхронизации данных.';button.textContent=user?'Мой профиль':'Аккаунт'}

  async function getRow(userId){const {data,error}=await client.from('planner_data').select('data, updated_at').eq('user_id',userId).maybeSingle();if(error)throw error;return data}
  function applyRemoteData(remote){if(!remote||typeof remote!=='object')return;applyingRemote=true;try{localStorage.setItem(STORAGE_KEY,JSON.stringify(remote))}finally{applyingRemote=false}window.dispatchEvent(new CustomEvent('planner:data-updated'))}
  async function pushData(userId){if(applyingRemote||!userId)return;let data;try{data=JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}')}catch{return}const now=new Date().toISOString();const {error}=await client.from('planner_data').upsert({user_id:userId,data,updated_at:now},{onConflict:'user_id'});if(error)throw error;lastRemoteUpdate=now}
  function schedulePush(userId){clearTimeout(syncTimer);syncTimer=setTimeout(()=>pushData(userId).catch(error=>message(`Ошибка синхронизации: ${error.message}`,true)),900)}
  async function syncOnLogin(user){message('Загружаем данные аккаунта…');const row=await getRow(user.id);if(row?.data&&typeof row.data==='object'){const remote=JSON.stringify(row.data);lastRemoteUpdate=row.updated_at||'';if(remote!==localStorage.getItem(STORAGE_KEY)){applyRemoteData(row.data);message('Данные профиля загружены без перезагрузки страницы.')}else message('Данные профиля загружены.');return}await pushData(user.id);message('Локальные данные сохранены в профиле.')}
  async function signIn(event){event.preventDefault();if(recoveryMode)return updatePasswordFromRecovery();const email=$('#accountEmail').value.trim(),password=$('#accountPassword').value;message('Входим…');const {data,error}=await client.auth.signInWithPassword({email,password});if(error){const lower=error.message.toLowerCase();if(lower.includes('email not confirmed')||lower.includes('not confirmed')){$('#accountResend').hidden=false;message('Почта ещё не подтверждена. Проверьте входящие и папку «Спам».',true)}else message(error.message,true);return}try{await syncOnLogin(data.user);setSignedIn(data.user);listenForLocalChanges(data.user.id)}catch(err){message(`Не удалось синхронизировать данные: ${err.message}`,true);setSignedIn(data.user);listenForLocalChanges(data.user.id)}}
  async function signUp(){const email=$('#accountEmail').value.trim(),password=$('#accountPassword').value;if(!email||password.length<6)return message('Укажите email и пароль минимум из 6 символов.',true);message('Создаём аккаунт…');const {data,error}=await client.auth.signUp({email,password,options:{emailRedirectTo:redirectUrl()}});if(error)return message(error.message,true);if(data.session&&data.user){try{await syncOnLogin(data.user)}catch(err){message(`Аккаунт создан, ошибка синхронизации: ${err.message}`,true)}setSignedIn(data.user);listenForLocalChanges(data.user.id)}else{$('#accountResend').hidden=false;message('Письмо подтверждения отправлено. Проверьте входящие и папку «Спам».')}}
  async function resendConfirmation(){const email=$('#accountEmail').value.trim();if(!email)return message('Сначала укажите email.',true);const {error}=await client.auth.resend({type:'signup',email,options:{emailRedirectTo:redirectUrl()}});if(error)return message(`Не удалось отправить письмо: ${error.message}`,true);message('Письмо отправлено повторно. Проверьте входящие и папку «Спам».')}
  async function requestPasswordReset(){const email=$('#accountEmail').value.trim();if(!email)return message('Введите email, затем нажмите «Забыли пароль?».',true);message('Отправляем письмо для сброса пароля…');const {error}=await client.auth.resetPasswordForEmail(email,{redirectTo:redirectUrl()});if(error)return message(`Не удалось отправить письмо: ${error.message}`,true);message('Письмо для сброса пароля отправлено. Проверьте входящие и папку «Спам».')}
  async function changePassword(){const password=$('#accountNewPassword').value;if(password.length<6)return message('Новый пароль должен содержать минимум 6 символов.',true);message('Сохраняем новый пароль…');const {error}=await client.auth.updateUser({password});if(error)return message(`Не удалось сменить пароль: ${error.message}`,true);$('#accountNewPassword').value='';message('Новый пароль сохранён.')}
  async function updatePasswordFromRecovery(){const password=$('#accountPassword').value;if(password.length<6)return message('Новый пароль должен содержать минимум 6 символов.',true);const {error}=await client.auth.updateUser({password});if(error)return message(`Не удалось сменить пароль: ${error.message}`,true);recoveryMode=false;history.replaceState({},document.title,redirectUrl());$('#accountTitle').textContent='Профиль и синхронизация';$('#accountPassword').autocomplete='current-password';$('#accountSignIn').textContent='Войти';$('#accountSignUp').hidden=false;$('#accountForgot').hidden=false;message('Пароль успешно изменён.');await client.auth.signOut()}
  function enterRecoveryMode(){recoveryMode=true;$('#accountPanel').hidden=false;$('#accountTitle').textContent='Новый пароль';$('#accountStatus').textContent='Введите новый пароль для аккаунта.';$('#accountPasswordLabel').hidden=false;$('#accountPassword').value='';$('#accountPassword').autocomplete='new-password';$('#accountSignIn').textContent='Сохранить пароль';$('#accountSignUp').hidden=true;$('#accountForgot').hidden=true;$('#accountResend').hidden=true;message('Ссылка подтверждена. Введите новый пароль.')}
  async function signOut(){const {error}=await client.auth.signOut();if(error)return message(error.message,true);clearInterval(pollTimer);clearTimeout(syncTimer);window.__plannerSyncListening=false;localStorage.removeItem(STORAGE_KEY);setSignedIn(null);window.dispatchEvent(new CustomEvent('planner:data-updated'));message('Вы вышли из аккаунта.')}
  async function deleteAccount(){if(!confirm('Удалить аккаунт и все сохранённые данные навсегда?'))return;message('Удаляем аккаунт…');const {error}=await client.rpc('delete_own_account');if(error)return message(`Не удалось удалить аккаунт: ${error.message}`,true);await client.auth.signOut().catch(()=>{});localStorage.removeItem(STORAGE_KEY);setSignedIn(null);window.dispatchEvent(new CustomEvent('planner:data-updated'));message('Аккаунт удалён.')}
  async function pullIfNewer(userId){if(applyingRemote||document.hidden||pollingInProgress)return;pollingInProgress=true;try{const row=await getRow(userId);if(!row?.data||!row.updated_at||row.updated_at<=lastRemoteUpdate)return;const remote=JSON.stringify(row.data);lastRemoteUpdate=row.updated_at;if(remote!==localStorage.getItem(STORAGE_KEY))applyRemoteData(row.data)}finally{pollingInProgress=false}}
  function listenForLocalChanges(userId){if(window.__plannerSyncListening)return;window.__plannerSyncListening=true;const originalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){originalSetItem.call(this,key,value);if(this===localStorage&&key===STORAGE_KEY&&!applyingRemote)schedulePush(userId)};pollTimer=setInterval(()=>pullIfNewer(userId).catch(error=>message(`Ошибка синхронизации: ${error.message}`,true)),30000);window.addEventListener('focus',()=>pullIfNewer(userId).catch(error=>message(error.message,true)))}
  async function init(){addUI();const sdk=await loadSupabase().catch(error=>{const status=$('#accountStatus');if(status)status.textContent='Не удалось подключиться к сервису аккаунтов.';message(error.message,true);return null});if(!sdk)return;try{client=sdk.createClient(SUPABASE_URL,SUPABASE_PUBLIC_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});client.auth.onAuthStateChange((event,session)=>{if(event==='PASSWORD_RECOVERY')enterRecoveryMode();if(event==='SIGNED_IN'&&session?.user&&!recoveryMode)setSignedIn(session.user);if(event==='SIGNED_OUT')setSignedIn(null)});const {data,error}=await client.auth.getSession();if(error)throw error;const user=data.session?.user||null;setSignedIn(user);if(user){listenForLocalChanges(user.id);try{await syncOnLogin(user)}catch(err){message(`Ошибка синхронизации: ${err.message}`,true)}}}catch(error){message(error.message,true)}}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
