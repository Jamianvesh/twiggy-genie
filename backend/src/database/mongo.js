import { MongoClient } from "mongodb";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const localPath = (relative) =>
  fileURLToPath(new URL("../../" + relative, import.meta.url));
import { restaurants, dishes } from "../commerce/catalog.js";

let connection, localServer, client;

async function localUri() {
  const { MongoMemoryServer } = await import("mongodb-memory-server-core");
  const dbPath = localPath(".twiggy/data");
  await mkdir(dbPath, { recursive: true });
  const path = localPath(".twiggy/key");
  try {
    await writeFile(path, randomBytes(32).toString("hex"), {
      flag: "wx",
      mode: 0o600,
    });
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
  }
  const password = await readFile(path, "utf8");
  localServer = await MongoMemoryServer.create({
    binary: { version: "7.0.24", downloadDir: localPath(".tmp/mongodb") },
    instance: { dbPath, storageEngine: "wiredTiger", ip: "127.0.0.1" },
    auth: { enable: true, customRootName: "twiggy", customRootPwd: password },
  });
  return (
    localServer
      .getUri()
      .replace("mongodb://", "mongodb://twiggy:" + password + "@") +
    "?authSource=admin"
  );
}

async function open() {
  const uri = process.env.MONGODB_URI || (await localUri());
  client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 8000,
    ignoreUndefined: true,
  });
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || "twiggy");
  for (const [name, rows] of [
    ["restaurants", restaurants],
    ["dishes", dishes],
  ]) {
    const collection = db.collection(name);
    if ((await collection.countDocuments()) !== rows.length) {
      await collection.bulkWrite(
        rows.map((row) => ({
          replaceOne: {
            filter: { _id: row.id },
            replacement: row,
            upsert: true,
          },
        })),
      );
    }
  }
  await db
    .collection("restaurants")
    .createIndex({ city: 1, is_open: 1, cuisine: 1 });
  await db
    .collection("dishes")
    .createIndex({ restaurant_id: 1, veg_type: 1, price: 1 });
  const users = db.collection("users");
  await users.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  return users;
}
export function users() {
  return (connection ??= open().catch((e) => {
    connection = undefined;
    throw e;
  }));
}
export async function closeDatabase() {
  await client?.close();
  await localServer?.stop({ doCleanup: false, force: false });
  connection = undefined;
}
export async function findAccount(key) {
  const doc = await (await users()).findOne({ _id: key });
  if (!doc) return null;
  const { _id, version, expiresAt, ...user } = doc;
  return { key, version, user };
}
export async function writeAccount({ key, version, user }) {
  const collection = await users();
  const data = { ...user, version: (version ?? 0) + 1 };
  if (!user.password)
    data.expiresAt = new Date(
      Math.max(Date.now(), ...user.sessions.map((s) => s.until)),
    );
  if (version) {
    const result = await collection.replaceOne({ _id: key, version }, data);
    return result.matchedCount === 1;
  }
  try {
    await collection.insertOne({ _id: key, ...data });
    return true;
  } catch (e) {
    if (e.code === 11000) return false;
    throw e;
  }
}
