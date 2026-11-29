/**
 * Cloudflare Worker: Secure Gemini API Backend Proxy (Alternative to Vercel)
 *
 * Environment Variables / Secrets:
 * - GEMINI_API_KEY (required): `wrangler secret put GEMINI_API_KEY`
 * - ALLOWED_ORIGINS (optional): Comma-separated allowed CORS origins
 */

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_MODELS = ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.5-flash'];
const MODEL_NAME_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
const MAX_PROMPT_CHARS = 100000;
const PER_MODEL_TIMEOUT_MS = 25000;

function getCorsHeaders(request, env) {
    const rawAllowed = (env.ALLOWED_ORIGINS || '').trim();
    const origin = request.headers.get('Origin');
    const headers = {
        'Vary': 'Origin',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
    };

    if (!rawAllowed) {
        headers['Access-Control-Allow-Origin'] = '*';
        return { allowed: true, headers };
    }

    const allowedList = rawAllowed.split(',').map((s) => s.trim()).filter(Boolean);
    if (!origin) {
        return { allowed: true, headers };
    }

    if (allowedList.includes(origin)) {
        headers['Access-Control-Allow-Origin'] = origin;
        return { allowed: true, headers };
    }

    return { allowed: false, headers };
}

function jsonResponse(payload, status, extraHeaders = {}) {
    return new Response(JSON.stringify(payload), {
        status,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            ...extraHeaders
        }
    });
}

function sanitizeModels(primaryModel, fallbackModels) {
    const rawList = [];
    if (typeof primaryModel === 'string' && primaryModel.trim()) {
        rawList.push(primaryModel.trim());
    }
    if (Array.isArray(fallbackModels)) {
        for (const item of fallbackModels) {
            if (typeof item === 'string' && item.trim()) {
                rawList.push(item.trim());
            }
        }
    }
    for (const def of DEFAULT_MODELS) {
        rawList.push(def);
    }

    const validated = [];
    const seen = new Set();
    for (const model of rawList) {
        if (!MODEL_NAME_REGEX.test(model) || model.includes('..')) {
            if (model === primaryModel) {
                return { error: 'Tên model không hợp lệ.' };
            }
            continue;
        }
        if (!seen.has(model)) {
            seen.add(model);
            validated.push(model);
        }
        if (validated.length >= 4) break;
    }
    return { models: validated };
}

function sanitizeGenerationConfig(input) {
    const config = {
        temperature: 0.7,
        maxOutputTokens: 1200
    };
    if (!input || typeof input !== 'object') return config;

    if (typeof input.temperature === 'number' && Number.isFinite(input.temperature)) {
        config.temperature = Math.min(2, Math.max(0, input.temperature));
    }
    if (typeof input.maxOutputTokens === 'number' && Number.isFinite(input.maxOutputTokens)) {
        config.maxOutputTokens = Math.min(4096, Math.max(1, Math.floor(input.maxOutputTokens)));
    }
    if (typeof input.topP === 'number' && Number.isFinite(input.topP)) {
        config.topP = Math.min(1, Math.max(0, input.topP));
    }
    if (typeof input.topK === 'number' && Number.isFinite(input.topK)) {
        config.topK = Math.min(100, Math.max(1, Math.floor(input.topK)));
    }
    if (
        input.thinkingConfig &&
        typeof input.thinkingConfig === 'object' &&
        typeof input.thinkingConfig.thinkingBudget === 'number' &&
        Number.isFinite(input.thinkingConfig.thinkingBudget)
    ) {
        config.thinkingConfig = {
            thinkingBudget: Math.min(24576, Math.max(0, Math.floor(input.thinkingConfig.thinkingBudget)))
        };
    }

    return config;
}

