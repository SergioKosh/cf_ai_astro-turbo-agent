var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __esm = (fn, res) => function __init() {
  return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// functions/api/chat.js
var chat_exports = {};
__export(chat_exports, {
  onRequestPost: () => onRequestPost
});
async function onRequestPost(context) {
  const { request, env } = context;
  try {
    const { message, name } = await request.json();
    const userKey = `astro:${name.toLowerCase().trim()}`;
    const existingMemory = await env.ASTRO_MEMORY.get(userKey, "json") || [];
    const birthData = parseBirthData(message);
    if (!birthData) {
      return jsonResponse({
        response: `Hello ${name}! \u{1F31F} Please provide your birth details in this format:
Name, YYYY-MM-DD, HH:MM, lat: XX.XXXX, lon: -XX.XXXX`
      });
    }
    const zodiacSign = getZodiacSign(birthData.date);
    const natalData = await getNatalChart(birthData, env);
    if (natalData.error) {
      return jsonResponse({ error: natalData.error, zodiacSign });
    }
    const analysis = await generateNatalAnalysis(natalData, env, existingMemory);
    const newEntry = {
      timestamp: (/* @__PURE__ */ new Date()).toISOString(),
      message,
      zodiacSign,
      birthData,
      analysis
    };
    existingMemory.push(newEntry);
    await env.ASTRO_MEMORY.put(userKey, JSON.stringify(existingMemory));
    return jsonResponse({
      response: analysis,
      zodiacSign,
      birthData,
      memoryCount: existingMemory.length
    });
  } catch (err) {
    return jsonResponse({ error: `Server error: ${err.message}` }, 500);
  }
}
function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}
function parseBirthData(message) {
  const dateMatch = message.match(/(\d{4}[-\/]\d{2}[-\/]\d{2})/);
  const timeMatch = message.match(/(\d{1,2}:\d{2})/);
  const latMatch = message.match(/lat(?:itude)?[:\s]+(-?\d+\.?\d*)/i);
  const lonMatch = message.match(/lon(?:gitude)?[:\s]+(-?\d+\.?\d*)/i);
  if (dateMatch && timeMatch && latMatch && lonMatch) {
    return {
      date: dateMatch[1].replace(/\//g, "-"),
      time: timeMatch[1].padStart(5, "0"),
      lat: parseFloat(latMatch[1]),
      lon: parseFloat(lonMatch[1])
    };
  }
  return null;
}
function getZodiacSign(dateString) {
  const date = new Date(dateString);
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const signs = [
    ["Capricorn", 20],
    ["Aquarius", 19],
    ["Pisces", 20],
    ["Aries", 20],
    ["Taurus", 21],
    ["Gemini", 21],
    ["Cancer", 22],
    ["Leo", 22],
    ["Virgo", 22],
    ["Libra", 23],
    ["Scorpio", 23],
    ["Sagittarius", 21],
    ["Capricorn", 31]
  ];
  return signs[month - 1][1] < day ? signs[month][0] : signs[month - 1][0];
}
async function generateNatalAnalysis(natalData, env, memory = []) {
  if (!natalData || natalData.error) return { error: "No valid chart data." };
  const simplifiedData = natalData.output.map((item) => ({
    planet: item.planet.en,
    degree: item.fullDegree,
    sign: item.sign?.en || item.zodiac_sign?.name?.en
  }));
  const historyText = memory.map((m, i) => `User input #${i + 1}: ${m.message}
AI analysis: ${m.analysis}`).join("\n\n");
  const messages = [
    {
      role: "system",
      content: "You are an expert Western astrologer. Use all previous analyses to ensure continuity and insight evolution. Write clearly and poetically."
    },
    {
      role: "user",
      content: `Current chart:
${formatNatalDataForLLM({ output: simplifiedData })}

Past context:
${historyText}

Now respond with an integrated reading.`
    }
  ];
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.LLM_MODEL_API_KEY}` },
    body: JSON.stringify({ model: env.LLM_MODEL || "minimax/minimax-m2:free", messages, max_tokens: 3e3, temperature: 0.9 })
  });
  if (!res.ok) {
    const text = await res.text();
    return { error: `OpenRouter API failed: ${res.status}`, details: text };
  }
  const data = await res.json();
  return data.choices?.[0]?.message?.content || "No analysis generated.";
}
function formatNatalDataForLLM(natalData) {
  if (!natalData || !natalData.output) return "";
  return natalData.output.map((p) => {
    const planet = p.planet || p.planet?.en || "Unknown";
    const degree = p.degree?.toFixed(2) || p.fullDegree?.toFixed(2) || "0.00";
    const sign = p.sign || p.sign?.en || p.zodiac_sign?.name?.en || "";
    return `${planet}: ${degree}\xB0 ${sign}`;
  }).join("\n");
}
async function getNatalChart(params, env) {
  try {
    const [year, month, day] = params.date.split("-").map(Number);
    const [hours, minutes] = params.time.split(":").map(Number);
    const requestBody = {
      year,
      month,
      date: day,
      hours,
      minutes,
      seconds: 0,
      latitude: parseFloat(params.lat),
      longitude: parseFloat(params.lon),
      timezone: 0,
      config: {
        observation_point: "topocentric",
        ayanamsha: "tropical",
        language: "en"
      }
    };
    console.log("Astrology API Request:", JSON.stringify(requestBody, null, 2));
    const res = await fetch("https://json.freeastrologyapi.com/western/planets", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": env.FREE_ASTROLOGY_API_KEY
      },
      body: JSON.stringify(requestBody)
    });
    const responseText = await res.text();
    if (!res.ok) {
      return {
        error: `Astrology API failed (${res.status})`,
        details: responseText,
        request: requestBody
      };
    }
    return JSON.parse(responseText);
  } catch (err) {
    console.error("Fetch error:", err);
    return { error: `Failed to fetch natal chart: ${err.message}` };
  }
}
var init_chat = __esm({
  "functions/api/chat.js"() {
    __name(onRequestPost, "onRequestPost");
    __name(jsonResponse, "jsonResponse");
    __name(parseBirthData, "parseBirthData");
    __name(getZodiacSign, "getZodiacSign");
    __name(generateNatalAnalysis, "generateNatalAnalysis");
    __name(formatNatalDataForLLM, "formatNatalDataForLLM");
    __name(getNatalChart, "getNatalChart");
  }
});

// functions/index.js
var index_default = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/chat" && request.method === "POST") {
      const mod = await Promise.resolve().then(() => (init_chat(), chat_exports));
      return mod.onRequestPost({ request, env });
    }
    return Response.redirect(`${url.protocol}//${url.host}/astro-chat.html`, 302);
  }
};
export {
  index_default as default
};
//# sourceMappingURL=index.js.map
