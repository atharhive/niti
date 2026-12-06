import { useRef, useState } from "react";

export function CommandBar({
  onSubmit,
  busy = false,
}: {
  onSubmit: (instruction: string) => void;
  busy?: boolean;
}) {
  const [value, setValue] = useState("");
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
          const response = await fetch("http://127.0.0.1:8642/voice/transcribe", {
            method: "POST",
            body: new Blob(chunks, { type: mic.mimeType }),
          });
          if (!response.ok) throw new Error(`Transcription failed (${response.status})`);
          const { text } = await response.json();
          if (!text?.trim()) throw new Error("No speech detected. Try again.");
          setValue(text.trim());
        } catch (error) {
          setMicError(error instanceof Error ? error.message : "Transcription failed");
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
      setMicError(error instanceof Error ? error.message : "Microphone unavailable");
    }
  }
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const instruction = value.trim();
        if (instruction && !busy) {
          onSubmit(instruction);
          setValue("");
        }
      }}
    >
      <input id="niti-instruction"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Sharma ji ka ITR ready karo"
        className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm outline-none focus:border-sky-600"
      />
            <button
        type="button"
        disabled={busy || micState === "starting" || micState === "transcribing"}
        onClick={toggleMic}
        className="rounded-lg border border-slate-700 px-3 py-2 text-xs"
      >
        {micState === "recording" ? "Stop recording"
          : micState === "transcribing" ? "Transcribing…"
          : micState === "starting" ? "Opening mic…" : "MIC"}
      </button>
      {micError && <span role="alert">{micError}</span>}
      <button
        type="submit"
        disabled={busy}
        className="rounded-lg bg-sky-700 px-4 py-2 text-sm font-medium hover:bg-sky-600 disabled:opacity-50"
      >
        Run
      </button>
    </form>
  );
}
