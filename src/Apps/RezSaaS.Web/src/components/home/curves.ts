// Matematiksel egri ciziciler -- RezSaaS'in gorsel imzasi.
//
// Kullanici referansi (github.com/Paidax01/math-curve-loaders) LISANSSIZ oldugu
// icin kod KOPYALANMADI; rhodonea/Lissajous zaten kamusal matematik. Asagidaki
// implementasyon sifirdan bizim. Loader'da VE hero'nun ambient animasyonunda
// ayni imza kullanilir -- acilis ile sayfa tek dilde konussun diye.

export type CurvePoint = { x: number; y: number };

// Rhodonea (gul egrisi): r = cos(k * theta). k irrasyonel secilirse egri hicbir
// zaman kapanmaz -> ambient animasyon surekli "yeni" kalir.
export function rosePoint(theta: number, k: number): CurvePoint {
  const r = Math.cos(k * theta);
  return { x: r * Math.cos(theta), y: r * Math.sin(theta) };
}

// Lissajous: loader'in cizdigi kapali figur (a:b=3:2, faz pi/2 -> klasik, dengeli).
export function lissajousPoint(t: number, a = 3, b = 2, phase = Math.PI / 2): CurvePoint {
  return { x: Math.sin(a * t + phase), y: Math.sin(b * t) };
}

type DrawOptions = {
  color: string;
  from: number; // [0..1] egrinin cizilecek araliginin baslangici
  to: number; // [0..1] bitisi
  lineWidth: number;
  samples: number;
  span: number; // parametrenin taradigi toplam aci
};

// Verilen nokta ureticisiyle [from..to] araligini canvas'a cizer.
// Canvas kare kabul edilir; [-1..1] uzayi %42 olcekle merkeze oturtulur.
export function strokeCurve(
  ctx: CanvasRenderingContext2D,
  point: (t: number) => CurvePoint,
  size: number,
  { color, from, to, lineWidth, samples, span }: DrawOptions
): void {
  if (to <= from) return;
  const scale = size * 0.42;
  const cx = size / 2;
  const cy = size / 2;

  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();

  const start = Math.floor(samples * from);
  const end = Math.ceil(samples * to);
  for (let i = start; i <= end; i += 1) {
    const p = point((i / samples) * span);
    const x = cx + p.x * scale;
    const y = cy + p.y * scale;
    if (i === start) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}
