import { useCallback, useEffect, useRef } from 'react';
import { ConnectDotsAudio, type DotSoundObject } from '../services/connectDotsAudio';
import { dotRecordedSpeechPlayer } from '../services/dotRecordedSpeech';

export function useDotAudio(volume: number) {
  const audio = useRef<ConnectDotsAudio | null>(null);
  const queue = useRef(Promise.resolve());
  const generation = useRef(0);
  const currentVolume = useRef(volume);
  const cancel = useCallback(() => {
    generation.current++;
    dotRecordedSpeechPlayer.cancel();
    queue.current = Promise.resolve();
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

  const say = (text: string) => {
    const turn = generation.current;
    if (!currentVolume.current) return;
    queue.current = queue.current.then(async () => {
      if (turn !== generation.current || !audio.current || !currentVolume.current) return;
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        await audio.current.withNarration(() => Promise.race([
          dotRecordedSpeechPlayer.play({ text, locale: 'he-IL', volume: currentVolume.current, onStart: () => undefined }),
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
    });
  };
  return {
    cancel, say, drained: () => queue.current,
    start: () => audio.current?.startMusic(),
    celebrate: (id: DotSoundObject) => {
      const turn = generation.current;
      queue.current = queue.current.then(() => {
        if (generation.current !== turn) return;
        audio.current?.playSuccess();
        audio.current?.playObject(id);
      });
    },
  };
}
