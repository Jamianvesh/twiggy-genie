import { once } from "node:events";
process.env.TEST_DB = "1";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.VERCEL;
export async function start(remote) {
  const { default: app } = await import("../src/app.js");
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = remote || "http://127.0.0.1:" + server.address().port;
  async function post(path, body, token) {
    const response = await fetch(url + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(body),
    });
    if (path === "/api/chat" && response.ok) {
      const events = (await response.text())
        .trim()
        .split("\n\n")
        .map((line) => JSON.parse(line.slice(6)));
      return {
        ...events.at(-1),
        text: events.map((e) => e.chunk).join(""),
        calls: events.filter((e) => e.tool).length,
      };
    }
    return response.json();
  }
  const token = async (profile) =>
    (await post("/api/eval/token", profile)).token;
  return { url, post, token, close: () => server.close() };
}
