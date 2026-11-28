// Animations : chaque fonction rend une pose (voir Rig.pose) pour un temps t en secondes.
// Angles écran : 0 = droite, PI/2 = bas, -PI/2 = haut. Le perso avance vers la droite.
var Anims = (function () {
  var PI = Math.PI, TAU = 2 * PI;
  var DOWN = PI / 2, UP = -PI / 2;
  function sm(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function legs(d, ph, ampT, ampK, base) {
    // phase de chaque jambe ; vers l'avant = angle négatif (vers la droite)
    var pl = ph, pr = ph + PI;
    d.lTh = -ampT * Math.sin(pl); d.rTh = -ampT * Math.sin(pr);
    d.lSh = (base || 0) + ampK * Math.max(0, Math.cos(pl)); d.rSh = (base || 0) + ampK * Math.max(0, Math.cos(pr));
  }

  var list = [
    { id: 'repos', label: 'Repos', dur: 2.4, speed: 0, f: function (t) {
      var s = Math.sin(TAU * t / 2.4), c = Math.cos(TAU * t / 2.4);
      return { d: { spine: 0.025 * s, neck: -0.02 * s, head: 0.05 * c, lUp: 0.07 * s, rUp: -0.07 * s, lLo: 0.05 * s, rLo: -0.05 * s },
        sx: 1 - 0.008 * s, sy: 1 + 0.014 * s };
    } },
    { id: 'marche', label: 'Marche', dur: 1.0, speed: 0.6, f: function (t) {
      var ph = TAU * t / 1.0, s = Math.sin(ph), d = {};
      legs(d, ph, 0.36, 0.7);
      d.spine = 0.03 * Math.sin(2 * ph); d.head = -0.04 * Math.sin(2 * ph);
      d.lUp = 0.32 * s; d.rUp = -0.32 * s; d.lLo = -0.25; d.rLo = -0.25;
      return { d: d, abs: { lUp: [DOWN + 0.28, 0.7], rUp: [DOWN - 0.28, 0.7] } };
    } },
    { id: 'course', label: 'Course', dur: 0.62, speed: 1.6, f: function (t) {
      var ph = TAU * t / 0.62, s = Math.sin(ph), d = {};
      legs(d, ph, 0.65, 1.2, 0.15);
      d.spine = 0.16; d.neck = -0.08; d.head = -0.05 * Math.sin(2 * ph);
      d.lUp = 0.65 * s; d.rUp = -0.65 * s; d.lLo = -1.1; d.rLo = -1.1;
      return { d: d, abs: { lUp: [DOWN + 0.2, 0.75], rUp: [DOWN - 0.2, 0.75] }, y: -0.05 * Math.max(0, Math.sin(2 * ph - 0.6)) };
    } },
    { id: 'saut', label: 'Saut', dur: 1.6, speed: 0, f: function (t) {
      var u = (t % 1.6) / 1.6;
      var crouch = sm(0, 0.22, u) * (1 - sm(0.26, 0.34, u)) + sm(0.8, 0.86, u) * (1 - sm(0.9, 1, u));
      var air = u > 0.32 && u < 0.82 ? Math.sin(PI * (u - 0.32) / 0.5) : 0;
      var tuck = air * air;
      var up = sm(0.24, 0.36, u) * (1 - sm(0.78, 0.9, u));
      var land = u > 0.8 ? Math.sin(PI * Math.min(1, (u - 0.8) / 0.18)) : 0;
      var d = {
        lTh: 0.45 * crouch + 0.25 * tuck, lSh: -0.9 * crouch - 0.5 * tuck,
        rTh: -0.45 * crouch - 0.25 * tuck, rSh: 0.9 * crouch + 0.5 * tuck,
        spine: 0, head: -0.1 * up
      };
      var armW = Math.max(up, crouch * 0.8);
      var lA = lerp(DOWN + 0.5, UP - 0.55, up), rA = lerp(DOWN - 0.5, UP + 0.55, up);
      return { d: d, abs: { lUp: [lA, armW], rUp: [rA, armW], lLo: [lA, armW * 0.9], rLo: [rA, armW * 0.9] },
        y: -0.38 * air, sx: 1 + 0.08 * land - 0.04 * up * (1 - air), sy: 1 - 0.12 * land + 0.06 * up * (1 - air) };
    } },
    { id: 'danse', label: 'Danse', dur: 2.0, speed: 0, f: function (t) {
      var u = (t % 2) / 2, b2 = Math.sin(TAU * 2 * u), b4 = Math.abs(Math.sin(TAU * 2 * u));
      var sw = sm(-0.4, 0.4, Math.sin(TAU * u + 0.3)); // alternance des bras
      var rot = 0.12 * b2;
      var d = {
        spine: rot, neck: -0.5 * rot, head: 0.18 * b2,
        lPel: 0, rPel: 0,
        lTh: 0.18 * b4 + 0.1 * b2, lSh: -0.4 * b4, rTh: -0.18 * b4 + 0.1 * b2, rSh: 0.4 * b4
      };
      var lA = lerp(UP - 0.5, DOWN + 0.6, sw), rA = lerp(DOWN - 0.6, UP + 0.5, sw);
      return { d: d, abs: { lUp: [lA, 1], lLo: [lA - 0.25 * (1 - sw), 0.9], rUp: [rA, 1], rLo: [rA + 0.25 * sw, 0.9] },
        x: 0.05 * b2, sy: 1 - 0.04 * b4, sx: 1 + 0.02 * b4 };
    } },
    { id: 'coucou', label: 'Coucou', dur: 1.2, speed: 0, f: function (t) {
      var ph = TAU * t / 1.2, w = Math.sin(2 * ph);
      return { d: { spine: -0.04 + 0.02 * Math.sin(ph), head: 0.12 + 0.03 * Math.sin(ph), lUp: 0.05 * Math.sin(ph) },
        abs: { rUp: [UP + 0.75, 1], rLo: [UP + 0.15 + 0.45 * w, 1], lUp: [DOWN + 0.25, 0.5] } };
    } },
    { id: 'victoire', label: 'Victoire', dur: 1.0, speed: 0, f: function (t) {
      var ph = TAU * t / 1.0, b = Math.abs(Math.sin(ph)), s = Math.sin(ph);
      return { d: { lTh: 0.12 * b, rTh: -0.12 * b, lSh: -0.25 * b, rSh: 0.25 * b, head: 0.1 * s },
        abs: { lUp: [UP - 0.35 - 0.15 * b, 1], lLo: [UP - 0.2 - 0.3 * b, 1], rUp: [UP + 0.35 + 0.15 * b, 1], rLo: [UP + 0.2 + 0.3 * b, 1] },
        y: -0.12 * b, sy: 1 + 0.03 * b };
    } }
  ];
  var byId = {}; list.forEach(function (a) { byId[a.id] = a; });
  return { list: list, get: function (id) { return byId[id] || list[0]; } };
})();
