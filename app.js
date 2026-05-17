(function () {
  const STORAGE_KEY = "myplans_notes_v1";
  const MAX_IMG_W = 1200;
  const MAX_IMG_QUALITY = 0.82;

  const $ = (sel) => document.querySelector(sel);

  const els = {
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
  };

  let saveTimer = null;

  function uid() {
    return "n_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function load() {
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
    if (!state.notes.length) {
      state.notes.push({
        id: uid(),
        titleCipher: "",
        bodyCipher: "",
        updated: Date.now(),
      });
      state.activeId = state.notes[0].id;
      persist();
    }
    if (!state.activeId && state.notes[0]) {
      state.activeId = state.notes[0].id;
    }
  }

  function persist() {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ notes: state.notes, activeId: state.activeId })
    );
  }

  function activeNote() {
    return state.notes.find((n) => n.id === state.activeId) || null;
  }

  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => els.toast.classList.add("hidden"), 2200);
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
      els.saveHint.textContent = "сохранено " + new Date().toLocaleTimeString("ru");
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
      els.editor.innerHTML = "<p>неверный пароль или повреждённые данные</p>";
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
    els.btnDelete.disabled =
      !state.unlocked || state.notes.length < 2;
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
        ? MyplansCrypto.encrypt(JSON.stringify({ t: "", b: "" }), state.password)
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
    toast("расшифровано");
  });

  els.btnLock.addEventListener("click", () => {
    setUnlocked(false);
    toast("заблокировано");
  });

  els.btnNew.addEventListener("click", newNote);
  els.btnDelete.addEventListener("click", deleteNote);

  /* init */
  load();
  setUnlocked(false);
  renderList();
  showLockedPreview();
})();
