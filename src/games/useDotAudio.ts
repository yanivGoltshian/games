import { useCallback, useEffect, useRef } from 'react';
import { ConnectDotsAudio, type DotSoundObject } from '../services/connectDotsAudio';
import { dotRecordedSpeechPlayer } from '../services/dotRecordedSpeech';

export function useDotAudio(volume: number) {
  const audio = useRef<ConnectDotsAudio | null>(null);
  const pending = useRef<string | null>(null);
  const busy = useRef(false);
  const generation = useRef(0);
  const currentVolume = useRef(volume);
  const cancel = useCallback(() => {
    generation.current++;
    dotRecordedSpeechPlayer.cancel();
    pending.current = null;
    busy.current = false;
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

  const say = async (text: string) => {
    const turn = generation.current;
    if (!currentVolume.current) return;
    pending.current = text;
    if (busy.current) return;
    busy.current = true;
    // Finish a started word at its natural speed. A sweep only replaces the
    // single waiting word; it never builds a backlog or restarts syllables.
    while (turn === generation.current && pending.current && audio.current) {
      const current = pending.current;
      pending.current = null;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        await audio.current.withNarration(() => Promise.race([
          dotRecordedSpeechPlayer.play({ text: current, locale: 'he-IL', volume: currentVolume.current,
            shouldStart: () => turn === generation.current && pending.current === null, onStart: () => undefined }),
          new Promise<never>((_, reject) => {
            timeout = setTimeout(() => reject(new Error('Drawing narration timed out.')), 4500);
          }),
        ]));
      } catch (error) {
        if (turn !== generation.current) return;
        // Never block a child's drawing if audio is unavailable. Skip the
        // remaining old queue instead of retrying every missed number on it.
        cancel();
        console.warn('Drawing narration unavailable.', error);
      } finally {
        clearTimeout(timeout);
      }
    }
    if (turn === generation.current) busy.current = false;
  };
  return {
    cancel, say,
    start: () => audio.current?.startMusic(),
    celebrate: (id: DotSoundObject, finalWord: string) => {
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
