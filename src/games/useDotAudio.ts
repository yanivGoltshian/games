import { useCallback, useEffect, useRef } from 'react';
import { ConnectDotsAudio, type DotSoundObject } from '../services/connectDotsAudio';
import { dotRecordedSpeechPlayer } from '../services/dotRecordedSpeech';

type Line = { text: string; hint?: boolean; deadline?: number };
type Word = Line & { after?: Line };

export function useDotAudio(volume: number, guided: boolean) {
  const audio = useRef<ConnectDotsAudio | null>(null);
  const pending = useRef<Word | null>(null);
  const allowHints = useRef(guided);
  const playingHint = useRef(false);
  const playingUntil = useRef(0);
  const busy = useRef(false);
  const generation = useRef(0);
  const currentVolume = useRef(volume);
  const cancel = useCallback(() => {
    generation.current++;
    dotRecordedSpeechPlayer.cancel();
    pending.current = null;
    busy.current = false;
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
  useEffect(() => {
    allowHints.current = guided;
    if (!guided && playingHint.current) dotRecordedSpeechPlayer.cancel();
  }, [guided]);

  const say = async (word: Word) => {
    const turn = generation.current;
    if (!currentVolume.current) return;
    pending.current = word;
    if (busy.current) return;
    busy.current = true;
    // Finish a started word at its natural speed. A sweep only replaces the
    // single waiting word; it never builds a backlog or restarts syllables.
    while (turn === generation.current && pending.current && audio.current) {
      const current: Word = pending.current;
      pending.current = null;
      if (current.hint && !allowHints.current) continue;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        await audio.current.withNarration(() => Promise.race([
          dotRecordedSpeechPlayer.play({ text: current.text, locale: 'he-IL', volume: currentVolume.current,
            shouldStart: duration => {
              const end = performance.now() + duration * 1000 + 80;
              if (turn !== generation.current || pending.current || (current.hint && !allowHints.current)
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
    if (turn === generation.current) busy.current = false;
  };
  return {
    cancel, say, remainingWordMs: () => Math.max(0, playingUntil.current - performance.now()),
    start: () => audio.current?.startMusic(),
    celebrate: (id: DotSoundObject, finalWord: Word) => {
      cancel();
      if (!currentVolume.current || !audio.current) return;
      const turn = generation.current;
      const delay = audio.current.playSuccess();
      audio.current.playObject(id, delay, () => {
        if (turn === generation.current) void say(finalWord);
      });
    },
  };
}
