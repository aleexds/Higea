'use strict';

/**
 * Extrae mimeType y base64 puro de una data URL (data:image/jpeg;base64,...).
 */
function parseDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], base64: match[2] };
}

/**
 * Parsea de forma segura un objeto JSON devuelto por el LLM (incluso si viene envuelto en bloques markdown).
 */
function parseJsonFromLLM(raw) {
  if (!raw) return null;
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    if (typeof raw.text === 'string') return parseJsonFromLLM(raw.text);
    return raw;
  }
  const str = String(raw).trim();
  if (!str) return null;
  const cleaned = str
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Cliente unificado para proveedores de IA (DeepSeek / OpenAI / Gemini) con soporte multimodal
 * (texto + imágenes intraorales/radiológicas), timeout controlado (RNF-06) y fallback estructurado (RNF-08).
 */
async function callLLM({
  systemPrompt,
  userPrompt,
  images = [],
  responseJson = false,
  temperature = 0.2,
  maxTokens = null,
  timeoutMs: customTimeoutMs = null,
  fallbackBuilder,
}) {
  const provider = (process.env.AI_PROVIDER || 'deepseek').toLowerCase();
  const defaultModels = {
    deepseek: 'deepseek-chat',
    openai: 'gpt-4o-mini',
    groq: 'llama-3.3-70b-versatile',
    gemini: 'gemini-2.0-flash',
  };
  const model = process.env.AI_MODEL || defaultModels[provider] || 'deepseek-chat';
  const apiKey =
    process.env.AI_API_KEY ||
    (provider === 'deepseek' ? process.env.DEEPSEEK_API_KEY : null) ||
    (provider === 'groq' ? process.env.GROQ_API_KEY : null) ||
    (provider === 'gemini' ? process.env.GEMINI_API_KEY : null) ||
    (provider === 'openai' ? process.env.OPENAI_API_KEY : null);
  const timeoutMs = Number(customTimeoutMs || process.env.AI_TIMEOUT_MS) || 20000;

  // Helper para intentar respaldo automático en Groq (gratis y ultrarrápido) o Gemini si el proveedor principal falla
  const trySecondaryProviders = async () => {
    const groqKey = process.env.GROQ_API_KEY;
    if (groqKey && provider !== 'groq') {
      try {
        const groqModel = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
        const gBody = {
          model: groqModel,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature,
        };
        if (maxTokens) gBody.max_tokens = maxTokens;
        if (responseJson) gBody.response_format = { type: 'json_object' };
        const gResp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify(gBody),
        });
        if (gResp.ok) {
          const gData = await gResp.json();
          const gText = gData.choices?.[0]?.message?.content || '';
          if (gText) return { provider: 'groq', model: groqModel, content: { text: gText }, usedFallback: false };
        }
      } catch (e) {
        console.error('[Higea LLM] Respaldo Groq falló:', e.message);
      }
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    if (geminiKey && provider !== 'gemini') {
      try {
        const gemModel = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
        const gemUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(gemModel)}:generateContent?key=${encodeURIComponent(geminiKey)}`;
        const gemResp = await fetch(gemUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: { temperature, ...(responseJson ? { responseMimeType: 'application/json' } : {}) },
          }),
        });
        if (gemResp.ok) {
          const gemData = await gemResp.json();
          const gemText = gemData.candidates?.[0]?.content?.parts?.[0]?.text || '';
          if (gemText) return { provider: 'gemini', model: gemModel, content: { text: gemText }, usedFallback: false };
        }
      } catch (e) {
        console.error('[Higea LLM] Respaldo Gemini falló:', e.message);
      }
    }
    return null;
  };

  if (!apiKey || provider === 'mock') {
    const secondary = await trySecondaryProviders();
    if (secondary) return secondary;

    const fallback =
      typeof fallbackBuilder === 'function'
        ? fallbackBuilder()
        : { summary: 'Respuesta generada en modo clínico local.' };
    return {
      provider: 'local-clinical-engine',
      model: 'higea-deterministic-v1',
      content: fallback,
      usedFallback: true,
    };
  }

  const validImages = (Array.isArray(images) ? images : [])
    .map((img) => ({
      view_type: img?.view_type || 'intraoral',
      dataUrl: img?.data_url || img?.dataUrl || null,
      parsed: parseDataUrl(img?.data_url || img?.dataUrl),
    }))
    .filter((item) => item.parsed);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (provider === 'deepseek' || provider === 'openai' || provider === 'groq') {
      const endpoint =
        process.env.AI_BASE_URL ||
        (provider === 'deepseek'
          ? 'https://api.deepseek.com/chat/completions'
          : provider === 'groq'
            ? 'https://api.groq.com/openai/v1/chat/completions'
            : 'https://api.openai.com/v1/chat/completions');

      // OpenAI soporta mensajes multimodales con image_url; DeepSeek/Groq reciben texto estructurado
      const userContent =
        provider === 'openai' && validImages.length > 0
          ? [
              { type: 'text', text: userPrompt },
              ...validImages.map((img) => ({
                type: 'image_url',
                image_url: { url: img.dataUrl, detail: 'high' },
              })),
            ]
          : userPrompt;

      const body = {
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
        temperature,
      };
      if (maxTokens) {
        body.max_tokens = maxTokens;
      }
      if (responseJson && (provider === 'openai' || provider === 'deepseek' || provider === 'groq')) {
        body.response_format = { type: 'json_object' };
      }

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        console.error(`[Higea LLM] ${provider.toUpperCase()} HTTP ${resp.status}:`, errBody.slice(0, 300));
        throw new Error(`${provider.toUpperCase()} HTTP ${resp.status}`);
      }
      const data = await resp.json();
      const text = data.choices?.[0]?.message?.content || '';
      return { provider, model, content: { text }, usedFallback: false };
    }

    // Gemini REST API (soporte nativo multimodal con inline_data + texto)
    const parts = [{ text: userPrompt }];
    validImages.forEach((img) => {
      parts.push({
        inline_data: {
          mime_type: img.parsed.mimeType,
          data: img.parsed.base64,
        },
      });
    });

    const generationConfig = { temperature: 0.15 };
    if (responseJson) {
      generationConfig.responseMimeType = 'application/json';
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts }],
        generationConfig,
      }),
      signal: controller.signal,
    });

    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      console.error(`[Higea LLM] GEMINI HTTP ${resp.status}:`, errBody.slice(0, 300));
      throw new Error(`Gemini HTTP ${resp.status}`);
    }
    const data = await resp.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return { provider, model, content: { text }, usedFallback: false };
  } catch (err) {
    console.error('[Higea LLM] Error en proveedor principal:', provider, err.message);
    const secondary = await trySecondaryProviders();
    if (secondary) return secondary;

    if (typeof fallbackBuilder === 'function') {
      return {
        provider: `${provider}-fallback`,
        model,
        content: fallbackBuilder(),
        usedFallback: true,
        warning: err.name === 'AbortError' ? `Timeout IA (${timeoutMs} ms)` : err.message,
      };
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { callLLM, parseJsonFromLLM };
