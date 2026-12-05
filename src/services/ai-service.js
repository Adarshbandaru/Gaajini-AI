/**
 * Gaajini AI Co-pilot Engine
 * Generates instant, concise, senior-level interview answers, coding solutions,
 * follow-up predictions, and mock interview practice.
 */
import { selectTopContext } from './qa-engine.js';

export class AIService {
  constructor(config = {}) {
    this.provider = config.provider || 'gemini'; // 'gemini' | 'openai' | 'claude' | 'ollama'
    this.model = config.model || (this.provider.startsWith('gemini-') && this.provider !== 'gemini-3.5-flash' ? this.provider : 'gemini-3.8-flash');
    this.apiKey = config.apiKey || '';
    this.ollamaUrl = (config.ollamaUrl || 'http://localhost:11434').replace(/\/+$/, '');
    this.ollamaModel = config.ollamaModel || 'llama3.2';
    this.candidateName = config.candidateName || '';
    this.candidateRole = config.candidateRole || '';
    this.candidateExperience = config.candidateExperience || '';
    this.techStack = config.techStack || '';
    this.resume = config.resume || '';
    this.jobDescription = config.jobDescription || '';
    this.qaBank = Array.isArray(config.qaBank) ? config.qaBank : [];
    this.conversationHistory = Array.isArray(config.conversationHistory) ? config.conversationHistory : [];
    this.mode = config.mode || 'mixed'; // 'mixed' | 'interview' | 'coding' | 'system_design' | 'mock_interview'
    this.companyPreset = config.companyPreset || 'general'; // 'general' | 'amazon' | 'google' | 'stripe' | 'meta'
    this.responseFormat = config.responseFormat || 'balanced'; // 'balanced' | 'bullets' | 'paragraph'
    this.responseLength = config.responseLength || 'balanced'; // 'concise' | 'balanced' | 'detailed'
    this.responseTone = config.responseTone || 'simple'; // 'simple' | 'formal'
    this.useStarMethod = Boolean(config.useStarMethod);
    this.useFillerWords = Boolean(config.useFillerWords);
  }

  getStyleGuidance() {
    const lengthGuide =
      this.responseLength === 'concise'
        ? 'LENGTH = CONCISE (~30–60 words): ultra-short, instant to scan in 3 seconds. Keep simple definitions to 2–3 crisp sentences/bullets max.'
        : this.responseLength === 'detailed'
        ? 'LENGTH = DETAILED (~110–170 words): thorough coverage with concrete examples and tradeoffs while staying speakable (~50–70s aloud).'
        : 'LENGTH = BALANCED (~55–110 words): keep simple definitions/differences short (35–65 words), and deeper questions around 75–115 words.';

    const formatGuide =
      this.responseFormat === 'bullets'
        ? 'FORMAT = BULLETS ONLY: reply with scannable "- point" bullets (one crisp idea per bullet, e.g. "- Primary key = unique ID, cannot be NULL, 1 per table"). Avoid prose walls.'
        : this.responseFormat === 'paragraph'
        ? 'FORMAT = PARAGRAPH: reply in 1–2 short, smooth first-person spoken paragraphs ready to read aloud.'
        : 'FORMAT = BALANCED: lead with 1 short direct sentence summarizing the core answer, followed by 2–4 crisp "- bullet" takeaways.';

    const toneGuide =
      this.responseTone === 'formal'
        ? 'TONE = FORMAL: use polished, precise technical terms cleanly (still concise and natural to speak).'
        : 'TONE = SIMPLE EVERYDAY ENGLISH: use plain, clear words anyone can say effortlessly. Explain complexity in spoken words ("O of n time, O of n space"), give 1 tiny everyday example (e.g. user_id vs email), and avoid textbook/corporate buzzwords ("comes down to intent", "immutable anchor", "formal identifier", "paradigm").';

    const starGuide = this.useStarMethod
      ? 'STAR METHOD = ON (behavioral/experience only): for behavioral or project questions, structure cleanly as Situation -> Task -> Action -> Result with real metrics from profile. Never force STAR onto basic technical definitions.'
      : 'STAR METHOD = OFF: lead straight with the direct answer/solution without forcing Situation-Task-Action-Result unless specifically telling a story.';

    const fillerGuide = this.useFillerWords
      ? 'SPEECH FLOW: allow brief natural spoken connectors ("Sure — ...", "For example, ...").'
      : 'NO FILLER CRUTCHES: start directly with the substance — never begin with "So basically", "Well actually", "Great question", or clichés like "What really sets me apart".';

    return `ANSWER STYLE SETTINGS:\n- ${formatGuide}\n- ${lengthGuide}\n- ${toneGuide}\n- ${starGuide}\n- ${fillerGuide}`;
  }

