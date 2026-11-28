// Intro Super Essence Studio (~2,4 s) puis écran de chargement propre à Mine Vive.
var Splash = (function () {
  var LORE = [
    'Mine Vive est la goutte où les traits ont de la mémoire.',
    'Tout ce qu\'on dessine avec envie y garde un petit battement.',
    'Les Crayonnés dorment à plat dans les cahiers, en attendant une lumière.',
    'Le flash de ton téléphone est cette lumière : il leur pose des os.',
    'Taillou, trop court pour écrire, les accompagne pour leurs premiers pas.'
  ];
  function $(id) { return document.getElementById(id); }
  function seen() { try { return localStorage.getItem('mv_intro_seen') === '1'; } catch (e) { return false; } }
  function markSeen() { try { localStorage.setItem('mv_intro_seen', '1'); } catch (e) {} }

  function intro() {
    return new Promise(function (done) {
      var st = $('studio'), finished = false, timer;
      function end() {
        if (finished) return; finished = true; clearTimeout(timer); markSeen();
        st.removeEventListener('pointerdown', skip);
        done();
      }
      function skip() { if (seen()) end(); }
      var imgs = [$('se-mot'), $('se-point')].map(function (im) {
        return (im.decode ? im.decode() : Promise.resolve()).catch(function () {});
      });
      var safety = new Promise(function (r) { setTimeout(r, 1500); });
      Promise.race([Promise.all(imgs), safety]).then(function () {
        st.classList.add('play');
        st.addEventListener('pointerdown', skip);
        timer = setTimeout(end, 2700);
      });
    });
  }

  function loading(tasks) {
    var box = $('loading'), fill = $('bar-fill'), lore = $('lore'), btn = $('btn-start');
    var li = 0; lore.textContent = LORE[0];
    var lt = setInterval(function () { li = (li + 1) % LORE.length; lore.textContent = LORE[li]; }, 2600);
    var n = tasks.length, ok = 0;
    function setProgress(p) { fill.style.width = Math.round(p) + '%'; }
    setProgress(4);
    return Promise.all(tasks.map(function (t) {
      return Promise.resolve().then(t).catch(function () {}).then(function () { ok++; setProgress(4 + 96 * ok / n); });
    })).then(function () {
      return new Promise(function (go) {
        btn.hidden = false;
        btn.addEventListener('click', function () { clearInterval(lt); Sfx.yay(); go(); }, { once: true });
      });
    });
  }
  return { intro: intro, loading: loading };
})();
