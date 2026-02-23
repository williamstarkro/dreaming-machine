import Anthropic from '@anthropic-ai/sdk';

let client: Anthropic | null = null;

function getClient(): Anthropic {
  if (!client) {
    const apiKey = import.meta.env.VITE_ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error('VITE_ANTHROPIC_API_KEY not set in .env');
    }
    client = new Anthropic({
      apiKey,
      dangerouslyAllowBrowser: true,
    });
  }
  return client;
}

export async function chat(
  system: string,
  userMessage: string,
  maxTokens = 2048,
): Promise<string> {
  const c = getClient();
  const response = await c.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: maxTokens,
    system,
    messages: [{ role: 'user', content: userMessage }],
  });
  const block = response.content[0];
  if (block.type === 'text') return block.text;
  return '';
}

export async function chatJSON<T>(
  system: string,
  userMessage: string,
  maxTokens = 2048,
): Promise<T> {
  const text = await chat(
    system + '\n\nYou MUST respond with valid JSON only. No markdown, no explanation.',
    userMessage,
    maxTokens,
  );
  const cleaned = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
  return JSON.parse(cleaned) as T;
}

export async function* chatStream(
  system: string,
  userMessage: string,
  maxTokens = 2048,
): AsyncGenerator<string> {
  const c = getClient();
  const stream = c.messages.stream({
    model: 'claude-sonnet-4-20250514',
    max_tokens: maxTokens,
    system,
    messages: [{ role: 'user', content: userMessage }],
  });
  for await (const event of stream) {
    if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
      yield event.delta.text;
    }
  }
}

export function hasApiKey(): boolean {
  return !!import.meta.env.VITE_ANTHROPIC_API_KEY;
}
