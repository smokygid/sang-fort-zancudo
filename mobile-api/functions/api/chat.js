import { json, readSessionToken, tokenDigest } from "./auth/_session.js";

async function currentAccount(request, env) {
  if (!env.DB) return { error: json({ message: "База даних недоступна." }, 503) };
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) {
    return { error: json({ message: "Запит відхилено." }, 403) };
  }
  const token = readSessionToken(request);
  if (!token || token.length > 128) return { error: json({ message: "Потрібна авторизація." }, 401) };

  const account = await env.DB.prepare(
    `SELECT a.id, a.service_number,
            COALESCE(NULLIF(p.full_name,''), a.service_number) AS full_name,
            COALESCE(p.rank,'') AS rank
     FROM cabinet_sessions s
     JOIN personnel_accounts a ON a.id=s.account_id
     LEFT JOIN personnel_profiles p ON p.account_id=a.id
     WHERE s.id=? AND s.expires_at>? AND a.active=1
     LIMIT 1`
  ).bind(await tokenDigest(token), new Date().toISOString()).first();

  return account ? { account } : { error: json({ message: "Сесію не знайдено." }, 401) };
}

export async function onRequestGet({ request, env }) {
  try {
    const auth = await currentAccount(request, env);
    if (auth.error) return auth.error;
    const result = await env.DB.prepare(
      `SELECT c.id, c.message, c.created_at AS createdAt,
              COALESCE(NULLIF(p.full_name,''), a.service_number) AS authorName,
              COALESCE(p.rank,'') AS rank
       FROM chat_messages c
       JOIN personnel_accounts a ON a.id=c.account_id
       LEFT JOIN personnel_profiles p ON p.account_id=a.id
       WHERE a.active=1
       ORDER BY c.id DESC
       LIMIT 100`
    ).all();
    return json({ success: true, messages: (result.results || []).reverse() }, 200, {
      "Cache-Control": "private, no-store"
    });
  } catch (error) {
    console.error("SANG chat read error:", error);
    return json({ message: "Не вдалося завантажити чат. Перевірте, чи застосовано оновлення бази даних." }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const auth = await currentAccount(request, env);
    if (auth.error) return auth.error;
    let body;
    try { body = await request.json(); } catch { return json({ message: "Некоректний запит." }, 400); }
    const message = typeof body?.message === "string"
      ? body.message.normalize("NFKC").trim()
      : "";
    if (!message) return json({ message: "Повідомлення не може бути порожнім." }, 400);
    if (message.length > 1000) return json({ message: "Максимальна довжина повідомлення — 1000 символів." }, 400);

    const inserted = await env.DB.prepare(
      "INSERT INTO chat_messages (account_id, message) VALUES (?, ?)"
    ).bind(auth.account.id, message).run();

    const id = Number(inserted.meta?.last_row_id || 0);
    const saved = await env.DB.prepare(
      `SELECT c.id, c.message, c.created_at AS createdAt,
              COALESCE(NULLIF(p.full_name,''), a.service_number) AS authorName,
              COALESCE(p.rank,'') AS rank
       FROM chat_messages c
       JOIN personnel_accounts a ON a.id=c.account_id
       LEFT JOIN personnel_profiles p ON p.account_id=a.id
       WHERE c.id=? LIMIT 1`
    ).bind(id).first();

    return json({ success: true, message: saved }, 201);
  } catch (error) {
    console.error("SANG chat send error:", error);
    return json({ message: "Не вдалося надіслати повідомлення." }, 500);
  }
}

export async function onRequest(context) {
  if (context.request.method === "GET") return onRequestGet(context);
  if (context.request.method === "POST") return onRequestPost(context);
  return json({ message: "Метод не підтримується." }, 405, { Allow: "GET, POST" });
}
