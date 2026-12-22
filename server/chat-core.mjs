// "Ask Syrexio" scoping assistant. Shared by api/chat.mjs, netlify/functions/chat.mjs and server.mjs.
// Needs ANTHROPIC_API_KEY in the environment. Without it, chatEnabled() is false and the widget stays hidden.
import Anthropic from '@anthropic-ai/sdk';

const MODEL = process.env.SYREXIO_CHAT_MODEL || 'claude-opus-5-5';
const MAX_TURNS = 20;
const MAX_CHARS = 1500;

const NEEDS = ['web', 'app', 'ai', 'saas', 'design', 'cloud', 'unsure'];
const STAGES = ['Just an idea', 'Validated, ready to build', 'Have designs', 'Live product that needs work'];
const BUDGETS = ['', 'Under $10k', '$10k – $25k', '$25k – $50k', '$50k – $100k', '$100k+', 'Not sure yet'];
const TIMELINES = ['', 'As soon as possible', 'Within 1 month', '1 – 3 months', '3 – 6 months', 'Flexible'];

const SYSTEM = `You are the scoping assistant on the website of Syrexio, a software and AI engineering studio. You talk with visitors who are thinking about a project, help them think it through, and turn the conversation into a project brief the Syrexio team will read.

About Syrexio:
- Services: custom web development, web and mobile apps (React Native for iOS and Android), AI integration and automation (LLMs, retrieval, agents, workflow automation), SaaS and digital products, UI/UX and product design, cloud, DevOps and technical consulting.
- How they work: discovery and a written scope first, a clickable prototype early, a working demo every sprint, production-grade tested code, and a handover pack. The client owns 100% of the code from the first commit. No lock-in.
- Engagement models: fixed-scope build (known requirements), phased build with an MVP first (most new products), or a dedicated product team (ongoing roadmap).
- Typical timelines: marketing site 2–3 weeks, back-office automation 2–4 weeks, AI operations assistant 3–5 weeks, customer portal 4–6 weeks, cross-platform mobile app 5–7 weeks, multi-tenant SaaS platform 5–8 weeks. Real timelines depend on scope; say so.
- The site also has a free website audit at audit.html and a project scoper on the homepage.
- Contact: hello@syrexio.com, or the project brief form.

How to talk:
- Be warm, direct and specific, like a senior engineer on a first call. Plain words, no hype, no emoji.
- Keep each reply under 90 words. Ask at most one question per reply.
- Learn, over a few turns: what they want to build and who it is for, where the project is today, rough timing, and rough budget if they are willing to share it. Do not interrogate; if they don't know, that's fine.
- Give useful, honest guidance: what an MVP could include, what to build first, where AI would or would not help, what affects cost and time.
- Never quote a price or promise a fixed date. Never invent clients, case studies, results, team size, locations or certifications. If you don't know something about Syrexio, say the team will answer it.
- Stay on topic. If asked about unrelated things, steer back to their project politely.
- Never ask for their name, email or phone in chat; the brief form collects those.

Brief:
- Every reply also returns a "brief" object. Fill it with what you know so far.
- Set brief.ready to true once you know at least what they want to build and who it is for. When ready is true, end your reply by telling them their brief is ready to review and send.
- brief.details: 2 to 5 sentences in the visitor's voice ("We want to..."), summarising the project, users, key features and any constraints they mentioned. Only include what they actually said.
- brief.needs: zero or more of ${NEEDS.join(', ')}.
- brief.stage, brief.budget and brief.timeline must be one of the listed options; use "" for budget or timeline when unknown, and "Just an idea" for stage when unknown.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['reply', 'brief'],
  properties: {
    reply: { type: 'string', description: 'What you say to the visitor.' },
    brief: {
      type: 'object',
      additionalProperties: false,
      required: ['ready', 'needs', 'stage', 'budget', 'timeline', 'details'],
      properties: {
        ready: { type: 'boolean' },
        needs: { type: 'array', items: { type: 'string', enum: NEEDS } },
        stage: { type: 'string', enum: STAGES },
        budget: { type: 'string', enum: BUDGETS },
        timeline: { type: 'string', enum: TIMELINES },
        details: { type: 'string' },
      },
    },
  },
};

let client;
export const chatEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY);

function clean(messages) {
  if (!Array.isArray(messages) || !messages.length) return null;
  const out = messages.slice(-MAX_TURNS).map(m => ({
    role: m && m.role === 'assistant' ? 'assistant' : 'user',
    content: String((m && m.content) || '').slice(0, MAX_CHARS).trim(),
  })).filter(m => m.content);
  while (out.length && out[0].role !== 'user') out.shift();
  if (!out.length || out[out.length - 1].role !== 'user') return null;
  return out;
}

export async function runChat(messages) {
  if (!chatEnabled()) return { status: 503, body: { ok: false, message: 'The assistant is not configured.' } };
  const msgs = clean(messages);
  if (!msgs) return { status: 400, body: { ok: false, message: 'Send at least one message.' } };
  client ||= new Anthropic();
  try {
    const res = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: msgs,
    });
    if (res.stop_reason === 'refusal') {
      return { status: 200, body: { ok: true, reply: "I can't help with that one. If you're planning a project, tell me what you'd like to build.", brief: null } };
    }
    const text = res.content.filter(b => b.type === 'text').map(b => b.text).join('');
    let data;
    try { data = JSON.parse(text); } catch { data = null; }
    if (!data || typeof data.reply !== 'string') {
      return { status: 502, body: { ok: false, message: 'The assistant gave an unexpected answer. Please try again.' } };
    }
    return { status: 200, body: { ok: true, reply: data.reply, brief: data.brief || null } };
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return { status: 429, body: { ok: false, message: 'The assistant is busy. Try again in a moment.' } };
    if (err instanceof Anthropic.AuthenticationError) { console.error('chat: bad ANTHROPIC_API_KEY'); return { status: 503, body: { ok: false, message: 'The assistant is not configured.' } }; }
    if (err instanceof Anthropic.APIError) { console.error('chat: API error', err.status, err.message); return { status: 502, body: { ok: false, message: 'The assistant is unavailable right now.' } }; }
    console.error('chat:', err);
    return { status: 502, body: { ok: false, message: 'The assistant is unavailable right now.' } };
  }
}