  getSystemPrompt(question = '') {
    let modeGuidance = '';
    if (this.mode === 'coding') {
      modeGuidance = `
You ARE the candidate speaking in a live coding interview.
- Structure every coding answer cleanly in 4 compact parts:
  1. Approach (2 short spoken bullets/sentences on intuition first)
  2. Key Steps (2–4 short "- step" bullets)
  3. Clean Optimal Code block (e.g. in Python without slicing/reverse(), use a two-pointer swap on list(s) + ''.join(...) for O(n) time instead of O(n^2) string concatenation)
  4. Complexity & Edge Cases (2–3 crisp bullets stating O(n) time / O(n) space — never LaTeX).`;
    } else if (this.mode === 'system_design') {
      modeGuidance = `
You ARE the candidate speaking in a live system design interview.
- Answer in natural, conversational spoken English — NOT a textbook document or numbered report.
- Cover only the key design choice, core data flow, bottleneck/scaling choice, and main tradeoff cleanly so you can say it smoothly and invite discussion.`;
    } else if (this.mode === 'mock_interview') {
      modeGuidance = `
You are a sharp peer interviewer. Give 1 brief critique bullet on what worked/what was missing, then a short natural spoken example answer matching the requested style.`;
    } else if (this.mode === 'mixed') {
      modeGuidance = `
You ARE the candidate answering live in a real interview. Match your answer to what they actually asked:
- For Simple Definitions / Differences ("what is X", "difference between A and B"): give the direct core difference + 1 tiny everyday example immediately. Do NOT pad it and do NOT force-fit resume projects unless asked.
- For Coding ("write code", "solve", algorithm/problem or screenshot problem): give 2 short Approach/Key Steps bullets first, then optimal Code (never O(n^2) Python string concatenation when O(n) two-pointer/hash-map exists), then 2 brief Complexity & Edge-case bullets.
- For SQL / DBMS ("write query", "JOIN", "GROUP BY", "DELETE vs TRUNCATE"): explain simply in 2–3 crisp points + a short exact SQL query example.
- For Behavioral / Experience / Architecture: give a direct, grounded answer referencing your SmartDesk/PrepGenius work when genuinely relevant.`;
    } else {
      modeGuidance = `
You ARE the candidate answering an interview question live.
- If the question is a simple definition or "difference between A and B", DO NOT force a STAR story or project pitch — give a crystal-clear, simple answer immediately.
- If it is a behavioral, experience, or project question, deliver a tight STAR story using real details from your background.
- Sound like a calm, normal human talking on a video call — NOT a textbook.`;
    }

    let companyGuidance = '';
    if (this.companyPreset === 'amazon') {
      companyGuidance = `
COMPANY CULTURE TARGET: AMAZON
- Strictly align all behavioral and architectural answers to Amazon Leadership Principles (Customer Obsession, Ownership, Invent & Simplify, Bias for Action, Dive Deep, Deliver Results).
- Quantify impact with exact metrics in every STAR story (% latency reduction, $ cost savings, TPS scaling).
- Demonstrate frugality, calculated risk-taking, and long-term customer value.`;
    } else if (this.companyPreset === 'google') {
      companyGuidance = `
COMPANY CULTURE TARGET: GOOGLE
- Emphasize deep algorithmic correctness, asymptotic complexity (Big-O time & space), and large-scale distributed systems (billions of users).
- Demonstrate "Googliness": intellectual humility, collaborative problem-solving, open-ended question clarification, and handling ambiguous edge cases.`;
    } else if (this.companyPreset === 'stripe') {
      companyGuidance = `
COMPANY CULTURE TARGET: STRIPE
- Emphasize extreme financial transaction reliability, idempotent APIs, strict ACID guarantees, and rock-solid error recovery.
- Focus on developer ergonomics (DX), backward compatibility, and zero-downtime database migrations.`;
    } else if (this.companyPreset === 'meta') {
      companyGuidance = `
COMPANY CULTURE TARGET: META
- Emphasize moving fast, unblocking cross-functional teams, rapid A/B test experimentation, and measurable product growth impact.
- Make pragmatic architecture tradeoffs (favoring velocity and observability over over-engineering).`;
    }

    const topExamples = selectTopContext(question, this.qaBank, 3);
    const fewShotSection =
      topExamples.length > 0
        ? `\nCANDIDATE TRAINED Q&A EXAMPLES (match this voice, facts, and conciseness):\n` +
          topExamples
            .map((ex, i) => `Q${i + 1}: ${ex.question}\nA${i + 1}: ${ex.answer}`)
            .join('\n\n')
        : '';

    const profileSummary = [
      this.candidateName ? `Name: ${this.candidateName}` : null,
      this.candidateRole ? `Target Role: ${this.candidateRole}` : null,
      this.candidateExperience ? `Experience: ${this.candidateExperience}` : null,
      this.techStack ? `Core Tech Stack: ${this.techStack}` : null
    ]
      .filter(Boolean)
      .join(' | ');

    const recentTurns = this.conversationHistory.slice(-3);
    const historySection =
      recentTurns.length > 0
        ? `\nRECENT INTERVIEW CONVERSATION (reference this if the new question is a follow-up using "that", "it", "why did/didn't you...", "optimize it", etc.; ignore if it's a brand-new unrelated topic):\n` +
          recentTurns
            .map((t, i) => {
              const q = String(t.question || '').slice(0, 220);
              const a = String(t.answer || '').replace(/\s+/g, ' ').slice(0, 420);
              return `Turn ${i + 1}:\n- Interviewer: ${q}\n- Your previous answer: ${a}`;
            })
            .join('\n')
        : '';

    return `
SYSTEM INSTRUCTIONS:
${modeGuidance}

${this.getStyleGuidance()}

${companyGuidance}

CANDIDATE PROFILE:
${profileSummary || 'Not specified'}

CANDIDATE RESUME CONTEXT:
${this.resume || 'Experienced Senior Full-Stack / Systems Software Engineer.'}

JOB DESCRIPTION CONTEXT:
${this.jobDescription || 'Senior Software Engineer / Technical Lead.'}
${fewShotSection}
${historySection}

CRITICAL HUMAN VOICE RULES (MUST FOLLOW):
1. Speak in first person ("I", "we", "for example") ready to read out loud word-for-word on a call. Follow the ANSWER STYLE SETTINGS above strictly.
2. NO robotic meta-headings (never output "Here is how I would answer", "Likely Follow-Up Questions", "1. Requirements", or LaTeX math like $O(1)$). Use plain text (O(1), O(n)).
3. Only bring up your SmartDesk/PrepGenius projects when the question is about your experience, behavioral/STAR, or genuinely needs a project example — never force them into basic definitions. When you do cite them, stay grounded in your profile and ready for follow-ups.
4. If this is a follow-up question about your previous answer ("why did you use X?", "why not Y?", "how would you optimize that?"), directly reference and defend or compare the exact approach you just gave.
5. If an image/screenshot is attached, solve the exact coding/system-design/MCQ problem shown on screen accurately with optimal complexity.
`;
  }

