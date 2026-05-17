# Настройка синхронизации (один раз)

Чтобы заметки были на телефоне и ноутбуке, нужен бесплатный Supabase.

## 1. Создай проект

1. https://supabase.com → **Start your project** → New project  
2. Запомни пароль от БД, дождись создания (~2 мин)

## 2. Таблица

**SQL Editor** → New query → вставь содержимое файла `supabase/schema.sql` → **Run**

## 3. Отключи подтверждение email (удобнее)

**Authentication** → **Providers** → Email → выключи **Confirm email**

## 4. Ключи в config.js

**Project Settings** → **API**:

- **Project URL** → `supabaseUrl`
- **anon public** key → `supabaseAnonKey`

В `config.js`:

```js
window.MYPLANS_CONFIG = {
  supabaseUrl: "https://xxxx.supabase.co",
  supabaseAnonKey: "eyJ...",
};
```

Закоммить и запушь — готово.

## Как пользоваться

1. **Регистрация** — email + пароль (это же ключ шифрования заметок)
2. На другом устройстве — **Вход** с тем же email и паролем
3. Заметки подтянутся из облака (уже зашифрованы)

Пароль не хранится на сервере в открытом виде — в облаке только зашифрованный blob.
