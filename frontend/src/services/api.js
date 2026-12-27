export async function request(
  path,
  body,
  method = body ? "POST" : "GET",
  signal,
) {
  const headers = { "Content-Type": "application/json" };
  if (localStorage.token)
    headers.Authorization = "Bearer " + localStorage.token;
  const r = await fetch("/api/" + path, {
    method,
    headers,
    body: method === "GET" ? undefined : JSON.stringify(body),
    signal,
  });
  if (!r.ok) {
    if (r.status === 401 && path !== "auth/login") {
      localStorage.removeItem("token");
      location.reload();
    }
    throw Error((await r.json()).error || "Please try again");
  }
  return r;
}

export async function api(...args) {
  return (await request(...args)).json();
}

export async function login(path, body) {
  const { token } = await api(path, body);
  localStorage.token = token;
  localStorage.guest = String(path === "eval/token");
}

/** Reads a server-sent event stream and calls `receive` for each JSON frame. */
export async function events(path, body, receive, signal) {
  const r = await request(path, body, body ? "POST" : "GET", signal);
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const frames = buffer.split("\n\n");
    buffer = frames.pop();
    for (const frame of frames) {
      const data = JSON.parse(frame.slice(6));
      if (data.error) throw Error(data.error);
      receive(data);
    }
  }
}
