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
    `SELECT a.id
     FROM cabinet_sessions s
     JOIN personnel_accounts a ON a.id=s.account_id
     WHERE s.id=? AND s.expires_at>? AND a.active=1
     LIMIT 1`
  ).bind(await tokenDigest(token), new Date().toISOString()).first();

  return account ? { account } : { error: json({ message: "Сесію не знайдено." }, 401) };
}

function clean(value, maxLength) {
  return typeof value === "string"
    ? value.normalize("NFKC").trim().replace(/\\s+/g, " ").slice(0, maxLength)
    : "";
}

export async function onRequestGet({ request, env }) {
  try {
    const auth = await currentAccount(request, env);
    if (auth.error) return auth.error;

    const url = new URL(request.url);
    const search = clean(url.searchParams.get("q") || "", 80);
    const unit = clean(url.searchParams.get("unit") || "", 100);

    const conditions = ["a.active=1"];
    const values = [];
    if (search) {
      conditions.push("(p.full_name LIKE ? OR a.service_number LIKE ? OR p.rank LIKE ? OR p.unit LIKE ?)");
      const pattern = `%${search}%`;
      values.push(pattern, pattern, pattern, pattern);
    }
    if (unit) {
      conditions.push("p.unit=?");
      values.push(unit);
    }

    const result = await env.DB.prepare(
      `SELECT a.service_number AS serviceNumber,
              a.role AS accountRole,
              COALESCE(NULLIF(TRIM(p.full_name),''), a.service_number) AS fullName,
              COALESCE(TRIM(p.rank),'') AS rank,
              COALESCE(TRIM(p.unit),'') AS unit,
              COALESCE(TRIM(p.service_status),'') AS serviceStatus,
              p.updated_at AS updatedAt
       FROM personnel_accounts a
       LEFT JOIN personnel_profiles p ON p.account_id=a.id
       WHERE ${conditions.join(" AND ")}
       ORDER BY CASE WHEN p.unit IS NULL OR TRIM(p.unit)='' THEN 1 ELSE 0 END,
                p.unit COLLATE NOCASE,
                fullName COLLATE NOCASE
       LIMIT 500`
    ).bind(...values).all();

    const personnel = (result.results || []).map(row => ({
      serviceNumber: row.serviceNumber,
      fullName: row.fullName,
      rank: row.rank,
      unit: row.unit,
      serviceStatus: row.serviceStatus,
      accountRole: row.accountRole,
      roleLabel: row.accountRole === "admin" ? "Адміністратор системи" : "Військовослужбовець",
      updatedAt: row.updatedAt || null
    }));

    const unitsResult = await env.DB.prepare(
      `SELECT DISTINCT TRIM(p.unit) AS unit
       FROM personnel_accounts a
       JOIN personnel_profiles p ON p.account_id=a.id
       WHERE a.active=1 AND TRIM(COALESCE(p.unit,''))<>''
       ORDER BY unit COLLATE NOCASE`
    ).all();

    return json({
      success: true,
      personnel,
      units: (unitsResult.results || []).map(row => row.unit).filter(Boolean),
      total: personnel.length,
      limit: 500
    }, 200, { "Cache-Control": "private, no-store" });
  } catch (error) {
    console.error("SANG personnel directory read error:", error);
    return json({ message: "Не вдалося завантажити особовий склад." }, 500);
  }
}

export async function onRequest({ request, env }) {
  if (request.method === "GET") return onRequestGet({ request, env });
  return json({ message: "Метод не підтримується." }, 405, { Allow: "GET" });
}
