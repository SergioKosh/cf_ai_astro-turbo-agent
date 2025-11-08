export async function onRequestPost({ request, env }) {
    try {
        const { user, message } = await request.json();
        const historyKey = `chat:${user}`;

        // First, try to parse birth data from the message
        const birthData = parseBirthData(message);

        if (birthData) {
            // If we have birth data, get natal chart and generate analysis
            return await handleAstrologyRequest(birthData, user, message, env, historyKey);
        } else {
            // If no birth data, handle as regular chat
            return await handleRegularChat(user, message, env, historyKey);
        }
    } catch (err) {
        return jsonResponse({ error: err.message || "Unknown error" }, 500);
    }
}

async function handleAstrologyRequest(birthData, user, message, env, historyKey) {
    // Get zodiac sign
    const zodiacSign = getZodiacSign(birthData.date);

    // Get natal chart data from astrology API
    const natalData = await getNatalChart(birthData, env);

    if (natalData.error) {
        return jsonResponse({
            error: natalData.error,
            zodiacSign,
            details: natalData.details
        });
    }

    // Generate analysis using LLM
    const analysis = await generateNatalAnalysis(natalData, env);

    if (analysis.error) {
        return jsonResponse({
            error: analysis.error,
            zodiacSign,
            details: analysis.details
        });
    }

    // Store in KV if available
    if (env.ASTRO_MEMORY) {
        const previous = (await env.ASTRO_MEMORY.get(historyKey, "json")) || [];
        const newHistory = [
            ...previous,
            { role: "user", content: message },
            { role: "assistant", content: analysis }
        ];
        await env.ASTRO_MEMORY.put(historyKey, JSON.stringify(newHistory));
    }

    return jsonResponse({
        reply: analysis,
        zodiacSign,
        birthData,
        hasMemory: !!env.ASTRO_MEMORY
    });
}

async function handleRegularChat(user, message, env, historyKey) {
    // Handle if KV isn't available
    if (!env.ASTRO_MEMORY) {
        return jsonResponse({
            reply: `Hello ${user}! 🌟 Please provide your birth details in this format:\n\nName, YYYY-MM-DD, HH:MM, lat: XX.XXXX, lon: -XX.XXXX\n\nFor example: "John, 1990-05-15, 14:30, lat: 40.7128, lon: -74.0060"`
        });
    }

    // Load chat history
    const previous = (await env.ASTRO_MEMORY.get(historyKey, "json")) || [];
    const newHistory = [...previous, { role: "user", content: message }];

    // Call LLM
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${env.LLM_MODEL_API_KEY}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://astro-turbo-ai-agent.workers.dev/",
            "X-Title": "Astro Turbo AI Agent"
        },
        body: JSON.stringify({
            model: env.LLM_MODEL || "minimax/minimax-m2:free",
            messages: [
                {
                    role: "system",
                    content: "You are an expert astrologer. Help users with astrology questions or ask for their birth details to generate a natal chart reading. Format: Name, YYYY-MM-DD, HH:MM, lat: XX.XXXX, lon: -XX.XXXX"
                },
                ...newHistory
            ],
        }),
    });

    if (!res.ok) {
        const errorText = await res.text();
        throw new Error(`LLM API Error (${res.status}): ${errorText}`);
    }

    const data = await res.json();
    const reply = data?.choices?.[0]?.message?.content || "No response from LLM.";

    // Save assistant reply
    newHistory.push({ role: "assistant", content: reply });
    await env.ASTRO_MEMORY.put(historyKey, JSON.stringify(newHistory));

    return jsonResponse({ reply });
}

// Helper functions (keep your existing ones)
function jsonResponse(obj, status = 200) {
    return new Response(JSON.stringify(obj), {
        status,
        headers: { "Content-Type": "application/json" },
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
            lon: parseFloat(lonMatch[1]),
        };
    }
    return null;
}

function getZodiacSign(dateString) {
    const date = new Date(dateString);
    const month = date.getUTCMonth() + 1;
    const day = date.getUTCDate();

    const signs = [
        ["Capricorn", 20], ["Aquarius", 19], ["Pisces", 20],
        ["Aries", 20], ["Taurus", 21], ["Gemini", 21],
        ["Cancer", 22], ["Leo", 22], ["Virgo", 22],
        ["Libra", 23], ["Scorpio", 23], ["Sagittarius", 21],
        ["Capricorn", 31]
    ];

    return signs[month - 1][1] < day ? signs[month][0] : signs[month - 1][0];
}

async function getNatalChart(params, env) {
    try {
        const [year, month, day] = params.date.split("-").map(Number);
        const [hours, minutes] = params.time.split(":").map(Number);

        const requestBody = {
            year, month, date: day, hours, minutes, seconds: 0,
            latitude: parseFloat(params.lat),
            longitude: parseFloat(params.lon),
            timezone: 0,
            config: {
                observation_point: "topocentric",
                ayanamsha: "tropical",
                language: "en"
            }
        };

        const res = await fetch("https://json.freeastrologyapi.com/western/planets", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-api-key": env.FREE_ASTROLOGY_API_KEY
            },
            body: JSON.stringify(requestBody),
        });

        const text = await res.text();
        if (!res.ok) {
            return {
                error: `Astrology API failed (${res.status})`,
                details: text
            };
        }

        return JSON.parse(text);
    } catch (err) {
        return { error: `Failed to fetch natal chart: ${err.message}` };
    }
}

async function generateNatalAnalysis(natalData, env) {
    if (!natalData || natalData.error) {
        return { error: "No valid chart data." };
    }

    // Format the planetary data for the LLM
    const chartData = formatNatalDataForLLM(natalData);

    const messages = [
        {
            role: "system",
            content: `You are an expert Western astrologer. Analyze the natal chart and provide insightful, personalized interpretation. Focus on:
- Planetary positions and their meanings
- Key aspects and patterns
- Personality traits and life themes
- Strengths and challenges
- Write in an engaging, poetic yet professional style`
        },
        {
            role: "user",
            content: `Please analyze this natal chart and provide a comprehensive reading:\n\n${chartData}`
        }
    ];

    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${env.LLM_MODEL_API_KEY}`,
        },
        body: JSON.stringify({
            model: env.LLM_MODEL || "minimax/minimax-m2:free",
            messages,
            max_tokens: 2000,
            temperature: 0.7,
        }),
    });

    if (!res.ok) {
        const text = await res.text();
        return { error: `OpenRouter API failed: ${res.status}`, details: text };
    }

    const data = await res.json();
    return data.choices?.[0]?.message?.content || "No analysis generated.";
}

function formatNatalDataForLLM(natalData) {
    if (!natalData || !natalData.output) return "No chart data available.";

    return natalData.output.map(planet => {
        const name = planet.planet?.en || planet.planet || "Unknown";
        const degree = planet.fullDegree?.toFixed(2) || "0.00";
        const sign = planet.sign?.en || planet.zodiac_sign?.name?.en || "Unknown";
        const house = planet.house || "Unknown";

        return `${name}: ${degree}° in ${sign} (House ${house})`;
    }).join("\n");
}