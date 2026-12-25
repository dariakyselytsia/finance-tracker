import { useEffect, useRef, useState } from 'react';
import type { FirebaseApp } from 'firebase/app';
import type { Category } from '../../data/categories';
import { QUICK_TEXT_MAX, type QuickDefaults, type QuickItem } from '../../data/quickEntry';
import type { QuickInput } from '../../data/quickEntryAI';
import { canRecord, startRecording, VOICE_MAX_SECONDS, type Recording } from '../../data/voice';
import { useOnline } from '../../hooks/useOnline';
import styles from './Sheet.module.css';
import own from './QuickEntry.module.css';

interface Props {
  firebaseApp: FirebaseApp;
  categories: Category[];
  /** What the form has now, for what the text doesn't say. */
  defaults: QuickDefaults;
  /** The text to start with: what was typed, when coming back from the review list. */
  startText: string;
  onRead: (items: QuickItem[], text: string) => void;
}

type State =
  | { name: 'idle' }
  /** Waiting for the microphone: the browser may be asking for permission. */
  | { name: 'asking' }
  | { name: 'recording'; seconds: number }
  | { name: 'reading' }
  | { name: 'failed'; message: string };

function errorMessage(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err);
  if (/quota|429|RESOURCE_EXHAUSTED/i.test(text))
    return 'Безкоштовний ліміт Gemini на зараз вичерпано. Заповни вручну.';
  if (/network|fetch|offline/i.test(text)) return 'Немає зв’язку з Gemini. Перевір інтернет або заповни вручну.';
  return `Не вдалося прочитати: ${text}`;
}

function micMessage(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  return name === 'NotAllowedError' || name === 'SecurityError'
    ? 'Немає доступу до мікрофона. Дозволь його в налаштуваннях або диктуй мікрофоном на клавіатурі.'
    : 'Мікрофон не запустився. Можна диктувати мікрофоном на клавіатурі.';
}

/** "кава 12, таксі 30": a line at the top of a new Transaction's form, typed or said, that fills it in. */
export function QuickEntry({ firebaseApp, categories, defaults, startText, onRead }: Props) {
  const [text, setText] = useState(startText);
  const [state, setState] = useState<State>({ name: 'idle' });
  const online = useOnline();
  const recording = useRef<Recording | null>(null);
  const live = useRef(true);
  const busy = state.name === 'reading' || state.name === 'asking';
  const isRecording = state.name === 'recording';

  useEffect(() => {
    live.current = true;
    return () => {
      // Closing the form turns the microphone off.
      live.current = false;
      recording.current?.cancel();
      recording.current = null;
    };
  }, []);

  useEffect(() => {
    if (!isRecording) return;
    const started = Date.now();
    const timer = setInterval(() => {
      const seconds = Math.floor((Date.now() - started) / 1000);
      if (seconds >= VOICE_MAX_SECONDS) void finish();
      else setState({ name: 'recording', seconds });
    }, 250);
    return () => clearInterval(timer);
    // `finish` only reads refs and what the form had when the recording began.
  }, [isRecording]);

  async function read(input: QuickInput) {
    setState({ name: 'reading' });
    try {
      const { readQuick } = await import('../../data/quickEntryAI');
      const { heard, items } = await readQuick(firebaseApp, input, defaults, categories);
      if (!live.current) return;
      const said = 'text' in input ? input.text : heard;
      setText(said);
      if (items.length === 0) {
        setState({
          name: 'failed',
          message: said ? 'Не зрозуміла, що записати. Спробуй так: «кава 12».' : 'Нічого не почула. Спробуй ще раз.',
        });
        return;
      }
      setState({ name: 'idle' });
      onRead(items, said);
    } catch (err) {
      if (live.current) setState({ name: 'failed', message: errorMessage(err) });
    }
  }

  function readText() {
    const said = text.trim();
    if (said && online && !busy && !isRecording) void read({ text: said });
  }

  async function record() {
    setState({ name: 'asking' });
    try {
      const started = await startRecording();
      if (!live.current) {
        started.cancel();
        return;
      }
      recording.current = started;
      setState({ name: 'recording', seconds: 0 });
    } catch (err) {
      if (live.current) setState({ name: 'failed', message: micMessage(err) });
    }
  }

  async function finish() {
    const r = recording.current;
    if (!r) return;
    recording.current = null;
    setState({ name: 'reading' });
    let wav: string | null;
    try {
      wav = await r.stop();
    } catch (err) {
      if (live.current) setState({ name: 'failed', message: micMessage(err) });
      return;
    }
    if (!live.current) return;
    if (wav) void read({ wav });
    else setState({ name: 'failed', message: 'Закоротко: натисни, скажи й натисни ще раз.' });
  }

  return (
    <div className={own.quick}>
      <div className={own.line} data-recording={isRecording}>
        <input
          className={own.text}
          value={isRecording ? '' : text}
          maxLength={QUICK_TEXT_MAX}
          enterKeyHint="go"
          autoComplete="off"
          placeholder={
            isRecording
              ? 'Слухаю…'
              : state.name === 'reading'
                ? 'Читаю…'
                : online
                  ? 'напиши або скажи'
                  : 'без інтернету'
          }
          aria-label="Швидкий запис: що і за скільки"
          disabled={!online || isRecording || busy}
          onChange={(e) => {
            setText(e.target.value);
            if (state.name === 'failed') setState({ name: 'idle' });
          }}
          onKeyDown={(e) => {
            // Enter reads the text; it mustn't save the form around it.
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
            e.preventDefault();
            readText();
          }}
        />
        {isRecording && <span className={own.time}>0:{String(state.seconds).padStart(2, '0')}</span>}
        {canRecord() && (
          <button
            type="button"
            className={own.button}
            data-on={isRecording}
            aria-label={isRecording ? 'Готово, читай' : 'Сказати голосом'}
            title={isRecording ? 'Готово, читай' : 'Сказати голосом'}
            disabled={!online || busy}
            onClick={() => void (isRecording ? finish() : record())}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              {isRecording ? (
                <rect x="5.5" y="5.5" width="9" height="9" rx="2" fill="currentColor" stroke="none" />
              ) : (
                <>
                  <rect x="7.5" y="2.5" width="5" height="9" rx="2.5" />
                  <path d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5" />
                </>
              )}
            </svg>
          </button>
        )}
        {!isRecording && (
          <button
            type="button"
            className={own.button}
            data-main
            aria-label="Заповнити форму"
            title="Заповнити форму"
            disabled={!online || busy || !text.trim()}
            onClick={readText}
          >
            {state.name === 'reading' ? (
              <span className={own.spark} aria-hidden="true">
                ✨
              </span>
            ) : (
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M4 10h12M11 5l5 5-5 5" />
              </svg>
            )}
          </button>
        )}
      </div>
      {state.name === 'failed' && (
        <span className={styles.problem} role="alert">
          {state.message}
        </span>
      )}
      {isRecording && (
        <span className={own.hint} role="status">
          Говори, а тоді натисни ■
        </span>
      )}
    </div>
  );
}
