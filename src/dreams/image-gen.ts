import type { DreamNarrative } from '../shared/types';
import { events } from '../shared/events';

/**
 * Generate dream images using Gemini image generation or fallback
 */
export async function generateDreamImages(
  narrative: DreamNarrative,
  maxImages: number = 2,
): Promise<string[]> {
  const prompts = narrative.imagePrompts.slice(0, maxImages);
  if (prompts.length === 0) return [];

  const geminiKey = import.meta.env.VITE_GEMINI_API_KEY;

  if (!geminiKey) {
    console.log('[ImageGen] No Gemini API key, using procedural visuals only');
    return [];
  }

  const urls: string[] = [];
  for (const prompt of prompts) {
    try {
      const url = await generateWithGemini(prompt, geminiKey);
      if (url) {
        urls.push(url);
        events.emit('dream:image', { url, prompt });
      }
    } catch (e) {
      console.error('[ImageGen] Failed:', e);
    }
  }

  return urls;
}

// Try models in order of preference
const IMAGE_MODELS = [
  'gemini-2.0-flash-exp-image-generation',
  'gemini-2.5-flash-image',
  'gemini-3-pro-image-preview',
];

async function generateWithGemini(prompt: string, apiKey: string): Promise<string | null> {
  for (const model of IMAGE_MODELS) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `Generate an image: ${prompt}` }] }],
          generationConfig: {
            responseModalities: ['IMAGE', 'TEXT'],
          },
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => null);
        const errMsg = errData?.error?.message || `HTTP ${response.status}`;
        // If quota exceeded, try next model
        if (response.status === 429 || errMsg.includes('quota')) {
          console.warn(`[ImageGen] ${model} quota exceeded, trying next model...`);
          continue;
        }
        console.error(`[ImageGen] ${model} error:`, errMsg);
        continue;
      }

      const data = await response.json();
      const candidates = data.candidates || [];

      for (const candidate of candidates) {
        const parts = candidate.content?.parts || [];
        for (const part of parts) {
          if (part.inlineData) {
            // Convert base64 to blob URL for Three.js texture loading
            const { mimeType, data: base64 } = part.inlineData;
            const blob = base64ToBlob(base64, mimeType);
            const blobUrl = URL.createObjectURL(blob);
            console.log(`[ImageGen] Generated image via ${model}`);
            return blobUrl;
          }
        }
      }

      console.warn(`[ImageGen] ${model} returned no image data`);
    } catch (e) {
      console.error(`[ImageGen] ${model} request failed:`, e);
    }
  }

  return null;
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const byteChars = atob(base64);
  const byteArray = new Uint8Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    byteArray[i] = byteChars.charCodeAt(i);
  }
  return new Blob([byteArray], { type: mimeType });
}
