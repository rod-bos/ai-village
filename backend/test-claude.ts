import 'dotenv/config';
import Anthropic from '@anthropic-ai/sdk';

const MODELS = [
  'claude-sonnet-4-20250514',
  'claude-3-5-sonnet-20241022',
  'claude-3-5-sonnet-20240620',
  'claude-3-5-haiku-20241022',
  'claude-3-haiku-20240307',
];

async function test() {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

  console.log('API Key starts with:', process.env.ANTHROPIC_API_KEY?.substring(0, 12) + '...');
  console.log('');

  for (const model of MODELS) {
    console.log(`--- ${model} ---`);
    try {
      const res = await client.messages.create({
        model,
        max_tokens: 10,
        messages: [{ role: 'user', content: 'Say hi.' }],
      });
      const text = res.content[0];
      console.log(`✅ Success:`, text);
    } catch (err: any) {
      console.log(`❌ ${err.status} — ${err.error?.error?.type}: ${err.error?.error?.message}`);
    }
    console.log('');
  }
}

test();