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
    this.codingLanguage = config.codingLanguage || 'Auto'; // 'Auto' | 'Python' | 'Java' | 'C++' | 'JavaScript' | 'TypeScript' | 'C#' | 'Go' | 'SQL'
    this.useStarMethod = Boolean(config.useStarMethod);
    this.useFillerWords = Boolean(config.useFillerWords);
  }

  getMaxOutputTokens() {
    if (this.responseLength === 'concise') return 340;
    if (this.responseLength === 'detailed') return 900;
    return 580;
  }

  _needsProfileContext(question = '') {
    if (!question) return true;
    return /\b(you|your|yourself|introduce|intro|project|projects|smartdesk|prepgenius|experience|intern|work|team|challenge|conflict|strength|weakness|tell me about|why (this|our|do you|should we)|company|role|resume|you built|you created|star|background|career|goal)\b/i.test(
      question
    );
  }

  _isFollowUpQuestion(question = '') {
    if (!question || this.conversationHistory.length === 0) return false;
    return /\b(that|it|this|those|above|previous|why did|why didn't|why don't|why not|how would|optimize|instead|simpler|shorter|example|bullets|follow|else|more|explain)\b/i.test(
      question
    );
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

    const langGuide =
      this.codingLanguage && this.codingLanguage !== 'Auto'
        ? `CODE LANGUAGE = ${this.codingLanguage} (unless a screen problem/editor already shows starter code or a selected language — always match the pre-existing screen language first; otherwise strictly write code in ${this.codingLanguage}).`
        : 'CODE LANGUAGE = AUTO: match the language/starter code shown on screen or named in the question (or Java/Python/SQL if unspecified).';

    return `STYLE:\n- ${formatGuide}\n- ${lengthGuide}\n- ${toneGuide}\n- ${langGuide}\n- ${starGuide}\n- ${fillerGuide}`;
  }

  getSystemPrompt(question = '') {
    const modeGuidance = `You ARE the candidate answering live in an interview. Adapt automatically to the question:
- Simple Definitions / Differences ("what is X", "A vs B"): give the direct core difference + 1 tiny example immediately. Never pad or force resume projects.
- Coding / Algorithms / Screen Problem: give 2 short Approach/Key Steps bullets, clean optimal code in the requested CODE LANGUAGE (optimal Time/Space, never O(n^2) loops when O(n) exists), and 2 brief Complexity/Edge-case bullets.
- SQL / DBMS ("write query", "JOIN", "GROUP BY", "DELETE vs TRUNCATE"): explain simply in 2–3 crisp points + a short exact SQL query.
- Behavioral / Experience / System Design: give a grounded, clear answer referencing your own background only when relevant.`;

    let companyGuidance = '';
    if (this.companyPreset === 'amazon') {
      companyGuidance = `\nCOMPANY TARGET: AMAZON (align behavioral answers to Leadership Principles with metrics).`;
    } else if (this.companyPreset === 'google') {
      companyGuidance = `\nCOMPANY TARGET: GOOGLE (emphasize optimal Big-O complexity, edge cases & scale).`;
    } else if (this.companyPreset === 'stripe') {
      companyGuidance = `\nCOMPANY TARGET: STRIPE (emphasize reliability, idempotency, ACID & clean DX).`;
    } else if (this.companyPreset === 'meta') {
      companyGuidance = `\nCOMPANY TARGET: META (emphasize fast iteration, pragmatic tradeoffs & product metrics).`;
    }

    const topExamples = selectTopContext(question, this.qaBank, 1);
    const fewShotSection =
      topExamples.length > 0
        ? `\nTRAINED EXAMPLE:\nQ: ${String(topExamples[0].question || '').slice(0, 120)}\nA: ${String(topExamples[0].answer || '').slice(0, 280)}`
        : '';

    const needsProfile = this._needsProfileContext(question);
    const profileSummary = [
      this.candidateName ? `Name: ${this.candidateName}` : null,
      this.candidateRole ? `Role: ${this.candidateRole}` : null,
      needsProfile && this.candidateExperience ? `Exp: ${this.candidateExperience}` : null,
      needsProfile && this.techStack ? `Stack: ${this.techStack}` : null
    ]
      .filter(Boolean)
      .join(' | ');

    const profileBlock = needsProfile
      ? `\nPROFILE: ${profileSummary || 'Software Engineer'}\nRESUME: ${(this.resume || '').slice(0, 950) || 'Full-stack / Systems SWE'}\nJD: ${(this.jobDescription || '').slice(0, 450) || 'SWE'}`
      : profileSummary
        ? `\nCANDIDATE: ${profileSummary}`
        : '';

    const recentTurns = this._isFollowUpQuestion(question) ? this.conversationHistory.slice(-2) : [];
    const historySection =
      recentTurns.length > 0
        ? `\nPREVIOUS TURNS:\n` +
        recentTurns
          .map((t, i) => `T${i + 1} Q: ${String(t.question || '').slice(0, 160)}\nA: ${String(t.answer || '').replace(/\s+/g, ' ').slice(0, 240)}`)
          .join('\n')
        : '';

    return `${modeGuidance}
${this.getStyleGuidance()}${companyGuidance}${profileBlock}${fewShotSection}${historySection}

RULES:
1. First person ("I", "we"), speakable out loud. Follow STYLE & CODE LANGUAGE strictly.
2. No meta-headings ("Here is how I would answer", "Likely Follow-Ups") and no LaTeX math ($O(1)$ -> write O(1)).
3. For coding problems: check constraints (e.g. N <= 10^5 -> avoid O(N^2), handle overflow/empty/edge cases) and guarantee optimal Time/Space complexity.
4. If an image/screenshot is attached: first check if the editor already has starter code or a selected language (e.g. C++, Java, Python, JS) — if so, use THAT exact language and starter signature; otherwise use CODE LANGUAGE. Solve accurately from the exact problem & sample I/O on screen.`;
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
    } catch (e) { }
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
        let unsubChunk = () => { };
        let unsubDone = () => { };
        let unsubErr = () => { };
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
          imageDataUrl: options?.imageDataUrl || null,
          maxOutputTokens: this.getMaxOutputTokens()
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
      } catch (e) { }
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
      } catch (e) { }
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
      } catch (e) { }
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
        } catch (e) { }
      }
    }

    if (onDone) onDone(accumulatedText);
  }
}
