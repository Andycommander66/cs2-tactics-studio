export class CanvasRecorder {
  private recorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];
  public isRecording = false;

  public snapshotPng(canvas: HTMLCanvasElement, filename = 'cs2-tactics.png'): void {
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  }

  public startWebm(canvas: HTMLCanvasElement, onStop?: (blob: Blob) => void): boolean {
    if (this.isRecording || typeof canvas.captureStream !== 'function') return false;
    const stream = canvas.captureStream(60);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';

    this.chunks = [];
    this.recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 6_000_000,
    });
    this.recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) this.chunks.push(ev.data);
    };
    this.recorder.onstop = () => {
      this.isRecording = false;
      const blob = new Blob(this.chunks, { type: mimeType });
      this.chunks = [];
      onStop?.(blob);
    };
    this.recorder.start(250);
    this.isRecording = true;
    return true;
  }

  public stop(): void {
    if (this.recorder && this.isRecording) {
      this.recorder.stop();
    }
  }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
