// Petits sons synthétisés (aucun fichier audio), avec bouton muet mémorisé.
var Sfx = (function () {
  var ctx = null, muted = false;
  try { muted = localStorage.getItem('mv_mute') === '1'; } catch (e) {}
  function ac() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(function () {});
    return ctx;
  }
  function tone(f0, f1, dur, type, vol) {
    if (muted) return;
    var c = ac(); if (!c) return;
    var t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type || 'triangle';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.18, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  document.addEventListener('visibilitychange', function () {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(function () {}); else ctx.resume().catch(function () {});
  });
  return {
    pop: function () { tone(520, 880, 0.09, 'triangle', 0.16); },
    soft: function () { tone(420, 300, 0.08, 'sine', 0.12); },
    yay: function () { tone(520, 1040, 0.12, 'triangle', 0.15); setTimeout(function () { tone(780, 1560, 0.16, 'triangle', 0.13); }, 110); },
    err: function () { tone(300, 140, 0.2, 'square', 0.07); },
    isMuted: function () { return muted; },
    toggle: function () {
      muted = !muted;
      try { localStorage.setItem('mv_mute', muted ? '1' : '0'); } catch (e) {}
      if (!muted) this.pop();
      return muted;
    }
  };
})();
