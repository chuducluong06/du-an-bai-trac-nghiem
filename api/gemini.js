/**
 * Vercel Serverless Function: Secure Gemini API Backend Proxy
 * Route: /api/gemini
 *
 * Environment Variables:
 * - GEMINI_API_KEY (required): Google Gemini API Key stored securely on server
 * - ALLOWED_ORIGINS (optional): Comma-separated allowed CORS origins
 */

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_MODELS = ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.5-flash'];
const MODEL_NAME_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
const MAX_PROMPT_CHARS = 100000;
const PER_MODEL_TIMEOUT_MS = 25000;

function parseAllowedOrigins() {
    const raw = (process.env.ALLOWED_ORIGINS || '').trim();
    if (!raw) return null;
    return raw
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
}

function applyCorsHeaders(req, res) {
    const allowed = parseAllowedOrigins();
    const requestOrigin = req.headers.origin;

    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (!allowed) {
        res.setHeader('Access-Control-Allow-Origin', '*');
        return true;
    }

    if (!requestOrigin) {
        // Same-origin or server-to-server requests may omit Origin header
        return true;
    }

    if (allowed.includes(requestOrigin)) {
        res.setHeader('Access-Control-Allow-Origin', requestOrigin);
        return true;
    }

    return false;
}

function parseJsonBody(req) {
    if (req.body && typeof req.body === 'object') {
        return req.body;
    }
    if (typeof req.body === 'string') {
        return JSON.parse(req.body);
    }
    return null;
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

function extractTextFromCandidate(data) {
    const parts = data?.candidates?.[0]?.content?.parts;
    if (!Array.isArray(parts)) return '';
    return parts
        .map((p) => (typeof p?.text === 'string' ? p.text : ''))
        .join('')
        .trim();
}

module.exports = async function handler(req, res) {
    const corsAllowed = applyCorsHeaders(req, res);

    if (req.method === 'OPTIONS') {
        return res.status(corsAllowed ? 204 : 403).end();
    }

    if (!corsAllowed) {
        return res.status(403).json({
            error: { message: 'Origin không nằm trong danh sách ALLOWED_ORIGINS.' }
        });
    }

    const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();

    if (req.method === 'GET') {
        return res.status(200).json({
            ok: true,
            service: 'nexus-quiz-gemini-proxy',
            configured: Boolean(apiKey)
        });
    }

    if (req.method !== 'POST') {
        res.setHeader('Allow', 'GET, POST, OPTIONS');
        return res.status(405).json({
            error: { message: `Method ${req.method} Not Allowed` }
        });
    }

    if (!apiKey) {
        return res.status(500).json({
            error: {
                message: 'Server chưa cấu hình GEMINI_API_KEY trong Environment Variables.'
            }
        });
    }

    let body;
    try {
        body = parseJsonBody(req);
    } catch (err) {
        return res.status(400).json({
            error: { message: 'Payload JSON không hợp lệ.' }
        });
    }

    if (!body || typeof body !== 'object') {
        return res.status(400).json({
            error: { message: 'Thiếu dữ liệu yêu cầu JSON.' }
        });
    }

    let contents = null;
    if (Array.isArray(body.contents) && body.contents.length > 0) {
        contents = body.contents;
        const totalChars = JSON.stringify(contents).length;
        if (totalChars > MAX_PROMPT_CHARS) {
            return res.status(413).json({
                error: { message: 'Nội dung gửi lên quá dài.' }
            });
        }
    } else if (typeof body.prompt === 'string' && body.prompt.trim()) {
        if (body.prompt.length > MAX_PROMPT_CHARS) {
            return res.status(413).json({
                error: { message: 'Prompt vượt quá giới hạn cho phép.' }
            });
        }
        contents = [{ parts: [{ text: body.prompt }] }];
    } else {
        return res.status(400).json({
            error: { message: 'Thiếu trường "prompt" hoặc "contents".' }
        });
    }

    const modelResult = sanitizeModels(body.model, body.fallbackModels);
    if (modelResult.error) {
        return res.status(400).json({ error: { message: modelResult.error } });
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
                body: JSON.stringify({
                    contents,
                    generationConfig
                })
            });
            clearTimeout(timeoutId);

            const data = await upstreamRes.json().catch(() => ({}));

            if (!upstreamRes.ok) {
                lastStatus = upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502;
                lastErrorMessage = data?.error?.message || `Gemini API HTTP ${upstreamRes.status}`;

                // Stop retrying fallback models if server key itself is invalid/unauthorized
                if (upstreamRes.status === 401 || upstreamRes.status === 403) {
                    return res.status(upstreamRes.status).json({
                        error: { message: lastErrorMessage }
                    });
                }
                continue;
            }

            const text = extractTextFromCandidate(data);
            if (!text) {
                lastStatus = 502;
                lastErrorMessage = 'Không nhận được nội dung văn bản từ phản hồi của Gemini.';
                continue;
            }

            return res.status(200).json({
                text,
                model,
                candidates: data.candidates
            });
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

    return res.status(lastStatus).json({
        error: { message: lastErrorMessage }
    });
};
