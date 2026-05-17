(function () {
  const MAX_IMG_W = 1200;
  const MAX_IMG_QUALITY = 0.82;
  const VAULT_VERSION = 1;

  const $ = (sel) => document.querySelector(sel);

  const els = {
    noteTitle: $("#noteTitle"),
    editor: $("#editor"),
    imgInput: $("#imgInput"),
    passEncrypt: $("#passEncrypt"),
    passDecrypt: $("#passDecrypt"),
    jsonOut: $("#jsonOut"),
    jsonIn: $("#jsonIn"),
    btnEncrypt: $("#btnEncrypt"),
    btnCopy: $("#btnCopy"),
    btnDownload: $("#btnDownload"),
    btnDecrypt: $("#btnDecrypt"),
    toast: $("#toast"),
  };

  function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => els.toast.classList.add("hidden"), 2400);
  }

  function getNote() {
    return {
      t: els.noteTitle.value.trim(),
      b: els.editor.innerHTML,
    };
  }

  function setNote(data) {
    els.noteTitle.value = data.t || "";
    els.editor.innerHTML = data.b || "";
  }

  function buildEncryptedJson(password) {
    const plain = JSON.stringify(getNote());
    const encrypted = MyplansCrypto.encrypt(plain, password);
    return JSON.stringify(
      { v: VAULT_VERSION, encrypted },
      null,
      2
    );
  }

  function parseEncryptedJson(text) {
    const raw = text.trim();
    if (!raw) throw new Error("пустой json");

    let obj;
    try {
      obj = JSON.parse(raw);
    } catch {
      throw new Error("невалидный json");
    }

    if (obj && typeof obj.encrypted === "string") {
      return obj.encrypted;
    }
    if (typeof obj === "string") {
      return obj;
    }
    throw new Error("ожидается {\"v\":1,\"encrypted\":\"...\"}");
  }

  function encryptAndShow() {
    const password = els.passEncrypt.value;
    if (!password) {
      toast("введи пароль");
      els.passEncrypt.focus();
      return;
    }

    const json = buildEncryptedJson(password);
    els.jsonOut.value = json;
    els.btnCopy.disabled = false;
    els.btnDownload.disabled = false;
    els.passDecrypt.value = password;
    toast("готово — копируй или скачай");
  }

  function downloadJson() {
    const text = els.jsonOut.value;
    if (!text) return;
    const blob = new Blob([text], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const name =
      (els.noteTitle.value.trim() || "myplans")
        .replace(/[^\wа-яА-ЯёЁ -]/gi, "")
        .slice(0, 40) || "myplans";
    a.href = url;
    a.download = name + ".json";
    a.click();
    URL.revokeObjectURL(url);
    toast("файл скачан");
  }

  async function copyJson() {
    const text = els.jsonOut.value;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast("скопировано");
    } catch {
      els.jsonOut.select();
      document.execCommand("copy");
      toast("скопировано");
    }
  }

  function decryptAndLoad() {
    const password = els.passDecrypt.value;
    if (!password) {
      toast("введи пароль");
      els.passDecrypt.focus();
      return;
    }

    let cipher;
    try {
      cipher = parseEncryptedJson(els.jsonIn.value);
    } catch (e) {
      toast(e.message || "ошибка json");
      return;
    }

    let plain;
    try {
      plain = MyplansCrypto.decrypt(cipher, password);
    } catch {
      toast("не удалось расшифровать");
      return;
    }

    let data;
    try {
      data = JSON.parse(plain);
    } catch {
      toast("неверный пароль");
      return;
    }

    if (!data || typeof data !== "object") {
      toast("неверный пароль");
      return;
    }

    setNote(data);
    els.passEncrypt.value = password;
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast("расшифровано");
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
        toast("фото добавлено");
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  document.querySelectorAll(".tool-btn[data-cmd]").forEach((btn) => {
    btn.addEventListener("click", () => {
      els.editor.focus();
      if (btn.dataset.cmd === "bold") {
        document.execCommand("bold", false, null);
      }
      if (btn.dataset.cmd === "plain") {
        document.execCommand("removeFormat", false, null);
      }
    });
  });

  els.imgInput.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) insertImage(file);
    e.target.value = "";
  });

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

  els.btnEncrypt.addEventListener("click", encryptAndShow);
  els.btnDownload.addEventListener("click", downloadJson);
  els.btnCopy.addEventListener("click", copyJson);
  els.btnDecrypt.addEventListener("click", decryptAndLoad);
})();
