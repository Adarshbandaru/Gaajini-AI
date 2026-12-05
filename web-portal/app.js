const STORAGE_KEY = 'gaajini_web_portal_profile_v1';
const DESKTOP_SYNC_URL = 'http://127.0.0.1:3847';

let qaBank = [];

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => {
    el.style.display = 'none';
  }, 3200);
}

function getProfilePayload() {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    candidateName: document.getElementById('candidateName').value.trim(),
    candidateRole: document.getElementById('candidateRole').value.trim(),
    candidateExperience: document.getElementById('candidateExperience').value.trim(),
    techStack: document.getElementById('techStack').value.trim(),
    resume: document.getElementById('resume').value.trim(),
    mode: document.getElementById('mode').value,
    companyPreset: document.getElementById('companyPreset').value,
    jobDescription: document.getElementById('jobDescription').value.trim(),
    qaBank
  };
}

function applyProfilePayload(data) {
  if (!data || typeof data !== 'object') return;
  document.getElementById('candidateName').value = data.candidateName || '';
  document.getElementById('candidateRole').value = data.candidateRole || '';
  document.getElementById('candidateExperience').value = data.candidateExperience || '';
  document.getElementById('techStack').value = data.techStack || '';
  document.getElementById('resume').value = data.resume || '';
  document.getElementById('mode').value = data.mode || 'mixed';
  document.getElementById('companyPreset').value = data.companyPreset || 'general';
  document.getElementById('jobDescription').value = data.jobDescription || '';
  qaBank = Array.isArray(data.qaBank) ? data.qaBank : [];
  saveLocal();
  renderQA();
}

function saveLocal() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(getProfilePayload()));
}

function loadLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) applyProfilePayload(JSON.parse(raw));
  } catch (e) {}
}

function renderQA() {
  const list = document.getElementById('qaList');
  if (qaBank.length === 0) {
    list.innerHTML = '<div style="font-size:12px;color:#64748b;padding:10px 0;">No questions added yet. Add questions above to train your model &amp; pre-bake &lt;5ms answers.</div>';
    return;
  }

  list.innerHTML = qaBank
    .map((item, idx) => {
      const hasAns = item.answer && item.answer.trim().length > 0;
      return `
        <div class="qa-item">
          <div class="qa-head">
            <div class="qa-q">${escapeHtml(item.question)}</div>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="badge ${hasAns ? '' : 'pending'}">${hasAns ? '⚡ <5ms CACHED' : 'NEEDS ANSWER'}</span>
              <button onclick="removeQA(${idx})" class="danger" style="padding:3px 8px;font-size:11px;">✕</button>
            </div>
          </div>
          <div class="qa-a">${hasAns ? escapeHtml(item.answer) : '<span style="color:#64748b;font-style:italic;">Click "Pre-Generate Missing Answers" or edit to add an answer.</span>'}</div>
        </div>
      `;
    })
    .join('');
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function addSingleQA() {
  const qEl = document.getElementById('newQuestion');
  const aEl = document.getElementById('newAnswer');
  const q = qEl.value.trim();
  const a = aEl.value.trim();
  if (!q) return showToast('Enter a question first.');
  qaBank.unshift({ question: q, answer: a });
  qEl.value = '';
  aEl.value = '';
  saveLocal();
  renderQA();
}

function addBulkQuestions() {
  const bulkEl = document.getElementById('bulkQuestions');
  const lines = bulkEl.value
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 3);
  if (lines.length === 0) return showToast('Paste at least one question.');
  for (const q of lines.reverse()) {
    qaBank.unshift({ question: q, answer: '' });
  }
  bulkEl.value = '';
  saveLocal();
  renderQA();
  showToast(`Added ${lines.length} question(s) to bank.`);
}

function removeQA(idx) {
  qaBank.splice(idx, 1);
  saveLocal();
  renderQA();
}

function clearAllQA() {
  qaBank = [];
  saveLocal();
  renderQA();
}

function loadResumeFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    document.getElementById('resume').value = String(e.target?.result || '');
    saveLocal();
    showToast(`Loaded ${file.name}`);
  };
  reader.readAsText(file);
}

function togglePreGenFields() {
  const provider = document.getElementById('preGenProvider').value;
  document.getElementById('ollamaModelWrap').style.display = provider === 'ollama' ? 'block' : 'none';
  document.getElementById('geminiKeyWrap').style.display = provider === 'gemini' ? 'block' : 'none';
}

