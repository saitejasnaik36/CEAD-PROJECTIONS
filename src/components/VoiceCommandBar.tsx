import { Loader2, Mic, Square, Volume2, X } from 'lucide-react';
import { useId, useState } from 'react';
import {
  useVoiceCommand,
  VOICE_LANGUAGE_OPTIONS,
} from '../hooks/useVoiceCommand';

interface VoiceCommandTriggerProps {
  onTranscriptUpdate: (text: string) => void;
  onGenerateFromVoice: (finalText: string) => void;
}

export function VoiceCommandControl({
  onTranscriptUpdate,
  onGenerateFromVoice,
}: VoiceCommandTriggerProps) {
  const selectId = useId();
  const [targetLang, setTargetLang] = useState<string>('pl');
  const [echoTarget, setEchoTarget] = useState<boolean>(true);

  const voice = useVoiceCommand({
    targetLanguageCode: targetLang,
    echoTargetLanguage: echoTarget,
    onTranscriptUpdate,
    onComplete: onGenerateFromVoice,
  });

  const hasTranscript =
    Boolean(voice.inputTranscript) ||
    Boolean(voice.interimTranscript) ||
    Boolean(voice.outputTranscript);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-outline-variant/60">
        <div className="flex flex-wrap items-center gap-2">
          {!voice.isListening ? (
            <button
              type="button"
              onClick={() => void voice.startVoice()}
              title="Speak an engineering graphics problem to generate figure"
              className="px-3 py-1.5 rounded border border-outline-variant bg-surface hover:border-primary hover:text-primary text-xs font-medium text-on-surface inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5 text-primary" />
              <span>Voice Command</span>
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={voice.stopAndGenerate}
                disabled={voice.mode === 'connecting'}
                className="px-3 py-1.5 rounded bg-tertiary text-on-tertiary hover:bg-tertiary-container text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                {voice.mode === 'connecting' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Square className="w-3 h-3 fill-current" />
                )}
                <span>
                  {voice.mode === 'connecting' ? 'Connecting...' : 'Stop & Generate Figure'}
                </span>
              </button>
              <button
                type="button"
                onClick={voice.cancelVoice}
                aria-label="Cancel voice command"
                title="Cancel voice input"
                className="p-1.5 rounded border border-outline-variant bg-surface text-on-surface-variant hover:text-on-surface hover:border-primary transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="inline-flex items-center gap-1.5">
            <label
              htmlFor={selectId}
              className="font-mono-tech text-[10px] uppercase tracking-wider text-on-surface-variant"
            >
              Translate
            </label>
            <select
              id={selectId}
              value={targetLang}
              disabled={voice.isListening}
              onChange={(e) => setTargetLang(e.target.value)}
              className="px-2 py-1 rounded border border-outline-variant bg-surface font-mono-tech text-[11px] text-on-surface focus:outline-none focus:border-primary disabled:opacity-60 cursor-pointer"
            >
              {VOICE_LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-1 text-[11px] text-on-surface-variant cursor-pointer select-none">
              <input
                type="checkbox"
                checked={echoTarget}
                disabled={voice.isListening}
                onChange={(e) => setEchoTarget(e.target.checked)}
                className="accent-primary rounded cursor-pointer"
              />
              <Volume2 className="w-3 h-3 text-on-surface-variant" />
              <span className="font-mono-tech text-[10px]">Echo</span>
            </label>
          </div>
        </div>

        {voice.statusMessage && (
          <span className="font-mono-tech text-[11px] text-primary flex items-center gap-1.5">
            {voice.isListening && (
              <span className="w-2 h-2 rounded-full bg-tertiary animate-pulse inline-block" />
            )}
            <span>{voice.statusMessage}</span>
          </span>
        )}
      </div>

      {voice.error && (
        <div className="px-2.5 py-1.5 rounded border border-error/30 bg-error-container/40 text-xs text-on-error-container">
          {voice.error}
        </div>
      )}

      {hasTranscript && (
        <div className="px-3 py-2 rounded border border-outline-variant bg-surface-container-low/70 flex flex-col gap-1 text-xs">
          {(voice.inputTranscript || voice.interimTranscript) && (
            <div className="flex flex-wrap gap-1.5">
              <span className="font-mono-tech text-[10px] uppercase text-primary font-semibold">
                Input:
              </span>
              <span className="text-on-surface">
                {voice.inputTranscript}
                {voice.interimTranscript ? (
                  <span className="text-on-surface-variant italic">
                    {voice.inputTranscript ? ` ${voice.interimTranscript}` : voice.interimTranscript}
                  </span>
                ) : null}
              </span>
            </div>
          )}
          {voice.outputTranscript && (
            <div className="flex flex-wrap gap-1.5">
              <span className="font-mono-tech text-[10px] uppercase text-secondary font-semibold">
                Translated ({targetLang.toUpperCase()}):
              </span>
              <span className="text-on-surface-variant">{voice.outputTranscript}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
