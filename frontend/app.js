const $ = (s) => document.querySelector(s);
const icons = () => lucide.createIcons();
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const icon = (name) => '<i data-lucide="' + name + '"></i>';
let token = localStorage.token,
  state,
  busy = false,
  voice = false,
  stream,
  timer;
const dialog = $("dialog"),
  content = $("#content"),
  feed = $("#feed"),
  input = $("#composer input");
function notice(message) {
  const target = dialog.open ? $(".error") || $("#toast") : $("#toast");
  target.textContent = message;
  clearTimeout(timer);
  timer = setTimeout(() => (target.textContent = ""), 4500);
}
window.addEventListener("unhandledrejection", (e) => notice(e.reason.message));
function modal(title, html) {
  $("#title").textContent = title;
  content.innerHTML = html + '<p class="error"></p>';
  dialog.showModal();
  icons();
}
$("#close").onclick = () => dialog.close();
async function api(path, body, method = body ? "POST" : "GET") {
  const r = await fetch("/api/" + path, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    if (r.status === 401 && path !== "auth/login") {
      localStorage.removeItem("token");
      location.reload();
    }
    throw Error((await r.json()).error || "Please try again");
  }
  return path === "chat" ? r : r.json();
}
function session(result, guest = false) {
  localStorage.token = token = result.token;
  localStorage.guest = String(guest);
}
function line(a, b) {
  return (
    '<div class="row"><span>' + esc(a) + "</span><b>" + esc(b) + "</b></div>"
  );
}
const diets = {
  veg: "Vegetarian",
  nonveg: "Non-veg",
  jain: "Jain",
  eggetarian: "Eggetarian",
};
function render() {
  const { profile: p, cart: c, orders } = state;
  $("#account span").textContent =
    localStorage.guest === "true" ? "Sign in" : "Account";
  $("#location span").textContent = p.city;
  $("#settings").innerHTML =
    line("Diet", diets[p.diet]) +
    line("Allergies", p.allergens.join(", ") || "None set") +
    line("Budget", "₹" + p.budget) +
    line("Deliver to", p.address);
  $("#count").textContent = $("#bag b").textContent = c.items.reduce(
    (n, d) => n + d.quantity,
    0,
  );
  $("#basket").innerHTML = c.items.length
    ? "<strong>" +
      esc(c.restaurant) +
      "</strong>" +
      c.items
        .map(
          (d) =>
            '<div class="row">' +
            esc(d.name) +
            "<b>₹" +
            d.price * d.quantity +
            '</b></div><div class="row"><button data-item="' +
            d.id +
            '" data-count="' +
            (d.quantity - 1) +
            '">−</button>' +
            d.quantity +
            '<button data-item="' +
            d.id +
            '" data-count="' +
            (d.quantity + 1) +
            '">+</button><small>' +
            d.eta_minutes +
            " min</small></div>",
        )
        .join("") +
      line("Total", "₹" + c.total) +
      (c.over_budget ? "<small>Above your saved budget</small>" : "") +
      '<button class="primary" data-prompt="Preview">Review order ' +
      icon("arrow-right") +
      "</button>"
    : '<div class="empty">' +
      icon("shopping-bag") +
      "<strong>Your cart is empty</strong><small>Tell Genie what you’re craving to start filling your cart.</small></div>";
  $("#tracking").textContent = orders.length
    ? "Latest order · " + orders[0].status.replaceAll("_", " ")
    : "";
  icons();
}
function bubble(text, mine = false) {
  $("#welcome").hidden = true;
  const el = document.createElement("div");
  el.className = "bubble" + (mine ? " mine" : "");
  el.textContent = text;
  $("#messages").append(el);
  bottom();
  return el;
}
function bottom() {
  feed.scrollTop = feed.scrollHeight;
}
function trace(steps) {
  const el = document.createElement("details");
  el.innerHTML =
    "<summary>" +
    steps.length +
    " tool calls</summary>" +
    steps
      .map(
        (t) =>
          "<div>" + esc(t.name) + " " + esc(JSON.stringify(t.args)) + "</div>",
      )
      .join("");
  $("#messages").append(el);
  return el;
}
function actions(kind) {
  if (!["preview", "reconfirm"].includes(kind)) return;
  const row = document.createElement("div");
  row.className = "row choices";
  row.innerHTML =
    '<button data-prompt="yes">' +
    (kind === "preview" ? "Yes, place order" : "Yes, confirm total") +
    '</button><button data-prompt="no">Not now</button>';
  $("#messages").append(row);
  bottom();
}
async function events(path, body, receive, signal) {
  const r =
    path === "chat"
      ? await api(path, body)
      : await fetch("/api/events", {
          headers: { Authorization: "Bearer " + token },
          signal,
        });
  let buffer = "";
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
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
function watch() {
  stream?.abort();
  if (
    !state.group &&
    !state.orders.some((o) => !["DELIVERED", "CANCELLED"].includes(o.status))
  )
    return;
  const controller = (stream = new AbortController());
  events(
    "events",
    null,
    (update) => {
      for (const o of update.orders) {
        const before = state.orders.find((x) => x.order_id === o.order_id);
        if (before && before.status !== o.status)
          bubble(
            "Order #" + o.order_id + " · " + o.status.replaceAll("_", " "),
          );
      }
      if (JSON.stringify(state.cart) !== JSON.stringify(update.cart))
        $(".choices")?.remove();
      state.cart = update.cart;
      state.orders = [
        ...update.orders,
        ...state.orders.filter(
          (o) => !update.orders.some((n) => n.order_id === o.order_id),
        ),
      ];
      render();
    },
    controller.signal,
  )
    .catch(() => {})
    .finally(() => {
      if (stream === controller)
        setTimeout(() => {
          if (stream === controller) watch();
        }, 1500);
    });
}
async function refresh() {
  state = await api("state");
  render();
  watch();
}
async function send(message) {
  if (busy || !message.trim()) return;
  busy = true;
  input.value = "";
  $(".choices")?.remove();
  bubble(message, true);
  const steps = [],
    log = trace([]),
    reply = bubble("Looking that up…");
  let text = "",
    action;
  try {
    await events("chat", { message }, (e) => {
      if (e.tool) {
        steps.push(e.tool);
        log.innerHTML =
          "<summary>" +
          steps.length +
          " tool calls</summary>" +
          steps
            .map(
              (t) =>
                "<div>" +
                esc(t.name) +
                " " +
                esc(JSON.stringify(t.args)) +
                "</div>",
            )
            .join("");
      }
      if (e.chunk) {
        text += e.chunk;
        reply.textContent = text;
      }
      if (e.done) action = e.done;
      bottom();
    });
    if (voice && window.speechSynthesis)
      speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    await refresh();
    if (state.waiting) actions(action);
  } catch (e) {
    reply.textContent = e.message;
  } finally {
    busy = false;
    input.focus({ preventScroll: true });
  }
}
$("#composer").onsubmit = (e) => {
  e.preventDefault();
  send(input.value);
};
document.addEventListener("click", async (e) => {
  const button = e.target.closest("button");
  if (!button || busy) return;
  const { prompt, item, count } = button.dataset;
  if (prompt) {
    dialog.close();
    $(".chat").scrollIntoView({ block: "nearest" });
    send(prompt);
  }
  if (item) {
    await api("tools/add_to_cart", {
      dish_id: item,
      quantity: Number(count),
      mode: "set",
    });
    $(".choices")?.remove();
    await refresh();
  }
});
$("#fresh").onclick = async () => {
  await api("reset", {});
  $("#messages").replaceChildren();
  $("#welcome").hidden = false;
};
$("#bag").onclick = () => $("aside").scrollIntoView({ behavior: "smooth" });
$("#orders").onclick = () =>
  modal(
    "Your orders",
    state.orders
      .map(
        (o) =>
          line("#" + o.order_id, o.status) +
          o.items.map((i) => esc(i.quantity + " × " + i.name)).join("<br>") +
          line("Total", "₹" + o.total) +
          (["PLACED", "ACCEPTED"].includes(o.status)
            ? '<button data-prompt="Cancel order ' +
              o.order_id +
              '">Cancel order</button>'
            : "") +
          "<hr>",
      )
      .join("") || "Your first order will appear here.",
  );
function preferences() {
  const p = state.profile;
  const select = (name, list) =>
    '<select name="' +
    name +
    '">' +
    Object.entries(list)
      .map(
        ([key, label]) =>
          '<option value="' +
          key +
          '" ' +
          (key === p[name] ? "selected" : "") +
          ">" +
          label +
          "</option>",
      )
      .join("") +
    "</select>";
  modal(
    "Delivery & preferences",
    "<form><label>City" +
      select(
        "city",
        Object.fromEntries(
          ["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"].map(
            (c) => [c, c],
          ),
        ),
      ) +
      '</label><label>Address<input name="address" required maxlength="250" value="' +
      esc(p.address) +
      '"></label><small>ETA uses the city centre unless you set coordinates.</small><div class="row"><label>Latitude<input type="number" step="any" name="lat" value="' +
      (p.lat ?? "") +
      '"></label><label>Longitude<input type="number" step="any" name="lng" value="' +
      (p.lng ?? "") +
      '"></label></div><button type="button" id="gps">Use my location</button><label>Diet' +
      select("diet", diets) +
      '</label><label>Allergies, comma separated<input name="allergens" placeholder="peanut, dairy, gluten…" value="' +
      esc(p.allergens.join(", ")) +
      '"></label><label>Default budget (₹)<input required min="1" max="100000" type="number" name="budget" value="' +
      p.budget +
      '"></label><small>Saving revokes group links and clears an incompatible cart.</small><button class="primary">Save preferences</button></form>',
  );
  const form = $("dialog form");
  $("#gps").onclick = () =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        form.elements.lat.value = coords.latitude;
        form.elements.lng.value = coords.longitude;
      },
      () => notice("Location unavailable"),
    );
  form.onsubmit = async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    for (const key of ["budget", "lat", "lng"])
      if (data[key]) data[key] = Number(data[key]);
      else delete data[key];
    data.allergens = data.allergens
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean);
    await api("profile", data, "PUT");
    dialog.close();
    $(".choices")?.remove();
    await refresh();
  };
}
$("#edit").onclick = $("#location").onclick = preferences;
function auth(signup = false) {
  modal(
    signup ? "Create account" : "Sign in",
    '<form><label>Email<input type="email" required name="email"></label><label>Password<input name="password" type="password" minlength="8" required placeholder="At least 8 characters"></label><small>' +
      (signup ? "Your preferences will be copied. " : "") +
      'Switching accounts starts a separate cart.</small><button class="primary">' +
      (signup ? "Create account" : "Sign in") +
      '</button></form><button id="switch">' +
      (signup ? "Already registered? Sign in" : "Create an account") +
      "</button>",
  );
  $("#switch").onclick = () => auth(!signup);
  $("dialog form").onsubmit = async (e) => {
    e.preventDefault();
    session(
      await api("auth/" + (signup ? "signup" : "login"), {
        ...state.profile,
        ...Object.fromEntries(new FormData(e.target)),
      }),
    );
    location.reload();
  };
}
$("#account").onclick = () => {
  if (localStorage.guest === "true") return auth();
  modal(
    "Account",
    '<button id="copy">Copy MCP bearer token</button><button id="logout">Sign out</button>',
  );
  $("#copy").onclick = async () => {
    await navigator.clipboard.writeText(token);
    notice("Copied. Keep this token private.");
  };
  $("#logout").onclick = async () => {
    await api("logout", {});
    localStorage.removeItem("token");
    location.reload();
  };
};
$("#share").onclick = async () => {
  if (!state.cart.items.length)
    return notice("Add the first dish to start a group order.");
  if (!state.group) {
    await api("group", {});
    await refresh();
  }
  modal(
    "Group order",
    '<p>Friends can add dishes from this restaurant for one hour. Only you can check out.</p><input readonly value="' +
      location.origin +
      "/#join=" +
      state.group +
      '"><button id="invite">Copy link</button><button id="end">Stop sharing</button>',
  );
  $("#invite").onclick = async () => {
    await navigator.clipboard.writeText($("dialog input").value);
    notice("Copied");
  };
  $("#end").onclick = async () => {
    await api("group", { close: true });
    dialog.close();
    await refresh();
  };
};
async function join(dish_id) {
  const { menu, cart } = await api("join", {
    link: location.hash.slice(6),
    dish_id,
  });
  modal(
    "Group · " + menu.restaurant.name,
    "<p>Shared total ₹" +
      cart.total +
      " · " +
      cart.items.map((d) => esc(d.quantity + "× " + d.name)).join(", ") +
      "</p>" +
      menu.dishes
        .map(
          (d) =>
            '<button data-join="' +
            d.id +
            '">+ ' +
            esc(d.name) +
            " · ₹" +
            d.price +
            "</button>",
        )
        .join(""),
  );
  content
    .querySelectorAll("[data-join]")
    .forEach((b) => (b.onclick = () => join(b.dataset.join)));
}
$("#mic").onclick = () => {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Speech)
    return notice("Voice input needs a supported browser like Chrome.");
  const recognition = new Speech();
  recognition.lang = "en-IN";
  recognition.onresult = (e) => {
    input.value = e.results[0][0].transcript;
    input.focus();
  };
  recognition.onend = () =>
    (input.placeholder = "Ask Genie for anything delicious…");
  recognition.onerror = () => notice("Check your microphone permissions.");
  input.placeholder = "Listening…";
  recognition.start();
};
$("#sound").onclick = () => {
  voice = !voice;
  $("#sound").innerHTML = icon(voice ? "volume-2" : "volume-x");
  icons();
  if (!voice) window.speechSynthesis?.cancel();
};
const hour = new Date().getHours(),
  meal =
    hour < 11
      ? "breakfast"
      : hour < 16
        ? "lunch"
        : hour < 19
          ? "snack"
          : "dinner";
$("#timely small").textContent = "A " + meal + " suggestion";
$("#timely").dataset.prompt = "Recommend a " + meal;
icons();
if (!token)
  session(
    await api("eval/token", {
      city: "Bengaluru",
      diet: "veg",
      budget: 500,
      allergens: [],
    }),
    true,
  );
await refresh();
for (const m of state.messages) {
  bubble(m.input, true);
  trace(m.trace);
  bubble(m.text);
}
if (state.waiting) actions(state.messages.at(-1)?.kind);
if (location.hash.startsWith("#join=")) join().catch((e) => notice(e.message));
