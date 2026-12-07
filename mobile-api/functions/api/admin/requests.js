import { json, readSessionToken, tokenDigest } from "../auth/_session.js";

const REVIEWER = "SA-FZ-260001";

async function reviewerAccount(request, env) {
  if (!env.DB) return { error: json({ message: "База даних недоступна." }, 503) };
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return { error: json({ message: "Запит відхилено." }, 403) };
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

  if (!account) return { error: json({ message: "Сесію не знайдено." }, 401) };
  if (String(account.service_number || "").toUpperCase() !== REVIEWER) {
    return { error: json({ message: "Недостатньо прав для розгляду рапортів." }, 403) };
  }
  return { account };
}

export async function onRequestGet({ request, env }) {
  try {
    const auth = await reviewerAccount(request, env);
    if (auth.error) return auth.error;
    const result = await env.DB.prepare(
      `SELECT r.id, r.request_type AS type, r.subject, r.message,
              r.desired_date AS desiredDate, r.status,
              r.review_note AS reviewNote, r.created_at AS createdAt,
              r.reviewed_at AS reviewedAt,
              a.service_number AS serviceNumber,
              COALESCE(NULLIF(p.full_name,''), a.service_number) AS fullName,
              COALESCE(p.rank,'') AS rank,
              COALESCE(p.unit,'') AS unit
       FROM personnel_requests r
       JOIN personnel_accounts a ON a.id=r.account_id
       LEFT JOIN personnel_profiles p ON p.account_id=a.id
       ORDER BY CASE r.status WHEN 'pending' THEN 0 ELSE 1 END, r.id DESC
       LIMIT 200`
    ).all();
    return json({ success: true, requests: result.results || [] }, 200, { "Cache-Control": "private, no-store" });
  } catch (error) {
    console.error("SANG admin requests read error:", error);
    return json({ message: "Не вдалося завантажити рапорти." }, 500);
  }
}

export async function onRequestPatch({ request, env }) {
  try {
    const auth = await reviewerAccount(request, env);
    if (auth.error) return auth.error;
    let body;
    try { body = await request.json(); } catch { return json({ message: "Некоректний запит." }, 400); }
    const id = Number(body?.id);
    const status = body?.status;
    const note = typeof body?.reviewNote === "string" ? body.reviewNote.normalize("NFKC").trim().slice(0, 1000) : "";
    if (!Number.isSafeInteger(id) || id < 1) return json({ message: "Некоректний номер рапорту." }, 400);
    if (!["approved", "rejected"].includes(status)) return json({ message: "Оберіть рішення." }, 400);

    const existing = await env.DB.prepare("SELECT id, status FROM personnel_requests WHERE id=? LIMIT 1").bind(id).first();
    if (!existing) return json({ message: "Рапорт не знайдено." }, 404);
    if (existing.status !== "pending") return json({ message: "Цей рапорт уже розглянуто." }, 409);

    await env.DB.prepare(
      `UPDATE personnel_requests
       SET status=?, review_note=?, reviewed_by=?, reviewed_at=CURRENT_TIMESTAMP,
           updated_at=CURRENT_TIMESTAMP
       WHERE id=? AND status='pending'`
    ).bind(status, note || null, auth.account.id, id).run();

    return json({ success: true, id, status, reviewNote: note || null });
  } catch (error) {
    console.error("SANG admin request review error:", error);
    return json({ message: "Не вдалося зберегти рішення." }, 500);
  }
}

export async function onRequest({ request, env }) {
  if (request.method === "GET") return onRequestGet({ request, env });
  if (request.method === "PATCH") return onRequestPatch({ request, env });
  return json({ message: "Метод не підтримується." }, 405, { Allow: "GET, PATCH" });
}
