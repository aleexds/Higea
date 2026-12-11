'use strict';

const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');

// Voz masculina neutral en español de Cartesia (configurable vía CARTESIA_VOICE_ID en .env)
const DEFAULT_CARTESIA_VOICE_ID = '5c5ad5e7-1020-476b-8b91-fdcbe9cc313c';
// Voz masculina neutral y natural de Microsoft Edge TTS (respaldo automático gratuito)
const DEFAULT_EDGE_MALE_VOICE = 'es-MX-JorgeNeural';

/**
 * Síntesis primaria con Cartesia Sonic (baja latencia, MP3).
 * Lanza error si no hay API key, si se agotaron los créditos o si falla la petición.
 */
async function synthesizeWithCartesia(text) {
  const apiKey = String(process.env.CARTESIA_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('CARTESIA_API_KEY no configurada');
  }

  const voiceId = String(process.env.CARTESIA_VOICE_ID || DEFAULT_CARTESIA_VOICE_ID).trim();
  const rawModel = String(process.env.CARTESIA_MODEL_ID || '').trim();
  const modelId = !rawModel || /^sonic(-2|-english|-multilingual)?$/i.test(rawModel)
    ? 'sonic-latest'
    : rawModel;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const res = await fetch('https://api.cartesia.ai/tts/bytes', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'X-API-Key': apiKey,
        'Cartesia-Version': '2025-04-16',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model_id: modelId,
        transcript: text,
        voice: {
          mode: 'id',
          id: voiceId,
        },
        language: 'es',
        output_format: {
          container: 'mp3',
          bit_rate: 128000,
          sample_rate: 44100,
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Cartesia HTTP ${res.status}: ${errText.slice(0, 140)}`);
    }

    const arrayBuf = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    if (!buffer.length) throw new Error('Cartesia devolvió audio vacío');

    return {
      buffer,
      contentType: 'audio/mpeg',
      provider: 'cartesia',
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Síntesis de respaldo gratuita con Microsoft Edge TTS (voz masculina neutral es-MX-JorgeNeural).
 */
async function synthesizeWithEdgeTts(text) {
  const tts = new MsEdgeTTS();
  const voice = String(process.env.EDGE_TTS_VOICE || DEFAULT_EDGE_MALE_VOICE).trim();
  await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

  const { audioStream } = tts.toStream(text, {
    rate: '-2%',
    pitch: '-2Hz',
  });

  const chunks = [];
  for await (const chunk of audioStream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const buffer = Buffer.concat(chunks);
  if (!buffer.length) {
    throw new Error('Edge TTS devolvió audio vacío');
  }

  return {
    buffer,
    contentType: 'audio/mpeg',
    provider: 'edge-tts',
  };
}

/**
 * Genera audio MP3 para Teles:
 * 1) Intenta Cartesia Sonic si hay API key y créditos.
 * 2) Si falla o no hay créditos, cae automáticamente a Edge TTS (voz masculina neutral).
 */
async function synthesizeTelesSpeech(text) {
  const cleanText = String(text || '').trim();
  if (!cleanText) {
    throw new Error('Texto vacío para síntesis de voz.');
  }

  try {
    return await synthesizeWithCartesia(cleanText);
  } catch (cartesiaErr) {
    console.warn(`[Teles TTS] Cartesia falló (${cartesiaErr.message}); usando respaldo Edge TTS.`);
    // Fallback automático transparente a Edge TTS
    try {
      return await synthesizeWithEdgeTts(cleanText);
    } catch (edgeErr) {
      throw new Error(`Fallo en Cartesia (${cartesiaErr.message}) y Edge TTS (${edgeErr.message})`);
    }
  }
}

module.exports = { synthesizeTelesSpeech };
