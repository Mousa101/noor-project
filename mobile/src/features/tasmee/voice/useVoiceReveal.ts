import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState } from 'react-native';
import { useTranslation } from 'react-i18next';
import { type RecitationRecognizer, type RecognizerError, askingPermission, createRecognizer, warmModel } from './recognizer';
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

/** The mic grows by up to 12% with the voice. */
const pulseOf = (level: number) => 1 + Math.min(0.12, level * 2);

interface Options {
  /** False while paused or when nothing is expected: the microphone is stopped. */
  active: boolean;
  /** The words to listen for, and whether they open with disconnected letters. */
  words: readonly string[];
  opensWithLetters: boolean;
  /** The ayah after it, when the reciter may go on without stopping (36). */
  next?: readonly string[];
  onRecited: () => void;
}

/**
 * Voice reveal for a screen (36, 42): the mic is off until the user taps it, follows the expected words, and
 * stops when the screen is inactive or the app leaves the foreground. `available` is false until the model is
 * on the device.
 */
export function useVoiceReveal({ active, words, opensWithLetters, next, onRecited }: Options) {
  const { t } = useTranslation();
  const status = useRecitationModel(s => s.status);
  const [listening, setListening] = useState(false);
  /** From the tap until the microphone is open: permission, and loading the model the first time. */
  const [starting, setStarting] = useState(false);
  /** The mic's size. Animated, so the screen is not rendered again for every quarter second of sound. */
  const pulse = useRef(new Animated.Value(1)).current;
  const [error, setError] = useState<RecognizerError | null>(null);
  const recognizer = useRef<RecitationRecognizer | null>(null);
  const recited = useRef(onRecited);
  recited.current = onRecited;
  const expected = useRef(words);
  expected.current = words;
  const following = useRef(next);
  following.current = next;

  useEffect(() => {
    useRecitationModel.getState().refresh();
  }, []);
  useEffect(() => {
    if (status === 'ready') {
      warmModel();
    }
  }, [status]);

  const stop = useCallback(() => {
    recognizer.current?.stop();
    setListening(false);
    setStarting(false);
    pulse.setValue(1);
  }, [pulse]);

  const start = useCallback(async () => {
    setError(null);
    setStarting(true);
    recognizer.current ??= createRecognizer({
      title: t('tasmee.micPermissionTitle'),
      message: t('tasmee.micPermissionBody'),
      ok: t('tasmee.micPermissionOk'),
    });
    try {
      const open = await recognizer.current.start({ onRecited: () => recited.current(), onLevel: level => pulse.setValue(pulseOf(level)) });
      if (open) {
        setListening(true);
        setStarting(false);
      }
    } catch (e) {
      setError(e as RecognizerError);
      setListening(false);
      setStarting(false);
    }
  }, [t, pulse]);

  // Re-expect when the words change (the joined text is the dependency; the array may be rebuilt each render).
  const key = words.join(' ');
  useEffect(() => {
    if (!listening) {
      return;
    }
    if (active && key) {
      recognizer.current?.expect(expected.current, opensWithLetters, following.current);
    } else {
      recognizer.current?.idle();
    }
  }, [listening, active, key, opensWithLetters]);

  useEffect(() => {
    if (!active && (listening || starting)) {
      stop();
    }
  }, [active, listening, starting, stop]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active' && !askingPermission()) {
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
    starting,
    pulse,
    error,
    toggle: () => {
      if (listening || starting) {
        stop();
      } else {
        start();
      }
    },
    stop,
  };
}
