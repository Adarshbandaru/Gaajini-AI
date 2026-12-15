import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Shield,
  Settings,
  Sparkles,
  Send,
  Trash2,
  Minus,
  X,
  Volume2,
  Copy,
  Check,
  Maximize2,
  Minimize2,
  Download,
  ZoomIn,
  ZoomOut,
  Headphones,
  BookOpen,
  Play,
  Pause,
  ExternalLink,
  Terminal,
  MoveHorizontal,
  Upload,
  ArrowUpCircle,
  History,
  Lock,
  RefreshCw
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { DeepgramStreamService } from '../../services/deepgram';
import { AIService } from '../../services/ai-service';
import { matchTrainedAnswer } from '../../services/qa-engine';

export default function App() {
  // Device Verification & Lifelong License Gate
  const [licenseChecked, setLicenseChecked] = useState(false);
  const [isActivated, setIsActivated] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [licenseStatusMsg, setLicenseStatusMsg] = useState('');
  const [isVerifyingLicense, setIsVerifyingLicense] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [showAdminUnlock, setShowAdminUnlock] = useState(false);
  const [adminPasskey, setAdminPasskey] = useState('');

  // Navigation: 'live' | 'cheat_sheet'
  const [activeTab, setActiveTab] = useState('live');

  // Window State
  const [isListening, setIsListening] = useState(false);
  const [isStealth, setIsStealth] = useState(true);
  const [isClickThrough, setIsClickThrough] = useState(false);
  const [opacity, setOpacity] = useState(0.95);
  const [isCompact, setIsCompact] = useState(false);
  const [isWide, setIsWide] = useState(false);
  const [fontSize, setFontSize] = useState(() => Number(localStorage.getItem('gaajini_font_size')) || 13);

  // Adaptive Co-Pilot Mode (always smart auto-detect)
  const [mode, setMode] = useState('mixed');

  // Parakeet-style Answer Preferences + Preferred Coding Language (saved permanently)
  const [responseFormat, setResponseFormat] = useState(localStorage.getItem('gaajini_response_format') || 'balanced');
  const [responseLength, setResponseLength] = useState(localStorage.getItem('gaajini_response_length') || 'balanced');
  const [responseTone, setResponseTone] = useState(localStorage.getItem('gaajini_response_tone') || 'simple');
  const [codingLanguage, setCodingLanguage] = useState(localStorage.getItem('gaajini_coding_language') || 'Auto');
  const [useStarMethod, setUseStarMethod] = useState(localStorage.getItem('gaajini_use_star') === 'true');
  const [useFillerWords, setUseFillerWords] = useState(localStorage.getItem('gaajini_use_filler') === 'true');
  const [showStylePanel, setShowStylePanel] = useState(false);

  // GitHub Commit Update Status & 1-Click Self-Updater
  const [updateInfo, setUpdateInfo] = useState(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateProgressMsg, setUpdateProgressMsg] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  // Custom Ask AI input
  const [customQuestion, setCustomQuestion] = useState('');

  // Audio & Devices
  const [audioDevices, setAudioDevices] = useState([]);
  const [selectedDevice, setSelectedDevice] = useState('');
  const [loopbackEnabled, setLoopbackEnabled] = useState(true);
  // Default Mic OFF so your own spoken answer never triggers Deepgram/Gemini token usage
  const [micEnabled, setMicEnabled] = useState(localStorage.getItem('gaajini_mic_enabled') === 'true');

  // Teleprompter Auto-Scroll
  const [isAutoScrolling, setIsAutoScrolling] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState(1.2);
  const answerContainerRef = useRef(null);
  const answerInnerRef = useRef(null);
  const scrollFloatRef = useRef(0);

  // Settings & Persistent Profile Storage
  const [deepgramKey, setDeepgramKey] = useState(localStorage.getItem('gaajini_deepgram_key') || '');
  const [aiProvider, setAiProvider] = useState(() => {
    const saved = localStorage.getItem('gaajini_ai_provider') || 'gemini';
    return saved.startsWith('gemini') ? 'gemini' : saved;
  });
  const [aiKey, setAiKey] = useState(localStorage.getItem('gaajini_ai_key') || '');
  const [ollamaUrl, setOllamaUrl] = useState(localStorage.getItem('gaajini_ollama_url') || 'http://localhost:11434');
  const [ollamaModel, setOllamaModel] = useState(localStorage.getItem('gaajini_ollama_model') || 'llama3.2');
  const [ollamaModelsList, setOllamaModelsList] = useState([]);
  const [autoAnswerEnabled, setAutoAnswerEnabled] = useState(
    localStorage.getItem('gaajini_auto_answer') !== 'false'
  );
  const [candidateName, setCandidateName] = useState(localStorage.getItem('gaajini_candidate_name') || '');
  const [companyPreset, setCompanyPreset] = useState(localStorage.getItem('gaajini_company_preset') || 'general');
  const [candidateRole, setCandidateRole] = useState(localStorage.getItem('gaajini_candidate_role') || '');
  const [candidateExperience, setCandidateExperience] = useState(localStorage.getItem('gaajini_candidate_exp') || '');
  const [techStack, setTechStack] = useState(localStorage.getItem('gaajini_tech_stack') || '');
  const [resume, setResume] = useState(localStorage.getItem('gaajini_resume') || '');
  const [jobDescription, setJobDescription] = useState(localStorage.getItem('gaajini_jd') || '');
  const [qaBank, setQaBank] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('gaajini_qa_bank') || '[]');
    } catch (e) {
      return [];
    }
  });
  const [syncCodeInput, setSyncCodeInput] = useState('');
  const [syncStatusMsg, setSyncStatusMsg] = useState('');
  const [testAIStatus, setTestAIStatus] = useState('');
  const [cheatNotes, setCheatNotes] = useState(
    localStorage.getItem('gaajini_cheat_notes') ||
    `### High-Impact Talking Points
- Add your quantified metrics, key architecture wins, and questions for the interviewer here.`
  );
  const [showSettings, setShowSettings] = useState(false);
  const [settingsTab, setSettingsTab] = useState('ai'); // 'ai' | 'audio' | 'profile'

  // Transcript, History & Answers
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [answer, setAnswer] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedCodeBlock, setCopiedCodeBlock] = useState('');
  const [isAudioSignalLive, setIsAudioSignalLive] = useState(false);
  const [showHistoryPanel, setShowHistoryPanel] = useState(false);
  const [holdAutoAsk, setHoldAutoAsk] = useState(false);
  const [sessionHistory, setSessionHistory] = useState([]);
  const [usageStats, setUsageStats] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('gaajini_usage_stats') || 'null');
      return saved && typeof saved === 'object'
        ? {
          totalQuestions: Number(saved.totalQuestions) || 0,
          totalSessions: Number(saved.totalSessions) || 0,
          cacheHits: Number(saved.cacheHits) || 0,
          screenSolves: Number(saved.screenSolves) || 0,
          allQuestions: Array.isArray(saved.allQuestions) ? saved.allQuestions : []
        }
        : { totalQuestions: 0, totalSessions: 0, cacheHits: 0, screenSolves: 0, allQuestions: [] };
    } catch (e) {
      return { totalQuestions: 0, totalSessions: 0, cacheHits: 0, screenSolves: 0, allQuestions: [] };
    }
  });

  // Timer
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  const deepgramRef = useRef(null);
  const audioContextRef = useRef(null);
  const workletNodeRef = useRef(null);
  const micStreamRef = useRef(null);
  const lastAutoAskRef = useRef(0);
  const lastAskedQueryRef = useRef('');
  const rootQuestionRef = useRef('');
  const pendingQueuedQueryRef = useRef('');
  const isGeneratingRef = useRef(false);
  const utteranceBufferRef = useRef('');
  const interimBufferRef = useRef('');
  const lastFlushedInterimRef = useRef('');
  const shouldReplaceTranscriptRef = useRef(false);
  const silenceTimerRef = useRef(null);
  const audioSignalTimerRef = useRef(null);
  const lastLoopbackActiveRef = useRef(0);
  const handleAskAIRef = useRef(null);
  const answerRef = useRef(answer);
  answerRef.current = answer;
  const sessionHistoryRef = useRef(sessionHistory);
  sessionHistoryRef.current = sessionHistory;
  const transcriptRef = useRef(transcript);
  transcriptRef.current = transcript;
  const interimTranscriptRef = useRef(interimTranscript);
  interimTranscriptRef.current = interimTranscript;
  const hasHydratedRef = useRef(false);

  const autoAnswerRef = useRef(autoAnswerEnabled);
  autoAnswerRef.current = autoAnswerEnabled;
  const aiProviderRef = useRef(aiProvider);
  aiProviderRef.current = aiProvider;
  const micEnabledRef = useRef(micEnabled);
  micEnabledRef.current = micEnabled;
  const holdAutoAskRef = useRef(holdAutoAsk);
  holdAutoAskRef.current = holdAutoAsk;

  // Build full snapshot for permanent disk + localStorage persistence
  const buildPersistPayload = () => ({
    candidateName,
    candidateRole,
    candidateExperience,
    techStack,
    resume,
    jobDescription,
    qaBank,
    cheatNotes,
    mode,
    companyPreset,
    responseFormat,
    responseLength,
    responseTone,
    codingLanguage,
    useStarMethod,
    useFillerWords,
    fontSize,
    deepgramKey,
    aiProvider,
    aiKey,
    ollamaUrl,
    ollamaModel,
    micEnabled,
    autoAnswerEnabled,
    usageStats
  });

  const writeLocalStorageFromPayload = (p) => {
    if (p.usageStats && typeof p.usageStats === 'object') {
      localStorage.setItem('gaajini_usage_stats', JSON.stringify(p.usageStats));
    }
    if (p.deepgramKey !== undefined) localStorage.setItem('gaajini_deepgram_key', p.deepgramKey);
    if (p.aiProvider !== undefined) localStorage.setItem('gaajini_ai_provider', p.aiProvider);
    if (p.aiKey !== undefined) localStorage.setItem('gaajini_ai_key', p.aiKey);
    if (p.ollamaUrl !== undefined) localStorage.setItem('gaajini_ollama_url', p.ollamaUrl);
    if (p.ollamaModel !== undefined) localStorage.setItem('gaajini_ollama_model', p.ollamaModel);
    if (p.autoAnswerEnabled !== undefined) localStorage.setItem('gaajini_auto_answer', String(p.autoAnswerEnabled));
    if (p.micEnabled !== undefined) localStorage.setItem('gaajini_mic_enabled', String(p.micEnabled));
    if (p.mode !== undefined) localStorage.setItem('gaajini_mode', p.mode);
    if (p.responseFormat !== undefined) localStorage.setItem('gaajini_response_format', p.responseFormat);
    if (p.responseLength !== undefined) localStorage.setItem('gaajini_response_length', p.responseLength);
    if (p.responseTone !== undefined) localStorage.setItem('gaajini_response_tone', p.responseTone);
    if (p.codingLanguage !== undefined) localStorage.setItem('gaajini_coding_language', p.codingLanguage);
    if (p.useStarMethod !== undefined) localStorage.setItem('gaajini_use_star', String(p.useStarMethod));
    if (p.useFillerWords !== undefined) localStorage.setItem('gaajini_use_filler', String(p.useFillerWords));
    if (p.fontSize !== undefined) localStorage.setItem('gaajini_font_size', String(p.fontSize));
    if (p.candidateName !== undefined) localStorage.setItem('gaajini_candidate_name', p.candidateName);
    if (p.companyPreset !== undefined) localStorage.setItem('gaajini_company_preset', p.companyPreset);
    if (p.candidateRole !== undefined) localStorage.setItem('gaajini_candidate_role', p.candidateRole);
    if (p.candidateExperience !== undefined) localStorage.setItem('gaajini_candidate_exp', p.candidateExperience);
    if (p.techStack !== undefined) localStorage.setItem('gaajini_tech_stack', p.techStack);
    if (p.resume !== undefined) localStorage.setItem('gaajini_resume', p.resume);
    if (p.jobDescription !== undefined) localStorage.setItem('gaajini_jd', p.jobDescription);
    if (Array.isArray(p.qaBank)) localStorage.setItem('gaajini_qa_bank', JSON.stringify(p.qaBank));
    if (p.cheatNotes !== undefined) localStorage.setItem('gaajini_cheat_notes', p.cheatNotes);
  };

  // Auto-persist any profile/settings edits to localStorage AND disk so data stays saved permanently
  useEffect(() => {
    if (!hasHydratedRef.current) return;
    const payload = buildPersistPayload();
    writeLocalStorageFromPayload(payload);
    const t = setTimeout(() => {
      if (window.gaajini?.saveProfile) {
        window.gaajini.saveProfile(payload);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [
    candidateName,
    candidateRole,
    candidateExperience,
    techStack,
    resume,
    jobDescription,
    qaBank,
    cheatNotes,
    mode,
    companyPreset,
    responseFormat,
    responseLength,
    responseTone,
    codingLanguage,
    useStarMethod,
    useFillerWords,
    fontSize,
    deepgramKey,
    aiProvider,
    aiKey,
    ollamaUrl,
    ollamaModel,
    micEnabled,
    autoAnswerEnabled,
    usageStats
  ]);

  // Load Audio Output Devices
  useEffect(() => {
    if (window.gaajini?.listAudioDevices) {
      window.gaajini.listAudioDevices().then((devices) => {
        setAudioDevices(devices || []);
        if (devices && devices.length > 0) {
          const defaultDev = devices.find((d) => d.isDefault) || devices[0];
          setSelectedDevice(defaultDev.id);
        }
      });
    }
  }, []);

  // Listen to 16kHz Int16 Loopback Audio Chunk from WASAPI
  useEffect(() => {
    if (window.gaajini?.onLoopbackAudioChunk) {
      const unsub = window.gaajini.onLoopbackAudioChunk((pcmChunk) => {
        if (deepgramRef.current && loopbackEnabled && pcmChunk) {
          lastLoopbackActiveRef.current = Date.now();
          setIsAudioSignalLive(true);
          clearTimeout(audioSignalTimerRef.current);
          audioSignalTimerRef.current = setTimeout(() => setIsAudioSignalLive(false), 1200);
          deepgramRef.current.sendAudio(pcmChunk);
        }
      });
      return () => {
        clearTimeout(audioSignalTimerRef.current);
        unsub();
      };
    }
  }, [loopbackEnabled]);

  // Keep browser/interview tab focused unless user opens Settings or Notes
  useEffect(() => {
    if (!window.gaajini?.setFocusable) return;
    window.gaajini.setFocusable(Boolean(showSettings || activeTab === 'cheat_sheet'));
  }, [showSettings, activeTab]);

  // Sync hardware mic track state immediately whenever micEnabled toggles
  useEffect(() => {
    if (micStreamRef.current) {
      micStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = micEnabled;
      });
    }
  }, [micEnabled]);

  // Time-based Teleprompter Auto-Scroll Effect (smooth across any DPI/refresh rate)
  useEffect(() => {
    let animId = null;
    if (isAutoScrolling && answerContainerRef.current) {
      const node = answerContainerRef.current;
      const maxAtStart = Math.max(0, node.scrollHeight - node.clientHeight);
      if (maxAtStart > 4 && node.scrollTop >= maxAtStart - 4) {
        node.scrollTop = 0;
      }
      scrollFloatRef.current = node.scrollTop;
      let lastTs = performance.now();

      const scrollStep = (now) => {
        const dtSec = Math.min(0.1, (now - lastTs) / 1000);
        lastTs = now;
        const el = answerContainerRef.current;
        if (el) {
          const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
          if (maxScroll > 0 && scrollFloatRef.current < maxScroll) {
            scrollFloatRef.current = Math.min(maxScroll, scrollFloatRef.current + scrollSpeed * 32 * dtSec);
            const targetInt = Math.round(scrollFloatRef.current);
            if (targetInt !== Math.round(el.scrollTop)) {
              el.scrollTop = targetInt;
            }
          }
        }
        animId = requestAnimationFrame(scrollStep);
      };
      animId = requestAnimationFrame(scrollStep);
    }
    return () => cancelAnimationFrame(animId);
  }, [isAutoScrolling, scrollSpeed, answer]);

  // Timer interval
  useEffect(() => {
    let interval = null;
    if (isTimerRunning) {
      interval = setInterval(() => setTimerSeconds((s) => s + 1), 1000);
    } else {
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [isTimerRunning]);

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const fetchOllamaModels = async () => {
    try {
      const base = (ollamaUrl || 'http://localhost:11434').replace(/\/+$/, '');
      const res = await fetch(`${base}/api/tags`);
      if (!res.ok) return;
      const data = await res.json();
      const names = (data.models || []).map((m) => m.name);
      setOllamaModelsList(names);
      if (names.length > 0 && !names.includes(ollamaModel)) {
        setOllamaModel(names[0]);
      }
    } catch (e) {
      console.warn('Could not reach Ollama at', ollamaUrl);
    }
  };

  const applySyncedProfile = (data, fromExternal = false) => {
    if (!data || typeof data !== 'object') return;
    if (data.candidateName !== undefined && (fromExternal || data.candidateName !== '')) {
      setCandidateName(data.candidateName);
    }
    if (data.candidateRole !== undefined && (fromExternal || data.candidateRole !== '')) {
      setCandidateRole(data.candidateRole);
    }
    if (data.candidateExperience !== undefined && (fromExternal || data.candidateExperience !== '')) {
      setCandidateExperience(data.candidateExperience);
    }
    if (data.techStack !== undefined && (fromExternal || data.techStack !== '')) {
      setTechStack(data.techStack);
    }
    if (data.resume !== undefined && (fromExternal || data.resume !== '')) {
      setResume(data.resume);
    }
    if (data.jobDescription !== undefined && (fromExternal || data.jobDescription !== '')) {
      setJobDescription(data.jobDescription);
    }
    if (data.cheatNotes !== undefined && data.cheatNotes !== '') {
      setCheatNotes(data.cheatNotes);
    }
    if (data.mode) setMode(data.mode);
    if (data.companyPreset) setCompanyPreset(data.companyPreset);
    if (data.responseFormat) setResponseFormat(data.responseFormat);
    if (data.responseLength) setResponseLength(data.responseLength);
    if (data.responseTone) setResponseTone(data.responseTone);
    if (data.codingLanguage) setCodingLanguage(data.codingLanguage);
    if (typeof data.useStarMethod === 'boolean') setUseStarMethod(data.useStarMethod);
    if (typeof data.useFillerWords === 'boolean') setUseFillerWords(data.useFillerWords);
    if (typeof data.fontSize === 'number') setFontSize(data.fontSize);
    if (Array.isArray(data.qaBank) && (fromExternal || data.qaBank.length > 0)) {
      setQaBank(data.qaBank);
    }
    if (data.deepgramKey) setDeepgramKey(data.deepgramKey);
    if (data.aiProvider) setAiProvider(data.aiProvider.startsWith('gemini') ? 'gemini' : data.aiProvider);
    if (data.aiKey) setAiKey(data.aiKey);
    if (data.ollamaUrl) setOllamaUrl(data.ollamaUrl);
    if (data.ollamaModel) setOllamaModel(data.ollamaModel);
    if (typeof data.micEnabled === 'boolean') setMicEnabled(data.micEnabled);
    if (typeof data.autoAnswerEnabled === 'boolean') setAutoAnswerEnabled(data.autoAnswerEnabled);
    if (data.usageStats && typeof data.usageStats === 'object' && !fromExternal) {
      setUsageStats((prev) => ({
        totalQuestions: Math.max(prev.totalQuestions, Number(data.usageStats.totalQuestions) || 0),
        totalSessions: Math.max(prev.totalSessions, Number(data.usageStats.totalSessions) || 0),
        cacheHits: Math.max(prev.cacheHits, Number(data.usageStats.cacheHits) || 0),
        screenSolves: Math.max(prev.screenSolves, Number(data.usageStats.screenSolves) || 0),
        allQuestions:
          Array.isArray(data.usageStats.allQuestions) && data.usageStats.allQuestions.length >= prev.allQuestions.length
            ? data.usageStats.allQuestions
            : prev.allQuestions
      }));
    }

    writeLocalStorageFromPayload(data);
    if (fromExternal) {
      setSyncStatusMsg(`✅ Saved & synced (${Array.isArray(data.qaBank) ? data.qaBank.length : 0} Q&As)`);
      setTimeout(() => setSyncStatusMsg(''), 4000);
    }
  };

  const handleTestAI = async () => {
    setTestAIStatus('Testing AI connection...');
    const t0 = performance.now();
    const ai = new AIService({
      provider: aiProvider,
      apiKey: aiKey,
      ollamaUrl,
      ollamaModel,
      mode: 'mixed'
    });
    await ai.streamAnswer(
      'Reply in 3 words: Connection working.',
      () => { },
      (text) => {
        const ms = Math.round(performance.now() - t0);
        const msg = `✅ Working (${ms}ms): "${text.slice(0, 60)}"`;
        console.log(`[AI] Test Result: ${msg}`);
        setTestAIStatus(msg);
      },
      (err) => {
        const msg = `❌ Failed: ${err?.message || err}`;
        console.error(`[AI] Test Result: ${msg}`);
        setTestAIStatus(msg);
      }
    );
  };

  // Save Settings explicitly to both localStorage and userData/gaajini-profile.json
  const handleSaveSettings = () => {
    const payload = buildPersistPayload();
    writeLocalStorageFromPayload(payload);
    if (window.gaajini?.saveProfile) {
      window.gaajini.saveProfile(payload);
    }
    setSyncStatusMsg('✅ Profile & settings saved permanently');
    setTimeout(() => setSyncStatusMsg(''), 3000);
    setShowSettings(false);
  };

  const handleUploadResumeFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = String(e.target?.result || '');
      setResume(content);
      setSyncStatusMsg(`✅ Loaded & saved ${file.name}`);
      setTimeout(() => setSyncStatusMsg(''), 4000);
    };
    reader.readAsText(file);
  };

  // Listen to Electron Main updates & load permanent disk profile on boot
  useEffect(() => {
    if (window.gaajini) {
      window.gaajini.onStatusUpdate((status) => {
        if (status.isClickThrough !== undefined) setIsClickThrough(status.isClickThrough);
        if (status.opacity !== undefined) setOpacity(status.opacity);
        if (status.isWide !== undefined) setIsWide(status.isWide);
      });

      window.gaajini.onScreenCaptured((dataUrl) => {
        if (handleAskAIRef.current) {
          handleAskAIRef.current(
            'Read the problem on screen carefully (constraints, sample input/output, and any pre-existing language or starter code). If a coding language or starter signature is already visible on screen, use THAT exact language and signature; otherwise use my preferred coding language. Give the optimal approach, clean code, and Time/Space complexity.',
            { imageDataUrl: dataUrl || null, skipCache: true }
          );
        }
      });

      if (window.gaajini.onShortcutAction) {
        window.gaajini.onShortcutAction((action) => {
          if (action === 'ask-now' && handleAskAIRef.current) {
            const q = utteranceBufferRef.current.trim() || `${transcriptRef.current} ${interimTranscriptRef.current}`.trim();
            utteranceBufferRef.current = '';
            clearTimeout(silenceTimerRef.current);
            if (q) handleAskAIRef.current(q, { skipCache: false });
          } else if (action === 'copy-answer' && answerRef.current) {
            navigator.clipboard.writeText(answerRef.current);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }
        });
      }

      if (window.gaajini.getSavedProfile) {
        window.gaajini.getSavedProfile().then((saved) => {
          if (saved) applySyncedProfile(saved, false);
          hasHydratedRef.current = true;
        });
      } else {
        hasHydratedRef.current = true;
      }

      if (window.gaajini.onProfileSynced) {
        window.gaajini.onProfileSynced((profile) => {
          applySyncedProfile(profile, true);
        });
      }

      if (window.gaajini.getUpdateStatus) {
        window.gaajini.getUpdateStatus().then((status) => {
          if (status) setUpdateInfo(status);
        });
      }

      if (window.gaajini.onUpdateStatus) {
        window.gaajini.onUpdateStatus((status) => {
          setUpdateInfo(status);
          if (status?.hasUpdate) setUpdateDismissed(false);
        });
      }

      if (window.gaajini.onUpdateInstallProgress) {
        window.gaajini.onUpdateInstallProgress((prog) => {
          setUpdateProgressMsg(prog?.message || 'Updating...');
        });
      }
    } else {
      hasHydratedRef.current = true;
    }
  }, []);

  const handleCheckUpdates = async () => {
    if (!window.gaajini?.checkForUpdates || checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      const status = await window.gaajini.checkForUpdates();
      setUpdateInfo(status);
      if (status?.hasUpdate) setUpdateDismissed(false);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleInstallUpdate = async () => {
    if (!window.gaajini?.installUpdate || isUpdating) return;
    setIsUpdating(true);
    setUpdateProgressMsg('Starting update...');
    try {
      const res = await window.gaajini.installUpdate();
      if (!res?.ok) {
        setIsUpdating(false);
        setUpdateProgressMsg(res?.error || 'Update failed');
        if (res?.needsManualRelease && res?.fallbackUrl) {
          window.gaajini?.openUpdateUrl?.(res.fallbackUrl);
        }
      }
    } catch (e) {
      setIsUpdating(false);
      setUpdateProgressMsg(e?.message || 'Update failed');
    }
  };

  // Toggle Microphone independently (without disconnecting WASAPI interviewer audio)
  const toggleMic = () => {
    setMicEnabled((prev) => !prev);
  };

  // Audio Capture & STT Stream
  const toggleListening = async () => {
    if (isListening) {
      stopAudio();
      setIsListening(false);
      setIsTimerRunning(false);
    } else {
      await startAudio();
      setIsListening(true);
      setIsTimerRunning(true);
      setUsageStats((prev) => ({ ...prev, totalSessions: prev.totalSessions + 1 }));
    }
  };

  const startAudio = async () => {
    try {
      clearTimeout(silenceTimerRef.current);
      utteranceBufferRef.current = '';
      interimBufferRef.current = '';
      lastFlushedInterimRef.current = '';
      shouldReplaceTranscriptRef.current = false;
      pendingQueuedQueryRef.current = '';
      deepgramRef.current = new DeepgramStreamService(
        deepgramKey,
        (res) => {
          const scheduleInterimFallback = () => {
            clearTimeout(silenceTimerRef.current);
            silenceTimerRef.current = setTimeout(() => {
              // If WASAPI audio was active < 900ms ago, speaker hasn't finished yet—wait another 900ms
              if (Date.now() - lastLoopbackActiveRef.current < 900) {
                scheduleInterimFallback();
                return;
              }
              flushUtterance('interimFallback');
            }, 2000);
          };

          const flushUtterance = (sourceTag = 'timer') => {
            clearTimeout(silenceTimerRef.current);
            let fullUtterance = utteranceBufferRef.current.trim();
            if (!fullUtterance && interimBufferRef.current.trim()) {
              fullUtterance = interimBufferRef.current.trim();
              lastFlushedInterimRef.current = fullUtterance;
              interimBufferRef.current = '';
            }
            if (!fullUtterance) return;
            if (!autoAnswerRef.current || holdAutoAskRef.current) {
              console.log(`[STT] Skip auto-answer (${holdAutoAskRef.current ? 'Hold active' : 'disabled'}): "${fullUtterance}"`);
              return;
            }

            const wordCount = fullUtterance.split(/\s+/).length;
            const looksSubstantial = fullUtterance.endsWith('?') || (wordCount >= 3 && fullUtterance.length >= 10);
            if (!looksSubstantial) {
              console.log(`[STT] Ignored short utterance (${sourceTag}): "${fullUtterance}"`);
              utteranceBufferRef.current = '';
              return;
            }

            const now = Date.now();
            const isContinuation = (t) =>
              /^(for example|example|input|output|you can|and |also|what about|what's the|how about|without|using|suppose|assume|note|constraint)/i.test(
                (t || '').trim()
              );
            const withinFollowupWindow =
              lastAskedQueryRef.current &&
              fullUtterance !== lastAskedQueryRef.current &&
              (now - lastAutoAskRef.current < 7000 || isContinuation(fullUtterance));

            if (isGeneratingRef.current) {
              const combined = withinFollowupWindow
                ? `${lastAskedQueryRef.current} ${fullUtterance}`
                : fullUtterance;
              pendingQueuedQueryRef.current = combined;
              utteranceBufferRef.current = '';
              return;
            }

            if (withinFollowupWindow) {
              // Avoid duplicate prefix if interimFallback already flushed the first half
              const prev = lastAskedQueryRef.current;
              const merged = fullUtterance.toLowerCase().startsWith(prev.toLowerCase().slice(0, 20))
                ? fullUtterance
                : `${prev} ${fullUtterance}`;
              utteranceBufferRef.current = '';
              lastAutoAskRef.current = now;
              lastAskedQueryRef.current = merged;
              shouldReplaceTranscriptRef.current = true;
              console.log(`[STT] Merged follow-up (${sourceTag}): "${merged}"`);
              if (handleAskAIRef.current) handleAskAIRef.current(merged);
              return;
            }

            utteranceBufferRef.current = '';
            lastAutoAskRef.current = now;
            lastAskedQueryRef.current = fullUtterance;
            shouldReplaceTranscriptRef.current = true;
            console.log(`[STT] Auto-Ask (${sourceTag}): "${fullUtterance}"`);
            if (handleAskAIRef.current) {
              handleAskAIRef.current(fullUtterance);
            }
          };

          if (res.utteranceEnd) {
            flushUtterance('utteranceEnd');
            return;
          }

          if (res.isFinal) {
            if (res.text && res.text.trim()) {
              console.log(`[STT] Final chunk (speechFinal=${res.speechFinal}): "${res.text}"`);
              let chunkText = res.text.trim();
              if (lastFlushedInterimRef.current) {
                const flushedLower = lastFlushedInterimRef.current.toLowerCase();
                if (chunkText.toLowerCase().startsWith(flushedLower)) {
                  const remainder = chunkText.slice(lastFlushedInterimRef.current.length).trim();
                  lastFlushedInterimRef.current = '';
                  if (!remainder) {
                    interimBufferRef.current = '';
                    setInterimTranscript('');
                    return;
                  }
                  chunkText = remainder;
                } else {
                  lastFlushedInterimRef.current = '';
                }
              }

              const isCont = /^(for example|example|input|output|you can|and |also|what about|what's the|how about|without|using|suppose|assume|note|constraint)/i.test(chunkText);
              if (
                shouldReplaceTranscriptRef.current &&
                !isGeneratingRef.current &&
                !isCont &&
                Date.now() - lastAutoAskRef.current > 8000 &&
                !utteranceBufferRef.current
              ) {
                shouldReplaceTranscriptRef.current = false;
                setTranscript(chunkText);
              } else {
                setTranscript((prev) => (prev ? prev + ' ' : '') + chunkText);
              }
              utteranceBufferRef.current = (utteranceBufferRef.current ? utteranceBufferRef.current + ' ' : '') + chunkText;
            }
            interimBufferRef.current = '';
            setInterimTranscript('');

            clearTimeout(silenceTimerRef.current);
            const currentBuf = utteranceBufferRef.current.trim();
            if (currentBuf) {
              const waitMs = res.speechFinal ? 750 : (currentBuf.endsWith('?') ? 950 : 1200);
              silenceTimerRef.current = setTimeout(() => flushUtterance('finalTimer'), waitMs);
            }
          } else if (res.text && res.text.trim()) {
            const nextInterim = res.text.trim();
            const isContInterim = /^(for example|example|input|output|you can|and |also|what about|what's the|how about|without|using|suppose|assume|note|constraint)/i.test(nextInterim);
            // Auto-replace old completed question only when a fresh question begins (>8s gap and not a continuation)
            if (
              shouldReplaceTranscriptRef.current &&
              !isGeneratingRef.current &&
              !isContInterim &&
              Date.now() - lastAutoAskRef.current > 8000 &&
              !utteranceBufferRef.current
            ) {
              shouldReplaceTranscriptRef.current = false;
              setTranscript('');
            }
            const changed = nextInterim !== interimBufferRef.current;
            interimBufferRef.current = nextInterim;
            setInterimTranscript(res.text);
            if (changed || !silenceTimerRef.current) {
              scheduleInterimFallback();
            }
          }
        },
        (err) => {
          console.error(`Deepgram Error: ${err?.message || err}`);
          setAnswer('⚠️ Deepgram live speech connection error. Check your Deepgram API key in Settings (⚙️) → AI & Speech.');
        }
      );

      if (!deepgramKey) {
        setAnswer('⚠️ Deepgram STT API Key is missing in Settings (⚙️) → AI & Speech. Voice transcription requires a Deepgram key, or you can type/paste questions in the prompt bar below.');
      } else if (aiProvider !== 'ollama' && !aiKey) {
        setAnswer('⚠️ Live Speech is listening, but your AI API Key is not set in Settings (⚙️) → AI & Speech. Add a Gemini/OpenAI/Claude key or switch to Ollama.');
      }
      deepgramRef.current.connect();

      if (aiProvider === 'ollama') {
        new AIService({ provider: 'ollama', ollamaUrl, ollamaModel }).warmUp();
      }

      if (loopbackEnabled && window.gaajini?.startSystemLoopback) {
        const lbRes = await window.gaajini.startSystemLoopback(selectedDevice);
        if (!lbRes?.ok) {
          console.warn(`Loopback failed to start: ${lbRes?.error}`);
        }
      }

      // Initialize mic stream so user can toggle Mic ON/OFF live in 0ms; gated by micEnabledRef
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            sampleRate: 16000,
            echoCancellation: true,
            noiseSuppression: true
          }
        });
        micStreamRef.current = stream;
        stream.getAudioTracks().forEach((t) => {
          t.enabled = micEnabledRef.current;
        });

        audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)({
          sampleRate: 16000
        });

        await audioContextRef.current.audioWorklet.addModule('./pcm-worklet.js');
        const source = audioContextRef.current.createMediaStreamSource(stream);
        workletNodeRef.current = new AudioWorkletNode(audioContextRef.current, 'pcm-worklet');

        workletNodeRef.current.port.onmessage = (e) => {
          // Strict Mic Gate: if Mic is OFF, ignore microphone audio completely so your own answers don't waste tokens
          if (!micEnabledRef.current) return;
          if (deepgramRef.current) {
            if (!loopbackEnabled || Date.now() - lastLoopbackActiveRef.current > 250) {
              deepgramRef.current.sendAudio(e.data);
            }
          }
        };

        source.connect(workletNodeRef.current);
      } catch (micErr) {
        console.warn(`Mic unavailable (WASAPI loopback still active): ${micErr.message}`);
      }
    } catch (err) {
      console.error(`Audio initialization failed: ${err.message}`);
      alert('Could not start audio. Please check audio permissions or API key.');
    }
  };

  const stopAudio = () => {
    clearTimeout(silenceTimerRef.current);
    utteranceBufferRef.current = '';
    if (window.gaajini?.stopSystemLoopback) {
      window.gaajini.stopSystemLoopback();
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (deepgramRef.current) deepgramRef.current.disconnect();
    if (audioContextRef.current) audioContextRef.current.close();
  };

  // AI Generation
  const handleAskAI = (promptText, options = {}) => {
    const query = promptText || customQuestion || transcript;
    if (!query || isGenerating) return;

    const imgUrl = options?.imageDataUrl || null;
    const styleOverrides = options?.styleOverrides || {};

    console.log(`[AI] Triggered (${aiProvider}) keySet=${Boolean(aiKey)} img=${Boolean(imgUrl)} history=${sessionHistoryRef.current.length} query="${query}"`);
    const isContextualFollowup =
      Boolean(imgUrl) ||
      options?.skipCache ||
      (sessionHistoryRef.current.length > 0 &&
        /\b(that|it|those|above|previous|why did you|why didn't you|why don't you|why not|instead|simpler|shorter|example|bullets)\b/i.test(query));
    const instantHit = isContextualFollowup ? null : matchTrainedAnswer(query, qaBank);
    if (instantHit) {
      console.log(`[AI] ⚡ Instant Cache Hit (${Math.round(instantHit.score * 100)}%)`);
      const formatted = `> ⚡ **Instant Trained Match** (${Math.round(instantHit.score * 100)}% match · 0ms)\n\n${instantHit.answer}`;
      setAnswer(formatted);
      scrollFloatRef.current = 0;
      if (answerContainerRef.current) answerContainerRef.current.scrollTop = 0;
      setCustomQuestion('');
      lastAskedQueryRef.current = query;
      if (!options?.keepRootQuestion) rootQuestionRef.current = query;
      setSessionHistory((prev) => [
        ...prev,
        { question: query, answer: instantHit.answer, timestamp: new Date().toLocaleTimeString() }
      ]);
      setUsageStats((prev) => ({
        ...prev,
        totalQuestions: prev.totalQuestions + 1,
        cacheHits: prev.cacheHits + 1,
        allQuestions: [
          {
            question: query,
            answer: instantHit.answer,
            timestamp: new Date().toLocaleString(),
            source: '0ms Cache'
          },
          ...prev.allQuestions
        ].slice(0, 100)
      }));
      return;
    }

    isGeneratingRef.current = true;
    setIsGenerating(true);
    setAnswer('');
    scrollFloatRef.current = 0;
    if (answerContainerRef.current) answerContainerRef.current.scrollTop = 0;
    setCustomQuestion('');
    lastAskedQueryRef.current = query;
    if (!options?.keepRootQuestion) rootQuestionRef.current = query;

    const ai = new AIService({
      provider: aiProvider,
      apiKey: aiKey,
      ollamaUrl,
      ollamaModel,
      candidateName,
      candidateRole,
      candidateExperience,
      techStack,
      resume,
      jobDescription,
      qaBank,
      conversationHistory: sessionHistoryRef.current,
      mode,
      companyPreset,
      responseFormat: styleOverrides.responseFormat ?? responseFormat,
      responseLength: styleOverrides.responseLength ?? responseLength,
      responseTone: styleOverrides.responseTone ?? responseTone,
      codingLanguage: styleOverrides.codingLanguage ?? codingLanguage,
      useStarMethod: styleOverrides.useStarMethod ?? useStarMethod,
      useFillerWords: styleOverrides.useFillerWords ?? useFillerWords
    });

    const flushQueuedIfAny = () => {
      const queued = pendingQueuedQueryRef.current;
      if (queued) {
        pendingQueuedQueryRef.current = '';
        lastAutoAskRef.current = Date.now();
        lastAskedQueryRef.current = queued;
        setTimeout(() => {
          if (handleAskAIRef.current) handleAskAIRef.current(queued);
        }, 120);
      }
    };

    ai.streamAnswer(
      query,
      (_delta, fullText) => {
        setAnswer(fullText);
      },
      (completedText) => {
        console.log(`[AI] Done (${completedText.length} chars)`);
        isGeneratingRef.current = false;
        setIsGenerating(false);
        setSessionHistory((prev) => [
          ...prev,
          { question: query, answer: completedText, timestamp: new Date().toLocaleTimeString() }
        ]);
        setUsageStats((prev) => ({
          ...prev,
          totalQuestions: prev.totalQuestions + 1,
          screenSolves: prev.screenSolves + (imgUrl ? 1 : 0),
          allQuestions: [
            {
              question: imgUrl ? '[Screen Problem Solve]' : query,
              answer: completedText,
              timestamp: new Date().toLocaleString(),
              source: imgUrl ? 'Vision' : (aiProvider || 'AI')
            },
            ...prev.allQuestions
          ].slice(0, 100)
        }));
        flushQueuedIfAny();
      },
      (err) => {
        console.error(`[AI] Error: ${err?.message || err}`);
        isGeneratingRef.current = false;
        setIsGenerating(false);
        setAnswer(`⚠️ Error: ${err?.message || err}`);
        flushQueuedIfAny();
      },
      { imageDataUrl: imgUrl }
    );
  };
  handleAskAIRef.current = handleAskAI;

  const copyTextSafe = async (text) => {
    if (!text) return false;
    if (window.gaajini?.copyText) {
      const ok = await window.gaajini.copyText(text);
      if (ok) return true;
    }
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      return false;
    }
  };

  const copyAnswer = async () => {
    const ok = await copyTextSafe(answer);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const exportSession = () => {
    if (sessionHistory.length === 0 && !transcript) {
      alert('No session data to export yet.');
      return;
    }
    let md = `# Gaajini AI — Interview Log\nGenerated: ${new Date().toLocaleString()}\nMode: ${mode}\n\n`;
    if (transcript) {
      md += `## Audio Transcript\n${transcript}\n\n`;
    }
    md += `## Responses\n`;
    sessionHistory.forEach((item, idx) => {
      md += `### ${idx + 1}. [${item.timestamp}] ${item.question}\n${item.answer}\n\n---\n\n`;
    });

    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gaajini-session-${Date.now()}.md`;
    a.click();
  };

  // Device Verification & Lifelong License Gate Check on Startup
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!window.gaajini?.getLicenseStatus) {
          if (!cancelled) {
            setIsActivated(true);
            setLicenseChecked(true);
          }
          return;
        }
        const status = await window.gaajini.getLicenseStatus();
        if (cancelled) return;
        setVerificationCode(status?.code || '');
        if (status?.activated) {
          setIsActivated(true);
          setLicenseChecked(true);
          return;
        }
        setLicenseChecked(true);
        // Auto-check Google Sheet once on launch in case admin already approved
        setIsVerifyingLicense(true);
        const res = await window.gaajini.verifyLicense();
        if (cancelled) return;
        if (res?.code) setVerificationCode(res.code);
        if (res?.activated) {
          setIsActivated(true);
          setLicenseStatusMsg('');
        } else if (res?.message) {
          setLicenseStatusMsg(res.message);
        }
      } catch (e) {
        if (!cancelled) {
          setLicenseChecked(true);
          setLicenseStatusMsg(e?.message || 'Verification check failed.');
        }
      } finally {
        if (!cancelled) setIsVerifyingLicense(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleVerifyLicense = async () => {
    if (!window.gaajini?.verifyLicense || isVerifyingLicense) return;
    setIsVerifyingLicense(true);
    setLicenseStatusMsg('');
    try {
      const res = await window.gaajini.verifyLicense();
      if (res?.code) setVerificationCode(res.code);
      if (res?.activated) {
        setIsActivated(true);
        setLicenseStatusMsg('');
      } else {
        setLicenseStatusMsg(res?.message || 'Not approved yet.');
      }
    } catch (e) {
      setLicenseStatusMsg(e?.message || 'Verification failed.');
    } finally {
      setIsVerifyingLicense(false);
    }
  };

  const handleCopyVerificationCode = async () => {
    if (!verificationCode) return;
    const ok = await copyTextSafe(verificationCode);
    if (ok) {
      setCodeCopied(true);
      setTimeout(() => setCodeCopied(false), 2000);
    }
  };

  const handleAdminUnlock = async (e) => {
    if (e) e.preventDefault();
    if (!window.gaajini?.verifyOwnerPasskey || !adminPasskey.trim() || isVerifyingLicense) return;
    setIsVerifyingLicense(true);
    setLicenseStatusMsg('');
    try {
      const res = await window.gaajini.verifyOwnerPasskey(adminPasskey);
      if (res?.activated) {
        window.gaajini?.setFocusable?.(false);
        setAdminPasskey('');
        setShowAdminUnlock(false);
        setIsActivated(true);
      } else {
        setLicenseStatusMsg(res?.message || 'Invalid admin passkey.');
      }
    } catch (err) {
      setLicenseStatusMsg(err?.message || 'Passkey check failed.');
    } finally {
      setIsVerifyingLicense(false);
    }
  };

  // Auto-size window horizontally & vertically dead-center under camera
  useEffect(() => {
    if (!window.gaajini?.resizeWindowBounds) return;
    const hasCodeBlock = answer && answer.includes('```');
    const desiredWidth = isWide ? 900 : (hasCodeBlock ? 820 : 660);

    const updateBounds = () => {
      if (!isActivated) {
        window.gaajini.resizeWindowBounds({ width: 520, height: showAdminUnlock ? 425 : 375 });
        return;
      }
      if (isCompact) {
        window.gaajini.resizeWindowBounds({ width: 660, height: 54 });
        return;
      }
      if (showSettings) {
        window.gaajini.resizeWindowBounds({ width: Math.max(desiredWidth, 680), height: 700 });
        return;
      }
      if (activeTab === 'cheat_sheet') {
        window.gaajini.resizeWindowBounds({ width: desiredWidth, height: 540 });
        return;
      }
      if (isAutoScrolling && answer) {
        // Compact Teleprompter reading strip so answers overflow & scroll visibly
        window.gaajini.resizeWindowBounds({ width: desiredWidth, height: 265 });
        return;
      }
      const innerH = answerInnerRef.current ? answerInnerRef.current.scrollHeight : 120;
      const updateBarH = updateInfo?.hasUpdate && !updateDismissed ? 38 : 0;
      const historyH = showHistoryPanel ? 120 : 0;
      const mainChrome = (showStylePanel ? 386 : 318) + updateBarH + historyH;
      window.gaajini.resizeWindowBounds({
        width: desiredWidth,
        height: Math.max(400, mainChrome + innerH)
      });
    };

    const rafId = requestAnimationFrame(updateBounds);
    let observer = null;
    if (typeof ResizeObserver !== 'undefined' && answerInnerRef.current) {
      observer = new ResizeObserver(() => requestAnimationFrame(updateBounds));
      observer.observe(answerInnerRef.current);
    }
    return () => {
      cancelAnimationFrame(rafId);
      if (observer) observer.disconnect();
    };
  }, [isActivated, licenseChecked, showAdminUnlock, answer, isGenerating, isCompact, isWide, isAutoScrolling, showSettings, showStylePanel, showHistoryPanel, updateInfo, updateDismissed, activeTab, fontSize, mode]);

  if (!licenseChecked || !isActivated) {
    return (
      <div
        style={{ opacity, fontSize: `${fontSize}px` }}
        class="h-screen w-screen flex flex-col bg-[#101216]/95 backdrop-blur-3xl text-slate-100 border border-white/[0.10] rounded-2xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.9)] overflow-hidden"
      >
        <div class="h-[1px] w-full hairline shrink-0"></div>

        <div class="drag-region h-12 px-3 flex items-center justify-between gap-2 border-b border-white/[0.08] bg-white/[0.02] shrink-0">
          <div class="flex items-center gap-2">
            <span class="text-xs font-black tracking-wider text-slate-100">GAAJINI</span>
            <div class="flex items-center gap-1 text-[10px] text-slate-300 bg-white/[0.05] px-2 py-0.5 rounded-full border border-white/[0.08]">
              <Shield size={10} class="text-slate-200" />
              <span class="font-medium tracking-tight">Undetectable</span>
            </div>
          </div>
          <div class="flex items-center gap-1 text-slate-400">
            <button
              onClick={() => window.gaajini?.minimizeWindow()}
              class="p-1.5 rounded-lg hover:bg-white/[0.08] hover:text-white transition"
              aria-label="Minimize"
            >
              <Minus size={12} />
            </button>
            <button
              onClick={() => window.gaajini?.closeWindow()}
              class="p-1.5 rounded-lg hover:bg-red-500/20 hover:text-red-300 transition"
              aria-label="Close"
            >
              <X size={12} />
            </button>
          </div>
        </div>

        <div class="flex-1 flex flex-col items-center justify-center p-5 text-center gap-3.5">
          <div class="w-10 h-10 rounded-full bg-white/[0.06] border border-white/[0.12] flex items-center justify-center text-slate-200">
            <Lock size={18} />
          </div>

          <div class="space-y-1">
            <h2 class="text-sm font-bold tracking-wide text-slate-100">
              DEVICE VERIFICATION REQUIRED
            </h2>
            <p class="text-[11px] text-slate-400 max-w-sm leading-relaxed">
              Send this machine code to the admin to grant lifelong access. Once activated, it stays unlocked forever on this device.
            </p>
          </div>

          <div class="w-full max-w-sm flex items-center justify-between gap-2 bg-black/50 border border-white/[0.12] rounded-xl px-3.5 py-2.5">
            <span class="font-mono text-sm font-bold tracking-widest text-slate-100 select-all">
              {verificationCode || 'Generating...'}
            </span>
            <button
              onClick={handleCopyVerificationCode}
              disabled={!verificationCode}
              class="flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-slate-200 transition disabled:opacity-40"
            >
              {codeCopied ? <Check size={12} /> : <Copy size={12} />}
              {codeCopied ? 'Copied' : 'Copy'}
            </button>
          </div>

          <button
            onClick={handleVerifyLicense}
            disabled={!licenseChecked || isVerifyingLicense}
            class="w-full max-w-sm flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-white text-slate-950 font-bold text-xs tracking-wide transition disabled:opacity-50"
          >
            <RefreshCw size={13} class={isVerifyingLicense ? 'animate-spin' : ''} />
            {isVerifyingLicense ? 'Checking Access...' : 'Verify & Activate'}
          </button>

          {licenseStatusMsg && (
            <p class="text-[11px] text-amber-300/90 max-w-sm leading-snug">
              {licenseStatusMsg}
            </p>
          )}

          <div class="pt-1 flex flex-col items-center gap-2 w-full max-w-sm">
            <button
              type="button"
              onClick={() => {
                const next = !showAdminUnlock;
                setShowAdminUnlock(next);
                if (!next) window.gaajini?.setFocusable?.(false);
              }}
              class="text-[10px] text-slate-500 hover:text-slate-300 transition underline underline-offset-2"
            >
              {showAdminUnlock ? 'Hide Admin Passkey' : 'Admin Passkey'}
            </button>

            {showAdminUnlock && (
              <form onSubmit={handleAdminUnlock} class="w-full flex items-center gap-2">
                <input
                  type="password"
                  value={adminPasskey}
                  onInput={(e) => setAdminPasskey(e.target.value)}
                  onMouseDown={() => window.gaajini?.setFocusable?.(true)}
                  onFocus={() => window.gaajini?.setFocusable?.(true)}
                  onBlur={() => window.gaajini?.setFocusable?.(false)}
                  placeholder="Enter admin passkey..."
                  class="flex-1 bg-black/50 border border-white/[0.12] rounded-lg px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-white/30"
                />
                <button
                  type="submit"
                  disabled={!adminPasskey.trim() || isVerifyingLicense}
                  class="px-3 py-1.5 rounded-lg bg-white/[0.10] hover:bg-white/[0.20] text-slate-100 text-xs font-semibold transition disabled:opacity-40"
                >
                  Unlock
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{ opacity, fontSize: `${fontSize}px` }}
      class="h-screen w-screen flex flex-col bg-[#101216]/95 backdrop-blur-3xl text-slate-100 border border-white/[0.10] rounded-2xl shadow-[0_20px_60px_-15px_rgba(0,0,0,0.9)] overflow-hidden transition-all duration-200"
    >
      {/* Top Glare-Free Neutral Hairline */}
      <div class="h-[1px] w-full hairline shrink-0"></div>

      {/* Centered Draggable Titlebar — Close (X) & Controls Always Visible */}
      <div class="drag-region h-12 px-3 flex items-center justify-between gap-2 border-b border-white/[0.08] bg-white/[0.02] shrink-0">
        {/* Brand & Stealth Shield */}
        <div class="flex items-center gap-2 min-w-0">
          <div class="relative flex items-center justify-center shrink-0">
            <div class={`w-2 h-2 rounded-full ${isListening ? 'bg-slate-200' : 'bg-slate-500'}`}></div>
            {isListening && (
              <div class="absolute w-3.5 h-3.5 rounded-full bg-slate-300/25 animate-ping"></div>
            )}
          </div>

          <span class="text-xs font-black tracking-wider text-slate-100 shrink-0">
            GAAJINI
          </span>

          {/* Stealth Status Pill */}
          <div
            aria-label="Hardware screen protection"
            class="flex items-center gap-1 text-[10px] text-slate-300 bg-white/[0.05] px-2 py-0.5 rounded-full border border-white/[0.08] shrink-0"
          >
            <Shield size={10} class={isStealth ? 'text-slate-200' : 'text-amber-300'} />
            <span class="font-medium tracking-tight">
              {isStealth ? 'Undetectable' : 'Visible'}
            </span>
          </div>

          {updateInfo?.hasUpdate && (
            <button
              onClick={handleInstallUpdate}
              disabled={isUpdating}
              class="no-drag flex items-center gap-1 text-[10px] font-semibold text-amber-200 bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-60 px-2 py-0.5 rounded-full border border-amber-400/35 shrink-0 transition"
            >
              <ArrowUpCircle size={10} />
              <span>{isUpdating ? (updateProgressMsg || 'Updating...') : (updateInfo.aheadBy > 1 ? `Update (${updateInfo.aheadBy})` : 'Update Now')}</span>
            </button>
          )}

          {isClickThrough && (
            <span class="text-[9px] font-mono text-slate-200 bg-white/[0.10] px-1.5 py-0.5 rounded border border-white/[0.15] shrink-0">
              PASS-THROUGH (Ctrl+Shift+M)
            </span>
          )}

          {/* Subtle Neutral Audio Activity Bars */}
          {isListening && (
            <div class="flex items-center gap-0.5 h-3.5 px-1 shrink-0">
              <span class="w-[2px] bg-slate-300/80 rounded-full wave-bar-1"></span>
              <span class="w-[2px] bg-slate-300/80 rounded-full wave-bar-2"></span>
              <span class="w-[2px] bg-slate-300/80 rounded-full wave-bar-3"></span>
              <span class="w-[2px] bg-slate-300/80 rounded-full wave-bar-4"></span>
            </div>
          )}
        </div>

        {/* Right Window Controls (Guaranteed Visible) */}
        <div class="no-drag flex items-center gap-1 shrink-0">
          {/* Expand Width Toggle */}
          <button
            onClick={() => setIsWide((w) => !w)}
            aria-label={isWide ? 'Standard width' : 'Expand horizontally'}
            class={`p-1.5 rounded-lg transition border ${isWide
                ? 'bg-white/[0.12] text-slate-100 border-white/[0.20]'
                : 'text-slate-400 hover:bg-white/[0.06] border-transparent hover:text-slate-200'
              }`}
          >
            <MoveHorizontal size={13} />
          </button>

          {/* Notes Toggle */}
          <button
            onClick={() => setActiveTab(activeTab === 'live' ? 'cheat_sheet' : 'live')}
            aria-label="Toggle Notes"
            class={`p-1.5 rounded-lg transition border ${activeTab === 'cheat_sheet'
                ? 'bg-white/[0.12] text-slate-100 border-white/[0.20]'
                : 'text-slate-400 hover:bg-white/[0.06] border-transparent hover:text-slate-200'
              }`}
          >
            <BookOpen size={13} />
          </button>

          {/* Compact Pill Toggle */}
          <button
            onClick={() => setIsCompact(!isCompact)}
            aria-label={isCompact ? 'Expand window' : 'Compact bar mode'}
            class="p-1.5 rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-slate-200 transition"
          >
            {isCompact ? <Maximize2 size={13} /> : <Minimize2 size={13} />}
          </button>

          {/* Settings */}
          <button
            onClick={() => setShowSettings(!showSettings)}
            class="p-1.5 rounded-lg text-slate-400 hover:bg-white/[0.06] hover:text-slate-200 transition"
            aria-label="Settings and Profile"
          >
            <Settings size={13} />
          </button>

          <div class="w-[1px] h-3.5 bg-white/[0.12] mx-0.5"></div>

          {/* Minimize & Close (Always Visible) */}
          <button
            onClick={() => window.gaajini?.minimizeWindow()}
            aria-label="Minimize"
            class="p-1.5 rounded-lg text-slate-400 hover:bg-white/[0.08] hover:text-slate-100"
          >
            <Minus size={12} />
          </button>
          <button
            onClick={() => window.gaajini?.closeWindow()}
            aria-label="Close"
            class="p-1.5 rounded-lg text-slate-300 bg-white/[0.04] hover:bg-rose-500/25 hover:text-rose-200 border border-white/[0.08]"
          >
            <X size={13} />
          </button>
        </div>
      </div>

      {/* GitHub Update Notice Banner */}
      {!isCompact && updateInfo?.hasUpdate && !updateDismissed && (
        <div class="px-3 py-1.5 bg-amber-500/15 border-b border-amber-400/25 flex items-center justify-between gap-2 text-[11px] shrink-0">
          <div class="flex items-center gap-1.5 min-w-0 text-amber-100">
            <ArrowUpCircle size={12} class="shrink-0 text-amber-300" />
            <span class="truncate">
              New commit on GitHub (<b class="font-mono">{updateInfo.shortSha}</b>): {updateInfo.commitMessage || 'New update available'}
            </span>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button
              onClick={handleInstallUpdate}
              disabled={isUpdating}
              class="px-2 py-0.5 rounded bg-amber-200 hover:bg-white disabled:opacity-60 text-slate-900 text-[10px] font-bold transition"
            >
              {isUpdating ? (updateProgressMsg || 'Updating...') : 'Update & Restart'}
            </button>
            <button
              onClick={() => setUpdateDismissed(true)}
              class="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 text-[10px]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Container */}
      {!isCompact && (
        <div class="flex-1 flex flex-col p-3 overflow-hidden gap-2.5">
          {activeTab === 'live' ? (
            <>
              {/* Transcript Box */}
              <div class="h-24 glass-card rounded-xl p-2.5 flex flex-col justify-between transition-all shrink-0">
                <div class="flex items-center justify-between text-[11px] text-slate-400">
                  <div class="flex items-center gap-1.5">
                    <div class="flex items-center gap-1 text-[10px] font-semibold text-slate-300">
                      <Volume2 size={12} class={isListening ? 'text-slate-200' : 'text-slate-500'} />
                      LIVE AUDIO FEED
                    </div>
                    {loopbackEnabled && (
                      <span class="flex items-center gap-1 text-[9px] font-mono text-slate-300 bg-white/[0.06] px-1.5 py-0.2 rounded border border-white/[0.10]">
                        {isListening && (
                          <span class={`w-1.5 h-1.5 rounded-full ${isAudioSignalLive ? 'bg-slate-100 animate-pulse' : 'bg-slate-500'}`}></span>
                        )}
                        {isAudioSignalLive ? 'SIGNAL LIVE' : 'WASAPI INTERVIEWER'}
                      </span>
                    )}
                    <button
                      onClick={toggleMic}
                      aria-label="Toggle Microphone"
                      class={`flex items-center gap-1 text-[9px] font-mono px-1.5 py-0.2 rounded border transition ${micEnabled
                          ? 'bg-slate-200 text-slate-900 border-slate-300 font-semibold'
                          : 'bg-black/40 text-slate-400 border-white/[0.08] hover:text-slate-200'
                        }`}
                    >
                      {micEnabled ? <Mic size={9} /> : <MicOff size={9} />}
                      {micEnabled ? 'MIC ON' : 'MIC OFF'}
                    </button>
                    {isListening && (
                      <span class="text-[10px] font-mono text-slate-400 bg-white/[0.03] px-1.5 py-0.2 rounded">
                        ⏱ {formatTime(timerSeconds)}
                      </span>
                    )}
                  </div>

                  {/* Ask Now, Hold (Long Question), Font Zoom & Clear */}
                  <div class="flex items-center gap-1.5 text-slate-400">
                    <button
                      onClick={() => setHoldAutoAsk((h) => !h)}
                      aria-label="Hold auto-ask for long multi-part questions"
                      class={`text-[9px] font-mono px-1.5 py-0.5 rounded border transition ${holdAutoAsk
                          ? 'bg-amber-200 text-slate-900 border-amber-300 font-semibold'
                          : 'bg-black/40 text-slate-400 border-white/[0.08] hover:text-slate-200'
                        }`}
                    >
                      {holdAutoAsk ? 'HOLD ON' : 'Hold'}
                    </button>
                    {(transcript || interimTranscript) && (
                      <button
                        onClick={() => {
                          const q = utteranceBufferRef.current.trim() || `${transcript} ${interimTranscript}`.trim();
                          utteranceBufferRef.current = '';
                          clearTimeout(silenceTimerRef.current);
                          if (q) handleAskAI(q);
                        }}
                        class="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-200 hover:bg-white text-slate-900 transition"
                        aria-label="Ask Now"
                      >
                        ⚡ Ask Now
                      </button>
                    )}
                    <button
                      onClick={() => setFontSize((s) => Math.max(11, s - 1))}
                      class="hover:text-white p-1 rounded hover:bg-white/[0.05]"
                      aria-label="Decrease font size"
                    >
                      <ZoomOut size={11} />
                    </button>
                    <button
                      onClick={() => setFontSize((s) => Math.min(20, s + 1))}
                      class="hover:text-white p-1 rounded hover:bg-white/[0.05]"
                      aria-label="Increase font size"
                    >
                      <ZoomIn size={11} />
                    </button>
                    {(transcript || interimTranscript) && (
                      <button
                        onClick={() => {
                          clearTimeout(silenceTimerRef.current);
                          utteranceBufferRef.current = '';
                          interimBufferRef.current = '';
                          lastFlushedInterimRef.current = '';
                          pendingQueuedQueryRef.current = '';
                          lastAskedQueryRef.current = '';
                          shouldReplaceTranscriptRef.current = false;
                          setTranscript('');
                          setInterimTranscript('');
                        }}
                        class="hover:text-rose-300 p-1 rounded hover:bg-white/[0.05]"
                        aria-label="Clear transcript"
                      >
                        <Trash2 size={11} />
                      </button>
                    )}
                  </div>
                </div>

                <div class="flex-1 overflow-y-auto font-mono text-slate-200 select-text leading-relaxed mt-1">
                  {transcript || (
                    <span class="text-slate-500 text-[11px] italic">
                      {micEnabled
                        ? 'Listening to interviewer speakers + your microphone...'
                        : 'Listening to interviewer audio only (Mic is OFF to save tokens when you answer)...'}
                    </span>
                  )}
                  {interimTranscript && (
                    <span class="text-slate-300 ml-1 italic">{interimTranscript}</span>
                  )}
                </div>
              </div>

              {/* AI Co-Pilot Answer Card */}
              <div class="flex-1 glass-card rounded-xl p-3 flex flex-col overflow-hidden relative">
                {/* Card Header Bar */}
                <div class="flex items-center justify-between text-xs pb-2 border-b border-white/[0.08] mb-2 shrink-0">
                  <div class="flex items-center gap-1.5">
                    <Sparkles size={13} class="text-slate-300" />
                    <span class="font-bold tracking-tight text-slate-200">
                      GAAJINI RESPONSE
                    </span>
                    <button
                      onClick={() => setShowStylePanel((v) => !v)}
                      aria-label="Answer style preferences"
                      class={`text-[9px] font-medium px-2 py-0.5 rounded-full border transition ${showStylePanel
                          ? 'bg-slate-200 text-slate-900 border-slate-300 font-semibold'
                          : 'bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 border-white/[0.08]'
                        }`}
                    >
                      {responseTone === 'simple' ? 'Simple' : 'Formal'} · {responseLength} · {codingLanguage}
                    </button>
                  </div>

                  <div class="flex items-center gap-1.5 text-slate-400">
                    {/* Teleprompter Auto-Scroll Controls */}
                    <button
                      onClick={() => setIsAutoScrolling(!isAutoScrolling)}
                      class={`flex items-center gap-1 text-[10px] font-medium px-2.5 py-0.5 rounded-full border transition ${isAutoScrolling
                          ? 'bg-slate-200 text-slate-900 border-slate-300 font-semibold'
                          : 'bg-white/[0.03] hover:bg-white/[0.08] text-slate-300 border-white/[0.08]'
                        }`}
                      aria-label="Teleprompter auto-scroll"
                    >
                      {isAutoScrolling ? <Pause size={9} /> : <Play size={9} />}
                      {isAutoScrolling ? 'Scrolling' : 'Teleprompter'}
                    </button>

                    {isAutoScrolling && (
                      <>
                        <button
                          onClick={() =>
                            setScrollSpeed((s) => (s >= 2.4 ? 0.8 : Number((s + 0.4).toFixed(1))))
                          }
                          class="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/[0.06] text-slate-200 border border-white/[0.10] hover:bg-white/[0.12]"
                          aria-label="Cycle scroll speed"
                        >
                          {scrollSpeed}x
                        </button>
                        <button
                          onClick={() => {
                            scrollFloatRef.current = 0;
                            if (answerContainerRef.current) answerContainerRef.current.scrollTop = 0;
                          }}
                          class="text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-white/[0.06] text-slate-200 border border-white/[0.10] hover:bg-white/[0.12]"
                          aria-label="Rewind teleprompter"
                        >
                          ↺
                        </button>
                      </>
                    )}

                    {answer && (
                      <button
                        onClick={copyAnswer}
                        class="flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] hover:text-white transition"
                      >
                        {copied ? <Check size={10} class="text-slate-200" /> : <Copy size={10} />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    )}

                    {sessionHistory.length > 0 && (
                      <button
                        onClick={() => setShowHistoryPanel((v) => !v)}
                        class={`flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full border transition ${showHistoryPanel
                            ? 'bg-slate-200 text-slate-900 border-slate-300 font-semibold'
                            : 'bg-white/[0.03] hover:bg-white/[0.08] border-white/[0.08] hover:text-white'
                          }`}
                        aria-label="Toggle Q&A history"
                      >
                        <History size={10} /> {sessionHistory.length}
                      </button>
                    )}

                    {sessionHistory.length > 0 && (
                      <button
                        onClick={exportSession}
                        class="flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.08] hover:text-white transition"
                        aria-label="Export session"
                      >
                        <Download size={10} /> Export
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Answer Style Drawer (Format / Length / Tone / STAR / Fillers) */}
                {showStylePanel && (
                  <div class="mb-2 p-2 rounded-lg bg-black/45 border border-white/[0.08] flex flex-wrap items-center gap-2 text-[10px] shrink-0">
                    <div class="flex items-center gap-1">
                      <span class="text-slate-400 font-semibold">Format:</span>
                      {['balanced', 'bullets', 'paragraph'].map((fmt) => (
                        <button
                          key={fmt}
                          onClick={() => setResponseFormat(fmt)}
                          class={`px-1.5 py-0.5 rounded capitalize ${responseFormat === fmt ? 'bg-slate-200 text-slate-900 font-semibold' : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.10]'
                            }`}
                        >
                          {fmt}
                        </button>
                      ))}
                    </div>
                    <div class="flex items-center gap-1">
                      <span class="text-slate-400 font-semibold">Length:</span>
                      {['concise', 'balanced', 'detailed'].map((len) => (
                        <button
                          key={len}
                          onClick={() => setResponseLength(len)}
                          class={`px-1.5 py-0.5 rounded capitalize ${responseLength === len ? 'bg-slate-200 text-slate-900 font-semibold' : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.10]'
                            }`}
                        >
                          {len}
                        </button>
                      ))}
                    </div>
                    <div class="flex items-center gap-1">
                      <span class="text-slate-400 font-semibold">Tone:</span>
                      {['simple', 'formal'].map((t) => (
                        <button
                          key={t}
                          onClick={() => setResponseTone(t)}
                          class={`px-1.5 py-0.5 rounded capitalize ${responseTone === t ? 'bg-slate-200 text-slate-900 font-semibold' : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.10]'
                            }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() => setUseStarMethod((v) => !v)}
                      class={`px-1.5 py-0.5 rounded border ${useStarMethod ? 'bg-slate-200 text-slate-900 border-slate-300 font-semibold' : 'bg-black/40 text-slate-400 border-white/[0.08]'
                        }`}
                    >
                      STAR: {useStarMethod ? 'ON' : 'OFF'}
                    </button>
                    <button
                      onClick={() => setUseFillerWords((v) => !v)}
                      class={`px-1.5 py-0.5 rounded border ${useFillerWords ? 'bg-slate-200 text-slate-900 border-slate-300 font-semibold' : 'bg-black/40 text-slate-400 border-white/[0.08]'
                        }`}
                    >
                      Fillers: {useFillerWords ? 'ON' : 'OFF'}
                    </button>
                    <div class="flex flex-wrap items-center gap-1">
                      <span class="text-slate-400 font-semibold">Code:</span>
                      {['Auto', 'Python', 'Java', 'C++', 'JavaScript', 'TypeScript', 'C#', 'Go', 'SQL'].map((lang) => (
                        <button
                          key={lang}
                          onClick={() => setCodingLanguage(lang)}
                          class={`px-1.5 py-0.5 rounded ${codingLanguage === lang ? 'bg-slate-200 text-slate-900 font-semibold' : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.10]'
                            }`}
                        >
                          {lang}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Inline Q&A Turn History Drawer */}
                {showHistoryPanel && sessionHistory.length > 0 && (
                  <div class="mb-2 p-2 rounded-lg bg-black/50 border border-white/[0.08] max-h-36 overflow-y-auto space-y-1 text-[11px] shrink-0">
                    <div class="text-[10px] text-slate-400 font-semibold uppercase tracking-wide px-1">
                      Session Q&amp;A Turns (click to view)
                    </div>
                    {[...sessionHistory].reverse().map((item, revIdx) => (
                      <button
                        key={`${item.timestamp}-${revIdx}`}
                        onClick={() => {
                          setAnswer(item.answer);
                          rootQuestionRef.current = item.question;
                          setShowHistoryPanel(false);
                        }}
                        class="w-full text-left px-2 py-1 rounded bg-white/[0.03] hover:bg-white/[0.09] border border-white/[0.05] transition flex items-center justify-between gap-2"
                      >
                        <span class="truncate text-slate-200">{item.question}</span>
                        <span class="text-[9px] font-mono text-slate-500 shrink-0">{item.timestamp}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Content Stream */}
                <div
                  ref={answerContainerRef}
                  class="flex-1 overflow-y-auto select-text leading-relaxed text-slate-100 pr-1"
                >
                  <div ref={answerInnerRef} class="space-y-2 pb-4">
                    {isGenerating && !answer && (
                      <div class="flex items-center gap-2 text-slate-400 animate-pulse text-xs py-4">
                        <div class="w-2 h-2 rounded-full bg-slate-300 animate-ping"></div>
                        Drafting natural spoken answer...
                      </div>
                    )}

                    {answer ? (
                      <>
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{
                            table({ children }) {
                              return (
                                <div class="overflow-x-auto my-2 rounded-lg border border-white/[0.12]">
                                  <table class="w-full text-left border-collapse text-[12px]">{children}</table>
                                </div>
                              );
                            },
                            thead({ children }) {
                              return <thead class="bg-white/[0.07] text-slate-200">{children}</thead>;
                            },
                            th({ children }) {
                              return <th class="px-2.5 py-1.5 font-semibold border-b border-white/[0.10]">{children}</th>;
                            },
                            td({ children }) {
                              return <td class="px-2.5 py-1.5 border-t border-white/[0.06] text-slate-200 align-top">{children}</td>;
                            },
                            code({ node, inline, className, children, ...props }) {
                              const match = /language-(\w+)/.exec(className || '');
                              const rawCode = String(children).replace(/\n$/, '');
                              const isBlockCopied = copiedCodeBlock === rawCode;
                              return !inline && match ? (
                                <div class="rounded-lg overflow-hidden border border-white/[0.10] my-2">
                                  <div class="bg-black/60 px-3 py-1.5 flex items-center justify-between border-b border-white/[0.08]">
                                    <span class="text-[10px] font-mono text-slate-300 uppercase">
                                      {match[1]}
                                    </span>
                                    <button
                                      onClick={() => {
                                        navigator.clipboard.writeText(rawCode);
                                        setCopiedCodeBlock(rawCode);
                                        setTimeout(() => setCopiedCodeBlock(''), 1500);
                                      }}
                                      class="flex items-center gap-1 text-[10px] text-slate-300 hover:text-white bg-white/[0.06] hover:bg-white/[0.14] px-2 py-0.5 rounded transition"
                                    >
                                      {isBlockCopied ? <Check size={10} /> : <Copy size={10} />}
                                      {isBlockCopied ? 'Copied' : 'Copy Code'}
                                    </button>
                                  </div>
                                  <SyntaxHighlighter
                                    style={vscDarkPlus}
                                    language={match[1]}
                                    PreTag="div"
                                    className="!bg-[#0c0e13] !p-3 !m-0 !text-[12px]"
                                    {...props}
                                  >
                                    {rawCode}
                                  </SyntaxHighlighter>
                                </div>
                              ) : (
                                <code class="bg-white/[0.08] px-1.5 py-0.5 rounded text-slate-200 font-mono text-[11px]" {...props}>
                                  {children}
                                </code>
                              );
                            }
                          }}
                        >
                          {answer}
                        </ReactMarkdown>

                        {!isGenerating && (
                          <div class="flex flex-wrap items-center gap-1.5 pt-2 mt-2 border-t border-white/[0.06]">
                            <button
                              onClick={() =>
                                handleAskAI(rootQuestionRef.current || 'Explain that much shorter.', {
                                  skipCache: true,
                                  keepRootQuestion: true,
                                  styleOverrides: { responseLength: 'concise', responseTone: 'simple', responseFormat: 'bullets' }
                                })
                              }
                              class="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.04] hover:bg-white/[0.10] text-slate-300 border border-white/[0.08] transition"
                            >
                              Shorter
                            </button>
                            <button
                              onClick={() =>
                                handleAskAI(
                                  rootQuestionRef.current
                                    ? `${rootQuestionRef.current} (Explain in much simpler, everyday words with one tiny example.)`
                                    : 'Explain that in much simpler, everyday words with one tiny example.',
                                  {
                                    skipCache: true,
                                    keepRootQuestion: true,
                                    styleOverrides: { responseTone: 'simple', responseLength: 'concise' }
                                  }
                                )
                              }
                              class="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.04] hover:bg-white/[0.10] text-slate-300 border border-white/[0.08] transition"
                            >
                              Simpler
                            </button>
                            <button
                              onClick={() =>
                                handleAskAI(
                                  rootQuestionRef.current
                                    ? `${rootQuestionRef.current} (Format strictly as crisp scannable bullet points.)`
                                    : 'Format that as crisp bullet points I can scan fast.',
                                  {
                                    skipCache: true,
                                    keepRootQuestion: true,
                                    styleOverrides: { responseFormat: 'bullets' }
                                  }
                                )
                              }
                              class="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.04] hover:bg-white/[0.10] text-slate-300 border border-white/[0.08] transition"
                            >
                              Bullets
                            </button>
                            <button
                              onClick={() =>
                                handleAskAI(
                                  rootQuestionRef.current
                                    ? `Give a short, optimal code or SQL example for: ${rootQuestionRef.current}`
                                    : 'Give me a short, optimal code or SQL example for that.',
                                  {
                                    skipCache: true,
                                    keepRootQuestion: true
                                  }
                                )
                              }
                              class="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.04] hover:bg-white/[0.10] text-slate-300 border border-white/[0.08] transition"
                            >
                              + Example
                            </button>
                            <button
                              onClick={() =>
                                handleAskAI(
                                  rootQuestionRef.current
                                    ? `What are the 2 likeliest interviewer follow-up questions for "${rootQuestionRef.current}" and a 1-sentence simple answer for each?`
                                    : 'What are the 2 likeliest follow-up questions for that and simple 1-sentence answers?',
                                  {
                                    skipCache: true,
                                    keepRootQuestion: true,
                                    styleOverrides: { responseFormat: 'bullets', responseTone: 'simple' }
                                  }
                                )
                              }
                              class="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.04] hover:bg-white/[0.10] text-slate-300 border border-white/[0.08] transition"
                            >
                              Follow-Ups
                            </button>
                          </div>
                        )}
                      </>
                    ) : !deepgramKey || (aiProvider !== 'ollama' && !aiKey) ? (
                      <div class="p-3 rounded-xl bg-black/35 border border-white/[0.08] space-y-2 text-xs">
                        <div class="flex items-center justify-between">
                          <span class="font-bold text-slate-100">Quick First-Time Setup</span>
                          <span class="text-[10px] text-slate-400">Saved permanently on this PC</span>
                        </div>
                        <div class="space-y-1.5 text-[11px] text-slate-300">
                          <div class="flex items-center justify-between px-2 py-1 rounded bg-white/[0.03]">
                            <span>1. Deepgram STT Key (live speech)</span>
                            <span class={deepgramKey ? 'text-slate-200 font-semibold' : 'text-amber-300'}>{deepgramKey ? 'Ready' : 'Needed'}</span>
                          </div>
                          <div class="flex items-center justify-between px-2 py-1 rounded bg-white/[0.03]">
                            <span>2. AI Key ({aiProvider === 'ollama' ? 'Local Ollama' : aiProvider.toUpperCase()})</span>
                            <span class={aiProvider === 'ollama' || aiKey ? 'text-slate-200 font-semibold' : 'text-amber-300'}>{aiProvider === 'ollama' || aiKey ? 'Ready' : 'Needed'}</span>
                          </div>
                          <div class="flex items-center justify-between px-2 py-1 rounded bg-white/[0.03]">
                            <span>3. Stealth Protection (ToolWindow + ExcludeCapture)</span>
                            <span class="text-slate-200 font-semibold">Active</span>
                          </div>
                        </div>
                        <div class="flex items-center gap-2 pt-1">
                          <button
                            onClick={() => {
                              setSettingsTab('ai');
                              setShowSettings(true);
                            }}
                            class="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-white text-slate-900 text-[11px] font-bold transition"
                          >
                            Configure Keys
                          </button>
                          <button
                            onClick={() => window.gaajini?.openWebPortal?.()}
                            class="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 text-[11px] font-medium border border-white/[0.08] transition"
                          >
                            Open Prep Portal
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div class="flex flex-col items-center justify-center text-center text-slate-400 text-xs gap-2 py-4">
                        <div class="w-9 h-9 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center text-slate-300">
                          <Terminal size={16} />
                        </div>
                        <div class="space-y-0.5">
                          <span class="font-medium text-slate-200">Ready &amp; Centered Under Camera</span>
                          <p class="text-[11px] text-slate-400 max-w-[360px]">
                            Press Start below to capture interviewer speech cleanly without recording your own voice. Press <b class="text-slate-200">Ctrl+Shift+S</b> for screen coding solve.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Prompt Input Bar */}
              <div class="flex items-center gap-2 bg-black/45 p-1.5 rounded-xl border border-white/[0.08] focus-within:border-white/[0.25] transition shrink-0">
                <div class="pl-2 text-slate-500">
                  <Sparkles size={13} />
                </div>
                <input
                  type="text"
                  value={customQuestion}
                  onMouseDown={() => window.gaajini?.setFocusable?.(true)}
                  onFocus={() => window.gaajini?.setFocusable?.(true)}
                  onBlur={() => {
                    if (!showSettings && activeTab !== 'cheat_sheet') {
                      window.gaajini?.setFocusable?.(false);
                    }
                  }}
                  onChange={(e) => setCustomQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      handleAskAI();
                      e.currentTarget.blur();
                      window.gaajini?.setFocusable?.(false);
                    }
                  }}
                  placeholder="Ask anything or paste coding problem..."
                  class="flex-1 bg-transparent text-xs text-slate-100 placeholder-slate-500 focus:outline-none"
                />
                <button
                  onClick={() => handleAskAI()}
                  disabled={isGenerating || (!customQuestion && !transcript)}
                  class="p-1.5 rounded-lg bg-slate-200 hover:bg-white disabled:opacity-35 text-slate-900 transition shadow-sm"
                  aria-label="Submit to AI"
                >
                  <Send size={12} />
                </button>
              </div>

              {/* Footer Action Controls: Mic ON/OFF + Live Copilot Start/Stop */}
              <div class="flex items-center gap-2 shrink-0">
                <button
                  onClick={toggleMic}
                  aria-label="Toggle Microphone"
                  class={`py-2.5 px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition ${micEnabled
                      ? 'bg-slate-200 text-slate-900 border-slate-300 hover:bg-white'
                      : 'bg-white/[0.04] text-slate-300 border-white/[0.10] hover:bg-white/[0.08]'
                    }`}
                >
                  {micEnabled ? <Mic size={13} /> : <MicOff size={13} />}
                  <span>{micEnabled ? 'Mic: ON' : 'Mic: OFF'}</span>
                </button>

                <button
                  onClick={toggleListening}
                  class={`flex-1 py-2.5 rounded-xl text-xs font-bold tracking-wide flex items-center justify-center gap-2 transition-all border ${isListening
                      ? 'bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border-rose-400/35'
                      : 'bg-slate-200 hover:bg-white text-slate-900 border-slate-300 shadow-sm'
                    }`}
                >
                  <Headphones size={14} />
                  {isListening ? 'DISCONNECT COPILOT' : 'START LIVE INTERVIEW COPILOT'}
                </button>
              </div>
            </>
          ) : (
            /* Usage Analytics, Complete History & Personal Cheat Sheet */
            <div class="flex-1 glass-card rounded-xl p-3 flex flex-col gap-2.5 overflow-hidden">
              <div class="flex items-center justify-between text-xs pb-2 border-b border-white/[0.08] shrink-0">
                <div class="flex items-center gap-1.5">
                  <BookOpen size={13} class="text-slate-300" />
                  <span class="font-bold tracking-tight text-slate-200">
                    USAGE STATS, FULL HISTORY &amp; NOTES
                  </span>
                </div>
                <div class="flex items-center gap-2">
                  <button
                    onClick={() =>
                      setUsageStats({ totalQuestions: 0, totalSessions: 0, cacheHits: 0, screenSolves: 0, allQuestions: [] })
                    }
                    class="text-[10px] text-slate-400 hover:text-rose-300 px-1.5 py-0.5 rounded bg-white/[0.04]"
                  >
                    Reset Stats
                  </button>
                  <button
                    onClick={() => setActiveTab('live')}
                    class="text-[10px] text-slate-200 bg-white/[0.08] hover:bg-white/[0.15] px-2 py-0.5 rounded"
                  >
                    Back to Live
                  </button>
                </div>
              </div>

              {/* Lifetime Usage Counters */}
              <div class="grid grid-cols-4 gap-2 shrink-0">
                <div class="p-2 rounded-lg bg-black/40 border border-white/[0.07] text-center">
                  <div class="text-sm font-black text-slate-100">{usageStats.totalQuestions}</div>
                  <div class="text-[9px] text-slate-400 uppercase tracking-wider">Questions</div>
                </div>
                <div class="p-2 rounded-lg bg-black/40 border border-white/[0.07] text-center">
                  <div class="text-sm font-black text-slate-100">{usageStats.totalSessions}</div>
                  <div class="text-[9px] text-slate-400 uppercase tracking-wider">Sessions</div>
                </div>
                <div class="p-2 rounded-lg bg-black/40 border border-white/[0.07] text-center">
                  <div class="text-sm font-black text-slate-100">{usageStats.cacheHits}</div>
                  <div class="text-[9px] text-slate-400 uppercase tracking-wider">0ms Hits</div>
                </div>
                <div class="p-2 rounded-lg bg-black/40 border border-white/[0.07] text-center">
                  <div class="text-sm font-black text-slate-100">{usageStats.screenSolves}</div>
                  <div class="text-[9px] text-slate-400 uppercase tracking-wider">Screen Solves</div>
                </div>
              </div>

              {/* Complete Question History */}
              <div class="flex-1 min-h-0 flex flex-col gap-1 overflow-hidden">
                <div class="text-[10px] font-semibold text-slate-400 uppercase tracking-wider shrink-0">
                  All Questions Asked ({usageStats.allQuestions.length}) — Click any to view answer
                </div>
                <div class="flex-1 overflow-y-auto space-y-1 pr-1 bg-black/25 rounded-lg p-1.5 border border-white/[0.05]">
                  {usageStats.allQuestions.length === 0 ? (
                    <div class="text-[11px] text-slate-500 italic text-center py-4">
                      No questions asked yet. Your complete interview history will be saved here permanently.
                    </div>
                  ) : (
                    usageStats.allQuestions.map((item, idx) => (
                      <button
                        key={`${item.timestamp}-${idx}`}
                        onClick={() => {
                          setAnswer(item.answer);
                          rootQuestionRef.current = item.question;
                          setActiveTab('live');
                        }}
                        class="w-full text-left px-2 py-1.5 rounded bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.05] transition flex items-center justify-between gap-2"
                      >
                        <span class="truncate text-[11px] text-slate-200">{item.question}</span>
                        <span class="text-[9px] font-mono text-slate-400 shrink-0">
                          {item.source} · {item.timestamp}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Personal Talking Points */}
              <div class="h-24 flex flex-col shrink-0">
                <div class="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1">
                  Personal Talking Points (Saved on Disk)
                </div>
                <textarea
                  value={cheatNotes}
                  onChange={(e) => setCheatNotes(e.target.value)}
                  placeholder="Write your talking points, metrics, past projects, or salary expectations..."
                  class="flex-1 bg-black/35 border border-white/[0.07] rounded-lg p-2 text-xs text-slate-200 focus:outline-none font-mono resize-none leading-relaxed"
                ></textarea>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Settings Modal */}
      {showSettings && (
        <div class="absolute inset-0 bg-[#101216]/98 backdrop-blur-3xl p-4 z-50 flex flex-col justify-between overflow-hidden">
          <div class="flex flex-col flex-1 overflow-hidden">
            {/* Modal Title */}
            <div class="flex items-center justify-between pb-3 border-b border-white/[0.08] mb-3 shrink-0">
              <div class="flex items-center gap-2">
                <Settings size={15} class="text-slate-200" />
                <span class="text-xs font-black tracking-wider uppercase text-slate-200">
                  SYSTEM SETTINGS &amp; PROFILE
                </span>
              </div>
              <button
                onClick={() => setShowSettings(false)}
                class="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/[0.06]"
                aria-label="Close settings"
              >
                <X size={15} />
              </button>
            </div>

            {/* Settings Tabs */}
            <div class="flex bg-black/40 p-0.5 rounded-lg border border-white/[0.08] mb-3 text-[11px] shrink-0">
              <button
                onClick={() => setSettingsTab('ai')}
                class={`flex-1 py-1 rounded-md font-medium transition ${settingsTab === 'ai' ? 'bg-slate-200 text-slate-900' : 'text-slate-400'
                  }`}
              >
                AI &amp; Speech
              </button>
              <button
                onClick={() => setSettingsTab('audio')}
                class={`flex-1 py-1 rounded-md font-medium transition ${settingsTab === 'audio' ? 'bg-slate-200 text-slate-900' : 'text-slate-400'
                  }`}
              >
                Audio Hardware
              </button>
              <button
                onClick={() => setSettingsTab('profile')}
                class={`flex-1 py-1 rounded-md font-medium transition ${settingsTab === 'profile' ? 'bg-slate-200 text-slate-900' : 'text-slate-400'
                  }`}
              >
                Profile &amp; Resume
              </button>
            </div>

            {/* Tab Contents */}
            <div class="space-y-3 text-xs overflow-y-auto flex-1 pr-1">
              {settingsTab === 'ai' && (
                <>
                  <div>
                    <label class="block text-slate-400 mb-1 font-medium">Deepgram STT API Token (Live Speech)</label>
                    <input
                      type="password"
                      value={deepgramKey}
                      onChange={(e) => setDeepgramKey(e.target.value)}
                      placeholder="Enter Deepgram Nova-2 token..."
                      class="w-full bg-black/40 border border-white/[0.10] rounded-lg p-2 text-slate-100 text-xs focus:outline-none focus:border-slate-300"
                    />
                  </div>

                  <div class="grid grid-cols-2 gap-2">
                    <div>
                      <label class="block text-slate-400 mb-1 font-medium">AI Engine Provider</label>
                      <select
                        value={aiProvider.startsWith('gemini-') ? 'gemini' : aiProvider}
                        onChange={(e) => {
                          setAiProvider(e.target.value);
                          if (e.target.value === 'ollama') fetchOllamaModels();
                        }}
                        class="w-full bg-black/40 border border-white/[0.10] rounded-lg p-2 text-slate-100 text-xs focus:outline-none focus:border-slate-300"
                      >
                        <option value="gemini">Gemini Auto-Fast (Flash-Lite / 3.8)</option>
                        <option value="openai">OpenAI GPT-4o</option>
                        <option value="claude">Claude 3.5 Sonnet</option>
                        <option value="ollama">Ollama (Local · Unlimited)</option>
                      </select>
                    </div>
                    {aiProvider === 'ollama' ? (
                      <div>
                        <div class="flex items-center justify-between mb-1">
                          <label class="block text-slate-400 font-medium">Ollama Model</label>
                          <button
                            type="button"
                            onClick={fetchOllamaModels}
                            class="text-[10px] text-slate-300 hover:text-white underline"
                          >
                            Detect
                          </button>
                        </div>
                        {ollamaModelsList.length > 0 ? (
                          <select
                            value={ollamaModel}
                            onChange={(e) => setOllamaModel(e.target.value)}
                            class="w-full bg-black/40 border border-white/[0.10] rounded-lg p-2 text-slate-100 text-xs focus:outline-none focus:border-slate-300"
                          >
                            {ollamaModelsList.map((m) => (
                              <option key={m} value={m}>{m}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            value={ollamaModel}
                            onChange={(e) => setOllamaModel(e.target.value)}
                            placeholder="e.g. llama3.2 or qwen2.5-coder"
                            class="w-full bg-black/40 border border-white/[0.10] rounded-lg p-2 text-slate-100 text-xs focus:outline-none focus:border-slate-300"
                          />
                        )}
                      </div>
                    ) : (
                      <div>
                        <label class="block text-slate-400 mb-1 font-medium">AI API Key</label>
                        <input
                          type="password"
                          value={aiKey}
                          onChange={(e) => setAiKey(e.target.value)}
                          placeholder="Paste API Key..."
                          class="w-full bg-black/40 border border-white/[0.10] rounded-lg p-2 text-slate-100 text-xs focus:outline-none focus:border-slate-300"
                        />
                      </div>
                    )}
                  </div>

                  {aiProvider === 'ollama' && (
                    <div>
                      <label class="block text-slate-400 mb-1 font-medium">Ollama Endpoint URL</label>
                      <input
                        type="text"
                        value={ollamaUrl}
                        onChange={(e) => setOllamaUrl(e.target.value)}
                        placeholder="http://localhost:11434"
                        class="w-full bg-black/40 border border-white/[0.10] rounded-lg p-2 text-slate-100 text-xs focus:outline-none focus:border-slate-300 font-mono"
                      />
                    </div>
                  )}

                  <div class="flex items-start justify-between gap-2 p-2.5 bg-black/30 rounded-lg border border-white/[0.08]">
                    <div class="text-[11px] text-slate-300 break-words max-h-20 overflow-y-auto flex-1 leading-snug">
                      {testAIStatus || 'Verify your API key / Ollama model responds cleanly'}
                    </div>
                    <button
                      type="button"
                      onClick={handleTestAI}
                      class="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-white text-slate-900 text-[11px] font-semibold shrink-0"
                    >
                      Test AI
                    </button>
                  </div>

                  <div class="flex items-center justify-between p-2.5 bg-black/30 rounded-lg border border-white/[0.08]">
                    <div>
                      <div class="font-medium text-slate-200">Auto-Answer Spoken Questions</div>
                      <div class="text-[10px] text-slate-400">
                        Filters short chatter and applies a cooldown between cloud calls. Turn off for manual-only Ask.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoAnswerEnabled}
                      onChange={(e) => setAutoAnswerEnabled(e.target.checked)}
                      class="rounded accent-slate-300"
                    />
                  </div>

                  <div class="p-2.5 bg-black/30 rounded-lg border border-white/[0.08] space-y-2">
                    <div>
                      <div class="font-medium text-slate-200">Preferred Coding Language</div>
                      <div class="text-[10px] text-slate-400">
                        Used whenever no pre-existing language or starter code is detected on screen.
                      </div>
                    </div>
                    <div class="flex flex-wrap gap-1.5">
                      {['Auto', 'Python', 'Java', 'C++', 'JavaScript', 'TypeScript', 'C#', 'Go', 'SQL'].map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => setCodingLanguage(lang)}
                          class={`px-2 py-1 rounded-md text-[11px] font-medium transition ${codingLanguage === lang
                              ? 'bg-slate-200 text-slate-900 font-semibold'
                              : 'bg-white/[0.06] text-slate-300 hover:bg-white/[0.12]'
                            }`}
                        >
                          {lang}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div class="flex items-center justify-between gap-2 p-2.5 bg-black/30 rounded-lg border border-white/[0.08]">
                    <div class="min-w-0 flex-1">
                      <div class="font-medium text-slate-200">
                        GitHub Auto-Update ({updateInfo?.local?.shortSha && updateInfo.local.shortSha !== 'unknown' ? `build ${updateInfo.local.shortSha}` : 'v1.0.0'})
                      </div>
                      <div class="text-[10px] text-slate-400 truncate">
                        {isUpdating
                          ? updateProgressMsg
                          : updateInfo?.hasUpdate
                            ? `Update available (${updateInfo.shortSha}): ${updateInfo.commitMessage}`
                            : updateInfo?.ok
                              ? `Up to date with GitHub main (${updateInfo.shortSha})`
                              : updateInfo?.error || 'Checks Adarshbandaru/Gaajini-AI on startup'}
                      </div>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                      {updateInfo?.hasUpdate && (
                        <button
                          type="button"
                          onClick={handleInstallUpdate}
                          disabled={isUpdating}
                          class="px-2 py-1 rounded-lg bg-amber-200 hover:bg-white disabled:opacity-60 text-slate-900 text-[11px] font-semibold"
                        >
                          {isUpdating ? 'Updating...' : 'Update & Restart'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleCheckUpdates}
                        disabled={checkingUpdate}
                        class="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-white disabled:opacity-50 text-slate-900 text-[11px] font-semibold"
                      >
                        {checkingUpdate ? 'Checking...' : 'Check Updates'}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {settingsTab === 'audio' && (
                <div class="p-3 bg-black/30 rounded-xl border border-white/[0.08] space-y-2.5">
                  <div class="flex items-center justify-between">
                    <div>
                      <div class="font-medium text-slate-200 flex items-center gap-1.5">
                        <Headphones size={13} class="text-slate-300" />
                        Windows WASAPI Loopback Capture (Interviewer Audio)
                      </div>
                      <div class="text-[10px] text-slate-400">
                        Captures interviewer voice directly from speakers/headphones.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={loopbackEnabled}
                      onChange={(e) => setLoopbackEnabled(e.target.checked)}
                      class="rounded accent-slate-300"
                    />
                  </div>

                  <div class="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                    <div>
                      <div class="font-medium text-slate-200 flex items-center gap-1.5">
                        {micEnabled ? <Mic size={13} class="text-slate-200" /> : <MicOff size={13} class="text-slate-400" />}
                        Enable Microphone Input
                      </div>
                      <div class="text-[10px] text-slate-400">
                        Keep OFF in real interviews so your own spoken answers do not trigger AI or waste tokens.
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={micEnabled}
                      onChange={(e) => setMicEnabled(e.target.checked)}
                      class="rounded accent-slate-300"
                    />
                  </div>

                  {audioDevices.length > 0 && (
                    <div>
                      <label class="block text-slate-400 text-[11px] mb-1">Speaker / Headphone Device</label>
                      <select
                        value={selectedDevice}
                        onChange={(e) => setSelectedDevice(e.target.value)}
                        class="w-full bg-black/60 border border-white/[0.10] rounded-lg p-2 text-slate-100 text-xs focus:outline-none focus:border-slate-300"
                      >
                        {audioDevices.map((dev) => (
                          <option key={dev.id} value={dev.id}>
                            {dev.name} {dev.isDefault ? '(Default)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {settingsTab === 'profile' && (
                <>
                  <div class="p-2.5 bg-white/[0.04] border border-white/[0.10] rounded-xl flex items-center justify-between gap-2">
                    <div>
                      <div class="font-bold text-slate-200 text-[11px]">
                        🌐 Gaajini Prep Web Portal ({qaBank.length} Saved Q&amp;As)
                      </div>
                      <div class="text-[10px] text-slate-400">
                        {syncStatusMsg || 'Auto-saved permanently on disk until you change it.'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => window.gaajini?.openWebPortal && window.gaajini.openWebPortal()}
                      class="px-2.5 py-1.5 rounded-lg bg-slate-200 hover:bg-white text-slate-900 font-semibold text-[11px] flex items-center gap-1 shrink-0"
                    >
                      <ExternalLink size={11} />
                      Open Portal
                    </button>
                  </div>

                  <div class="flex gap-1.5">
                    <input
                      type="text"
                      value={syncCodeInput}
                      onChange={(e) => setSyncCodeInput(e.target.value)}
                      placeholder="Paste Sync Code JSON from Web Portal..."
                      class="flex-1 bg-black/40 border border-white/[0.10] rounded-lg p-1.5 text-slate-100 text-[11px] focus:outline-none focus:border-slate-300 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          const parsed = JSON.parse(syncCodeInput);
                          applySyncedProfile(parsed, true);
                          if (window.gaajini?.saveProfile) window.gaajini.saveProfile(parsed);
                          setSyncCodeInput('');
                        } catch (e) {
                          setSyncStatusMsg('❌ Invalid Sync Code JSON');
                        }
                      }}
                      class="px-2.5 py-1 rounded-lg bg-white/[0.10] hover:bg-white/[0.18] text-slate-100 text-[11px] font-semibold"
                    >
                      Import
                    </button>
                  </div>

                  <div class="grid grid-cols-2 gap-2">
                    <div>
                      <label class="block text-slate-400 mb-1 font-medium">Your Name</label>
                      <input
                        type="text"
                        value={candidateName}
                        onChange={(e) => setCandidateName(e.target.value)}
                        placeholder="e.g. Adarsh"
                        class="w-full bg-black/40 border border-white/[0.10] rounded-lg p-2 text-slate-100 text-xs focus:outline-none focus:border-slate-300"
                      />
                    </div>
                    <div>
                      <label class="block text-slate-400 mb-1 font-medium">Target Role</label>
                      <input
                        type="text"
                        value={candidateRole}
                        onChange={(e) => setCandidateRole(e.target.value)}
                        placeholder="e.g. Senior Backend Engineer"
                        class="w-full bg-black/40 border border-white/[0.10] rounded-lg p-2 text-slate-100 text-xs focus:outline-none focus:border-slate-300"
                      />
                    </div>
                  </div>

                  <div>
                    <div class="flex items-center justify-between mb-1">
                      <label class="block text-slate-400 font-medium">Candidate Resume Summary / Markdown</label>
                      <label class="text-[10px] text-slate-200 bg-white/[0.08] hover:bg-white/[0.14] px-2 py-0.5 rounded flex items-center gap-1 border border-white/[0.10]">
                        <Upload size={10} />
                        Upload .txt / .md
                        <input type="file" accept=".txt,.md" class="hidden" onChange={handleUploadResumeFile} />
                      </label>
                    </div>
                    <textarea
                      rows="4"
                      value={resume}
                      onChange={(e) => setResume(e.target.value)}
                      placeholder="Paste your past achievements, tech stack, metrics..."
                      class="w-full bg-black/40 border border-white/[0.10] rounded-lg p-2 text-slate-100 text-xs focus:outline-none focus:border-slate-300 font-mono"
                    ></textarea>
                  </div>

                  <div>
                    <label class="block text-slate-400 mb-1 font-medium">Target Job Description</label>
                    <textarea
                      rows="3"
                      value={jobDescription}
                      onChange={(e) => setJobDescription(e.target.value)}
                      placeholder="Paste target job responsibilities and requirements..."
                      class="w-full bg-black/40 border border-white/[0.10] rounded-lg p-2 text-slate-100 text-xs focus:outline-none focus:border-slate-300 font-mono"
                    ></textarea>
                  </div>
                </>
              )}

              {/* Hotkey Guide */}
              <div class="p-3 bg-black/30 rounded-xl border border-white/[0.06] space-y-1 text-[11px] text-slate-400">
                <span class="font-bold text-slate-200 block">Stealth Shortcuts:</span>
                <div><b class="text-slate-200 font-mono">Ctrl + Shift + X:</b> Panic Hide / Restore window</div>
                <div><b class="text-slate-200 font-mono">Ctrl + Shift + T:</b> Toggle Wide (820px) vs Standard (660px) width</div>
                <div><b class="text-slate-200 font-mono">Ctrl + Shift + M:</b> Toggle Click-Through mode</div>
                <div><b class="text-slate-200 font-mono">Ctrl + Shift + Space:</b> Trigger Ask Now hands-free</div>
                <div><b class="text-slate-200 font-mono">Ctrl + Shift + C:</b> Copy current response hands-free</div>
                <div><b class="text-slate-200 font-mono">Ctrl + Shift + S:</b> Silent Screen Problem Grab &amp; Solve</div>
                <div><b class="text-slate-200 font-mono">Ctrl + Shift + Left/Right:</b> Move centered under next monitor</div>
                <div><b class="text-slate-200 font-mono">Ctrl + Shift + Down/Up:</b> Adjust Opacity</div>
              </div>
            </div>
          </div>

          <button
            onClick={handleSaveSettings}
            class="w-full py-2.5 bg-slate-200 hover:bg-white font-bold text-slate-900 rounded-xl text-xs transition shadow-sm mt-3 shrink-0"
          >
            SAVE &amp; LOCK PROFILE
          </button>
        </div>
      )}
    </div>
  );
}
