// 인수분해 대전투: 따로 만든 한 장짜리 게임(factor-battle.html)을 메뉴에서 열어요.
// 팔(팔꿈치~손날)이 칼이 되어 떨어지는 합성수를 베어 소수로 쪼개요. 소수는 베면 안 돼요.
(() => {
  const { text, roundRect } = MA.util;
  MA.engine.registerGame({
    id: 'factor',
    title: '인수분해 대전투',
    desc: '팔 칼로 합성수를 베어요',
    color: '#b5651d',
    link: 'factor-battle.html',
    drawIcon(g, x, y, s, t) {
      // 떨어지는 숫자 과일 + 칼
      const bob = Math.sin(t * 3) * s * 0.04;
      g.beginPath(); g.arc(x - s * 0.12, y - s * 0.05 + bob, s * 0.26, 0, Math.PI * 2);
      g.fillStyle = '#ff9f43'; g.fill();
      g.lineWidth = s * 0.03; g.strokeStyle = 'rgba(0,0,0,0.25)'; g.stroke();
      text(g, '12', x - s * 0.12, y - s * 0.03 + bob, s * 0.24, '#fff', { stroke: '#7a3b00', strokeWidth: s * 0.04 });
      g.save();
      g.translate(x + s * 0.2, y + s * 0.05); g.rotate(-0.8 + Math.sin(t * 2) * 0.15);
      roundRect(g, -s * 0.035, -s * 0.42, s * 0.07, s * 0.5, s * 0.03); g.fillStyle = '#e9ecf5'; g.fill();
      g.fillStyle = '#c9a24a'; g.fillRect(-s * 0.11, s * 0.08, s * 0.22, s * 0.05);
      g.fillStyle = '#7a4b2a'; g.fillRect(-s * 0.03, s * 0.13, s * 0.06, s * 0.14);
      g.restore();
    },
    create() { return { result: null, update() {}, draw() {} }; },
  });
})();
