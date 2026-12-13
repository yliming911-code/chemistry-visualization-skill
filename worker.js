// Chemistry AI paid proxy Worker 化学 AI 收费版后端
// Setup in Cloudflare dashboard:
// 1. Worker chemistry-ai -> Settings -> Variables and Secrets, add:
//    CF_ACCOUNT_ID (text), CF_API_TOKEN (secret), UNLOCK_CODES (secret,
//    comma-separated codes), ADMIN_KEY (secret, for generating codes)
// 2. Storage & Databases -> KV -> create namespace "chemistry-usage",
//    then Worker -> Settings -> Bindings -> add KV binding named USAGE.
// Trial: 1 free AI call per device id (and per IP per day cap).
// Paid: request carries a valid unlock code; code binds to first device.

const MODELS = [
  "@cf/zai-org/glm-4.7-flash",
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
];
const TRIAL_LIMIT = 1; // free AI calls per device
const IP_DAILY_CAP = 20; // anti-abuse ceiling per IP per day

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
  };
}
function json(obj, status, origin) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(origin) },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    if (request.method !== "POST")
      return json({ error: "只接受 POST 请求" }, 405, origin);

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "请求格式不对" }, 400, origin);
    }
    const { system, user, deviceId, unlockCode, imageDataUrl, mode } = body || {};
    if ((!user && !imageDataUrl) || !deviceId)
      return json({ error: "缺少问题或设备标识" }, 400, origin);
    if (String(user).length > 8000)
      return json({ error: "内容太长" }, 400, origin);
    if (!env.CF_ACCOUNT_ID || !env.CF_API_TOKEN)
      return json({ error: "后端未配置完成" }, 500, origin);

    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const today = new Date().toISOString().slice(0, 10);
    const codes = (env.UNLOCK_CODES || "")
      .split(",")
      .map((c) => c.trim())
      .filter(Boolean);

    let paid = false;
    if (unlockCode) {
      if (!codes.includes(String(unlockCode).trim()))
        return json({ error: "解锁码不对，请检查后重试", code: "BAD_CODE" }, 403, origin);
      // bind code to first device that uses it
      const boundKey = `code:${unlockCode}`;
      const bound = env.USAGE ? await env.USAGE.get(boundKey) : null;
      if (bound && bound !== deviceId)
        return json(
          { error: "这个解锁码已绑定其他设备", code: "CODE_BOUND" },
          403,
          origin
        );
      if (!bound && env.USAGE)
        await env.USAGE.put(boundKey, deviceId);
      paid = true;
    } else {
      // free trial accounting
      if (env.USAGE) {
        const used = parseInt((await env.USAGE.get(`trial:${deviceId}`)) || "0", 10);
        if (used >= TRIAL_LIMIT)
          return json(
            {
              error: "免费试用已用完，输入解锁码继续使用",
              code: "TRIAL_USED",
              trialLeft: 0,
            },
            402,
            origin
          );
        const ipUsed = parseInt(
          (await env.USAGE.get(`ip:${today}:${ip}`)) || "0",
          10
        );
        if (ipUsed >= IP_DAILY_CAP)
          return json({ error: "今日请求太多，明天再试", code: "IP_CAP" }, 429, origin);
      }
    }

    let userText = user || "";
    if (imageDataUrl) {
      if (String(imageDataUrl).length > 4000000)
        return json({ error: "图片太大，请压缩后重试" }, 400, origin);
      const mime = String(imageDataUrl).startsWith("data:image/png") ? "image/png" : "image/jpeg";
      const b64 = String(imageDataUrl).split(",")[1] || "";
      const vresp = env.GEMINI_API_KEY
        ? await fetch(
            "https://aiplatform.googleapis.com/v1/projects/project-2f702c70-5c4b-4d7b-b02/locations/global/publishers/google/models/gemini-3.8-flash:generateContent",
            {
              method: "POST",
              headers: { "x-goog-api-key": env.GEMINI_API_KEY, "Content-Type": "application/json" },
              body: JSON.stringify({
                contents: [{ role: "user", parts: [
                  { text: "Transcribe this chemistry mechanism question exactly: all structures (describe each functional group, ring, substituent position and stereochemistry), reagents written above/below arrows, conditions, step numbers, and what is asked. If handwriting is present, note it separately. Be precise, do not solve. If a structure is unclear, say so." },
                  { inlineData: { mimeType: mime, data: b64 } },
                ]}],
                generationConfig: { maxOutputTokens: 2000, temperature: 0.1 },
              }),
            }
          )
        : await fetch(
            `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CF_ACCOUNT_ID)}/ai/v1/chat/completions`,
            {
              method: "POST",
              headers: { Authorization: `Bearer ${env.CF_API_TOKEN}`, "Content-Type": "application/json" },
              body: JSON.stringify({
                model: "@cf/meta/llama-3.2-11b-vision-instruct",
                messages: [{ role: "user", content: [
                  { type: "text", text: "Transcribe this chemistry mechanism question exactly: all structures, reagents, conditions, and what is asked. Be precise, do not solve." },
                  { type: "image_url", image_url: { url: imageDataUrl } },
                ]}],
                max_tokens: 1500,
              }),
            }
          );
      if (!vresp.ok) {
        // first use: accept Meta license, then retry once
        await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CF_ACCOUNT_ID)}/ai/run/@cf/meta/llama-3.2-11b-vision-instruct`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${env.CF_API_TOKEN}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ prompt: "agree" }),
          }
        );
        return json({ error: "视觉模型首次启用中，请再点一次拍照解题" }, 502, origin);
      }
      const vdata = await vresp.json();
      const transcription = vdata?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || vdata?.choices?.[0]?.message?.content || "";
      if (!transcription.trim())
        return json({ error: "没识别出题目，请拍清楚一点重试" }, 502, origin);
      if (mode === "transcribe")
        return json({ transcription, paid }, 200, origin);
      userText = `学生拍照上传的机理题，识别转述如下：\n${transcription}\n\n请按系统要求生成平面机理答案。${userText}`;
    }

    if (env.GEMINI_API_KEY) {
      const gresp = await fetch(
        "https://aiplatform.googleapis.com/v1/projects/project-2f702c70-5c4b-4d7b-b02/locations/global/publishers/google/models/gemini-3.8-flash:generateContent",
        {
          method: "POST",
          headers: { "x-goog-api-key": env.GEMINI_API_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system || "" }] },
            contents: [{ role: "user", parts: [{ text: userText }] }],
            generationConfig: { maxOutputTokens: 6000, temperature: 0.2 },
          }),
        }
      );
      if (gresp.ok) {
        const gdata = await gresp.json();
        const text = gdata?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
        if (text.trim()) {
          if (env.USAGE) {
            if (!paid) {
              const used = parseInt((await env.USAGE.get(`trial:${deviceId}`)) || "0", 10);
              await env.USAGE.put(`trial:${deviceId}`, String(used + 1));
            }
            const ipUsed = parseInt((await env.USAGE.get(`ip:${today}:${ip}`)) || "0", 10);
            await env.USAGE.put(`ip:${today}:${ip}`, String(ipUsed + 1), { expirationTtl: 172800 });
          }
          return json({ text, model: "gemini-3.8-flash", paid, trialLeft: paid ? null : 0 }, 200, origin);
        }
      }
    }

    let lastStatus = 0;
    for (const model of MODELS) {
      const resp = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CF_ACCOUNT_ID)}/ai/v1/chat/completions`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${env.CF_API_TOKEN}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: system || "" },
              { role: "user", content: userText },
            ],
            max_tokens: 4000,
            temperature: 0.3,
          }),
        }
      );
      lastStatus = resp.status;
      if (resp.ok) {
        const data = await resp.json();
        const text = data?.choices?.[0]?.message?.content ?? "";
        if (!text.trim()) continue;
        // count usage only on success
        if (env.USAGE) {
          if (!paid) {
            const used = parseInt(
              (await env.USAGE.get(`trial:${deviceId}`)) || "0",
              10
            );
            await env.USAGE.put(`trial:${deviceId}`, String(used + 1));
          }
          const ipUsed = parseInt(
            (await env.USAGE.get(`ip:${today}:${ip}`)) || "0",
            10
          );
          await env.USAGE.put(`ip:${today}:${ip}`, String(ipUsed + 1), {
            expirationTtl: 172800,
          });
        }
        return json(
          { text, model, paid, trialLeft: paid ? null : 0 },
          200,
          origin
        );
      }
      if (resp.status === 401 || resp.status === 403)
        return json({ error: "后端令牌失效，请联系作者" }, 502, origin);
    }
    if (lastStatus === 429)
      return json(
        { error: "今日 AI 额度用完，明天早上 8 点（香港时间）重置" },
        429,
        origin
      );
    return json({ error: "AI 服务暂时不可用，稍后再试" }, 502, origin);
  },
};
