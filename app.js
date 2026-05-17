(function () {
  const STORAGE_KEY = "myplans_notes_v1";
  const MAX_IMG_W = 1200;
  const MAX_IMG_QUALITY = 0.82;

  const $ = (sel) => document.querySelector(sel);

  const els = {
    authScreen: $("#authScreen"),
    appScreen: $("#appScreen"),
    authNoCloud: $("#authNoCloud"),
    loginForm: $("#loginForm"),
    registerForm: $("#registerForm"),
    loginEmail: $("#loginEmail"),
    loginPass: $("#loginPass"),
    regEmail: $("#regEmail"),
    regPass: $("#regPass"),
    regPass2: $("#regPass2"),
    userEmail: $("#userEmail"),
    btnLogout: $("#btnLogout"),
    syncStatus: $("#syncStatus"),
    notesList: $("#notesList"),
    btnNew: $("#btnNew"),
    btnDelete: $("#btnDelete"),
    lockStatus: $("#lockStatus"),
    noteCount: $("#noteCount"),
    lockedView: $("#lockedView"),
    cipherPreview: $("#cipherPreview"),
    editorWrap: $("#editorWrap"),
    noteTitle: $("#noteTitle"),
    editor: $("#editor"),
    imgInput: $("#imgInput"),
    unlockForm: $("#unlockForm"),
    password: $("#password"),
    btnUnlock: $("#btnUnlock"),
    btnLock: $("#btnLock"),
    saveHint: $("#saveHint"),
    toast: $("#toast"),
  };

  let state = {
    notes: [],
    activeId: null,
    unlocked: false,
    password: "",
    user: null,
    cloudEnabled: false,
    syncing: false,
  };

  let saveTimer = null;
  let cloudTimer = null;

  function uid() {
    return "n_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => els.toast.classList.add("hidden"), 2800);
  }

  function setSyncStatus(text, show) {
    if (!text) {
      els.syncStatus.classList.add("hidden");
      return;
    }
    els.syncStatus.textContent = text;
    els.syncStatus.classList.toggle("hidden", !show);
  }

  function vaultTimestamp() {
    let max = 0;
    for (const n of state.notes) {
      if (n.updated > max) max = n.updated;
    }
    return max || Date.now();
  }

  function exportVaultPlain() {
    return JSON.stringify({ notes: state.notes, activeId: state.activeId });
  }

  function importVaultPlain(json) {
    const data = JSON.parse(json);
    if (!Array.isArray(data.notes)) throw new Error("bad vault");
    state.notes = data.notes;
    state.activeId = data.activeId || data.notes[0]?.id || null;
    if (!state.notes.length) ensureDefaultNote();
    if (!state.activeId && state.notes[0]) state.activeId = state.notes[0].id;
  }

  function exportVaultEncrypted() {
    return MyplansCrypto.encrypt(exportVaultPlain(), state.password);
  }

  function importVaultEncrypted(payload) {
    const plain = MyplansCrypto.decrypt(payload, state.password);
    importVaultPlain(plain);
  }

  function ensureDefaultNote() {
    state.notes.push({
      id: uid(),
      titleCipher: "",
      bodyCipher: "",
      updated: Date.now(),
    });
    state.activeId = state.notes[0].id;
  }

  function loadLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        if (Array.isArray(data.notes)) state.notes = data.notes;
        if (data.activeId) state.activeId = data.activeId;
      }
    } catch {
      state.notes = [];
    }
    if (!state.notes.length) ensureDefaultNote();
    if (!state.activeId && state.notes[0]) state.activeId = state.notes[0].id;
  }

  function persistLocal() {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ notes: state.notes, activeId: state.activeId })
    );
  }

  async function pullCloud() {
    if (!state.user || !state.cloudEnabled || !state.password) return;
    setSyncStatus("SYNC…", true);
    try {
      const { data, error } = await MyplansAuth.pullVault(state.user.id);
      if (error) throw error;
      if (!data?.payload) {
        await pushCloud();
        setSyncStatus("CLOUD OK", true);
        return;
      }
      const cloudTs = new Date(data.updated_at).getTime();
      const localTs = vaultTimestamp();
      if (cloudTs > localTs) {
        importVaultEncrypted(data.payload);
        persistLocal();
        if (state.unlocked) loadEditor();
        renderList();
        if (!state.unlocked) showLockedPreview();
        toast("загружено из облака");
      }
      setSyncStatus("CLOUD OK", true);
    } catch (e) {
      console.error(e);
      setSyncStatus("SYNC ERR", true);
      toast("ошибка загрузки из облака");
    }
  }

  async function pushCloud() {
    if (!state.user || !state.cloudEnabled || !state.password || state.syncing) return;
    state.syncing = true;
    setSyncStatus("SYNC…", true);
    try {
      const payload = exportVaultEncrypted();
      const ts = new Date(vaultTimestamp()).toISOString();
      const { error } = await MyplansAuth.pushVault(state.user.id, payload, ts);
      if (error) throw error;
      setSyncStatus("CLOUD OK", true);
    } catch (e) {
      console.error(e);
      setSyncStatus("SYNC ERR", true);
    } finally {
      state.syncing = false;
    }
  }

  function scheduleCloudSync() {
    if (!state.user || !state.cloudEnabled || !state.password) return;
    clearTimeout(cloudTimer);
    cloudTimer = setTimeout(() => pushCloud(), 1200);
  }

  function persist() {
    persistLocal();
    scheduleCloudSync();
  }

  function activeNote() {
    return state.notes.find((n) => n.id === state.activeId) || null;
  }

  function unpackNote(cipher) {
    if (!cipher) return { title: "", body: "" };
    try {
      const json = MyplansCrypto.decrypt(cipher, state.password);
      const data = JSON.parse(json);
      return { title: data.t || "", body: data.b || "" };
    } catch {
      return null;
    }
  }

  function encryptActiveFromEditor() {
    const note = activeNote();
    if (!note || !state.unlocked) return;
    const title = els.noteTitle.value.trim();
    const body = els.editor.innerHTML;
    note.titleCipher = MyplansCrypto.encrypt(
      JSON.stringify({ t: title, b: body }),
      state.password
    );
    note.updated = Date.now();
    persist();
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    els.saveHint.textContent = "сохранение…";
    saveTimer = setTimeout(() => {
      encryptActiveFromEditor();
      els.saveHint.textContent =
        "сохранено " + new Date().toLocaleTimeString("ru");
      renderList();
    }, 400);
  }

  function showLockedPreview() {
    const note = activeNote();
    if (!note) {
      els.cipherPreview.textContent = "(нет заметок)";
      return;
    }
    const blob = note.titleCipher || note.bodyCipher || "(пусто)";
    els.cipherPreview.textContent = MyplansCrypto.preview(blob, 1200);
  }

  function setUnlocked(on) {
    state.unlocked = on;
    els.lockStatus.textContent = on ? "UNLOCKED" : "LOCKED";
    els.lockStatus.classList.toggle("locked", !on);
    els.lockStatus.classList.toggle("unlocked", on);

    els.lockedView.classList.toggle("hidden", on);
    els.editorWrap.classList.toggle("hidden", !on);
    els.editorWrap.setAttribute("aria-hidden", on ? "false" : "true");

    els.btnNew.disabled = !on;
    els.btnDelete.disabled = !on || state.notes.length < 2;

    els.btnUnlock.classList.toggle("hidden", on);
    els.btnLock.classList.toggle("hidden", !on);
    els.password.disabled = on;

    if (on) {
      loadEditor();
    } else {
      encryptActiveFromEditor();
      state.password = "";
      els.password.value = "";
      showLockedPreview();
    }
    renderList();
  }

  function loadEditor() {
    const note = activeNote();
    if (!note) return;
    const data = unpackNote(note.titleCipher);
    if (!data) {
      els.noteTitle.value = "";
      els.editor.innerHTML =
        "<p>неверный пароль или повреждённые данные</p>";
      return;
    }
    els.noteTitle.value = data.title;
    els.editor.innerHTML = data.body;
    els.saveHint.textContent = "автосохранение при изменении";
  }

  function renderList() {
    els.notesList.innerHTML = "";
    const sorted = [...state.notes].sort((a, b) => b.updated - a.updated);

    sorted.forEach((note) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.dataset.id = note.id;
      btn.classList.toggle("active", note.id === state.activeId);

      let label = "заметка " + note.id.slice(-4);
      if (state.unlocked) {
        const d = unpackNote(note.titleCipher);
        if (d && d.title) label = d.title;
        else if (d && d.body) {
          const tmp = document.createElement("div");
          tmp.innerHTML = d.body;
          label = (tmp.textContent || "").trim().slice(0, 40) || label;
        }
      } else {
        label = "████ " + note.id.slice(-4);
      }

      btn.textContent = label;
      btn.addEventListener("click", () => selectNote(note.id));
      li.appendChild(btn);
      els.notesList.appendChild(li);
    });

    els.noteCount.textContent =
      state.notes.length + " note" + (state.notes.length === 1 ? "" : "s");
    els.btnDelete.disabled = !state.unlocked || state.notes.length < 2;
  }

  function selectNote(id) {
    if (state.unlocked) encryptActiveFromEditor();
    state.activeId = id;
    persist();
    if (state.unlocked) loadEditor();
    else showLockedPreview();
    renderList();
  }

  function newNote() {
    const n = {
      id: uid(),
      titleCipher: state.password
        ? MyplansCrypto.encrypt(
            JSON.stringify({ t: "", b: "" }),
            state.password
          )
        : "",
      bodyCipher: "",
      updated: Date.now(),
    };
    state.notes.unshift(n);
    selectNote(n.id);
    els.noteTitle.focus();
    toast("новая заметка");
  }

  function deleteNote() {
    if (state.notes.length < 2) return;
    const id = state.activeId;
    state.notes = state.notes.filter((n) => n.id !== id);
    state.activeId = state.notes[0].id;
    persist();
    if (state.unlocked) loadEditor();
    else showLockedPreview();
    renderList();
    toast("удалено");
  }

  function insertImage(file) {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > MAX_IMG_W) {
          height = Math.round((height * MAX_IMG_W) / width);
          width = MAX_IMG_W;
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", MAX_IMG_QUALITY);
        document.execCommand("insertImage", false, dataUrl);
        scheduleSave();
        toast("фото добавлено");
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function showAuth() {
    els.authScreen.classList.remove("hidden");
    els.appScreen.classList.add("hidden");
    document.body.classList.remove("app-open");
  }

  function showApp() {
    els.authScreen.classList.add("hidden");
    els.appScreen.classList.remove("hidden");
    document.body.classList.add("app-open");
    const email = state.user?.email || "";
    els.userEmail.textContent = email.split("@")[0] || "user";
    els.userEmail.title = email;
  }

  async function afterAuth(password, isNew) {
    state.password = password;
    els.password.value = password;
    showApp();
    loadLocal();

    if (state.cloudEnabled && state.user) {
      await pullCloud();
      if (isNew) await pushCloud();
    }

    const note = activeNote();
    if (note?.titleCipher) {
      const test = unpackNote(note.titleCipher);
      if (!test && note.titleCipher.length > 8) {
        toast("неверный пароль для этих заметок");
        setUnlocked(false);
        return;
      }
    }

    setUnlocked(true);
    toast(isNew ? "профиль создан" : "добро пожаловать");
  }

  async function handleLogin(e) {
    e.preventDefault();
    if (!state.cloudEnabled) {
      toast("сначала настрой облако (SETUP.md)");
      return;
    }
    const email = els.loginEmail.value.trim();
    const password = els.loginPass.value;
    if (!email || !password) return;

    try {
      const { data, error } = await MyplansAuth.signIn(email, password);
      if (error) throw error;
      state.user = data.user;
      await afterAuth(password, false);
    } catch (err) {
      toast(err.message || "ошибка входа");
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    if (!state.cloudEnabled) {
      toast("сначала настрой облако (SETUP.md)");
      return;
    }
    const email = els.regEmail.value.trim();
    const password = els.regPass.value;
    const pass2 = els.regPass2.value;
    if (password !== pass2) {
      toast("пароли не совпадают");
      return;
    }
    if (password.length < 6) {
      toast("минимум 6 символов");
      return;
    }

    try {
      const { data, error } = await MyplansAuth.signUp(email, password);
      if (error) throw error;
      if (!data.session) {
        toast("проверь почту для подтверждения, потом войди");
        switchTab("login");
        return;
      }
      state.user = data.user;
      await afterAuth(password, true);
    } catch (err) {
      toast(err.message || "ошибка регистрации");
    }
  }

  async function handleLogout() {
    setUnlocked(false);
    await MyplansAuth.signOut();
    state.user = null;
    state.password = "";
    els.loginPass.value = "";
    els.regPass.value = "";
    els.regPass2.value = "";
    setSyncStatus("", false);
    showAuth();
    toast("выход");
  }

  function switchTab(tab) {
    document.querySelectorAll(".auth-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tab);
    });
    els.loginForm.classList.toggle("hidden", tab !== "login");
    els.registerForm.classList.toggle("hidden", tab !== "register");
  }

  /* toolbar */
  document.querySelectorAll(".tool-btn[data-cmd]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cmd = btn.dataset.cmd;
      els.editor.focus();
      if (cmd === "bold") document.execCommand("bold", false, null);
      if (cmd === "plain") document.execCommand("removeFormat", false, null);
      scheduleSave();
    });
  });

  document.querySelectorAll(".auth-tab").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });

  els.imgInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) insertImage(file);
    e.target.value = "";
  });

  els.editor.addEventListener("input", scheduleSave);
  els.noteTitle.addEventListener("input", scheduleSave);

  els.editor.addEventListener("paste", (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        e.preventDefault();
        insertImage(item.getAsFile());
        return;
      }
    }
  });

  els.unlockForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const pass = els.password.value;
    if (!pass) {
      toast("введите пароль");
      return;
    }
    state.password = pass;
    const note = activeNote();
    if (note?.titleCipher) {
      const test = unpackNote(note.titleCipher);
      if (!test && note.titleCipher.length > 8) {
        toast("неверный пароль");
        state.password = "";
        return;
      }
    }
    setUnlocked(true);
    scheduleCloudSync();
    toast("расшифровано");
  });

  els.btnLock.addEventListener("click", () => {
    setUnlocked(false);
    toast("заблокировано");
  });

  els.btnNew.addEventListener("click", newNote);
  els.btnDelete.addEventListener("click", deleteNote);
  els.loginForm.addEventListener("submit", handleLogin);
  els.registerForm.addEventListener("submit", handleRegister);
  els.btnLogout.addEventListener("click", handleLogout);

  /* init */
  async function init() {
    state.cloudEnabled = MyplansAuth.configured() && MyplansAuth.init();
    if (!state.cloudEnabled) {
      els.authNoCloud.classList.remove("hidden");
    }

    if (state.cloudEnabled) {
      const session = await MyplansAuth.getSession();
      if (session?.user) {
        state.user = session.user;
        showApp();
        loadLocal();
        await pullCloud();
        renderList();
        showLockedPreview();
        const email = session.user.email || "";
        els.userEmail.textContent = email.split("@")[0] || "user";
        els.userEmail.title = email;
        return;
      }
    }

    showAuth();
    loadLocal();
    renderList();
  }

  init();
})();
