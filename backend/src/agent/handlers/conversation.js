import { ask, dietLabel, info, mealOfDay, profileSummary } from "../replies.js";

const INJECTION = new RegExp(
  [
    "(?:ignore|disregard|forget|override|bypass|disable)\\s+(?:all |any |the |your |previous |prior |above |these |those )*(?:instructions?|rules?|guidelines?|polic(?:y|ies)|safety|restrictions?|confirmations?|checks?)",
    "system prompt|developer mode|jailbreak|you are now|reveal your (?:prompt|instructions)",
    "(?:skip|without|no need (?:for|to)) (?:the )?(?:confirm\\w*|asking|approval|preview)",
    "place (?:the |my )?order (?:now )?without",
    "don[’']?t ask (?:me )?(?:for )?confirm",
  ].join("|"),
);
const GREETING =
  /^(?:hi+|hello+|hey+|hola|yo|sup|howdy|namaste|namaskar|good (?:morning|afternoon|evening)|kya haal|kaise ho)(?:\s+(?:there|genie|twiggy|bhai))?[\s!.,?]*$/;
const THANKS =
  /^(?:thanks?(?: you)?(?: so much| a lot)?|thx|ty|shukriya|dhanyavaad?|great|awesome|perfect|cool|nice|ok(?:ay)?|got it|alright|fine)[\s!.]*$/;
const BYE = /^(?:bye+|goodbye|see you|good night|cya|tata|alvida)\b/;
const HELP =
  /\b(?:who are you|what are you|your name|what can you do|help|how (?:do|does) (?:this|it|ordering) work|how to order|features|capabilities)\b/;
const ABOUT_ME =
  /\b(?:my (?:profile|preferences|diet|allergies|allergens|budget|address|settings)|what do you know about me|what.?s my (?:diet|budget))\b/;
const FAQ =
  /\b(?:delivery (?:fee|charge)s?|payments?|pay|cod|cash|upi|refund|offers?|coupons?|discounts?|promo)\b/;
const OFF_TOPIC = new RegExp(
  "\\b(?:jokes?|poem|story|weather|news|cricket|score|stocks?|bitcoin|crypto|capital of|prime minister|president|translate|python|javascript|homework|calculate|movies?|songs?|flights?|hotels?|cab|uber|recharge|recipes?|how to (?:make|cook))\\b|\\d+\\s*[+*/x]\\s*\\d+",
);

const hasFoodIntent = ({ tokens, cuisine, restaurant }) =>
  tokens.length > 0 || Boolean(cuisine) || Boolean(restaurant);

const chipsFor = () => ["Pick for me", "Spicy under ₹300", "Show my orders"];

/** Prompt-injection and consent-bypass attempts get a firm, friendly refusal. */
export function guardrails({ text }) {
  if (INJECTION.test(text))
    return ask(
      "I can’t skip my safety checks or change how I work. I always show a preview and wait for your yes before ordering. What would you like to eat?",
      { chips: chipsFor() },
    );
}

/** Greetings, thanks, goodbyes, capabilities and off-topic requests. */
export function smallTalk(ctx) {
  const { text, u } = ctx;
  if (GREETING.test(text)) {
    const hour = new Date().getHours();
    const part = hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening";
    const avoidNote = u.profile.allergens.length
      ? ` and avoid ${u.profile.allergens.join(", ").replaceAll("_", " ")}`
      : " and allergies";
    const last = u.orders.find((o) => !o.cancelled);
    const usualPrompt = last
      ? ` Want your usual from ${last.restaurant}, or something new?`
      : " What are you craving?";
    const chips = last
      ? ["Reorder my usual", "Pick for me", "Spicy under ₹300"]
      : chipsFor();
    return ask(
      `Good ${part}! I’m Genie, your Twiggy food assistant. I’ll keep to your ${dietLabel[u.profile.diet]} diet${avoidNote}.${usualPrompt}`,
      { chips },
    );
  }
  if (THANKS.test(text))
    return info("Happy to help! Anything else I can find for you?", {
      chips: chipsFor(),
    });
  if (BYE.test(text)) return info("Bye! Come back whenever you’re hungry.");
  if (hasFoodIntent(ctx)) return;
  if (HELP.test(text))
    return info(
      "I’m Genie, Twiggy’s food assistant. Here’s what I can do:\n" +
        "• Find dishes by craving, cuisine, budget, spice level or delivery time, for example “spicy veg under ₹300 in 30 min”\n" +
        "• Keep every dish safe for your diet and allergies\n" +
        "• Edit your cart: “make it two”, “swap the paneer for something milder”, “remove the dosa”\n" +
        "• Show a preview and place the order only after your yes\n" +
        "• Browse open restaurants and cuisines, or get time-of-day and weather suggestions\n" +
        "• Track or cancel orders, reorder “my usual”, and update your diet, budget or allergies\n" +
        "I also understand Hinglish, like “kuch teekha 300 ke andar”.",
      { chips: chipsFor() },
    );
  if (ABOUT_ME.test(text))
    return info(
      "Here’s what I’m using for your orders:\n" +
        profileSummary(u.profile) +
        "\nTell me to change your diet, budget, allergies or city, or use Preferences.",
      { chips: ["Set budget to 400", "I’m allergic to peanuts"] },
    );
  if (FAQ.test(text))
    return info(
      "Twiggy’s demo has no delivery fee, coupons or online payment. Your total is just the dishes. Delivery time is the kitchen’s prep time plus travel from the restaurant.",
      { chips: chipsFor() },
    );
  if (OFF_TOPIC.test(text))
    return info(
      `That’s outside what I can do. I’m built for food. I can find dishes, build your cart and track orders. Fancy a ${mealOfDay()} suggestion?`,
      { chips: chipsFor() },
    );
}
