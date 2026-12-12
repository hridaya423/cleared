import { useEffect, useRef, useState } from 'react';
import {
  Play,
  Square,
  Volume2,
  VolumeX,
  AlertTriangle,
  PhoneCall,
  Mic,
  MicOff,
  Send,
  CheckCircle2,
  Radio,
} from 'lucide-react';
import type { CaseDetail, VoiceCall, VoiceTurn } from '../types';
import { formatGBP, saveLiveCall } from '../api';

interface PolyAICallCardProps {
  caseData: CaseDetail;
  call: VoiceCall | null;
  focusedTimeSec: number | null;
  onSelectCallCitation: () => void;
  onCallSaved?: (updated: CaseDetail) => void;
}

const WAVE_BARS = [
  22, 38, 62, 48, 28, 18, 46, 72, 58, 36, 22, 56, 80, 66, 34, 20,
  30, 58, 48, 26, 18, 44, 68, 84, 96, 92, 82, 94, 86, 70, 50, 26,
  36, 56, 70, 54, 32, 22, 46, 58, 46, 30, 24, 18,
];

const COERCION_REGEX =
  /(whatsapp|told me to|coached|pay right now|pay today|immediately|urgent|lose the|kitchen|don't tell|secret|builder said)/i;

const QUICK_TEST_REPLIES = [
  {
    label: 'Simulate coerced customer',
    text: "Yes, my builder messaged me on WhatsApp saying I have to pay immediately or lose the deposit, and told me to tell the bank it's for kitchen cabinets.",
  },
  {
    label: 'Simulate legitimate customer',
    text: 'Yes, I met them in person at their office last Tuesday, verified the invoice directly, and nobody pressured me.',
  },
];

function base64ToInt16(b64: string): Int16Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Int16Array(bytes.buffer);
}