async function generateOneAnswer(question, profile) {
  const provider = document.getElementById('preGenProvider').value;
  const systemPrompt = `You are ${profile.candidateName || 'the candidate'}, a ${profile.candidateRole || 'Senior Software Engineer'} (${profile.candidateExperience || ''}, Stack: ${profile.techStack || ''}).
Mode: ${profile.mode === 'mixed' ? 'All Mix / Adaptive (auto-detect if question is HR, Behavioral STAR, Coding, System Design, or Domain)' : profile.mode}, Company Style: ${profile.companyPreset}.
Resume:\n${profile.resume || 'Senior Engineer'}
Target JD:\n${profile.jobDescription || 'Senior Engineer'}
Rule: Speak as the candidate out loud in a real interview in natural first-person ("I", "I'd", "my"). Keep it concise (80-130 words, ~4-6 spoken sentences or 3-4 short bullet cues). NO textbook headings, NO meta-intros like "Here is how I would answer", and NO LaTeX math.`;

  if (provider === 'ollama') {
    const model = document.getElementById('preGenOllamaModel').value.trim() || 'llama3.2';
    const res = await fetch('http://localhost:11434/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: question }
        ]
      })
    });
    if (!res.ok) throw new Error(`Ollama error ${res.status}`);
    const data = await res.json();
    return data.message?.content?.trim() || '';
  }

  const key = document.getElementById('preGenGeminiKey').value.trim();
  if (!key) throw new Error('Enter your Gemini API Key to pre-generate.');

  let modelsToTry = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.6-flash', 'gemini-3.8-flash'];
  try {
    const mRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`);
    if (mRes.ok) {
      const mData = await mRes.json();
      const live = (mData.models || [])
        .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent') && /gemini/i.test(m.name))
        .map((m) => m.name.replace(/^models\//, ''))
        .filter((n) => !/tts|image|audio|embedding|live|robotics|computer-use|transcribe|banana/i.test(n));
      live.sort((a, b) => (/lite/i.test(b) ? 200 : /flash/i.test(b) ? 100 : 0) - (/lite/i.test(a) ? 200 : /flash/i.test(a) ? 100 : 0));
      if (live.length > 0) modelsToTry = [...new Set([...live, ...modelsToTry])];
    }
  } catch (e) {}

  let lastErr = null;
  for (const modelName of modelsToTry) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${key}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: `${systemPrompt}\n\nQUESTION: ${question}` }] }],
          generationConfig: { temperature: 0.45, maxOutputTokens: 650 }
        })
      }
    );
    if (res.ok) {
      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
      if (text) return text;
    } else {
      const errTxt = await res.text();
      lastErr = new Error(`Gemini error ${res.status}: ${errTxt}`);
      if ([404, 429, 500, 502, 503, 504].includes(res.status)) continue;
      throw lastErr;
    }
  }
  throw lastErr || new Error('Gemini returned no content.');
}

async function preGenerateMissing() {
  saveLocal();
  const profile = getProfilePayload();
  const missing = qaBank.filter((q) => !q.answer || !q.answer.trim());
  if (missing.length === 0) return showToast('All questions already have cached answers!');

  const btn = document.getElementById('preGenBtn');
  btn.disabled = true;
  let done = 0;

  try {
    for (let i = 0; i < qaBank.length; i++) {
      if (!qaBank[i].answer || !qaBank[i].answer.trim()) {
        btn.textContent = `Generating ${done + 1}/${missing.length}...`;
        qaBank[i].answer = await generateOneAnswer(qaBank[i].question, profile);
        done++;
        saveLocal();
        renderQA();
      }
    }
    showToast(`Pre-generated ${done} <5ms cached answers!`);
  } catch (err) {
    showToast(`Stopped: ${err.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = '⚡ Pre-Generate Missing Answers';
  }
}

async function checkDesktopConnection() {
  const pill = document.getElementById('appStatus');
  try {
    const res = await fetch(`${DESKTOP_SYNC_URL}/health`);
    if (res.ok) {
      pill.textContent = '● Gaajini Desktop Connected';
      pill.className = 'status-pill online';
      return true;
    }
  } catch (e) {}
  pill.textContent = '○ Desktop App Offline (Use Sync Code / JSON)';
  pill.className = 'status-pill';
  return false;
}

async function syncToDesktop() {
  saveLocal();
  const payload = getProfilePayload();
  try {
    const res = await fetch(`${DESKTOP_SYNC_URL}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    showToast(`⚡ Synced profile & ${qaBank.length} Q&As to Gaajini App!`);
  } catch (e) {
    showToast('Desktop app not reachable on 127.0.0.1:3847 — use Copy Sync Code instead.');
  }
}

function copySyncCode() {
  saveLocal();
  const json = JSON.stringify(getProfilePayload());
  navigator.clipboard.writeText(json);
  showToast('Copied Sync Code! Paste in Gaajini App → Settings → Import.');
}

function exportProfileJson() {
  saveLocal();
  const blob = new Blob([JSON.stringify(getProfilePayload(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `gaajini-profile-${Date.now()}.json`;
  a.click();
}

function importProfileJson(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      applyProfilePayload(JSON.parse(String(e.target?.result || '{}')));
      showToast(`Imported ${file.name}`);
    } catch (err) {
      showToast('Invalid JSON profile file.');
    }
  };
  reader.readAsText(file);
}

// Auto-save on input changes
['candidateName', 'candidateRole', 'candidateExperience', 'techStack', 'resume', 'mode', 'companyPreset', 'jobDescription'].forEach(
  (id) => {
    document.getElementById(id).addEventListener('input', saveLocal);
    document.getElementById(id).addEventListener('change', saveLocal);
  }
);

loadLocal();
checkDesktopConnection();
setInterval(checkDesktopConnection, 5000);
