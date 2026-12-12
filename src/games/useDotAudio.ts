import { useCallback, useEffect, useRef } from 'react';
import { ConnectDotsAudio, type DotSoundObject } from '../services/connectDotsAudio';
import { dotRecordedSpeechPlayer } from '../services/dotRecordedSpeech';
import { shortFeedbackPlayer } from '../services/recordedSpeech';
import type { SpeechLocale } from '../domain/types';

type Line = { text: string; locale?: SpeechLocale; hint?: boolean; deadline?: number; praise?: boolean };
type Word = Line & { after?: Line; chime?: boolean };

export function useDotAudio(volume: number, guided: boolean, subject: DotSoundObject) {
  const audio = useRef<ConnectDotsAudio | null>(null);
  const pending = useRef<Word | null>(null);
  const allowHints = useRef(guided);
  const playingHint = useRef(false);
  const playingUntil = useRef(0);
  const draining = useRef<Promise<void> | null>(null);
  const leaving = useRef(false);
  const prepared = useRef<Promise<void> | null>(null);
  const generation = useRef(0);
  const currentVolume = useRef(volume);
  const cancel = useCallback(() => {
    generation.current++;
    dotRecordedSpeechPlayer.cancel();
    shortFeedbackPlayer.cancel();
    pending.current = null;
    draining.current = null;
    playingUntil.current = 0;
    playingHint.current = false;
    audio.current?.stop();
  }, []);
  useEffect(() => {
    audio.current = new ConnectDotsAudio({ quietMode: currentVolume.current <= 0, soundLevel: currentVolume.current });
    return () => { cancel(); audio.current?.dispose(); audio.current = null; };
  }, [cancel]);
  useEffect(() => {
    currentVolume.current = volume;
    if (!volume) cancel();
    audio.current?.setSettings({ quietMode: volume === 0, soundLevel: volume });
  }, [volume, cancel]);
  const audible = volume > 0;
  useEffect(() => {
    if (audible && audio.current) prepared.current = audio.current.prepareObject(subject).catch(error => {
      console.warn('Drawing subject could not be loaded.', error);
    });
  }, [subject, audible]);
  useEffect(() => {
    allowHints.current = guided;
    if (!guided && playingHint.current) dotRecordedSpeechPlayer.cancel();
  }, [guided]);

  const drain = async (turn: number) => {
    // Finish a started word at its natural speed. A sweep only replaces the
    // single waiting word; it never builds a backlog or restarts syllables.
    while (turn === generation.current && pending.current && audio.current) {
      const current: Word = pending.current;
      pending.current = null;
      if ((current.hint && !allowHints.current) || (current.praise && leaving.current)) continue;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        if (current.chime) {
          const delay = audio.current.playSuccess() * 1000;
          if (delay) await new Promise(resolve => setTimeout(resolve, delay));
          if (turn !== generation.current) return;
        }
        await audio.current.withNarration(() => Promise.race([
          (current.praise ? shortFeedbackPlayer : dotRecordedSpeechPlayer).play({ text: current.text, locale: current.locale ?? 'he-IL', volume: currentVolume.current,
            shouldStart: duration => {
              const end = performance.now() + duration * 1000 + 80;
              if (turn !== generation.current || pending.current || (current.hint && !allowHints.current) || (current.praise && leaving.current)
                || (current.deadline !== undefined && end > current.deadline)) return false;
              playingUntil.current = end;
              return true;
            }, onStart: () => { playingHint.current = !!current.hint; } }),
          new Promise<never>((_, reject) => {
            timeout = setTimeout(() => reject(new Error('Drawing narration timed out.')), 4500);
          }),
        ]));
        if (turn === generation.current && current.after && !pending.current) pending.current = current.after;
      } catch (error) {
        if (turn !== generation.current) return;
        // Never block a child's drawing if audio is unavailable. Skip the
        // remaining old queue instead of retrying every missed number on it.
        cancel();
        console.warn('Drawing narration unavailable.', error);
      } finally {
        clearTimeout(timeout);
        if (turn === generation.current) { playingHint.current = false; playingUntil.current = 0; }
      }
    }
  };
  const say = (word: Word) => {
    if (!currentVolume.current) return;
    pending.current = word;
    const turn = generation.current;
    draining.current ??= drain(turn).finally(() => {
      if (generation.current === turn) draining.current = null;
    });
  };
  return {
    cancel, say, remainingWordMs: () => Math.max(0, playingUntil.current - performance.now()),
    start: () => audio.current?.startMusic(),
    celebrate: (finalWord: Word) => {
      audio.current?.stopMusic();
      say({ ...finalWord, chime: true });
    },
    beforeDeparture: () => {
      leaving.current = true;
      return Promise.all([draining.current, prepared.current]);
    },
    playDeparture: () => {
      cancel();
      return currentVolume.current ? audio.current?.playObject(subject) ?? 0 : 0;
    },
  };
}
