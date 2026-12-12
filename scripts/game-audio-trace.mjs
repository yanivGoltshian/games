// Observe the network source of actual decoded/played samples. Never replace
// playback or inject a voice, microphone, system speech or synthetic events.
export function installAudioTrace() {
  window.liveSpeech = [];
  if (window.speechSynthesis) {
    const speak = window.speechSynthesis.speak.bind(window.speechSynthesis);
    window.speechSynthesis.speak = utterance => { window.liveSpeech.push(utterance.text); return speak(utterance); };
  }
  const origins = new WeakMap();
  const read = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = async function (...args) {
    const bytes = await read.apply(this, args);
    origins.set(bytes, this.url);
    return bytes;
  };
  const decode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = function (bytes, ...args) {
    const result = decode.call(this, bytes, ...args);
    result.then(buffer => origins.set(buffer, origins.get(bytes)), () => {});
    return result;
  };
  window.gameClips = [];
  window.overlayTimes = [];
  let visible = false;
  new MutationObserver(() => {
    const now = !!document.querySelector('.success-overlay');
    if (now !== visible) window.overlayTimes.push({ visible: now, wall: performance.now() });
    visible = now;
  }).observe(document, { childList: true, subtree: true });
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    const result = start.apply(this, args);
    if (args.length === 3) {
      const clip = { src: new URL(origins.get(this.buffer)).pathname, wall: performance.now(),
        inOverlay: !!document.querySelector('.success-overlay'),
        start: this.context.currentTime, offset: args[1], duration: args[2], ended: false };
      window.gameClips.push(clip);
      this.addEventListener('ended', () => { clip.ended = true; clip.elapsed = this.context.currentTime - clip.start; }, { once: true });
    }
    return result;
  };
}
