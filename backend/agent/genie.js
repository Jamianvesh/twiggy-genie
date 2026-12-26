import { invoke } from "../mcp/tools.js";
import { parse } from "./parse.js";

export function answer(u, input, trace) {
  const call = (name, args = {}) => {
    trace(name, args);
    return invoke(u, name, args);
  };
  const reply = (kind, text) => ({ kind, text });
  const ask = (text) => reply("question", text);
  const refuse = (text) => reply("refusal", text);
  const review = () => {
    const p = call("preview_order");
    u.waiting = "yes";
    return reply(
      "preview",
      p.items
        .map((d) => d.quantity + " × " + d.name + " · ₹" + d.price * d.quantity)
        .join("\n") +
        "\n" +
        p.restaurant +
        " · " +
        p.eta_minutes +
        " min\nDeliver to " +
        p.delivery_address +
        "\nTotal ₹" +
        p.total +
        (p.over_budget ? " (above your ₹" + p.budget + " budget)" : "") +
        "." +
        (p.requires_reconfirmation
          ? " A second approval will be needed."
          : "") +
        "\nPlace this order? Reply yes to confirm.",
    );
  };
  let {
    text,
    limit,
    eta,
    restaurant,
    qty,
    avoid,
    mild,
    spicy,
    cuisine,
    diet,
    tokens,
  } = parse(input);
  if (/^(yes|yes please|haan|ha)[.! ]*$/.test(text)) {
    if (!u.waiting || !u.preview)
      return ask("There’s no active preview. What would you like to order?");
    const result = call("place_order", {
      confirmation_id: u.preview.confirmation_id,
      confirm_high_value: u.waiting === "again",
    });
    if (result.status === "RECONFIRM_REQUIRED") {
      u.waiting = "again";
      return reply(
        "reconfirm",
        "₹" +
          result.total +
          " exceeds " +
          (result.total > 2000 ? "₹2,000" : "your default budget") +
          ". Are you sure? Reply yes again to place it.",
      );
    }
    return reply(
      "placed",
      "Order #" +
        result.order_id +
        " placed for ₹" +
        result.total +
        ". I’ll keep you updated here.",
    );
  }
  if (u.waiting) delete u.preview;
  delete u.waiting;
  if (/^(no|nope|nahi|stop|don’t order)[.! ]*$/.test(text))
    return reply("info", "Checkout stopped. Your cart is unchanged.");
  if (/\b(track|status|where is|cancel order|cancel my order)\b/.test(text)) {
    const o = call(
      "track_order",
      text.match(/[a-f0-9]{16}/)
        ? { order_id: text.match(/[a-f0-9]{16}/)[0] }
        : {},
    );
    if (text.includes("cancel")) {
      call("cancel_order", { order_id: o.order_id });
      return reply("cancelled", "Cancelled order #" + o.order_id + ".");
    }
    return reply(
      "status",
      "Order #" + o.order_id + " · " + o.status.replaceAll("_", " "),
    );
  }
  let current = call("view_cart");
  const items = current.items;
  const choice = text.match(
    /^(?:add |order |i will take |i want )?(?:the |option )?(first|second|third|1|2|3)(?: one| option)?[.! ]*$/,
  );
  if (choice && u.options) {
    const index =
      ({ first: 1, second: 2, third: 3 }[choice[1]] || Number(choice[1])) - 1;
    const selected = u.options[index];
    if (!selected) return ask("Which available option should I add?");
    call("add_to_cart", selected);
    return review();
  }
  delete u.options;
  if (
    /\b(pizza|burger|pasta|sushi|momos?|tacos?|sandwich|ice cream|coffee|tea)\b/.test(
      text,
    )
  )
    return refuse(
      "That item is not on the local menus. Would you like to see other options?",
    );
  if (/clear (my |the )?cart|empty (my |the )?cart/.test(text)) {
    for (const d of items)
      call("add_to_cart", { dish_id: d.id, quantity: 0, mode: "set" });
    return reply("info", "Your cart is empty.");
  }
  if (
    /^(checkout|check out|preview|show (my )?cart|place (my |the )?order|order now|cart)\b/.test(
      text,
    )
  )
    return items.length
      ? review()
      : ask("Your cart is empty. What would you like?");
  if (/usual|order again|reorder/.test(text)) {
    const last = u.orders.find((o) => !o.cancelled);
    if (!last) return ask("No past order yet. What would you like to try?");
    if (items.length)
      return ask("Your cart has items. Clear it before reordering?");
    for (const d of last.items)
      call("add_to_cart", { dish_id: d.id, quantity: d.quantity });
    return review();
  }
  const swap = /swap|replace|instead|less spicy/.test(text) && items.length;
  const target = items.filter((d) =>
    tokens.some((t) => d.name.toLowerCase().includes(t)),
  );
  const old =
    target.length === 1 ? target[0] : items.length === 1 ? items[0] : null;
  if (
    !swap &&
    /make (it|that)|change quantity|^(\d+|two|three) please|remove|^double/.test(
      text,
    )
  ) {
    if (!old)
      return ask(
        "Which dish should I " +
          (text.includes("remove") ? "remove" : "change the quantity of") +
          "?",
      );
    const quantity = text.includes("remove")
      ? 0
      : text.includes("double")
        ? old.quantity * 2
        : qty;
    if (
      limit != null &&
      current.total + (quantity - old.quantity) * old.price > limit
    )
      return refuse(
        "That quantity exceeds ₹" + limit + ". I kept your cart unchanged.",
      );
    current = call("add_to_cart", { dish_id: old.id, quantity, mode: "set" });
    return current.items.length
      ? review()
      : reply("info", "Removed. Your cart is empty.");
  }
  if (swap) {
    if (!old) return ask("Which cart item should I swap?");
    tokens = parse(text.split(/\b(?:for|with|to)\b/).at(-1)).tokens.filter(
      (t) => !old.name.toLowerCase().includes(t) || !mild,
    );
    qty = old.quantity;
  }
  if (/from .+ \d+\b/.test(text) && !restaurant && !limit)
    return ask(
      "I can’t find that exact restaurant. Which other restaurant or cuisine should I try?",
    );
  if (
    !restaurant &&
    !tokens.length &&
    !/options/.test(text) &&
    !cuisine &&
    !mild &&
    !spicy &&
    !diet &&
    !limit &&
    !eta &&
    !/lunch|dinner|breakfast|snack|recommend|surprise|anything|hungry|bhook/.test(
      text,
    )
  )
    return ask("What dish or cuisine are you in the mood for?");
  if (qty > 50) return refuse("Please choose 50 portions or fewer.");
  if (items.length && !swap && eta && current.eta_minutes > eta)
    return refuse(
      "Your existing cart exceeds that delivery time. Clear the cart first to try another restaurant.",
    );
  const remaining =
    (limit ?? Infinity) - current.total + (swap ? old.quantity * old.price : 0);
  const filters = {
    query: tokens[0],
    diet,
    allergens: avoid,
    max_eta: eta,
    min_spice: spicy ? 4 : undefined,
    max_spice: mild ? (swap ? old.spice_level - 1 : 2) : undefined,
    max_price:
      limit != null ? Math.max(0, Math.floor(remaining / qty)) : undefined,
  };
  const { restaurants } = call("search_restaurants", { ...filters, cuisine });
  const candidates = [];
  for (const r of restaurants) {
    if (
      (restaurant && r.id !== restaurant.id) ||
      (items.length &&
        (!swap || items.length > 1) &&
        items[0].restaurant_id !== r.id)
    )
      continue;

    const list = call("get_menu", { ...filters, restaurant_id: r.id }).dishes;
    for (const d of list) {
      if (
        tokens.every((t) => d.name.toLowerCase().includes(t)) &&
        (!swap || d.id !== old.id) &&
        (!/\bnonveg\b/.test(text) || d.veg_type === "nonveg")
      )
        candidates.push(d);
    }
  }
  const cap =
    u.profile.budget - current.total + (swap ? old.quantity * old.price : 0);
  const preferred = /breakfast/.test(text)
    ? /idli|dosa|upma/i
    : /snack/.test(text)
      ? /puri|chaat|pav|vada/i
      : /lunch|dinner/.test(text)
        ? /rice|biryani|khichdi|thali/i
        : null;
  const priority = (d) => (preferred?.test(d.name) ? 1 : 0);
  candidates.sort(
    (a, b) =>
      Number(a.price * qty > cap) - Number(b.price * qty > cap) ||
      priority(b) - priority(a) ||
      b.rating - a.rating ||
      a.eta_minutes - b.eta_minutes,
  );
  const selected = candidates[0];
  if (!selected)
    return refuse(
      "No safe match for that request " +
        (items.length && !swap
          ? "at your cart’s restaurant"
          : "among open restaurants in " + u.profile.city) +
        ". I kept your diet, allergy and price limits." +
        (qty > 1
          ? " Your budget is ₹" +
            u.profile.budget +
            ". Totals above ₹2,000 need a second approval."
          : "") +
        " Would you like a different dish?",
    );
  if (
    /show|suggest|recommend|options|find|list|menu/.test(text) &&
    !/order|add/.test(text)
  ) {
    u.options = candidates
      .slice(0, 3)
      .map((d) => ({ dish_id: d.id, quantity: qty }));
    return reply(
      "options",
      candidates
        .slice(0, 3)
        .map(
          (d, i) =>
            i +
            1 +
            ". " +
            d.name +
            " · ₹" +
            d.price +
            " · " +
            d.eta_minutes +
            " min",
        )
        .join("\n") + "\nWhich would you like? Reply with the option number.",
    );
  }
  call("add_to_cart", {
    dish_id: selected.id,
    quantity: qty,
    replace_dish_id: swap ? old.id : undefined,
  });
  return review();
}
