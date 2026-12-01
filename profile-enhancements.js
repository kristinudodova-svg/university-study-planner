(() => {
  'use strict';

  const SUPABASE_URL = 'https://dnzajdonysmsrlowskdj.supabase.co';
  const SUPABASE_PUBLIC_KEY = 'sb_publishable_-cw15pNJcZGGEVKu6mBUNg_nuWhMGtC';
  let client;
  let currentUser;

  function addStyles() {
    if (document.querySelector('#profileEnhancementStyles')) return;
    const style = document.createElement('style');
    style.id = 'profileEnhancementStyles';
    style.textContent = `
      #profileEditor{margin:12px 0;padding:12px;border:2px solid currentColor;background:var(--paper2,#f8f0f3)}
      #profileEditor[hidden]{display:none}
      #profileEditor label{display:block;margin:10px 0;font-weight:700}
      #profileEditor input{display:block;box-sizing:border-box;width:100%;margin-top:5px;padding:9px;border:2px solid currentColor;font-size:16px}
      #profileEditor button{min-height:42px;padding:8px 12px;border:2px solid currentColor;font-weight:800;cursor:pointer}
      #profileAvatarPreview{display:block;width:76px;height:76px;margin:8px 0;object-fit:cover;border:2px solid currentColor;border-radius:50%;background:#ddd}
      #accountProfileAvatar{width:44px;height:44px;margin-right:8px;vertical-align:middle;object-fit:cover;border:2px solid currentColor;border-radius:50%}
    `;
    document.head.append(style);
  }

  function loadSdk() {
    if (window.supabase?.createClient) return Promise.resolve(window.supabase);
    return new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-profile-supabase]');
      const script = existing || document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
      script.dataset.profileSupabase = 'true';
      script.onload = () => window.supabase?.createClient
        ? resolve(window.supabase)
        : reject(new Error('Не удалось загрузить Supabase.'));
      script.onerror = () => reject(new Error('Не удалось загрузить Supabase.'));
      if (!existing) document.head.append(script);
    });
  }

  function compressImage(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) return reject(new Error('Выберите файл изображения.'));
      if (file.size > 10 * 1024 * 1024) return reject(new Error('Размер изображения должен быть меньше 10 МБ.'));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Не удалось прочитать изображение.'));
      reader.onload = () => {
        const image = new Image();
        image.onerror = () => reject(new Error('Не удалось открыть изображение.'));
        image.onload = () => {
          const canvas = document.createElement('canvas');
          const max = 256;
          const scale = Math.min(1, max / Math.max(image.width, image.height));
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          const context = canvas.getContext('2d');
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        };
        image.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function renderUser(user) {
    currentUser = user || null;
    const editor = document.querySelector('#profileEditor');
    const status = document.querySelector('#accountStatus');
    if (!editor) return;
    editor.hidden = !user;
    if (!user) {
      document.querySelector('#accountProfileAvatar')?.remove();
      return;
    }

    const name = user.user_metadata?.display_name || '';
    const avatar = user.user_metadata?.avatar_url || '';
    const nameField = document.querySelector('#profileDisplayName');
    const preview = document.querySelector('#profileAvatarPreview');
    if (nameField && document.activeElement !== nameField) nameField.value = name;
    if (preview) preview.src = avatar || '';
    if (status && name) status.textContent = `Вошли как ${name}. Синхронизация данных включена.`;

    let avatarElement = document.querySelector('#accountProfileAvatar');
    if (avatar) {
      if (!avatarElement) {
        avatarElement = document.createElement('img');
        avatarElement.id = 'accountProfileAvatar';
        avatarElement.alt = '';
        status?.insertAdjacentElement('beforebegin', avatarElement);
      }
      avatarElement.src = avatar;
    } else avatarElement?.remove();
  }

  async function saveProfile() {
    const message = document.querySelector('#profileMessage');
    const name = document.querySelector('#profileDisplayName').value.trim();
    const file = document.querySelector('#profileAvatarFile').files[0];
    if (!name) {
      message.textContent = 'Введите имя.';
      return;
    }
    if (!currentUser) {
      message.textContent = 'Сначала войдите в аккаунт.';
      return;
    }

    message.textContent = 'Сохраняем профиль…';
    try {
      let avatar = currentUser.user_metadata?.avatar_url || '';
      if (file) avatar = await compressImage(file);
      const { data, error } = await client.auth.updateUser({
        data: { ...currentUser.user_metadata, display_name: name, avatar_url: avatar }
      });
      if (error) throw error;
      renderUser(data.user);
      document.querySelector('#profileAvatarFile').value = '';
      message.textContent = 'Имя и изображение сохранены.';
    } catch (error) {
      message.textContent = `Не удалось сохранить профиль: ${error.message}`;
    }
  }

  function attachEditor(panel) {
    if (document.querySelector('#profileEditor')) return;
    addStyles();
    const editor = document.createElement('div');
    editor.id = 'profileEditor';
    editor.hidden = true;
    editor.innerHTML = `
      <h3>Мой профиль</h3>
      <img id="profileAvatarPreview" alt="Предпросмотр изображения профиля">
      <label>Имя<input id="profileDisplayName" type="text" maxlength="50" autocomplete="name" placeholder="Как к вам обращаться?"></label>
      <label>Изображение профиля<input id="profileAvatarFile" type="file" accept="image/*"></label>
      <button type="button" id="profileSave">Сохранить профиль</button>
      <p id="profileMessage" role="status" aria-live="polite"></p>
    `;
    const status = panel.querySelector('#accountStatus');
    if (status) status.insertAdjacentElement('afterend', editor);
    else panel.append(editor);

    document.querySelector('#profileAvatarFile').addEventListener('change', async event => {
      const file = event.target.files[0];
      if (!file) return;
      const message = document.querySelector('#profileMessage');
      try {
        document.querySelector('#profileAvatarPreview').src = await compressImage(file);
        message.textContent = 'Изображение готово к сохранению.';
      } catch (error) {
        event.target.value = '';
        message.textContent = error.message;
      }
    });
    document.querySelector('#profileSave').addEventListener('click', saveProfile);
  }

  async function init() {
    const observer = new MutationObserver(() => {
      const panel = document.querySelector('#accountPanel');
      if (panel) attachEditor(panel);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });

    try {
      const sdk = await loadSdk();
      client = sdk.createClient(SUPABASE_URL, SUPABASE_PUBLIC_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      const panel = document.querySelector('#accountPanel');
      if (panel) attachEditor(panel);
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      renderUser(data.session?.user || null);
      client.auth.onAuthStateChange((_event, session) => renderUser(session?.user || null));
    } catch (error) {
      const profileMessage = document.querySelector('#profileMessage');
      if (profileMessage) profileMessage.textContent = `Профиль недоступен: ${error.message}`;
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
