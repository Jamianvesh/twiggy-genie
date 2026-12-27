import { findAccount, writeAccount } from "./database/mongo.js";
import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import { profileSchema } from "./commerce/catalog.js";
export const id = () => randomBytes(32).toString("hex");
const hash = (value) => createHash("sha256").update(value).digest("hex");
export function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
let database;
async function local() {
  if (!database)
    database = (async () => {
      const { createClient } = await import("@libsql/client");
      const db = createClient({
        url: process.env.TEST_DB
          ? "file::memory:"
          : new URL("../data/twiggy.db", import.meta.url).href,
      });
      await db.execute(
        "CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, version INTEGER NOT NULL, data TEXT NOT NULL)",
      );
      return db;
    })();
  return database;
}
const mongo =
  !process.env.TEST_DB &&
  (process.env.MONGODB_URI ||
    (!process.env.VERCEL && process.env.DB_DRIVER !== "sqlite"));
const cloud = !!process.env.BLOB_READ_WRITE_TOKEN;
export async function load(key) {
  check(/^[a-f0-9]{64}$/.test(key), "Invalid account", 401);
  if (mongo) return findAccount(key);
  if (cloud) {
    const { get } = await import("@vercel/blob");
    const result = await get("users/" + key + ".json", {
      access: "private",
      useCache: false,
      // Compression can turn a strong ETag into a weak validator that fails ifMatch.
      headers: { "Accept-Encoding": "identity" },
    });
    if (!result) return null;
    return {
      key,
      version: result.blob.etag,
      user: await new Response(result.stream).json(),
    };
  }
  check(!process.env.VERCEL, "Connect a private Blob store", 503);
  const { rows } = await (
    await local()
  ).execute({ sql: "SELECT * FROM users WHERE id=?", args: [key] });
  if (rows.length)
    return { key, user: JSON.parse(rows[0].data), version: rows[0].version };
}
export async function save({ key, version, user }) {
  if (mongo) {
    check(
      await writeAccount({ key, version, user }),
      "Cart changed. Refresh and retry.",
      409,
    );
    return;
  }
  const data = JSON.stringify(user);
  if (cloud) {
    const { put, BlobPreconditionFailedError } = await import("@vercel/blob");
    try {
      await put("users/" + key + ".json", data, {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: !!version,
        ifMatch: version,
        contentType: "application/json",
      });
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError)
        check(false, "Cart changed. Refresh and retry.", 409);
      throw e;
    }
  } else {
    const result = await (
      await local()
    ).execute(
      version
        ? {
            sql: "UPDATE users SET data=?, version=version+1 WHERE id=? AND version=?",
            args: [data, key, version],
          }
        : {
            sql: "INSERT OR IGNORE INTO users VALUES(?,1,?)",
            args: [key, data],
          },
    );
    check(
      result.rowsAffected === 1,
      "Account changed. Refresh and retry.",
      409,
    );
  }
}
const credentials = z.object({
  email: z.string().trim().email().max(254).toLowerCase(),
  password: z.string().min(8).max(128),
});
export async function account(action, body) {
  const test = action === "eval";
  const auth = test ? null : credentials.parse(body);
  const key = test ? id() : hash(auth.email);
  let record = test ? null : await load(key);
  const salt = record?.user.salt || id();
  const password = test
    ? null
    : await promisify(scrypt)(auth.password, salt, 64);
  if (action === "login") {
    check(
      record &&
        timingSafeEqual(password, Buffer.from(record.user.password, "hex")),
      "Incorrect email or password",
      401,
    );
  } else {
    check(!record, "Email already registered", 409);
    record = {
      key,
      user: {
        salt,
        password: password?.toString("hex"),
        profile: profileSchema.parse(body),
        cart: [],
        orders: [],
        sessions: [],
        messages: [],
      },
    };
  }
  const secret = id();
  record.user.sessions = [
    ...record.user.sessions.filter((s) => s.until > Date.now()).slice(-4),
    { digest: hash(secret), until: Date.now() + 86400000 * 7 },
  ];
  await save(record);
  return { token: key + "." + secret };
}
export async function authenticate(req, res, next) {
  const token = req.headers.authorization?.match(
    /^Bearer ([a-f0-9]{64})\.([a-f0-9]{64})$/i,
  );
  check(token, "Bearer token required", 401);
  req.record = await load(token[1]);
  req.digest = hash(token[2]);
  check(
    req.record?.user.sessions.some(
      (s) => s.digest === req.digest && s.until > Date.now(),
    ),
    "Please sign in again",
    401,
  );
  next();
}
