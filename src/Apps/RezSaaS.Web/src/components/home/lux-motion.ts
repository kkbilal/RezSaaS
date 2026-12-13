// Ana sayfa motion yardimcilari.
//
// GSAP'in SplitText'i Club (ucretli) eklentisi -- kullanMIYORUZ. Asagidaki
// bolucu bizim: satir/kelime/harf yapisini DOM'da span'lara sarar.
//
// ERISILEBILIRLIK SOZLESMESI (kritik):
//   aria-label span/p gibi ROL uzerinde ARIA 1.2'de YASAKTIR (prohibited) -> NVDA/
//   VoiceOver okumaz. Bu yuzden bolunen elemana GORUNMEZ IKIZ metin ("sr-only")
//   ekleriz; gorsel span agacini TEK bir aria-hidden sarmalayiciya aliriz. Boylece
//   ekran okuyucu tam cumleyi bir kez okur, gorsel harfler ondan gizlenir.

type SplitResult = {
  targets: HTMLElement[];
  revert: () => void;
};

function buildAccessibleShell(element: HTMLElement): {
  original: string;
  srText: string;
  visual: HTMLSpanElement;
} {
  const original = element.innerHTML;
  const srText = (element.textContent ?? "").replace(/\s+/g, " ").trim();
  const visual = document.createElement("span");
  visual.setAttribute("aria-hidden", "true");
  visual.style.display = "block";
  return { original, srText, visual };
}

function mountShell(
  element: HTMLElement,
  srText: string,
  visual: HTMLSpanElement,
  original: string
): () => void {
  const sr = document.createElement("span");
  sr.className = "sr-only";
  sr.textContent = srText;
  element.replaceChildren(sr, visual);
  return () => {
    element.innerHTML = original;
  };
}

// Masthead harf bolucu: kelimeleri koruyarak (word-wrap bozulmasin) her kelimeyi
// overflow-hidden bir maskeye, harfleri ayri span'lara koyar.
export function splitChars(element: HTMLElement): SplitResult {
  const { original, srText, visual } = buildAccessibleShell(element);
  const chars: HTMLElement[] = [];
  const words = (element.textContent ?? "").split(/(\s+)/);

  for (const word of words) {
    if (word.length === 0) continue;
    if (/^\s+$/.test(word)) {
      visual.appendChild(document.createTextNode(" "));
      continue;
    }
    const mask = document.createElement("span");
    mask.className = "lux-char-mask";
    for (const char of word) {
      const span = document.createElement("span");
      span.className = "lux-char";
      span.textContent = char;
      chars.push(span);
      mask.appendChild(span);
    }
    visual.appendChild(mask);
  }

  const revert = mountShell(element, srText, visual, original);
  return { targets: chars, revert };
}

// Kelime bolucu: manifesto gibi metinlerde kelime kelime murekkeplenme icin.
// Ic elemanlar (<em>/<span> gibi italik vurgular) gorsel agacta korunur.
export function splitWords(element: HTMLElement): SplitResult {
  const { original, srText, visual } = buildAccessibleShell(element);
  const words: HTMLElement[] = [];

  for (const node of Array.from(element.childNodes)) {
    appendSplit(node, visual, words);
  }

  const revert = mountShell(element, srText, visual, original);
  return { targets: words, revert };
}

function appendSplit(node: Node, target: Node, words: HTMLElement[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    const parts = (node.textContent ?? "").split(/(\s+)/);
    for (const part of parts) {
      if (part.length === 0) continue;
      if (/^\s+$/.test(part)) {
        target.appendChild(document.createTextNode(" "));
        continue;
      }
      const word = document.createElement("span");
      word.className = "lux-word";
      word.textContent = part;
      words.push(word);
      target.appendChild(word);
    }
    return;
  }

  if (node.nodeType === Node.ELEMENT_NODE) {
    const clone = (node as HTMLElement).cloneNode(false) as HTMLElement;
    for (const child of Array.from(node.childNodes)) {
      appendSplit(child, clone, words);
    }
    target.appendChild(clone);
  }
}

// Sadece ince isaretcili (mouse) cihazlarda anlamli olan etkilesimler icin.
export function hasFinePointer(): boolean {
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}
