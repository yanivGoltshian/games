import { RecordedSpeechPlayer } from './recordedSpeech';

// Dot narration is recorded on every platform, independently of other games.
export const dotRecordedSpeechPlayer = new RecordedSpeechPlayer(
  undefined, undefined, undefined, () => true, '/speech/dot-counting-v1.manifest.json',
);
