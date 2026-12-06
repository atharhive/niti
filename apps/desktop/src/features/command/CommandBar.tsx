import { ArrowUpRight, Mic, MicOff, Square, X } from "lucide-react";
import { motion } from "motion/react";
import { useRef, useState } from "react";
import { smoothTransition } from "../../shared/motion";
import { Button, SpotlightCard } from "../../shared/ui";
import { cn } from "../../shared/ui/cn";

export interface CommandBarProps {
  onSubmit: (instruction: string) => void;
  busy?: boolean;
  variant?: "omnibar" | "compact";
}

function formatMicError(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  const raw = error instanceof Error ? error.message : String(error ?? "");

  if (
    name === "NotAllowedError" ||
    name === "PermissionDeniedError" ||
    /permission|dismissed|denied|blocked/i.test(raw)
  ) {
    return "Microphone access blocked: allow mic permission or type your instruction directly";
  }

  if (name === "NotFoundError" || /not found|no device/i.test(raw)) {
    return "No microphone detected: connect a mic or type your instruction directly";
  }

  if (/transcription|no speech/i.test(raw)) {
    return raw;
  }

  return "Microphone unavailable: allow mic access or type your instruction directly";
}

export function CommandBar({
  onSubmit,
  busy = false,
  variant = "omnibar",
}: CommandBarProps) {
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const [micState, setMicState] = useState<
    "idle" | "starting" | "recording" | "transcribing"
  >("idle");
  const [micError, setMicError] = useState("");

  async function toggleMic() {
    if (recorder.current?.state === "recording") {
      setMicState("transcribing");
      recorder.current.stop();
      return;
    }

    setMicError("");
    setMicState("starting");
    let stream: MediaStream | undefined;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Microphone API unavailable in this window");
      }
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const activeStream = stream;
      const mic = new MediaRecorder(activeStream);
      const chunks: Blob[] = [];
      recorder.current = mic;

      mic.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };

      mic.onstop = async () => {
        activeStream.getTracks().forEach((track) => track.stop());
        recorder.current = null;
        try {
          const response = await fetch(
            "http://127.0.0.1:8642/voice/transcribe",
            {
              method: "POST",
              body: new Blob(chunks, { type: mic.mimeType }),
            },
          );
          if (!response.ok) {
            throw new Error(`Transcription failed (${response.status})`);
          }
          const { text } = await response.json();
          if (!text?.trim()) {
            throw new Error("No speech detected. Try again.");
          }
          setValue(text.trim());
        } catch (error) {
          setMicError(formatMicError(error));
        } finally {
          setMicState("idle");
        }
      };

      mic.start();
      setMicState("recording");
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      recorder.current = null;
      setMicState("idle");
      setMicError(formatMicError(error));
    }
  }

  const isOmnibar = variant === "omnibar";
  const micBusy = micState === "starting" || micState === "transcribing";

  return (
    <div
      className={cn(
        "w-full",
        isOmnibar ? "mx-auto max-w-[680px]" : "max-w-none",
      )}
    >
      <SpotlightCard
        registrationTicks={isOmnibar}
        className={cn(
          "relative transition-[border-color,box-shadow] duration-200",
          isOmnibar ? "rounded-2xl" : "rounded-xl",
          focused && "border-[var(--niti-accent-border)]",
        )}
      >
        {/* Subtle Sovereign Brass focus beam along top hairline */}
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{
            opacity: focused ? 1 : 0,
            scaleX: focused ? 1 : 0.35,
          }}
          transition={smoothTransition}
          className="pointer-events-none absolute top-0 right-6 left-6 h-[1.5px] origin-center rounded-full bg-gradient-to-r from-transparent via-[var(--niti-accent)] to-transparent"
        />

        <form
          className={cn(
            "flex items-center gap-2",
            isOmnibar ? "px-3 py-2.5 sm:px-4" : "px-3 py-2",
          )}
          onSubmit={(e) => {
            e.preventDefault();
            const instruction = value.trim();
            if (instruction && !busy) {
              setMicError("");
              onSubmit(instruction);
              setValue("");
            }
          }}
        >
          <input
            id="niti-instruction"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (micError) setMicError("");
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Sharma ji ka ITR ready karo"
            className={cn(
              "min-w-0 flex-1 bg-transparent text-[var(--niti-text-primary)] placeholder:text-[var(--niti-text-tertiary)] focus:outline-none",
              isOmnibar ? "px-2 py-1 text-[14px]" : "px-1.5 py-0.5 text-[13px]",
            )}
          />

          <button
            type="button"
            disabled={busy || micBusy}
            onClick={() => void toggleMic()}
            className={cn(
              "font-mono-tabular inline-flex h-[32px] shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 text-[11px] font-medium transition-colors duration-150",
              "focus-visible:ring-2 focus-visible:ring-[var(--niti-focus-ring)] focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50",
              micState === "recording"
                ? "border-[var(--niti-alert-border)] bg-[var(--niti-alert-soft)] text-[var(--niti-alert-text)]"
                : "border-[var(--niti-btn-secondary-border)] bg-[var(--niti-btn-secondary-bg)] text-[var(--niti-text-secondary)] hover:bg-[var(--niti-btn-secondary-hover)] hover:text-[var(--niti-text-primary)]",
            )}
          >
            {micState === "recording" ? (
              <Square size={11} strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <Mic size={12} strokeWidth={1.5} aria-hidden="true" />
            )}
            <span>
              {micState === "recording"
                ? "Stop recording"
                : micState === "transcribing"
                  ? "Transcribing…"
                  : micState === "starting"
                    ? "Opening mic…"
                    : "MIC"}
            </span>
          </button>

          <Button
            type="submit"
            variant="primary"
            size={isOmnibar ? "md" : "sm"}
            disabled={busy}
            rightIcon={
              <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden="true" />
            }
          >
            Run
          </Button>
        </form>
      </SpotlightCard>

      {micError ? (
        <div
          role="status"
          className="mt-2 inline-flex w-full items-center justify-between gap-2 rounded-full border border-[var(--niti-approval-border)] bg-[var(--niti-approval-soft)] px-3.5 py-1.5 text-[11px] text-[var(--niti-approval-text)]"
        >
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <MicOff
              size={12}
              strokeWidth={1.5}
              aria-hidden="true"
              className="shrink-0"
            />
            <span className="truncate">{micError}</span>
          </span>
          <button
            type="button"
            onClick={() => setMicError("")}
            aria-label="Dismiss microphone notice"
            className="inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--niti-approval-text)] transition-colors hover:bg-[var(--niti-surface-hover)] focus-visible:outline-none"
          >
            <X size={11} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
