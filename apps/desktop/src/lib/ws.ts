import type { StepEvent } from "./api";

/**
 * Live feed over the sidecar's WebSocket: send {"job_id": ...}, receive events.
 */
export function connectJobEvents(
  jobId: string,
  onEvent: (event: StepEvent) => void,
  onDone?: () => void,
): () => void {
  const socket = new WebSocket(`ws://127.0.0.1:8642/ws`);
  let closed = false;

  socket.onopen = () => {
    socket.send(JSON.stringify({ job_id: jobId }));
  };
  socket.onmessage = (message) => {
    const data = JSON.parse(message.data as string) as { kind: string } & StepEvent;
    if (data.kind === "hello") return;
    if (data.kind === "stream_complete") {
      closed = true;
      socket.close();
      onDone?.();
      return;
    }
    onEvent(data);
  };
  socket.onerror = () => {
    if (!closed) socket.close();
  };

  return () => {
    closed = true;
    socket.close();
  };
}
