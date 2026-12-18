// Inicio de sesión con Google y sincronización de la biblioteca (Firebase)
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged }
  from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc,
  setDoc, deleteDoc, onSnapshot, waitForPendingWrites }
  from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

// Configuración del proyecto de Firebase
const firebaseConfig = {
  apiKey: 'AIzaSyDY2iZ8XsN_yN_7lSGywReAN9vWrXyR7d8',
  authDomain: 'timesound-7f7e1.firebaseapp.com',
  projectId: 'timesound-7f7e1',
  appId: '1:349934828734:web:bb95f0828487350d8e32ef'
};

// Botón y estado (definidos en index.html)
const btn = document.querySelector('#glogin');
const info = document.querySelector('#gmsg');

// Icono de Google en el botón
const icon = new Image(18, 18);
icon.src = 'https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg';
icon.alt = '';
btn.querySelector('svg, img').replaceWith(icon);
const say = t => { info.textContent = t; };

// Foto de perfil con menú desplegable (solo con sesión iniciada)
const style = document.createElement('style');
style.textContent = `
.acc{position:relative}
#avatar{width:40px;height:40px;padding:0;border-radius:50%;overflow:hidden;background:var(--ac);color:var(--onac);font-weight:700}
#avatar:hover{background:var(--ac);filter:brightness(1.1)}
#avatar img{width:100%;height:100%;object-fit:cover;display:block}
#umenu{position:absolute;right:0;top:48px;z-index:20;min-width:220px;padding:8px;background:var(--pn);border:1px solid var(--ln);border-radius:12px;box-shadow:0 10px 32px rgba(0,0,0,.25);text-align:left;overflow-wrap:anywhere}
#umenu div{padding:4px 8px}
#logout{width:100%;margin-top:6px;text-align:left;border-color:transparent}
@media(max-width:600px){#umenu{left:0;right:auto}}
`;
document.head.append(style);
document.querySelector('.acc').insertAdjacentHTML('afterbegin',
  '<button id="avatar" title="Tu cuenta" aria-expanded="false" hidden></button>' +
  '<div id="umenu" hidden><div><b></b></div><div class="mu"></div><button id="logout">Cerrar sesión</button></div>');
const avatar = document.querySelector('#avatar');
const menu = document.querySelector('#umenu');

