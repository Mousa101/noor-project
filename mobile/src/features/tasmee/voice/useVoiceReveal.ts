import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useTranslation } from 'react-i18next';
import { type RecitationRecognizer, type RecognizerError, createRecognizer } from './recognizer';
import { useRecitationModel, voiceSupported } from './recitationModel';

/** The i18n key explaining why listening could not start. */
export function voiceErrorKey(error: RecognizerError): string {
  switch (error) {
    case 'permission':
      return 'tasmee.voiceErrorPermission';
    case 'model':
      return 'tasmee.voiceErrorModel';
    default:
      return 'tasmee.voiceErrorUnavailable';
  }
}

interface Options {
  /** False while paused or when nothing is expected: the microphone is stopped. */
  active: boolean;
  /** The words to listen for, and whether they open with disconnected letters. */
  words: readonly string[];
  opensWithLetters: boolean;
  onRecited: () => void;
}

/**
 * Voice reveal for a screen (36, 42): the mic is off until the user taps it, follows the expected words, and
 * stops when the screen is inactive or the app leaves the foreground. `available` is false until the model is
 * on the device.
 */
export function useVoiceReveal({ active, words, opensWithLetters, onRecited }: Options) {
  const { t } = useTranslation();
  const status = useRecitationModel(s => s.status);
  const [listening, setListening] = useState(false);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState<RecognizerError | null>(null);
  const recognizer = useRef<RecitationRecognizer | null>(null);
  const recited = useRef(onRecited);
  recited.current = onRecited;
  const expected = useRef(words);
  expected.current = words;

  useEffect(() => {
    useRecitationModel.getState().refresh();
  }, []);

  const stop = useCallback(() => {
    recognizer.current?.stop();
    setListening(false);
    setLevel(0);
  }, []);

  const start = useCallback(async () => {
    setError(null);
    recognizer.current ??= createRecognizer({
      title: t('tasmee.micPermissionTitle'),
      message: t('tasmee.micPermissionBody'),
      ok: t('tasmee.micPermissionOk'),
    });
    try {
      await recognizer.current.start({ onRecited: () => recited.current(), onLevel: setLevel });
      setListening(true);
    } catch (e) {
      setError(e as RecognizerError);
      setListening(false);
    }
  }, [t]);

  // Re-expect when the words change (the joined text is the dependency; the array may be rebuilt each render).
  const key = words.join(' ');
  useEffect(() => {
    if (!listening) {
      return;
    }
    if (active && key) {
      recognizer.current?.expect(expected.current, opensWithLetters);
    } else {
      recognizer.current?.idle();
    }
  }, [listening, active, key, opensWithLetters]);

  useEffect(() => {
    if (!active && listening) {
      stop();
    }
  }, [active, listening, stop]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        stop();
      }
    });
    return () => {
      sub.remove();
      recognizer.current?.stop();
    };
  }, [stop]);

  return {
    supported: voiceSupported(),
    available: status === 'ready',
    listening,
    level,
    error,
    toggle: () => (listening ? stop() : start()),
    stop,
  };
}
