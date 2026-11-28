// Rendu WebGL du maillage déformé + décors en Canvas 2D.
function Renderer(canvas) {
  this.canvas = canvas;
  var gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: true, antialias: true });
  if (!gl) throw new Error('webgl');
  this.gl = gl;
  var vs = 'attribute vec2 p;attribute vec2 t;uniform vec4 v;uniform vec2 sz;varying vec2 uv;' +
    'void main(){vec2 q=vec2(p.x*v.x+v.z,p.y*v.y+v.w);gl_Position=vec4(q/sz*2.0-1.0,0.0,1.0);gl_Position.y=-gl_Position.y;uv=t;}';
  var fs = 'precision mediump float;varying vec2 uv;uniform sampler2D tx;void main(){gl_FragColor=texture2D(tx,uv);}';
  function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  var pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
  gl.useProgram(pr);
  this.loc = { p: gl.getAttribLocation(pr, 'p'), t: gl.getAttribLocation(pr, 't'), v: gl.getUniformLocation(pr, 'v'), sz: gl.getUniformLocation(pr, 'sz') };
  this.bp = gl.createBuffer(); this.bt = gl.createBuffer(); this.bi = gl.createBuffer(); this.tex = gl.createTexture();
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  this.model = null;
}
Renderer.prototype.setModel = function (m) {
  var gl = this.gl; this.model = m;
  gl.bindTexture(gl.TEXTURE_2D, this.tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, m.cut);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindBuffer(gl.ARRAY_BUFFER, this.bt); gl.bufferData(gl.ARRAY_BUFFER, m.mesh.uv, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.bi); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.mesh.idx, gl.STATIC_DRAW);
};
// view : { s: échelle, ox, oy (position écran du point hip/sol), flip }
Renderer.prototype.draw = function (verts, view) {
  var gl = this.gl, c = this.canvas, m = this.model;
  gl.viewport(0, 0, c.width, c.height);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  if (!m) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, this.bp); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(this.loc.p); gl.vertexAttribPointer(this.loc.p, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, this.bt);
  gl.enableVertexAttribArray(this.loc.t); gl.vertexAttribPointer(this.loc.t, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.bi);
  gl.bindTexture(gl.TEXTURE_2D, this.tex);
  var sx = view.flip ? -view.s : view.s, ax = m.joints.hip[0], gy = m.ground;
  gl.uniform4f(this.loc.v, sx, view.s, view.ox - ax * sx, view.oy - gy * view.s);
  gl.uniform2f(this.loc.sz, c.width, c.height);
  gl.drawElements(gl.TRIANGLES, m.mesh.idx.length, gl.UNSIGNED_SHORT, 0);
};

