import { config } from "dotenv";
config({
  path: new URL("../.env", import.meta.url),
  quiet: true,
});
const { default: app } = await import("./app.js");
import { closeDatabase, users } from "./database/mongo.js";

if (!process.env.TEST_DB && process.env.DB_DRIVER !== "sqlite") {
  await users();
}
const port = Number(process.env.PORT) || 3000;
const server = app.listen(port, "127.0.0.1", () => {
  console.log("Twiggy on http://localhost:" + port);
});
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.once(signal, async () => {
    server.close();
    await closeDatabase();
    process.exit(0);
  });
}