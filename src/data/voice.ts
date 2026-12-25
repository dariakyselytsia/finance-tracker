import { toBase64 } from './image';

/** Plenty for speech, and a small file: about 32 kB a second. */
const RATE = 16_000;
export const VOICE_MAX_SECONDS = 30;
/** Shorter than this is a slip of the finger. */
const MIN_SECONDS = 0.4;

export interface Recording {
  /** Ends it and gives the sound as base64 WAV; null when it was too short to hold anything. */
  stop: () => Promise<string | null>;
  /** Ends it and throws it away. */
  cancel: () => void;
}

export function canRecord(): boolean {
  return typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
}

/** Mono samples from −1 to 1 as a 16-bit WAV file. */
export function encodeWav(samples: Float32Array, rate: number): Uint8Array {
  const out = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const tag = (at: number, s: string) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  tag(0, 'RIFF');
  out.setUint32(4, 36 + samples.length * 2, true);
  tag(8, 'WAVEfmt ');
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true); // PCM
  out.setUint16(22, 1, true); // mono
  out.setUint32(24, rate, true);
  out.setUint32(28, rate * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  tag(36, 'data');
  out.setUint32(40, samples.length * 2, true);
  samples.forEach((v, i) => {
    const s = Math.max(-1, Math.min(1, v));
    out.setInt16(44 + i * 2, Math.round(s < 0 ? s * 0x8000 : s * 0x7fff), true);
  });
  return new Uint8Array(out.buffer);
}

/** Every channel averaged into one. */
function mono(sound: AudioBuffer): Float32Array {
  const out = new Float32Array(sound.length);
  for (let c = 0; c < sound.numberOfChannels; c++) {
    const data = sound.getChannelData(c);
    for (let i = 0; i < out.length; i++) out[i] += data[i] / sound.numberOfChannels;
  }
  return out;
}

/**
 * Starts recording the microphone. Each browser records in its own format
 * (MP4 on iPhone, WebM in Chrome), so the sound is turned into WAV, which the
 * model takes from all of them.
 */
export async function startRecording(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const release = () => stream.getTracks().forEach((t) => t.stop());
  try {
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    const ended = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));
    recorder.start();
    const end = () => {
      if (recorder.state !== 'inactive') recorder.stop();
    };
    return {
      stop: async () => {
        end();
        await ended;
        release();
        const blob = new Blob(chunks, { type: recorder.mimeType });
        if (blob.size === 0) return null;
        // Decoding in a context of this rate resamples to it.
        const sound = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await blob.arrayBuffer());
        if (sound.duration < MIN_SECONDS) return null;
        return toBase64(new Blob([encodeWav(mono(sound), RATE) as BlobPart], { type: 'audio/wav' }));
      },
      cancel: () => {
        end();
        release();
      },
    };
  } catch (err) {
    release();
    throw err;
  }
}
