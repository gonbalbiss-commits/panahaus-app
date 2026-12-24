// Pantallas de "servidor cerrado": la casita de PanaHaus según la causa. Se dibujan en 960x540.
(() => {
const W = 960, H = 540, GROUND = 360;
const SKY = { mant: ['#211a4f', '#3C3489', '#534AB7'], upd: ['#102a24', '#1f5a4a', '#2a7a63'], err: ['#22101a', '#4a1f33', '#6b2d48'], rest: ['#0c0818', '#1b1430', '#2c2252'] };
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const ROWS = 6, COLS = 6, BW = 30, BH = 18;
const brickXY = (cx, base, row, col) => [cx - COLS * BW / 2 + col * BW + (row % 2 ? 4 : 0), base - (row + 1) * BH];
function house(g, cx, base, o) {
  const top = base - ROWS * BH;
  for (let i = 0; i < ROWS * COLS; i++) {
    const row = Math.floor(i / COLS), col = i % COLS;
    if (o.count !== undefined && i >= o.count) break;
    if (o.missing && o.missing(row, col)) continue;
    const [x, y] = brickXY(cx, base, row, col); g.fillStyle = o.wall; g.fillRect(x + 1, y + 1, BW - 2, BH - 2);
  }
  if (o.roof) {
    g.save(); g.globalAlpha = o.roofA === undefined ? 1 : o.roofA;
    g.fillStyle = o.roof; g.beginPath(); g.moveTo(cx - 108, top); g.lineTo(cx, top - 70 * (o.roofK === undefined ? 1 : o.roofK)); g.lineTo(cx + 108, top); g.closePath(); g.fill();
    g.fillStyle = o.chim; g.fillRect(cx + 50, top - 62, 16, 34); g.restore();
  }
  if (o.win) for (const x of [cx - 74, cx + 48]) {
    if (o.glow) { g.globalAlpha = o.glow * .25; g.fillStyle = '#FAC775'; g.beginPath(); g.arc(x + 13, base - 69, 32, 0, 7); g.fill(); g.globalAlpha = 1; }
    g.fillStyle = o.win; g.fillRect(x, base - 80, 26, 22);
  }
  if (o.door) { g.fillStyle = o.door; g.fillRect(cx - 14, base - 46, 28, 46); g.fillStyle = '#FAC775'; g.beginPath(); g.arc(cx + 8, base - 22, 2.2, 0, 7); g.fill(); }
}
function stars(g, ms, a) { for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(230,228,255,${a * (0.5 + 0.5 * Math.sin(ms / 500 + i * 1.7))})`; g.fillRect((i * 137) % W, (i * 53) % 300, 2, 2); } }
function pole(g, x, base) {
  g.fillStyle = '#5a3d4c'; g.fillRect(x - 4, base - 190, 8, 190);
  g.fillRect(x - 26, base - 182, 52, 6);
  g.fillStyle = '#c9b8cf'; for (const dx of [-20, 20]) { g.beginPath(); g.arc(x + dx, base - 184, 3.5, 0, 7); g.fill(); }
}
function draw(g, ms, id) {
  const k = SKY[id]; const sky = g.createLinearGradient(0, 0, 0, GROUND); sky.addColorStop(0, k[0]); sky.addColorStop(1, k[1]);
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const cx = W / 2, base = GROUND, t = ms / 1000, top = base - ROWS * BH;
  if (id === 'mant') {
    stars(g, ms, .15); g.fillStyle = k[2]; g.fillRect(0, GROUND, W, H);
    house(g, cx, base, { wall: '#EEEDFE', roof: '#F4C0D1', chim: '#d99ab3', win: '#FAC775', glow: 1, door: '#7F77DD', missing: (r, c) => r === 1 && (c === 2 || c === 3) });
    g.strokeStyle = '#FAC775'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx - 130, base); g.lineTo(cx - 130, base - 150); g.moveTo(cx + 130, base); g.lineTo(cx + 130, base - 150); g.moveTo(cx - 138, base - 100); g.lineTo(cx + 138, base - 100); g.stroke();
    g.lineWidth = 2; g.globalAlpha = .6; g.beginPath(); g.moveTo(cx - 130, base - 100); g.lineTo(cx + 130, base - 150); g.moveTo(cx - 130, base - 150); g.lineTo(cx + 130, base - 100); g.stroke(); g.globalAlpha = 1;
    const hit = Math.abs(Math.sin(t * 4));
    g.fillStyle = '#EEEDFE'; g.globalAlpha = .55 + .45 * ((t * 0.5) % 1); g.fillRect(cx - 29, base - 35, 28, 16); g.globalAlpha = 1;
    g.save(); g.translate(cx + 70, base - 108); g.rotate(-1.1 + hit * 1.1); g.fillStyle = '#B4B2A9'; g.fillRect(-2, 0, 4, 30); g.fillStyle = '#FAC775'; g.fillRect(-9, 26, 18, 9); g.restore();
    if (hit > .97) { g.fillStyle = '#FAC775'; for (let i = 0; i < 5; i++) g.fillRect(cx + 60 + Math.cos(i) * 14, base - 80 + Math.sin(i * 2) * 10, 3, 3); }
    g.save(); g.translate(cx - 215, base - 34); g.fillStyle = '#FAC775'; rr(g, 0, 0, 90, 30, 4); g.fill(); g.save(); g.beginPath(); g.rect(0, 0, 90, 30); g.clip(); g.strokeStyle = '#1a1533'; g.lineWidth = 8; for (let x = -30; x < 120; x += 22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 18, 30); g.stroke(); } g.restore(); g.fillStyle = '#B4B2A9'; g.fillRect(10, 30, 5, 6); g.fillRect(75, 30, 5, 6); g.restore();
    const bl = Math.sin(t * 6) > 0 ? 1 : .2; g.fillStyle = `rgba(255,180,60,${bl})`; g.beginPath(); g.arc(cx - 170, base - 40, 6, 0, 7); g.fill(); g.globalAlpha = bl * .3; g.beginPath(); g.arc(cx - 170, base - 40, 18, 0, 7); g.fill(); g.globalAlpha = 1;
  }
  if (id === 'upd') {
    // La casa se construye ladrillo por ladrillo, después el techo, y vuelve a empezar.
    const CYCLE = 20, PER = 0.42, tt = t % CYCLE, total = ROWS * COLS;
    stars(g, ms, .12); g.fillStyle = k[2]; g.fillRect(0, GROUND, W, H);
    const placed = Math.min(total, Math.floor(tt / PER));
    const fade = tt > CYCLE - .6 ? (CYCLE - tt) / .6 : 1;
    g.save(); g.globalAlpha = fade;
    house(g, cx, base, { wall: '#EEEDFE', count: placed });
    const roofT = tt - total * PER;
    if (roofT > 0) house(g, cx, base, { wall: 'transparent', count: 0, roof: '#F4C0D1', chim: '#d99ab3', roofK: Math.min(1, roofT / 1.2), roofA: Math.min(1, roofT / .4) });
    if (roofT > 1.4) house(g, cx, base, { wall: 'transparent', count: 0, win: '#FAC775', glow: Math.min(1, (roofT - 1.4) / .5), door: '#7F77DD' });
    g.restore();
    // grúa: lleva el próximo ladrillo hasta su lugar
    const ax = cx + 200, ctop = base - 240;
    g.strokeStyle = '#C9C7BF'; g.lineWidth = 5; g.beginPath(); g.moveTo(ax, base); g.lineTo(ax, ctop); g.lineTo(cx - 140, ctop); g.stroke();
    g.lineWidth = 2; for (let y = base; y > ctop; y -= 22) { g.beginPath(); g.moveTo(ax - 6, y); g.lineTo(ax + 6, y - 22); g.stroke(); }
    let tx = ax - 40, ry = 40, carry = false;
    if (placed < total) {
      const [bx, by] = brickXY(cx, base, Math.floor(placed / COLS), placed % COLS), p = (tt % PER) / PER, e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      tx = ax - 40 + (bx + BW / 2 - (ax - 40)) * e; ry = 30 + (by - ctop - 30) * Math.min(1, Math.max(0, (p - .35) / .65)); carry = true;
    }
    g.fillStyle = '#C9C7BF'; g.fillRect(tx - 8, ctop - 2, 16, 8); g.beginPath(); g.moveTo(tx, ctop); g.lineTo(tx, ctop + ry); g.stroke();
    if (carry) { g.fillStyle = '#9FE1CB'; g.fillRect(tx - BW / 2 + 1, ctop + ry + 1, BW - 2, BH - 2); }
    for (let i = 0; i < 10; i++) { const p = (t * 0.4 + i / 10) % 1; g.globalAlpha = Math.sin(p * Math.PI) * .9; g.fillStyle = i % 2 ? '#FAC775' : '#9FE1CB'; g.save(); g.translate(cx - 160 + (i * 67) % 320, base - 40 - p * 160); g.rotate(p * 6); g.fillRect(-3, -3, 6, 6); g.restore(); }
    g.globalAlpha = 1;
    const pr = Math.min(1, tt / (total * PER + 2)); g.fillStyle = '#ffffff1f'; rr(g, cx - 120, base + 10, 240, 6, 3); g.fill(); g.fillStyle = '#5DCAA5'; rr(g, cx - 120, base + 10, 240 * pr, 6, 3); g.fill();
  }
  if (id === 'err') {
    const flash = (t % 4 < 0.12) || (t % 4 > 0.22 && t % 4 < 0.3);
    g.fillStyle = k[2]; g.fillRect(0, GROUND, W, H);
    g.strokeStyle = 'rgba(200,190,230,.35)'; g.lineWidth = 1.5; for (let i = 0; i < 90; i++) { const x = (i * 97 + t * 120) % W, y = (i * 61 + t * 520) % GROUND; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 6, y + 14); g.stroke(); }
    // postes de luz y cables: uno llega a la casa, el otro está cortado
    const pl = cx - 330, pm = cx - 190, pr2 = cx + 300;
    pole(g, pl, base); pole(g, pm, base); pole(g, pr2, base);
    g.strokeStyle = '#2b1a26'; g.lineWidth = 2.2;
    const wire = (x1, y1, x2, y2, sag) => { g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + sag, x2, y2); g.stroke(); };
    wire(-40, base - 176, pl - 20, base - 184, 18); wire(-40, base - 172, pl + 20, base - 184, 22);
    wire(pl - 20, base - 184, pm - 20, base - 184, 16); wire(pl + 20, base - 184, pm + 20, base - 184, 16);
    wire(pm + 20, base - 184, cx - 100, top + 4, 14);
    wire(pr2 + 20, base - 184, W + 40, base - 176, 18);
    // cable cortado colgando del poste de la derecha
    const sw = Math.sin(t * 2.2) * 6, ex = pr2 - 70 + sw, ey = base - 18;
    g.beginPath(); g.moveTo(pr2 - 20, base - 184); g.quadraticCurveTo(pr2 - 30, base - 90, ex, ey); g.stroke();
    if (Math.sin(t * 9) > .4) { g.fillStyle = '#FAC775'; for (let i = 0; i < 7; i++) g.fillRect(ex + Math.cos(i * 2 + t * 5) * 11, ey + Math.sin(i * 3 + t * 5) * 9, 3, 3); g.globalAlpha = .25; g.beginPath(); g.arc(ex, ey, 16, 0, 7); g.fill(); g.globalAlpha = 1; }
    const flick = (t % 2.3 < 0.08 || (t % 2.3 > 0.15 && t % 2.3 < 0.2)) ? .8 : 0;
    house(g, cx, base, { wall: '#cfc7e0', roof: '#c993a8', chim: '#a87590', win: flick ? '#FAC775' : '#3a2a55', glow: flick, door: '#6a63b5' });
    g.strokeStyle = '#22101a'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx + 8, base - 108); g.lineTo(cx + 2, base - 94); g.lineTo(cx + 10, base - 86); g.lineTo(cx + 4, base - 72); g.stroke();
    g.fillStyle = '#6e4f80'; for (const [x, y, r] of [[cx + 110, 85, 46], [cx + 60, 98, 36], [cx + 160, 100, 34], [cx + 105, 110, 40]]) { g.beginPath(); g.arc(x + Math.sin(t * .5) * 6, y, r, 0, 7); g.fill(); }
    if (flash) { g.strokeStyle = '#FFE39A'; g.lineWidth = 6; g.lineJoin = 'round'; g.beginPath(); g.moveTo(cx + 115, 130); g.lineTo(cx + 90, 180); g.lineTo(cx + 112, 180); g.lineTo(cx + 92, 222); g.stroke(); g.fillStyle = 'rgba(255,240,200,.12)'; g.fillRect(-3000, -3000, W + 6000, H + 6000); }
  }
  if (id === 'rest') {
    stars(g, ms, .7); g.fillStyle = '#FAEBC0'; g.beginPath(); g.arc(780, 90, 30, 0, 7); g.fill(); g.fillStyle = k[0]; g.beginPath(); g.arc(793, 80, 26, 0, 7); g.fill();
    g.fillStyle = k[2]; g.fillRect(0, GROUND, W, H);
    const sp = t % 5; if (sp < 1) { g.strokeStyle = `rgba(255,255,255,${1 - sp})`; g.lineWidth = 2; g.beginPath(); g.moveTo(150 + sp * 260, 60 + sp * 70); g.lineTo(110 + sp * 260, 48 + sp * 70); g.stroke(); }
    house(g, cx, base, { wall: '#8a87a6', roof: '#8c647d', chim: '#6e5266', win: '#3c346e', door: '#504896' });
    g.save(); g.translate(cx, base - 26); g.rotate(-.1 + Math.sin(t * 1.5) * .06); g.fillStyle = '#FAC775'; rr(g, -40, -12, 80, 24, 4); g.fill(); g.fillStyle = '#2c2252'; g.font = '800 13px "Segoe UI", sans-serif'; g.textAlign = 'center'; g.fillText('CERRADO', 0, 5); g.restore();
    for (let j = 0; j < 3; j++) { const p = (t / 2 + j / 3) % 1; g.globalAlpha = Math.sin(p * Math.PI); g.fillStyle = '#CECBF6'; g.font = `700 ${12 + p * 14}px "Segoe UI", sans-serif`; g.fillText('z', cx + 80 + p * 40, base - 130 - p * 70); }
    g.globalAlpha = 1;
    for (let i = 0; i < 8; i++) { const x = cx - 260 + (i * 73) % 520 + Math.sin(t + i) * 14, y = base - 20 - Math.abs(Math.sin(t * .7 + i)) * 60; g.globalAlpha = .5 + .5 * Math.sin(t * 3 + i); g.fillStyle = '#FAEBC0'; g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }
}
window.PanaClosure = { draw, W, H, GROUND, SKY };
})();