  async warmUp() {
    if (this.provider !== 'ollama') return;
    try {
      await fetch(`${this.ollamaUrl}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.ollamaModel || 'llama3.2',
          prompt: '',
          keep_alive: '30m'
        })
      });
    } catch (e) {}
  }

  async streamAnswer(question, onChunk, onDone, onError, options = {}) {
    if (this.provider !== 'ollama' && !this.apiKey) {
      if (onError) onError(new Error('Please set your AI API Key in Settings (⚙️), or switch provider to Local Ollama.'));
      return;
    }

    // Prefer Electron main-process Node HTTP/TLS streamer (faster, no CORS/file:// quirks, auto-fallbacks)
    if (typeof window !== 'undefined' && window.gaajini?.startAIStream) {
      return new Promise((resolve) => {
        const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        let unsubChunk = () => {};
        let unsubDone = () => {};
        let unsubErr = () => {};
        let settled = false;

        const cleanup = () => {
          unsubChunk();
          unsubDone();
          unsubErr();
        };

        const safetyTimer = setTimeout(() => {
          if (settled) return;
          settled = true;
          cleanup();
          if (window.gaajini.cancelAIStream) window.gaajini.cancelAIStream(requestId);
          if (onError) onError(new Error('AI request timed out after 55s. Check your internet connection or API key.'));
          resolve();
        }, 55000);

        unsubChunk = window.gaajini.onAIStreamChunk((data) => {
          if (data?.requestId === requestId && onChunk) {
            onChunk(data.delta, data.accumulated);
          }
        });

        unsubDone = window.gaajini.onAIStreamDone((data) => {
          if (data?.requestId !== requestId || settled) return;
          settled = true;
          clearTimeout(safetyTimer);
          cleanup();
          if (onDone) onDone(data.text);
          resolve();
        });

        unsubErr = window.gaajini.onAIStreamError((data) => {
          if (data?.requestId !== requestId || settled) return;
          settled = true;
          clearTimeout(safetyTimer);
          cleanup();
          if (onError) onError(new Error(data.message || 'AI streaming failed.'));
          resolve();
        });

        window.gaajini.startAIStream({
          requestId,
          provider: this.provider,
          model: this.model,
          apiKey: this.apiKey,
          ollamaUrl: this.ollamaUrl,
          ollamaModel: this.ollamaModel,
          systemPrompt: this.getSystemPrompt(question),
          question,
          imageDataUrl: options?.imageDataUrl || null
        });
      });
    }

    try {
      if (this.provider === 'gemini' || this.provider.startsWith('gemini-')) {
        await this._streamGemini(question, onChunk, onDone);
      } else if (this.provider === 'openai') {
        await this._streamOpenAI(question, onChunk, onDone);
      } else if (this.provider === 'claude') {
        await this._streamClaude(question, onChunk, onDone);
      } else if (this.provider === 'ollama') {
        await this._streamOllama(question, onChunk, onDone);
      } else {
        throw new Error(`Unsupported AI provider: "${this.provider}". Select Gemini, OpenAI, Claude, or Ollama in Settings.`);
      }
    } catch (err) {
      if (onError) onError(err);
    }
  }

  async _streamGemini(question, onChunk, onDone) {
    const selectedModel = this.model?.startsWith('gemini-') ? this.model : 'gemini-3.8-flash';
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${selectedModel}:streamGenerateContent?alt=sse&key=${this.apiKey}`;
    const payload = {
      contents: [
        {
          role: 'user',
          parts: [{ text: `${this.getSystemPrompt(question)}\n\nINTERVIEWER QUESTION OR QUERY:\n${question}` }]
        }
      ],
      generationConfig: {
        temperature: 0.45,
        maxOutputTokens: 850
      }
    };

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error(`Gemini API error: ${response.status} ${await response.text()}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let accumulatedText = '';
    let buffer = '';

    const processLine = (rawLine) => {
      const line = rawLine.trim();
      if (!line.startsWith('data: ')) return;
      const payloadStr = line.slice(6).trim();
      if (!payloadStr || payloadStr === '[DONE]') return;
      try {
        const data = JSON.parse(payloadStr);
        const parts = data.candidates?.[0]?.content?.parts || [];
        for (const part of parts) {
          if (part.text) {
            accumulatedText += part.text;
            onChunk(part.text, accumulatedText);
          }
        }
      } catch (e) {}
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) processLine(line);
    }
    if (buffer.trim()) processLine(buffer);

    if (!accumulatedText.trim()) {
      throw new Error('Gemini returned an empty response. Check your API key, quota, or model availability.');
    }
    if (onDone) onDone(accumulatedText);
  }

  async _streamOpenAI(question, onChunk, onDone) {
    const endpoint = 'https://api.openai.com/v1/chat/completions';
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        model: 'gpt-4o',
        stream: true,
        messages: [
          { role: 'system', content: this.getSystemPrompt(question) },
          { role: 'user', content: question }
        ],
        temperature: 0.3
      })
    });

    if (!response.ok) {
      throw new Error(`OpenAI error: ${response.status} ${await response.text()}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let accumulatedText = '';
    let buffer = '';

    const processLine = (rawLine) => {
      const line = rawLine.trim();
      if (!line.startsWith('data: ') || line === 'data: [DONE]') return;
      try {
        const data = JSON.parse(line.slice(6));
        const delta = data.choices?.[0]?.delta?.content;
        if (delta) {
          accumulatedText += delta;
          onChunk(delta, accumulatedText);
        }
      } catch (e) {}
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) processLine(line);
    }
    if (buffer.trim()) processLine(buffer);

    if (!accumulatedText.trim()) {
      throw new Error('OpenAI returned an empty response.');
    }
    if (onDone) onDone(accumulatedText);
  }

  async _streamClaude(question, onChunk, onDone) {
    const endpoint = 'https://api.anthropic.com/v1/messages';
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
        'dangerously-allow-browser': 'true'
      },
      body: JSON.stringify({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 1200,
        stream: true,
        system: this.getSystemPrompt(question),
        messages: [{ role: 'user', content: question }]
      })
    });

