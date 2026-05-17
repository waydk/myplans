(function (global) {
  let client = null;

  function configured() {
    const c = global.MYPLANS_CONFIG || {};
    return Boolean(c.supabaseUrl && c.supabaseAnonKey);
  }

  function init() {
    if (!configured() || !global.supabase) return false;
    const c = global.MYPLANS_CONFIG;
    client = global.supabase.createClient(c.supabaseUrl, c.supabaseAnonKey);
    return true;
  }

  function requireClient() {
    if (!client) throw new Error("Supabase не настроен");
    return client;
  }

  async function getSession() {
    if (!client) return null;
    const { data } = await client.auth.getSession();
    return data.session;
  }

  async function signUp(email, password) {
    const sb = requireClient();
    return sb.auth.signUp({ email, password });
  }

  async function signIn(email, password) {
    const sb = requireClient();
    return sb.auth.signInWithPassword({ email, password });
  }

  async function signOut() {
    if (!client) return;
    await client.auth.signOut();
  }

  async function pullVault(userId) {
    const sb = requireClient();
    return sb
      .from("vaults")
      .select("payload, updated_at")
      .eq("user_id", userId)
      .maybeSingle();
  }

  async function pushVault(userId, payload, updatedAt) {
    const sb = requireClient();
    return sb.from("vaults").upsert({
      user_id: userId,
      payload,
      updated_at: updatedAt,
    });
  }

  global.MyplansAuth = {
    configured,
    init,
    getSession,
    signUp,
    signIn,
    signOut,
    pullVault,
    pushVault,
  };
})(window);