var Scenes = (function () {
  var list = [
    { id: 'cahier', label: 'Cahier' },
    { id: 'pre', label: 'Prairie' },
    { id: 'nuit', label: 'Nuit' },
    { id: 'vide', label: 'Transparent' }
  ];
  // scroll : défilement du sol (px), groundY : ligne du sol, shadow : {x, w, k}
  function draw(g, id, W, H, groundY, scroll, shadow, checker) {
    g.clearRect(0, 0, W, H);
    var u = Math.max(W, H) / 100;
    if (id === 'vide') {
      if (checker) {
        var cs = Math.round(u * 3);
        for (var y = 0; y < H; y += cs) for (var x = 0; x < W; x += cs) {
          g.fillStyle = ((x / cs + y / cs) & 1) ? '#ECECEC' : '#FFFFFF'; g.fillRect(x, y, cs, cs);
        }
      }
    } else if (id === 'cahier') {
      g.fillStyle = '#F5ECD7'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(79,143,216,.25)'; g.lineWidth = Math.max(1, u * 0.18);
      for (var ly = groundY % (u * 5); ly < H; ly += u * 5) { g.beginPath(); g.moveTo(0, ly); g.lineTo(W, ly); g.stroke(); }
      g.strokeStyle = 'rgba(226,84,59,.45)'; g.beginPath(); g.moveTo(u * 9, 0); g.lineTo(u * 9, H); g.stroke();
      g.strokeStyle = '#33313B'; g.lineWidth = u * 0.5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, groundY); g.lineTo(W, groundY); g.stroke();
      g.lineWidth = u * 0.35;
      var step = u * 14, off = -((scroll % step) + step) % step;
      for (var hx = off; hx < W + step; hx += step) { g.beginPath(); g.moveTo(hx, groundY + u * 1.6); g.lineTo(hx + u * 3, groundY + u * 1.6); g.stroke(); }
    } else if (id === 'pre') {
      var sky = g.createLinearGradient(0, 0, 0, groundY);
      sky.addColorStop(0, '#8EC5E8'); sky.addColorStop(1, '#F3E6C4');
      g.fillStyle = sky; g.fillRect(0, 0, W, groundY);
      g.fillStyle = 'rgba(255,255,255,.85)';
      var cstep = W * 0.7, coff = -((scroll * 0.2 % cstep) + cstep) % cstep;
      for (var cx = coff; cx < W + cstep; cx += cstep) cloud(g, cx + W * 0.2, H * 0.16, u * 6);
      g.fillStyle = '#9CC98A';
      var hstep = W * 0.9, hoff = -((scroll * 0.45 % hstep) + hstep) % hstep;
      for (var hh = hoff - hstep; hh < W + hstep; hh += hstep) { g.beginPath(); g.ellipse(hh + hstep * 0.5, groundY, hstep * 0.55, u * 14, 0, PI2(), 0, true); g.fill(); }
      g.fillStyle = '#6FAF5E'; g.fillRect(0, groundY, W, H - groundY);
      g.fillStyle = '#5A9A4B';
      var gstep = u * 9, goff = -((scroll % gstep) + gstep) % gstep;
      for (var gx = goff; gx < W + gstep; gx += gstep) { g.beginPath(); g.ellipse(gx, groundY + u * 3, u * 2.2, u * 0.8, 0, 0, 7); g.fill(); }
      g.strokeStyle = '#3E7A3A'; g.lineWidth = u * 0.5; g.beginPath(); g.moveTo(0, groundY); g.lineTo(W, groundY); g.stroke();
    } else if (id === 'nuit') {
      g.fillStyle = '#2B2F4A'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#F5ECD7';
      for (var i = 0; i < 40; i++) {
        var sx2 = ((i * 97.3 - scroll * 0.1) % W + W) % W, sy2 = (i * 53.7) % (groundY * 0.85);
        g.globalAlpha = 0.35 + (i % 5) * 0.12; g.fillRect(sx2, sy2, u * 0.45, u * 0.45);
      }
      g.globalAlpha = 1;
      g.beginPath(); g.arc(W * 0.78, H * 0.18, u * 6, 0, 7); g.fill();
      g.fillStyle = '#2B2F4A'; g.beginPath(); g.arc(W * 0.78 + u * 2.4, H * 0.18 - u * 1.4, u * 5.4, 0, 7); g.fill();
      g.fillStyle = '#3B3F5E'; g.fillRect(0, groundY, W, H - groundY);
      g.strokeStyle = '#E9A23B'; g.lineWidth = u * 0.5; g.beginPath(); g.moveTo(0, groundY); g.lineTo(W, groundY); g.stroke();
    }
    if (shadow && id !== 'vide') {
      g.fillStyle = id === 'nuit' ? 'rgba(0,0,0,.35)' : 'rgba(51,49,59,.2)';
      g.beginPath(); g.ellipse(shadow.x, groundY + u * 0.4, shadow.w * shadow.k, u * 1.3 * shadow.k, 0, 0, 7); g.fill();
    }
  }
  function PI2() { return Math.PI; }
  function cloud(g, x, y, r) {
    g.beginPath(); g.arc(x, y, r, 0, 7); g.arc(x + r, y - r * 0.4, r * 1.1, 0, 7); g.arc(x + r * 2.1, y, r * 0.9, 0, 7); g.fill();
  }
  return { list: list, draw: draw };
})();
