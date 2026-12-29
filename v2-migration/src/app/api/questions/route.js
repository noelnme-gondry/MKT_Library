import { randomBytes, randomUUID } from "node:crypto";
import {
  accountDatabase,
  accountHash,
  accountCookie,
  accountResponse,
  accountError,
  accountSameOrigin,
  readCookie,
  readAccount,
} from "@/lib/account/accountServer";
import { admitPaymentRequest, paymentLimitResponse } from "@/lib/subscription/paymentRequestLimit";
import { filters, validId, pageSize, questionInput } from "@/lib/questionContract";

const guestName = "gop_qna";
const invalid = () => accountResponse({ error: "INVALID_INPUT" }, 400);
const conflict = () => accountResponse({ error: "STALE_OR_UNKNOWN" }, 409);
async function visitor(request) {
  const operator = process.env.QNA_OPERATOR_ID;
  if (!validId(operator)) throw new Error("ACCOUNTS_UNAVAILABLE");
  const account = await readAccount(request);
  const token = readCookie(request, guestName);
  const guest = /^[a-f0-9]{64}$/.test(token) ? token : randomBytes(32).toString("hex");
  return {
    admin: !!account && account.id === operator,
    guest: account ? null : guest,
    hash: accountHash(account ? "account:" + account.id : "guest:" + guest),
  };
}
async function body(request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let text = "",
    bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 16384) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    return questionInput(JSON.parse(text + decoder.decode()), request.method);
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function GET(request) {
  try {
    const actor = await visitor(request);
    const query = new URL(request.url).searchParams;
    const filter = query.get("filter") || "all",
      page = Number(query.get("page") || 0);
    const search = query.get("q")?.trim() || "";
    if (!filters.includes(filter) || !Number.isInteger(page) || page < 0 || page > 100000 || search.length > 100)
      return invalid();
    const { rows } = await accountDatabase().query(
      `
 SELECT id,title,body,answer,version,created_at AS "createdAt",answered_at AS "answeredAt",
 is_public AS "isPublic",author_hash=$1 AS mine
 FROM gop_analysis_questions WHERE (is_public OR author_hash=$1 OR $2::boolean)
 AND ($3='all' OR ($3='mine' AND author_hash=$1) OR ($3='pending' AND answer IS NULL) OR ($3='answered' AND answer IS NOT NULL))
 AND ($4='' OR strpos(lower(title||' '||body||' '||coalesce(answer,'')),lower($4))>0)
 ORDER BY created_at DESC,id LIMIT $5 OFFSET $6`,
      [actor.hash, actor.admin, filter, search, pageSize + 1, page * pageSize],
    );
    return accountResponse({
      admin: actor.admin,
      signedIn: !actor.guest,
      items: rows.slice(0, pageSize),
      more: rows.length > pageSize,
    });
  } catch (error) {
    return accountError(error);
  }
}
async function mutate(request) {
  if (!admitPaymentRequest("analysis-questions", request)) return paymentLimitResponse();
  try {
    accountSameOrigin(request);
    const actor = await visitor(request);
    if (request.method === "PATCH" && !actor.admin) return accountResponse({ error: "OPERATOR_ONLY" }, 403);
    const input = await body(request);
    if (!input) return invalid();
    const db = accountDatabase();
    if (request.method === "POST") {
      const id = randomUUID();
      const client = await db.connect();
      try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [actor.hash]);
        const result = await client.query(
          `INSERT INTO gop_analysis_questions(id,author_hash,title,body,is_public)
 SELECT $1,$2,$3,$4,$5 WHERE (SELECT count(*) FROM gop_analysis_questions WHERE author_hash=$2 AND created_at>NOW()-interval '10 minutes')<5`,
          [id, actor.hash, input.title, input.body, input.isPublic],
        );
        await client.query("COMMIT");
        if (!result.rowCount) return paymentLimitResponse();
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
      const response = accountResponse({ id }, 201);
      if (actor.guest) response.headers.append("Set-Cookie", accountCookie(guestName, actor.guest, 180 * 86400));
      return response;
    }
    const result =
      request.method === "PATCH"
        ? await db.query(
            "UPDATE gop_analysis_questions SET answer=$1,answered_at=now(),version=version+1 WHERE id=$2 AND version=$3",
            [input.answer, input.id, input.version],
          )
        : await db.query(
            "DELETE FROM gop_analysis_questions WHERE id=$1 AND version=$2 AND (author_hash=$3 OR $4::boolean)",
            [input.id, input.version, actor.hash, actor.admin],
          );
    return result.rowCount ? accountResponse({ ok: true }) : conflict();
  } catch (error) {
    return accountError(error);
  }
}
export const POST = mutate;
export const PATCH = mutate;
export const DELETE = mutate;
