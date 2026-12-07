import { json, readSessionToken, tokenDigest } from "./auth/_session.js";

const REQUEST_TYPES = new Set(["leave", "transfer", "promotion", "dismissal", "other"]);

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
            COALESCE(p.rank,'') AS rank,
            COALESCE(p.unit,'') AS unit
     FROM cabinet_sessions s
     JOIN personnel_accounts a ON a.id=s.account_id
     LEFT JOIN personnel_profiles p ON p.account_id=a.id
     WHERE s.id=? AND s.expires_at>? AND a.active=1
     LIMIT 1`
  ).bind(await tokenDigest(token), new Date().toISOString()).first();

  return account ? { account } : { error: json({ message: "Сесію не знайдено." }, 401) };
}

function clean(value, maxLength) {
  return typeof value === "string"
    ? value.normalize("NFKC").trim().replace(/\r\n?/g, "\n").slice(0, maxLength)
    : "";
}

function validDate(value) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function onRequestGet({ request, env }) {
  try {
    const auth = await currentAccount(request, env);
    if (auth.error) return auth.error;

    const result = await env.DB.prepare(
      `SELECT id, request_type AS type, subject, message, desired_date AS desiredDate,
              status, review_note AS reviewNote, created_at AS createdAt,
              updated_at AS updatedAt, reviewed_at AS reviewedAt
       FROM personnel_requests
       WHERE account_id=?
       ORDER BY id DESC
       LIMIT 100`
    ).bind(auth.account.id).all();

    return json({ success: true, requests: result.results || [] }, 200, {
      "Cache-Control": "private, no-store"
    });
  } catch (error) {
    console.error("SANG requests read error:", error);
    return json({ message: "Не вдалося завантажити історію рапортів." }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const auth = await currentAccount(request, env);
    if (auth.error) return auth.error;

    let body;
    try { body = await request.json(); }
    catch { return json({ message: "Некоректний запит." }, 400); }

    const type = typeof body?.type === "string" ? body.type : "";
    const subject = clean(body?.subject, 120);
    const message = clean(body?.message, 3000);
    const desiredDate = clean(body?.desiredDate, 10);

    if (!REQUEST_TYPES.has(type)) return json({ message: "Оберіть тип рапорту." }, 400);
    if (subject.length < 3) return json({ message: "Тема має містити щонайменше 3 символи." }, 400);
    if (message.length < 10) return json({ message: "Текст рапорту має містити щонайменше 10 символів." }, 400);
    if (!validDate(desiredDate)) return json({ message: "Вкажіть коректну бажану дату." }, 400);

    const pending = await env.DB.prepare(
      "SELECT COUNT(*) AS total FROM personnel_requests WHERE account_id=? AND status='pending'"
    ).bind(auth.account.id).first();
    if (Number(pending?.total || 0) >= 10) {
      return json({ message: "У вас уже є 10 рапортів на розгляді. Дочекайтеся рішення командування." }, 429);
    }

    const inserted = await env.DB.prepare(
      `INSERT INTO personnel_requests (account_id, request_type, subject, message, desired_date)
       VALUES (?, ?, ?, ?, ?)`
    ).bind(auth.account.id, type, subject, message, desiredDate || null).run();

    const id = Number(inserted.meta?.last_row_id || 0);
    const saved = await env.DB.prepare(
      `SELECT id, request_type AS type, subject, message, desired_date AS desiredDate,
              status, review_note AS reviewNote, created_at AS createdAt,
              updated_at AS updatedAt, reviewed_at AS reviewedAt
       FROM personnel_requests WHERE id=? AND account_id=? LIMIT 1`
    ).bind(id, auth.account.id).first();

    return json({ success: true, request: saved }, 201);
  } catch (error) {
    console.error("SANG request create error:", error);
    return json({ message: "Не вдалося відправити рапорт. Спробуйте пізніше." }, 500);
  }
}

export async function onRequest(context) {
  if (context.request.method === "GET") return onRequestGet(context);
  if (context.request.method === "POST") return onRequestPost(context);
  return json({ message: "Метод не підтримується." }, 405, { Allow: "GET, POST" });
}
