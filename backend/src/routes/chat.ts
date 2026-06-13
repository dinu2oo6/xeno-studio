import { Router, Request, Response } from 'express';
import Groq from 'groq-sdk';
import type { CompletionCreateParams } from 'groq-sdk/resources/chat/completions';
import { tools } from '../ai/tools';
import { SYSTEM_PROMPT } from '../ai/prompt';
import { executeTool } from '../ai/executor';
import { buildMemoryContext } from '../services/memory';

const router = Router();
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

type Message = CompletionCreateParams.Message;

interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

router.post('/', async (req: Request, res: Response) => {
  const { messages }: { messages: ChatMessage[] } = req.body;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const send = (data: object) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  try {
    // Inject brand voice + recent learnings so the agent stays on-brand and remembers
    // what worked. Memory failures must not break chat — fall back to the base prompt.
    let memory = '';
    try { memory = await buildMemoryContext(); } catch { /* non-fatal */ }

    const history: Message[] = [
      { role: 'system', content: SYSTEM_PROMPT + memory },
      ...messages.map(m => ({ role: m.role, content: m.content } as Message)),
    ];

    // Agentic loop — handles chained tool calls
    for (let turn = 0; turn < 5; turn++) {
      // groq-sdk types are wrong here: the API requires the string 'auto'/'none', not an object
      const complete = (toolChoice: 'auto' | 'none') => groq.chat.completions.create({
        model: 'llama-3.3-70b-versatile',
        messages: history,
        tools,
        tool_choice: toolChoice as unknown as CompletionCreateParams.ToolChoice,
        max_tokens: 1024,
        stream: false,
      });

      let response;
      try {
        response = await complete('auto');
      } catch (err) {
        // Llama occasionally emits malformed tool-call syntax; retry forcing a text answer
        if (err instanceof Error && err.message.includes('tool_use_failed')) {
          response = await complete('none');
        } else {
          throw err;
        }
      }

      const choice = response.choices[0];
      const msg = choice.message;

      // Push as assistant message
      const assistantMsg: Message = {
        role: 'assistant',
        content: msg.content ?? '',
        tool_calls: msg.tool_calls as Message['tool_calls'],
      };
      history.push(assistantMsg);

      if (msg.tool_calls?.length) {
        for (const tc of msg.tool_calls) {
          const fn = tc.function;
          if (!fn) continue;
          const fnName = fn.name ?? '';
          let fnArgs: Record<string, unknown> = {};
          try { fnArgs = JSON.parse(fn.arguments ?? '{}'); } catch {}

          send({ type: 'tool_call', name: fnName, args: fnArgs });

          const result = await executeTool(fnName, fnArgs);
          send({ type: 'tool_result', name: fnName, result });

          history.push({
            role: 'tool',
            tool_call_id: tc.id ?? fnName,
            content: JSON.stringify(result),
          } as Message);
        }
        continue;
      }

      // Stream final text word by word for typing effect
      if (msg.content) {
        const words = msg.content.split(' ');
        for (const word of words) {
          send({ type: 'text', delta: word + ' ' });
          await new Promise(r => setTimeout(r, 25));
        }
      }

      send({ type: 'done' });
      res.end();
      return;
    }

    send({ type: 'done' });
    res.end();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    send({ type: 'error', message });
    res.end();
  }
});

export default router;
