// japanese-speech.ts — Japanese speech synthesis via the Web Speech API.
//
// Extracted from the private KaTrainer codebase and published under MIT.
// No shared state, no DOM queries beyond creating buttons — fully self-contained.

// ── Voice cache ───────────────────────────────────────────────────────────

let _cachedJapaneseVoice: SpeechSynthesisVoice | null = null;

// Known female Japanese voice names across macOS, iOS, Chrome and Windows.
const _FEMALE_JA_NAMES = ['Kyoko', 'Google 日本語', 'Google Japanese', 'O-Ren', 'O-ren', 'Haruka', 'Ayumi'];

export function getJapaneseVoice(): SpeechSynthesisVoice | null {
  if (_cachedJapaneseVoice) return _cachedJapaneseVoice;
  const voices = window.speechSynthesis.getVoices();
  const jaVoices = voices.filter(function(v) {
    return v.lang === 'ja-JP' || v.lang.toLowerCase().startsWith('ja');
  });
  _cachedJapaneseVoice =
    jaVoices.find(function(v) {
      return _FEMALE_JA_NAMES.some(function(name) { return v.name.includes(name); });
    }) || jaVoices[0] || null;
  return _cachedJapaneseVoice;
}

// ── Core speech function ──────────────────────────────────────────────────

/**
 * Speaks Japanese text using the browser's Web Speech API.
 * The `rate` parameter controls speed: 0.8 = slower, 1.0 = normal.
 * Falls back gracefully if the browser has no Japanese voice.
 * Does nothing if the browser has no speech synthesis support.
 */
export function speakJapanese(text: string, rate?: number): void {
  if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'ja-JP';
  utterance.rate = rate || 0.85;
  utterance.pitch = 1.0;
  const voice = getJapaneseVoice();
  if (voice) {
    utterance.voice = voice;
  } else {
    // Firefox / browsers without a Japanese voice: try anyway with lang hint.
    // The OS may still route it. If it fails silently, nothing breaks.
    utterance.onerror = function() {};
  }
  try { window.speechSynthesis.speak(utterance); } catch(e) {}
}

// ── Convenience wrappers ──────────────────────────────────────────────────

/**
 * Speaks a kana character at a slightly reduced rate for clarity.
 */
export function speakKana(kana: string): void {
  speakJapanese(kana, 0.85);
}

/**
 * Speaks only the first reading from a slash-separated reading string.
 * Example: "よん / し" → speaks "よん".
 */
export function speakKanjiReading(reading: string): void {
  const firstReading = String(reading || '').split('/')[0].trim();
  if (firstReading) speakJapanese(firstReading, 0.8);
}

// ── Audio button factory ──────────────────────────────────────────────────

/**
 * Creates a play button ready to trigger speech synthesis on click.
 *
 * Priority: 1) MP3/OGG file stored in dataset.audioSrc, 2) Web Speech API.
 * For kanji entries uses speakKanjiReading (reads only the first sound).
 * For kana entries uses speakKana directly with the character.
 * If the reading contains " / " create one button per sound
 * (see buildOrganizedTableRow).
 */
export function createPreparedAudioButton(label: string, reading: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sound-button';
  button.innerHTML = '<span class="ms">play_circle</span>';
  button.dataset.kana = label || '';
  button.dataset.reading = reading || label || '';
  button.dataset.audioSrc = '';
  button.dataset.type = label && /[一-龯]/.test(label) ? 'kanji' : 'kana';
  button.setAttribute('aria-label', 'Play sound for ' + (label || reading || 'this element'));
  button.title = 'Play with browser Japanese voice';

  button.addEventListener('click', function() {
    const audioSource = button.dataset.audioSrc;

    if (!audioSource) {
      if (button.dataset.type === 'kanji') {
        speakKanjiReading(button.dataset.reading || '');
      } else {
        speakKana(button.dataset.kana || button.dataset.reading || '');
      }

      button.classList.add('sound-button-pending');
      setTimeout(function() {
        button.classList.remove('sound-button-pending');
      }, 450);
      return;
    }

    window.speechSynthesis.cancel();

    new Audio(audioSource).play().catch(function(error) {
      console.warn('Could not play audio:', audioSource, error);
    });
  });

  return button;
}

export function resetVoiceCache(): void {
  _cachedJapaneseVoice = null;
}
