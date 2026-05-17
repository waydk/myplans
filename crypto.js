/**
 * Простое шифрование: перестановка букв по ключу (Виженер на расширенном алфавите).
 * Не для серьёзной безопасности — только «спрятать от глаз».
 */
(function (global) {
  const ALPHABET =
    "abcdefghijklmnopqrstuvwxyz" +
    "ABCDEFGHIJKLMNOPQRSTUVWXYZ" +
    "абвгдеёжзийклмнопрстуфхцчшщъыьэюя" +
    "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ" +
    "0123456789";

  const CHAR_TO_IDX = new Map();
  for (let i = 0; i < ALPHABET.length; i++) {
    CHAR_TO_IDX.set(ALPHABET[i], i);
  }

  const SIZE = ALPHABET.length;

  function keyCharCode(key, pos) {
    let sum = 0;
    for (let i = 0; i < key.length; i++) {
      sum += key.charCodeAt(i);
    }
    const k = key.charCodeAt(pos % key.length);
    return (sum + k + pos) % SIZE;
  }

  function transformChar(ch, shift, decrypt) {
    const idx = CHAR_TO_IDX.get(ch);
    if (idx === undefined) return ch;
    const next = decrypt
      ? (idx - shift + SIZE * 2) % SIZE
      : (idx + shift) % SIZE;
    return ALPHABET[next];
  }

  function transform(text, key, decrypt) {
    if (!key) return text;
    let out = "";
    for (let i = 0; i < text.length; i++) {
      const shift = keyCharCode(key, i);
      out += transformChar(text[i], shift, decrypt);
    }
    return out;
  }

  function encrypt(plain, password) {
    if (!password) return plain;
    const scrambled = transform(plain, password, false);
    try {
      return btoa(
        encodeURIComponent(scrambled).replace(/%([0-9A-F]{2})/g, (_, h) =>
          String.fromCharCode(parseInt(h, 16))
        )
      );
    } catch {
      return scrambled;
    }
  }

  function decrypt(cipher, password) {
    if (!password) return cipher;
    let scrambled = cipher;
    try {
      scrambled = decodeURIComponent(
        Array.from(atob(cipher), (c) =>
          "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2)
        ).join("")
      );
    } catch {
      scrambled = cipher;
    }
    return transform(scrambled, password, true);
  }

  function preview(cipher, maxLen) {
    const slice = (cipher || "").slice(0, maxLen || 800);
    return slice + ((cipher || "").length > (maxLen || 800) ? "…" : "");
  }

  global.MyplansCrypto = { encrypt, decrypt, preview };
})(typeof window !== "undefined" ? window : globalThis);