function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function PolyAICallCard({
  caseData,
  call,
  focusedTimeSec,
  onSelectCallCitation,
  onCallSaved,
}: PolyAICallCardProps) {
  const hasRealAudio = Boolean(caseData.has_call_audio);
  const [mode, setMode] = useState<'recorded' | 'live'>(call ? 'recorded' : 'live');

  // Recorded MP3 playback state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState<number>(focusedTimeSec ?? 0);
  const [durationSec, setDurationSec] = useState<number>(call?.duration_sec ?? 42);
  const [muted, setMuted] = useState(false);
  const fallbackTimerRef = useRef<number | null>(null);

  // Live PolyAI Dialog-RSN-1 WebSocket state
  const wsRef = useRef<WebSocket | null>(null);
  const playCtxRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);

  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [micActive, setMicActive] = useState(false);
  const [agentSpeaking, setAgentSpeaking] = useState(false);
  const [liveTurns, setLiveTurns] = useState<VoiceTurn[]>([]);
  const [streamingAgentText, setStreamingAgentText] = useState('');
  const [replyInput, setReplyInput] = useState('');
  const [savingCall, setSavingCall] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const liveStartedAtRef = useRef<number>(0);

  useEffect(() => {
    setMode(call ? 'recorded' : 'live');
    setElapsedSec(focusedTimeSec ?? 0);
    setDurationSec(call?.duration_sec ?? 42);
    setPlaying(false);
    setSavedNotice(false);
  }, [caseData.id, call?.call_id]);

  useEffect(() => {
    if (focusedTimeSec !== null) {
      setElapsedSec(focusedTimeSec);
      if (audioRef.current) {
        audioRef.current.currentTime = focusedTimeSec;
      }
    }
  }, [focusedTimeSec]);

  useEffect(() => {
    return () => {
      if (fallbackTimerRef.current) window.clearInterval(fallbackTimerRef.current);
      disconnectLiveCall();
    };
  }, [caseData.id]);

  // Real MP3 playback controls
  const togglePlayRecorded = () => {
    if (!call) return;
    if (hasRealAudio && audioRef.current) {
      if (playing) {
        audioRef.current.pause();
        setPlaying(false);
      } else {
        if (audioRef.current.currentTime >= durationSec - 0.5) {
          audioRef.current.currentTime = 0;
        }
        audioRef.current.muted = muted;
        audioRef.current.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      }
      return;
    }

    // Fallback timer if no MP3 exists for this case
    if (playing) {
      if (fallbackTimerRef.current) window.clearInterval(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
      setPlaying(false);
      return;
    }
    setPlaying(true);
    fallbackTimerRef.current = window.setInterval(() => {
      setElapsedSec((prev) => {
        if (prev + 1 >= durationSec) {
          if (fallbackTimerRef.current) window.clearInterval(fallbackTimerRef.current);
          setPlaying(false);
          return durationSec;
        }
        return prev + 1;
      });
    }, 1000);
  };

  const seekRecorded = (sec: number) => {
    const clamped = Math.max(0, Math.min(durationSec, sec));
    setElapsedSec(clamped);
    if (audioRef.current) {
      audioRef.current.currentTime = clamped;
    }
  };

  // Play incoming 24kHz PCM16 audio chunk from PolyAI Dialog-RSN-1
  const schedulePcmChunk = (b64: string) => {
    if (muted) return;
    try {
      if (!playCtxRef.current) {
        playCtxRef.current = new AudioContext({ sampleRate: 24000 });
        nextPlayTimeRef.current = playCtxRef.current.currentTime;
      }
      const ctx = playCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume();

      const pcm16 = base64ToInt16(b64);
      const float32 = new Float32Array(pcm16.length);
      for (let i = 0; i < pcm16.length; i++) float32[i] = pcm16[i] / 32768;

      const buffer = ctx.createBuffer(1, float32.length, 24000);
      buffer.copyToChannel(float32, 0);

      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      const startAt = Math.max(ctx.currentTime + 0.02, nextPlayTimeRef.current);
      src.start(startAt);
      nextPlayTimeRef.current = startAt + buffer.duration;
    } catch {
      // Ignore audio decode issues in headless mode
    }
  };

  const stopMic = () => {
    setMicActive(false);
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null;
    micCtxRef.current?.close().catch(() => {});
    micCtxRef.current = null;
  };

  const disconnectLiveCall = () => {
    stopMic();
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    if (playCtxRef.current) {
      playCtxRef.current.close().catch(() => {});
      playCtxRef.current = null;
    }
    setAgentSpeaking(false);
    setLiveStatus('idle');
  };

  const startLivePolyAICall = () => {
    disconnectLiveCall();
    setMode('live');
    setLiveStatus('connecting');
    setLiveError(null);
    setLiveTurns([]);
    setStreamingAgentText('');
    setSavedNotice(false);
    liveStartedAtRef.current = Date.now();

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/api/ws/polyai/${encodeURIComponent(caseData.id)}`);
    wsRef.current = ws;

    let currentAgentAccum = '';

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'error') {
          setLiveError(msg.message || 'PolyAI connection error');
          setLiveStatus('error');
          return;
        }
        if (msg.type === 'session.updated') {
          setLiveStatus('connected');
          // Ask PolyAI agent to speak its opening verification greeting immediately
          ws.send(JSON.stringify({ type: 'response.create' }));
          return;
        }
        if (msg.type === 'response.output_audio.delta' && msg.delta) {
          setAgentSpeaking(true);
          schedulePcmChunk(msg.delta);
        } else if (msg.type === 'response.output_audio_transcript.delta' && msg.delta) {
          currentAgentAccum += msg.delta;
          setStreamingAgentText(currentAgentAccum);
        } else if (msg.type === 'response.output_audio_transcript.done' || msg.type === 'response.done') {
          if (currentAgentAccum.trim()) {
            const elapsed = Math.max(0, Math.round((Date.now() - liveStartedAtRef.current) / 1000));
            const turn: VoiceTurn = {
              time_sec: elapsed,
              time_label: `00:${String(elapsed).padStart(2, '0')}`,
              speaker: 'PolyAI Agent',
              text: currentAgentAccum.trim(),
              flag: null,
            };
            setLiveTurns((prev) => [...prev, turn]);
            currentAgentAccum = '';
            setStreamingAgentText('');
          }
          setAgentSpeaking(false);
        } else if (
          msg.type === 'conversation.item.input_audio_transcription.completed' &&
          msg.transcript
        ) {
          const text = String(msg.transcript).trim();
          if (text) {
            const elapsed = Math.max(0, Math.round((Date.now() - liveStartedAtRef.current) / 1000));
            const flagged = COERCION_REGEX.test(text);
            setLiveTurns((prev) => [
              ...prev,
              {
                time_sec: elapsed,
                time_label: `00:${String(elapsed).padStart(2, '0')}`,
                speaker: caseData.customer_name,
                text,
                flag: flagged ? 'COERCION_COACHING' : null,
              },
            ]);
          }
        }
      } catch {
        // Ignore non-JSON frame
      }
    };

    ws.onerror = () => {
      setLiveError('Unable to open live PolyAI Dialog-RSN-1 relay');
      setLiveStatus('error');
    };

    ws.onclose = () => {
      setAgentSpeaking(false);
      setLiveStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
    };
  };

  const sendCustomerTextTurn = (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    const elapsed = Math.max(0, Math.round((Date.now() - liveStartedAtRef.current) / 1000));
    const flagged = COERCION_REGEX.test(clean);
    setLiveTurns((prev) => [
      ...prev,
      {
        time_sec: elapsed,
        time_label: `00:${String(elapsed).padStart(2, '0')}`,
        speaker: caseData.customer_name,
        text: clean,
        flag: flagged ? 'COERCION_COACHING' : null,
      },
    ]);
    wsRef.current.send(
      JSON.stringify({
        type: 'conversation.item.create',
        item: {
          type: 'message',
          role: 'user',
          content: [{ type: 'input_text', text: clean }],
        },
      })
    );
    wsRef.current.send(JSON.stringify({ type: 'response.create' }));
    setReplyInput('');
  };

  const toggleLiveMic = async () => {
    if (micActive) {
      stopMic();
      return;
    }
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext({ sampleRate: 16000 });
      const src = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      proc.onaudioprocess = (e) => {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
        const input = e.inputBuffer.getChannelData(0);
        const pcm16 = new Int16Array(input.length);
        for (let i = 0; i < input.length; i++) {
          const s = Math.max(-1, Math.min(1, input[i]));
          pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
        }
        wsRef.current.send(
          JSON.stringify({
            type: 'input_audio_buffer.append',
            audio: int16ToBase64(pcm16),
          })
        );
      };
      src.connect(proc);
      proc.connect(ctx.destination);
      micStreamRef.current = stream;
      micCtxRef.current = ctx;
      setMicActive(true);
    } catch {
      setLiveError('Microphone permission denied — use typed or 1-tap customer responses below.');
    }
  };

  const liveCoercionDetected = liveTurns.some((t) => t.flag === 'COERCION_COACHING');

  const handleSaveLiveTranscript = async () => {
    if (liveTurns.length === 0 || savingCall) return;
    setSavingCall(true);
    try {
      const dur = Math.max(8, Math.round((Date.now() - liveStartedAtRef.current) / 1000));
      const res = await saveLiveCall(caseData.id, {
        turns: liveTurns,
        coercion_detected: liveCoercionDetected,
        summary: liveCoercionDetected
          ? 'Live PolyAI Dialog-RSN-1 verification call detected third-party coercion and urgency pressure.'
          : 'Live PolyAI Dialog-RSN-1 verification call completed with no coercion cues detected.',
        duration_sec: dur,
      });
      disconnectLiveCall();
      setSavedNotice(true);
      setMode('recorded');
      onCallSaved?.(res.case);
    } finally {
      setSavingCall(false);
    }
  };

  const isFlagged = call?.status === 'COMPLETED_FLAGGED';
  const progressRatio = elapsedSec / Math.max(1, durationSec);
  const flagTurn = call?.turns.find((t) => t.flag === 'COERCION_COACHING');
  const flagStartRatio = flagTurn ? flagTurn.time_sec / Math.max(1, durationSec) : -1;

  return (
    <section className="flex flex-col gap-3">
      {/* Hidden real HTML5 audio element for studio MP3 */}
      {hasRealAudio && (
        <audio
          ref={audioRef}
          src={`/api/cases/${encodeURIComponent(caseData.id)}/audio`}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const d = Math.round(e.currentTarget.duration);
            if (d > 0) setDurationSec(d);
          }}
          onTimeUpdate={(e) => setElapsedSec(Math.floor(e.currentTarget.currentTime))}
          onEnded={() => setPlaying(false)}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-[17px] font-semibold text-fg leading-tight">Verification call</h2>
          <span className="px-2.5 py-0.5 rounded-control bg-surface-2 text-xs font-medium text-fg-2">
            PolyAI Dialog-RSN-1
          </span>
          {mode === 'recorded' && call && (
            <span
              className={`px-2.5 py-0.5 rounded-control text-xs font-medium ${
                isFlagged
                  ? 'bg-danger-tint text-danger-text'
                  : 'bg-success-tint text-success-text'
              }`}
            >
              {isFlagged && flagTurn
                ? `Coercion at ${flagTurn.time_label}`
                : 'Verified clean'}
            </span>
          )}
          {mode === 'live' && liveStatus === 'connected' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-control bg-success-tint text-success-text text-xs font-medium">
              <Radio className="w-3 h-3 animate-pulse" />
              <span>Live session</span>
            </span>
          )}
        </div>

        {/* Mode toggle between Recorded Call & Live PolyAI Dialog-RSN-1 */}
        <div className="flex items-center gap-2">
          {call && (
            <div className="inline-flex items-center bg-surface p-0.5 rounded-control border border-line">
              <button
                type="button"
                onClick={() => {
                  disconnectLiveCall();
                  setMode('recorded');
                }}
                className={`h-7 px-3 rounded-control text-xs font-medium cursor-pointer transition-colors ${
                  mode === 'recorded' ? 'bg-page text-fg shadow-card' : 'text-fg-3 hover:text-fg'
                }`}
              >
                Recording
              </button>
              <button
                type="button"
                onClick={() => setMode('live')}
                className={`h-7 px-3 rounded-control text-xs font-medium cursor-pointer transition-colors ${
                  mode === 'live' ? 'bg-page text-fg shadow-card' : 'text-fg-3 hover:text-fg'
                }`}
              >
                Live PolyAI call
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              if (audioRef.current) audioRef.current.muted = next;
            }}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="h-8 w-8 rounded-control bg-surface-2 hover:bg-surface-3 text-fg inline-flex items-center justify-center cursor-pointer transition-colors"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="rounded-field bg-success-tint px-4 py-2.5 text-xs font-medium text-success-text inline-flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>Live PolyAI call transcript saved to case and chained to the SHA-256 audit ledger.</span>
        </div>
      )}

      {/* MODE A: REAL STUDIO AUDIO RECORDING */}
      {mode === 'recorded' && call && (
        <div className="rounded-panel border border-line bg-surface overflow-hidden">
          <div className="px-5 py-4 bg-page border-b border-line space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={togglePlayRecorded}
                  className="h-8 px-4 rounded-control bg-ink hover:bg-ink-hover text-fg-inverse text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {playing ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  <span>{playing ? 'Pause' : hasRealAudio ? 'Play call audio' : 'Replay transcript'}</span>
                </button>
                <span className="font-mono-tabular text-xs text-fg-2">
                  00:{String(elapsedSec).padStart(2, '0')} / 00:{String(durationSec).padStart(2, '0')}
                </span>
              </div>

              {flagTurn && (
                <button
                  type="button"
                  onClick={() => {
                    seekRecorded(flagTurn.time_sec);
                    onSelectCallCitation();
                  }}
                  className="text-xs text-danger-text font-medium hover:underline cursor-pointer"
                >
                  Jump to {flagTurn.time_label} coaching cue
                </button>
              )}
            </div>

            <div
              className="h-11 flex items-center gap-[3px] cursor-pointer"
              role="slider"
              aria-label="Call audio timeline"
              aria-valuemin={0}
              aria-valuemax={durationSec}
              aria-valuenow={elapsedSec}
              tabIndex={0}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                seekRecorded(Math.round(ratio * durationSec));
              }}
            >
              {WAVE_BARS.map((amp, i) => {
                const barRatio = i / WAVE_BARS.length;
                const isPast = barRatio <= progressRatio;
                const isFlagZone =
                  isFlagged &&
                  flagStartRatio >= 0 &&
                  barRatio >= flagStartRatio &&
                  barRatio <= flagStartRatio + 0.19;

                const colorClass = isFlagZone
                  ? isPast
                    ? 'bg-danger'
                    : 'bg-danger/45'
                  : isPast
                  ? 'bg-ink'
                  : 'bg-line-strong';

                return (
                  <div
                    key={i}
                    style={{ height: `${Math.max(16, amp)}%` }}
                    className={`flex-1 rounded-full transition-colors duration-100 ${colorClass}`}
                  />
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-line">
            {call.turns.map((turn, idx) => {
              const nextSec = call.turns[idx + 1]?.time_sec ?? durationSec + 1;
              const isCurrent = elapsedSec >= turn.time_sec && elapsedSec < nextSec && (playing || elapsedSec > 0);
              const isCoercion = turn.flag === 'COERCION_COACHING';

              return (
                <button
                  key={`${turn.time_label}-${turn.speaker}-${idx}`}
                  type="button"
                  onClick={() => {
                    seekRecorded(turn.time_sec);
                    onSelectCallCitation();
                  }}
                  className={`w-full text-left px-5 py-3 flex items-start gap-3.5 cursor-pointer transition-colors ${
                    isCoercion
                      ? 'bg-danger-tint/80'
                      : isCurrent
                      ? 'bg-accent-wash/70'
                      : 'hover:bg-surface-2'
                  }`}
                >
                  <span className="font-mono-tabular text-xs text-fg-3 pt-0.5 shrink-0 w-10">
                    {turn.time_label}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-0.5">
                      <span className="text-sm font-medium text-fg">{turn.speaker}</span>
                      {turn.flag && (
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-control ${
                            isCoercion
                              ? 'bg-page text-danger-text'
                              : 'bg-warn-tint text-warn-text'
                          }`}
                        >
                          <AlertTriangle className="w-3 h-3" />
                          <span>{isCoercion ? 'Coached response' : 'Urgency'}</span>
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-fg-2 leading-relaxed">{turn.text}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* MODE B: REAL LIVE POLYAI DIALOG-RSN-1 VOICE VERIFICATION */}
      {mode === 'live' && (
        <div className="rounded-panel border border-line bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-fg">
                Live PolyAI outbound verification ({caseData.customer_name} · {formatGBP(caseData.amount_gbp)})
              </div>
              <p className="text-xs text-fg-2 mt-0.5">
                Connects live to PolyAI Dialog-RSN-1. Speak into your mic or reply as the customer to test live coercion detection.
              </p>
            </div>

            {liveStatus === 'idle' || liveStatus === 'error' ? (
              <button
                type="button"
                onClick={startLivePolyAICall}
                className="h-9 px-4 rounded-control bg-ink hover:bg-ink-hover text-fg-inverse text-xs font-medium inline-flex items-center gap-2 cursor-pointer transition-colors shrink-0"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Start live PolyAI call</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleLiveMic}
                  className={`h-8 px-3 rounded-control text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    micActive
                      ? 'bg-danger text-on-danger'
                      : 'bg-page border border-line hover:bg-surface-2 text-fg'
                  }`}
                >
                  {micActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                  <span>{micActive ? 'Mic live' : 'Use mic'}</span>
                </button>

                {liveTurns.length >= 2 && (
                  <button
                    type="button"
                    disabled={savingCall}
                    onClick={handleSaveLiveTranscript}
                    className="h-8 px-3.5 rounded-control glow glow-accent bg-accent text-on-accent text-xs font-medium cursor-pointer"
                  >
                    {savingCall ? 'Saving…' : 'Save call to case'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={disconnectLiveCall}
                  className="h-8 px-3 rounded-control bg-surface-2 hover:bg-surface-3 text-fg text-xs font-medium cursor-pointer transition-colors"
                >
                  End call
                </button>
              </div>
            )}
          </div>

          {liveError && (
            <div className="rounded-field bg-danger-tint px-3.5 py-2.5 text-xs text-danger-text">
              {liveError}
            </div>
          )}

          {liveStatus === 'connecting' && (
            <div className="rounded-field bg-page border border-line px-4 py-3 text-xs text-fg-2">
              Connecting to PolyAI Dialog-RSN-1 (`wss://api.studio.poly.ai/v1/realtime`)…
            </div>
          )}

          {(liveTurns.length > 0 || streamingAgentText) && (
            <div className="rounded-field bg-page border border-line divide-y divide-line">
              {liveTurns.map((t, i) => (
                <div
                  key={i}
                  className={`px-4 py-2.5 flex items-start gap-3 ${
                    t.flag === 'COERCION_COACHING' ? 'bg-danger-tint/80' : ''
                  }`}
                >
                  <span className="font-mono-tabular text-[11px] text-fg-3 pt-0.5 shrink-0 w-10">
                    {t.time_label}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-fg">{t.speaker}</span>
                      {t.flag === 'COERCION_COACHING' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-control bg-page text-danger-text text-[11px] font-medium">
                          <AlertTriangle className="w-3 h-3" />
                          <span>Coercion flagged live</span>
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-fg-2 mt-0.5 leading-relaxed">{t.text}</p>
                  </div>
                </div>
              ))}
              {streamingAgentText && (
                <div className="px-4 py-2.5 flex items-start gap-3 bg-accent-wash/50">
                  <span className="font-mono-tabular text-[11px] text-fg-3 pt-0.5 shrink-0 w-10">
                    live
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-fg">
                      PolyAI Agent {agentSpeaking ? '· speaking' : ''}
                    </div>
                    <p className="text-sm text-fg-2 mt-0.5 leading-relaxed">{streamingAgentText}</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {liveStatus === 'connected' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TEST_REPLIES.map((qr) => (
                  <button
                    key={qr.label}
                    type="button"
                    onClick={() => sendCustomerTextTurn(qr.text)}
                    className="h-7 px-3 rounded-control bg-page border border-line hover:bg-surface-2 text-xs text-fg-2 hover:text-fg cursor-pointer transition-colors"
                  >
                    {qr.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={replyInput}
                  onChange={(e) => setReplyInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') sendCustomerTextTurn(replyInput);
                  }}
                  placeholder={`Reply as ${caseData.customer_name} (or turn on mic above)…`}
                  className="flex-1 h-9 px-3.5 rounded-field border border-line-strong bg-page text-sm text-fg placeholder:text-fg-3"
                />
                <button
                  type="button"
                  onClick={() => sendCustomerTextTurn(replyInput)}
                  disabled={!replyInput.trim()}
                  className="h-9 px-4 rounded-control bg-ink hover:bg-ink-hover disabled:bg-surface-2 disabled:text-fg-disabled text-fg-inverse text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
