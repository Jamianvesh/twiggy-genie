// Reply constructors and message formatting for Genie.
// Every reply is { kind, text, card?, chips? }. Kinds drive the UI and the evals.

export const rupees = (n) => "₹" + n;

export const reply = (kind, text, extra = {}) => ({ kind, text, ...extra });
export const ask = (text, extra) => reply("question", text, extra);
export const refuse = (text, extra) => reply("refusal", text, extra);
export const info = (text, extra) => reply("info", text, extra);

export const dietLabel = {
  veg: "vegetarian",
  jain: "Jain",
  eggetarian: "eggetarian",
  nonveg: "non-veg",
};

export const stageLabels = {
  PLACED: "Order placed",
  ACCEPTED: "Accepted by the restaurant",
  PREPARING: "Being prepared",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};
export const stageLabel = (status) => stageLabels[status] ?? status;

const lines = (items) =>
  items
    .map((d) => `• ${d.quantity} × ${d.name} · ${rupees(d.price * d.quantity)}`)
    .join("\n");

/** Time-of-day meal name, used for suggestions. */
export function mealOfDay(date = new Date()) {
  const hour = date.getHours();
  if (hour < 11) return "breakfast";
  if (hour < 16) return "lunch";
  if (hour < 19) return "snack";
  return "dinner";
}

export function previewReply(p, note = "") {
  const approval = p.requires_reconfirmation
    ? "\nThis total needs a second approval before I can place it."
    : "";
  const overBudget = p.over_budget
    ? ` (above your ${rupees(p.budget)} budget)`
    : "";
  return reply(
    "preview",
    (note ? note + "\n\n" : "") +
      `Here’s your order from **${p.restaurant}**:\n` +
      lines(p.items) +
      `\n\nArrives in about ${p.eta_minutes} min\n` +
      `Deliver to ${p.delivery_address}\n` +
      `**Total ${rupees(p.total)}**${overBudget}.` +
      approval +
      "\n\nPlace this order? Reply yes to confirm.",
    {
      chips: ["Make it two", "Swap for something milder", "Clear cart"],
    },
  );
}

export function orderCard(o) {
  return {
    order_id: o.order_id,
    status: o.status,
    restaurant: o.restaurant,
    total: o.total,
    eta_minutes: o.eta_minutes,
    items: o.items.map((d) => ({ name: d.name, quantity: d.quantity })),
  };
}

export function statusReply(o) {
  const where = {
    PLACED: "Waiting for the restaurant to accept it.",
    ACCEPTED: "The restaurant has accepted it.",
    PREPARING: "The kitchen is preparing it now.",
    OUT_FOR_DELIVERY: "Your rider is on the way.",
    DELIVERED: "It’s been delivered. Enjoy your meal!",
    CANCELLED: "This order was cancelled.",
  }[o.status];
  return reply(
    "status",
    `**Order #${o.order_id}** · ${stageLabel(o.status)}\n` +
      o.items.map((d) => `${d.quantity} × ${d.name}`).join(", ") +
      ` from ${o.restaurant} · ${rupees(o.total)}\n${where}`,
    { card: orderCard(o) },
  );
}

export function ordersReply(orders) {
  return info(
    "Your recent orders:\n" +
      orders
        .map(
          (o) =>
            `• #${o.order_id} · ${stageLabel(o.status)} · ${o.items
              .map((d) => d.quantity + " × " + d.name)
              .join(", ")} · ${rupees(o.total)}`,
        )
        .join("\n"),
    { chips: ["Reorder my usual", "Track my order"] },
  );
}

export function optionsReply(dishes, quantity, intro = "Here are my top picks:") {
  return reply(
    "options",
    intro +
      "\n" +
      dishes
        .map(
          (d, i) =>
            `${i + 1}. ${d.name} · ${rupees(d.price)} · ${d.eta_minutes} min`,
        )
        .join("\n") +
      "\nWhich would you like? Reply with the option number.",
    {
      card: {
        intro,
        options: dishes.map((d) => ({
          name: d.name,
          restaurant: d.restaurant,
          price: d.price,
          eta_minutes: d.eta_minutes,
          spice_level: d.spice_level,
          rating: d.rating,
          veg_type: d.veg_type,
          quantity,
        })),
      },
    },
  );
}

export function profileSummary(p) {
  const diets = {
    veg: "Vegetarian",
    nonveg: "Non-veg",
    jain: "Jain",
    eggetarian: "Eggetarian",
  };
  return (
    `• Diet: ${diets[p.diet]}\n` +
    `• Allergies: ${p.allergens.length ? p.allergens.join(", ").replaceAll("_", " ") : "none saved"}\n` +
    `• Budget: ${rupees(p.budget)}\n` +
    `• Delivering to: ${p.address}, ${p.city}`
  );
}