const openMenu = open => {
  menu.hidden = !open;
  avatar.setAttribute('aria-expanded', open);
};
avatar.onclick = () => openMenu(menu.hidden);
document.addEventListener('click', e => { if (!e.target.closest('.acc')) openMenu(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') openMenu(false); });

function paintUser(u) {
  btn.hidden = !!u;
  avatar.hidden = !u;
  openMenu(false);
  if (!u) return;
  const name = u.displayName || u.email;
  menu.querySelector('b').textContent = name;
  menu.querySelector('.mu').textContent = u.email;
  const initial = name.charAt(0).toUpperCase();
  avatar.textContent = initial;
  if (!u.photoURL) return;
  const img = new Image();
  img.alt = 'Tu cuenta';
  img.referrerPolicy = 'no-referrer';
  img.onerror = () => { avatar.textContent = initial; };
  img.src = u.photoURL;
  avatar.replaceChildren(img);
}

if (firebaseConfig.apiKey === 'PEGA_AQUI') {
  btn.onclick = () => say('Falta pegar la configuración de Firebase en sync.js');
} else {
  start();
}

function start() {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
  });

  let user = null, ready = false, unsub = null, timer = null;
  let meta = { uid: null, ids: [] };
  try { meta = JSON.parse(localStorage.getItem('ts:sync')) || meta; } catch (e) {}
  const ids = new Set(meta.ids);      // canciones que ya están en la nube
  // Canciones creadas sin sesión: se quedan en el navegador y se copian a cada cuenta
  let guestList = [];
  try { guestList = JSON.parse(localStorage.getItem('ts:guest')) || []; } catch (e) {}
  const guest = new Set(guestList);
  const sent = new Map();             // última versión enviada o recibida
  const seen = new Map();             // para detectar cambios reales

  const validRemoteSong = s => s && typeof s === 'object'
    && typeof s.id === 'string' && s.id.length > 0 && s.id.length <= 100
    && typeof s.vid === 'string' && s.vid.length <= 20
    && typeof s.name === 'string' && s.name.length <= 500
    && Array.isArray(s.pts) && s.pts.length <= 5000
    && Array.isArray(s.notes) && s.notes.length <= 5000
    && s.loop && typeof s.loop === 'object' && !Array.isArray(s.loop)
    && typeof s.base === 'number'
    && typeof s.auto === 'boolean';

  const remember = () => {
    try { localStorage.setItem('ts:sync', JSON.stringify({ uid: meta.uid, ids: [...ids] })); } catch (e) {}
  };
  const key = s => JSON.stringify([s.name, s.pts, s.notes, s.loop, s.base, s.auto]);
  LIB.songs.forEach(s => seen.set(s.id, key(s)));

  const ref = id => doc(db, 'users', user.uid, 'songs', id);
  const fail = e => {
    console.error(e);
    say(e.code === 'auth/unauthorized-domain'
      ? 'Añade "' + location.hostname + '" a los dominios autorizados en Firebase'
      : 'No se pudo sincronizar (' + e.code + ')');
  };

  function push() {
    clearTimeout(timer);
    if (!user || !ready) return;
    for (const s of LIB.songs) {
      if (!validRemoteSong(s)) continue;
      const json = JSON.stringify(s);
      if (sent.get(s.id) === json) continue;
      sent.set(s.id, json);
      ids.add(s.id);
      setDoc(ref(s.id), JSON.parse(json)).catch(fail);
    }
    for (const id of [...ids]) {
      if (LIB.songs.some(s => s.id === id)) continue;
      ids.delete(id);
      sent.delete(id);
      deleteDoc(ref(id)).catch(fail);
    }
    remember();
  }

  // Cada vez que la app guarda, también se sube a la nube
  const saveLocal = window.save;
  window.save = () => {
    for (const s of LIB.songs) {
      const k = key(s);
      if (seen.get(s.id) !== k) { s.mod = Date.now(); seen.set(s.id, k); }
    }
    saveLocal();
    const deleted = [...ids].some(id => !LIB.songs.some(s => s.id === id));
    clearTimeout(timer);
    if (deleted) push(); else timer = setTimeout(push, 1500);
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) push(); });

  function refresh(openChanged) {
    saveLocal();
    if (!S) return renderLib();
    if (!LIB.songs.includes(S)) { location.hash = ''; return; }
    if (openChanged) {
      document.querySelector('#name').value = S.name;
      applied = null;
      render();
    }
  }

  function pull(snap) {
    const remote = new Map(snap.docs.map(d => [d.id, d.data()]));
    for (const [id, song] of [...remote]) {
      if (song.id !== id || !validRemoteSong(song)) remote.delete(id);
    }
    let changed = false, openChanged = false;
    for (const [id, r] of remote) {
      let s = LIB.songs.find(x => x.id === id);
      if (!s) { s = r; LIB.songs.push(s); changed = true; }
      else if ((r.mod || 0) > (s.mod || 0)) {
        Object.assign(s, r);
        changed = true;
        if (s === S) openChanged = true;
      } else if ((r.mod || 0) < (s.mod || 0)) { ids.add(id); continue; }
      ids.add(id);
      seen.set(id, key(s));
      sent.set(id, JSON.stringify(s));
    }
    if (!snap.metadata.fromCache) {
      // Lo que estaba sincronizado y ya no está en la nube se borró en otro equipo
      const gone = LIB.songs.filter(s => ids.has(s.id) && !remote.has(s.id));
      if (gone.length) {
        LIB.songs = LIB.songs.filter(s => !gone.includes(s));
        gone.forEach(s => { ids.delete(s.id); sent.delete(s.id); });
        changed = true;
      }
      ready = true;
      say('');
      push();
    }
    remember();
    if (changed) refresh(openChanged);
  }

  // Quita de este navegador las canciones de la cuenta (siguen en la nube)
  function forget() {
    LIB.songs = LIB.songs.filter(s => guest.has(s.id) || !ids.has(s.id));
    ids.clear();
    sent.clear();
    meta.uid = null;
    remember();
    refresh(false);
  }

  onAuthStateChanged(auth, u => {
    if (unsub) unsub();
    unsub = null;
    ready = false;
    user = u;
    paintUser(u);
    if (!u) return say('');
    if (meta.uid && meta.uid !== u.uid) forget();
    meta.uid = u.uid;
    LIB.songs.forEach(s => { if (!ids.has(s.id)) guest.add(s.id); });
    try { localStorage.setItem('ts:guest', JSON.stringify([...guest])); } catch (e) {}
    remember();
    say('Sincronizando…');
    unsub = onSnapshot(collection(db, 'users', u.uid, 'songs'),
      { includeMetadataChanges: true }, pull, fail);
  });

  btn.onclick = async () => {
    try { await signInWithPopup(auth, new GoogleAuthProvider()); }
    catch (e) { fail(e); }
  };

  document.querySelector('#logout').onclick = async () => {
    openMenu(false);
    try {
      if (!navigator.onLine || !ready) return say('Espera a tener conexión para cerrar sesión');
      push();
      await waitForPendingWrites(db);
      unsub();
      unsub = null;
      forget();
      await signOut(auth);
    } catch (e) { fail(e); }
  };
}