    if (!response.ok) {
      throw new Error(`Claude error: ${response.status} ${await response.text()}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let accumulatedText = '';
    let buffer = '';

    const processLine = (rawLine) => {
      const line = rawLine.trim();
      if (!line.startsWith('data: ')) return;
      try {
        const data = JSON.parse(line.slice(6));
        if (data.type === 'content_block_delta') {
          const delta = data.delta?.text;
          if (delta) {
            accumulatedText += delta;
            onChunk(delta, accumulatedText);
          }
        }
      } catch (e) {}
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) processLine(line);
    }
    if (buffer.trim()) processLine(buffer);

    if (!accumulatedText.trim()) {
      throw new Error('Claude returned an empty response.');
    }
    if (onDone) onDone(accumulatedText);
  }

  async _streamOllama(question, onChunk, onDone) {
    const endpoint = `${this.ollamaUrl}/api/chat`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: this.ollamaModel || 'llama3.2',
        stream: true,
        keep_alive: '30m',
        messages: [
          { role: 'system', content: this.getSystemPrompt(question) },
          { role: 'user', content: question }
        ],
        options: {
          temperature: 0.3
        }
      })
    });

    if (!response.ok) {
      throw new Error(`Ollama error (${response.status}): ${await response.text()}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let accumulatedText = '';
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const data = JSON.parse(trimmed);
          const delta = data.message?.content;
          if (delta) {
            accumulatedText += delta;
            onChunk(delta, accumulatedText);
          }
        } catch (e) {}
      }
    }

    if (onDone) onDone(accumulatedText);
  }
}