export default {
    async fetch(request, env) {
        const { allowed, headers: corsHeaders } = getCorsHeaders(request, env);

        if (request.method === 'OPTIONS') {
            return new Response(null, { status: allowed ? 204 : 403, headers: corsHeaders });
        }

        if (!allowed) {
            return jsonResponse(
                { error: { message: 'Origin không nằm trong danh sách ALLOWED_ORIGINS.' } },
                403,
                corsHeaders
            );
        }

        const apiKey = (env.GEMINI_API_KEY || env.GOOGLE_API_KEY || '').trim();

        if (request.method === 'GET') {
            return jsonResponse(
                {
                    ok: true,
                    service: 'nexus-quiz-gemini-proxy-cf',
                    configured: Boolean(apiKey)
                },
                200,
                corsHeaders
            );
        }

        if (request.method !== 'POST') {
            return jsonResponse(
                { error: { message: `Method ${request.method} Not Allowed` } },
                405,
                { ...corsHeaders, Allow: 'GET, POST, OPTIONS' }
            );
        }

        if (!apiKey) {
            return jsonResponse(
                { error: { message: 'Worker chưa cấu hình secret GEMINI_API_KEY.' } },
                500,
                corsHeaders
            );
        }

        let body;
        try {
            body = await request.json();
        } catch {
            return jsonResponse({ error: { message: 'Payload JSON không hợp lệ.' } }, 400, corsHeaders);
        }

        let contents = null;
        if (Array.isArray(body?.contents) && body.contents.length > 0) {
            contents = body.contents;
            if (JSON.stringify(contents).length > MAX_PROMPT_CHARS) {
                return jsonResponse({ error: { message: 'Nội dung gửi lên quá dài.' } }, 413, corsHeaders);
            }
        } else if (typeof body?.prompt === 'string' && body.prompt.trim()) {
            if (body.prompt.length > MAX_PROMPT_CHARS) {
                return jsonResponse({ error: { message: 'Prompt vượt quá giới hạn cho phép.' } }, 413, corsHeaders);
            }
            contents = [{ parts: [{ text: body.prompt }] }];
        } else {
            return jsonResponse({ error: { message: 'Thiếu trường "prompt" hoặc "contents".' } }, 400, corsHeaders);
        }

        const modelResult = sanitizeModels(body.model, body.fallbackModels);
        if (modelResult.error) {
            return jsonResponse({ error: { message: modelResult.error } }, 400, corsHeaders);
        }

        const generationConfig = sanitizeGenerationConfig(body.generationConfig);
        let lastErrorMessage = 'Không thể kết nối đến máy chủ Google Gemini.';
        let lastStatus = 502;

        for (const model of modelResult.models) {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), PER_MODEL_TIMEOUT_MS);

            try {
                const upstreamUrl = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent`;
                const upstreamRes = await fetch(upstreamUrl, {
                    method: 'POST',
                    signal: controller.signal,
                    headers: {
                        'Content-Type': 'application/json',
                        'x-goog-api-key': apiKey
                    },
                    body: JSON.stringify({ contents, generationConfig })
                });
                clearTimeout(timeoutId);

                const data = await upstreamRes.json().catch(() => ({}));
                if (!upstreamRes.ok) {
                    lastStatus = upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502;
                    lastErrorMessage = data?.error?.message || `Gemini API HTTP ${upstreamRes.status}`;
                    if (upstreamRes.status === 401 || upstreamRes.status === 403) {
                        return jsonResponse({ error: { message: lastErrorMessage } }, upstreamRes.status, corsHeaders);
                    }
                    continue;
                }

                const parts = data?.candidates?.[0]?.content?.parts;
                const text = Array.isArray(parts)
                    ? parts.map((p) => (typeof p?.text === 'string' ? p.text : '')).join('').trim()
                    : '';
                if (!text) {
                    lastStatus = 502;
                    lastErrorMessage = 'Không nhận được nội dung văn bản từ phản hồi của Gemini.';
                    continue;
                }

                return jsonResponse({ text, model, candidates: data.candidates }, 200, corsHeaders);
            } catch (err) {
                clearTimeout(timeoutId);
                if (err && err.name === 'AbortError') {
                    lastStatus = 504;
                    lastErrorMessage = `Gemini model ${model} quá thời gian chờ.`;
                } else {
                    lastStatus = 502;
                    lastErrorMessage = err?.message || 'Lỗi kết nối tới Gemini API.';
                }
            }
        }

        return jsonResponse({ error: { message: lastErrorMessage } }, lastStatus, corsHeaders);
    }
};
