// Chemistry AI proxy Worker 化学 AI 代理
// Deploy on Cloudflare Workers (free plan). Paste this whole file into
// the Worker editor and click Deploy. 用户在 Cloudflare Workers 里粘贴部署。
// The page sends the user's own Cloudflare Account ID + Workers AI token;
// this Worker only forwards the request (browser cannot call the
// Cloudflare API directly due to CORS). Token is never stored or logged.

const ALLOWED_ORIGINS = [
  "https://yliming911-code.github.io",
];

function corsHeaders(origin) {
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
  };
}

const MODELS = [
  "@cf/zai-org/glm-4.7-flash",
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
];

export default {
  async fetch(request) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }
    if (request.method !== "POST") {
      return json({ error: "只接受 POST 请求" }, 405, origin);
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "请求格式不对" }, 400, origin);
    }
    const { accountId, token, system, user } = body || {};
    if (!accountId || !token || !user) {
      return json({ error: "缺少 Account ID、令牌或问题" }, 400, origin);
    }
    if (String(user).length > 8000) {
      return json({ error: "内容太长" }, 400, origin);
    }

    let lastStatus = 0;
    for (const model of MODELS) {
      const resp = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/v1/chat/completions`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            messages: [
              { role: "system", content: system || "" },
              { role: "user", content: user },
            ],
            max_tokens: 2000,
            temperature: 0.3,
          }),
        }
      );
      lastStatus = resp.status;
      if (resp.ok) {
        const data = await resp.json();
        const text =
          data?.choices?.[0]?.message?.content ?? "";
        return json({ text, model }, 200, origin);
      }
      if (resp.status === 401 || resp.status === 403) {
        return json(
          { error: "令牌或 Account ID 不对，请检查后重试" },
          401,
          origin
        );
      }
      // 429 / 5xx: try next model
    }
    if (lastStatus === 429) {
      return json(
        { error: "今日免费额度可能用完或限流，明天早上 8 点（香港时间）重置后再试" },
        429,
        origin
      );
    }
    return json({ error: "AI 服务暂时不可用，稍后再试" }, 502, origin);
  },
};

function json(obj, status, origin) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(origin) },
  });
}
