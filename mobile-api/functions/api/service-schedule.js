import { json, readSessionToken, tokenDigest } from "./auth/_session.js";

const SCHEDULE_MANAGER = "SA-FZ-260001";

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

function isManager(account) {
  return String(account?.service_number || "").trim().toUpperCase() === SCHEDULE_MANAGER;
}

function clean(value, maxLength) {
  return typeof value === "string"
    ? value.normalize("NFKC").trim().replace(/\r\n?/g, "\n").slice(0, maxLength)
    : "";
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validTime(value) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value || "");
}

export async function onRequestGet({ request, env }) {
  try {
    const auth = await currentAccount(request, env);
    if (auth.error) return auth.error;

    const result = await env.DB.prepare(
      `SELECT s.id, s.title, s.unit, s.shift_date AS shiftDate,
              s.start_time AS startTime, s.end_time AS endTime, s.notes,
              s.created_at AS createdAt,
              a.id AS assignmentId, a.status AS assignmentStatus,
              a.checked_in_at AS checkedInAt, a.checked_out_at AS checkedOutAt,
              p.service_number AS serviceNumber,
              COALESCE(NULLIF(pp.full_name,''), p.service_number) AS fullName,
              COALESCE(pp.rank,'') AS rank,
              COALESCE(pp.unit,'') AS personnelUnit,
              CASE WHEN a.account_id=? THEN 1 ELSE 0 END AS isMine
       FROM service_shifts s
       LEFT JOIN service_shift_assignments a ON a.shift_id=s.id
       LEFT JOIN personnel_accounts p ON p.id=a.account_id
       LEFT JOIN personnel_profiles pp ON pp.account_id=p.id
       WHERE s.shift_date BETWEEN date('now','-7 day') AND date('now','+60 day')
       ORDER BY s.shift_date ASC, s.start_time ASC, fullName ASC`
    ).bind(auth.account.id).all();

    const grouped = new Map();
    for (const row of result.results || []) {
      if (!grouped.has(row.id)) {
        grouped.set(row.id, {
          id: row.id,
          title: row.title,
          unit: row.unit,
          shiftDate: row.shiftDate,
          startTime: row.startTime,
          endTime: row.endTime,
          notes: row.notes,
          createdAt: row.createdAt,
          assignments: []
        });
      }
      if (row.assignmentId) {
        grouped.get(row.id).assignments.push({
          id: row.assignmentId,
          serviceNumber: row.serviceNumber,
          fullName: row.fullName,
          rank: row.rank,
          unit: row.personnelUnit,
          status: row.assignmentStatus,
          checkedInAt: row.checkedInAt,
          checkedOutAt: row.checkedOutAt,
          isMine: row.isMine === 1
        });
      }
    }

    return json({
      success: true,
      canManage: isManager(auth.account),
      shifts: [...grouped.values()]
    }, 200, { "Cache-Control": "private, no-store" });
  } catch (error) {
    console.error("SANG service schedule read error:", error);
    return json({ message: "Не вдалося завантажити графік служби." }, 500);
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const auth = await currentAccount(request, env);
    if (auth.error) return auth.error;

    let body;
    try { body = await request.json(); }
    catch { return json({ message: "Некоректний запит." }, 400); }

    const action = typeof body?.action === "string" ? body.action : "";

    if (action === "create-shift") {
      if (!isManager(auth.account)) return json({ message: "Створювати графік може лише уповноважене командування." }, 403);

      const title = clean(body.title, 120);
      const unit = clean(body.unit, 100);
      const shiftDate = clean(body.shiftDate, 10);
      const startTime = clean(body.startTime, 5);
      const endTime = clean(body.endTime, 5);
      const notes = clean(body.notes, 1000);

      if (title.length < 3) return json({ message: "Назва зміни має містити щонайменше 3 символи." }, 400);
      if (!validDate(shiftDate)) return json({ message: "Вкажіть коректну дату зміни." }, 400);
      if (!validTime(startTime) || !validTime(endTime) || startTime === endTime) {
        return json({ message: "Вкажіть коректний час початку та завершення." }, 400);
      }

      const inserted = await env.DB.prepare(
        `INSERT INTO service_shifts (title, unit, shift_date, start_time, end_time, notes, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).bind(title, unit, shiftDate, startTime, endTime, notes, auth.account.id).run();

      return json({ success: true, id: Number(inserted.meta?.last_row_id || 0) }, 201);
    }

    if (action === "assign") {
      if (!isManager(auth.account)) return json({ message: "Призначати особовий склад може лише уповноважене командування." }, 403);
      const shiftId = Number(body.shiftId);
      const serviceNumber = clean(body.serviceNumber, 32).toUpperCase();
      if (!Number.isSafeInteger(shiftId) || shiftId < 1 || !/^[A-Z0-9-]{3,32}$/.test(serviceNumber)) {
        return json({ message: "Перевірте номер зміни та військовий номер." }, 400);
      }

      const shift = await env.DB.prepare("SELECT id FROM service_shifts WHERE id=? LIMIT 1").bind(shiftId).first();
      if (!shift) return json({ message: "Зміну не знайдено." }, 404);
      const target = await env.DB.prepare(
        "SELECT id FROM personnel_accounts WHERE service_number=? AND active=1 LIMIT 1"
      ).bind(serviceNumber).first();
      if (!target) return json({ message: "Активного військовослужбовця з таким номером не знайдено." }, 404);

      await env.DB.prepare(
        "INSERT OR IGNORE INTO service_shift_assignments (shift_id, account_id) VALUES (?, ?)"
      ).bind(shiftId, target.id).run();
      return json({ success: true });
    }

    if (action === "check-in" || action === "check-out") {
      const shiftId = Number(body.shiftId);
      if (!Number.isSafeInteger(shiftId) || shiftId < 1) {
        return json({ message: "Некоректний номер зміни." }, 400);
      }
      const assignment = await env.DB.prepare(
        "SELECT id, status FROM service_shift_assignments WHERE shift_id=? AND account_id=? LIMIT 1"
      ).bind(shiftId, auth.account.id).first();
      if (!assignment) return json({ message: "Це чергування не призначене вам." }, 404);

      if (action === "check-in") {
        if (assignment.status !== "scheduled") return json({ message: "Заступлення вже було зафіксовано або зміну завершено." }, 409);
        const updated = await env.DB.prepare(
          "UPDATE service_shift_assignments SET status='on_duty', checked_in_at=CURRENT_TIMESTAMP WHERE id=? AND status='scheduled'"
        ).bind(assignment.id).run();
        if (Number(updated.meta?.changes || 0) !== 1) {
          return json({ message: "Стан чергування вже змінився. Оновіть графік." }, 409);
        }
        return json({ success: true, status: "on_duty" });
      }

      if (assignment.status !== "on_duty") return json({ message: "Спочатку потрібно відмітити заступлення на службу." }, 409);
      const updated = await env.DB.prepare(
        "UPDATE service_shift_assignments SET status='completed', checked_out_at=CURRENT_TIMESTAMP WHERE id=? AND status='on_duty'"
      ).bind(assignment.id).run();
      if (Number(updated.meta?.changes || 0) !== 1) {
        return json({ message: "Стан чергування вже змінився. Оновіть графік." }, 409);
      }
      return json({ success: true, status: "completed" });
    }

    return json({ message: "Невідома дія." }, 400);
  } catch (error) {
    console.error("SANG service schedule write error:", error);
    return json({ message: "Не вдалося зберегти зміни графіка служби." }, 500);
  }
}

export async function onRequest(context) {
  if (context.request.method === "GET") return onRequestGet(context);
  if (context.request.method === "POST") return onRequestPost(context);
  return json({ message: "Метод не підтримується." }, 405, { Allow: "GET, POST" });
}
