/* ════════════════════════════════════════════
   POUKŁADANE — skrypt
   ════════════════════════════════════════════ */

const SECTIONS = ['osrodek', 'specjalisci', 'cennik', 'wspolpraca', 'kontakt'];

// czy system prosi o ograniczenie animacji — sprawdzamy raz, na starcie
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ────────────────────────────────────────────
   1. MENU — mechanika 1:1 z oryginału, tylko poziomo
   ──────────────────────────────────────────── */
const dots   = [...document.querySelectorAll('.nav__dot')];
const labels = [...document.querySelectorAll('.nav__label')];
const ball   = document.querySelector('.nav__ball');
const panels = SECTIONS.map(name => document.getElementById('panel-' + name));

let current = 0;

/* Rozstaw bierzemy z odległości dwóch pierwszych kropek.
   Wcześniej czytaliśmy zmienną --pitch, ale od kiedy liczy ją clamp(),
   getPropertyValue oddaje surowy zapis „clamp(…)” zamiast wyniku
   w pikselach — parseFloat dawał NaN i wskaźnik w ogóle nie jeździł. */
function pitch() {
  if (dots.length < 2) return 0;
  return dots[1].getBoundingClientRect().left - dots[0].getBoundingClientRect().left;
}

/* Przejazd wskaźnika.
   Sama kuleczka jest mniejsza niż przerwa między kropkami, więc w połowie
   drogi nie miałaby się z czym skleić i filtr gooey nie miałby co łączyć.
   Dlatego w trakcie jazdy rozciągamy ją wzdłuż drogi — dotyka wtedy kropki,
   którą opuszcza, i tej, do której jedzie, i przelewa się z jednej w drugą.
   Im dalszy skok, tym dłuższa smuga, ale nie bez końca. */
function moveBall(index, animate = true) {
  const p = pitch();
  const to = index * p;
  const from = current * p;
  const kroki = Math.abs(index - current);

  ball.style.transform = `translateX(${to}px)`;
  if (!animate || reduceMotion || kroki === 0 || !ball.animate) return;

  const smuga = 2.4 + Math.min(kroki - 1, 3) * 0.55;

  ball.animate(
    [
      { transform: `translateX(${from}px) scaleX(1)` },
      { transform: `translateX(${(from + to) / 2}px) scaleX(${smuga})`, offset: .5 },
      { transform: `translateX(${to}px) scaleX(1)` },
    ],
    { duration: travelMs(), easing: 'cubic-bezier(.65, 0, .35, 1)' }
  );
}

/* ────────────────────────────────────────────
   2. STRONY — stara wyjeżdża za krawędź, nowa wjeżdża zza przeciwnej
   ──────────────────────────────────────────── */
let leaveTimer;

// czas przejazdu odczytujemy z CSS, żeby nie rozjechał się z --travel
function travelMs() {
  const value = getComputedStyle(document.documentElement).getPropertyValue('--travel');
  const ms = parseFloat(value);
  return value.includes('ms') ? ms : ms * 1000;
}

function swapPanel(index, animate) {
  const next = panels[index];
  const prev = panels[current];

  clearTimeout(leaveTimer);

  panels.forEach(p => p.classList.remove(
    'is-leaving', 'enter-left', 'enter-right', 'leave-left', 'leave-right'
  ));

  // bez animacji (także przy prefers-reduced-motion) po prostu podmieniamy panel:
  // animationend by nie wystąpił, a stary panel zostałby na ekranie
  if (!animate || reduceMotion || next === prev) {
    panels.forEach((p, i) => { p.hidden = i !== index; });
    return;
  }

  const forward = index > current;   // menu w prawo → nowa wchodzi z prawej

  panels.forEach(p => { if (p !== prev && p !== next) p.hidden = true; });

  // sprzątanie po animacji — wywoła je pierwsze z dwóch: animationend albo timeout.
  // Timeout jest zabezpieczeniem na wypadek, gdyby zdarzenie nie doszło
  // (przerwana animacja, karta w tle, wyłączone animacje w systemie).
  const finish = () => {
    clearTimeout(leaveTimer);
    prev.removeEventListener('animationend', onEnd);
    prev.classList.remove('is-leaving', 'leave-left', 'leave-right');
    if (prev !== panels[current]) prev.hidden = true;
  };

  function onEnd(e) {
    if (e.target !== prev) return;   // ignorujemy animacje elementów wewnątrz panelu
    finish();
  }

  prev.classList.add('is-leaving', forward ? 'leave-left' : 'leave-right');
  prev.addEventListener('animationend', onEnd);
  leaveTimer = setTimeout(finish, travelMs() + 150);

  next.hidden = false;
  next.classList.add(forward ? 'enter-right' : 'enter-left');
}

/* ────────────────────────────────────────────
   3. PRZEŁĄCZANIE
   ──────────────────────────────────────────── */
function select(index, animate = true) {
  const key = SECTIONS[index];

  dots[index].checked = true;

  // kolory przełączają się od razu i płyną przez 800 ms — tak jak w oryginale
  dots.forEach((d, i)   => d.classList.toggle('is-active', i === index));
  labels.forEach((l, i) => l.classList.toggle('is-active', i === index));

  moveBall(index, animate);

  swapPanel(index, animate);

  current = index;
  document.dispatchEvent(new Event('panelchange'));

  try { history.replaceState(null, '', '#' + key); } catch (_) { /* file:// */ }
}

/* Zmiana zakładki z menu to zmiana „strony": nowa treść zaczyna się od góry.
   Wcześniej, po przewinięciu FAQ i kliknięciu „cennik", zostawało się
   w połowie (albo za końcem) krótszego panelu. Skok jest natychmiastowy —
   html ma scroll-behavior: smooth, więc na chwilę go wyłączamy. */
function jumpToTop() {
  if (window.scrollY === 0) return;
  const root = document.documentElement;
  root.style.scrollBehavior = 'auto';
  window.scrollTo(0, 0);
  root.style.scrollBehavior = '';
}

function goTab(index) {
  select(index);
  jumpToTop();
}

dots.forEach((dot, index) => {
  dot.addEventListener('change', () => goTab(index));
});

// strzałki przełączają zakładki
document.querySelector('.nav__track').addEventListener('keydown', (e) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const next = (current + step + SECTIONS.length) % SECTIONS.length;
  dots[next].focus();
  goTab(next);
});

/* ────────────────────────────────────────────
   4. ZDJĘCIA — łagodne wejście przy przewijaniu
   ──────────────────────────────────────────── */
if (!reduceMotion && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px -10% 0px' });

  const watch = () => document.querySelectorAll('.reveal:not(.is-visible)').forEach(el => io.observe(el));
  watch();
  document.addEventListener('panelchange', watch);
} else {
  document.querySelectorAll('.reveal').forEach(el => el.classList.add('is-visible'));
}

/* ────────────────────────────────────────────
   5. LINKI W STOPCE I W TREŚCI — przełączają panel zamiast skakać kotwicą
   ──────────────────────────────────────────── */
document.addEventListener('click', (e) => {
  const link = e.target.closest('[data-goto]');
  if (!link) return;
  const index = SECTIONS.indexOf(link.dataset.goto);
  if (index < 0) return;
  e.preventDefault();
  select(index);
  window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
});

const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = new Date().getFullYear();


/* ────────────────────────────────────────────
   POWRÓT NA GÓRĘ

   Przycisk pojawia się po przewinięciu jednego ekranu.
   Nasłuch jest dławiony przez requestAnimationFrame, żeby
   przy szybkim scrollowaniu na telefonie nie liczyć pozycji
   przy każdym pikselu.
   ──────────────────────────────────────────── */
const toTop = document.querySelector('[data-to-top]');

/* Jeden nasłuch scrolla obsługuje dwie rzeczy: stan przyklejonej belki
   i przycisk powrotu na górę. Dławimy go przez requestAnimationFrame,
   żeby przy szybkim przewijaniu na telefonie nie liczyć pozycji co piksel. */
let scrollTicking = false;

const masthead = document.querySelector('.masthead');

function onScrollFrame() {
  const y = window.scrollY;

  /* Belka jest sticky w CSS i NIE zmienia wysokości (logo po prostu
     wyjeżdża za ekran), więc klasa służy tylko do tła z rozmyciem.
     „Przyklejona" = belka dojechała do swojego offsetu top. */
  let stuck = y > 4;
  if (masthead) {
    const stickyTop = parseFloat(getComputedStyle(masthead).top) || 0;
    stuck = stuck && masthead.getBoundingClientRect().top <= stickyTop + 1;
  }
  document.body.classList.toggle('is-stuck', stuck);

  if (toTop) {
    // przycisk pokazuje się dopiero przy samym dole strony
    const docHeight = document.documentElement.scrollHeight;
    const atBottom = y + window.innerHeight >= docHeight - 240;
    toTop.classList.toggle('is-visible', atBottom);
  }

  scrollTicking = false;
}

window.addEventListener('scroll', () => {
  if (scrollTicking) return;
  scrollTicking = true;
  requestAnimationFrame(onScrollFrame);
}, { passive: true });

window.addEventListener('resize', () => {
  // rozstaw kropek jest inny na wąskich ekranach, więc po zmianie
  // szerokości okna wskaźnik trzeba przeliczyć od nowa
  ball.style.transform = `translateX(${current * pitch()}px)`;   // po zmianie szerokości okna, bez animacji

  if (scrollTicking) return;
  scrollTicking = true;
  requestAnimationFrame(onScrollFrame);
}, { passive: true });

if (toTop) {
  toTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  });
}

onScrollFrame();

/* ────────────────────────────────────────────
   6. COOKIES

   Zgoda zapisuje się w localStorage pod kluczem 'poukladane-cookies'
   ('accept' albo 'reject'). Baner pokazuje się tylko wtedy, gdy nie ma
   jeszcze zapisanej decyzji. Przycisk w stopce pozwala ją zmienić.

   Skrypty analityczne (np. Google Analytics) należy uruchamiać wyłącznie
   w funkcji enableAnalytics() poniżej — inaczej zgoda jest tylko dekoracją.
   ──────────────────────────────────────────── */
const COOKIE_KEY = 'poukladane-cookies';
const cookieBar = document.getElementById('cookies');

function readConsent() {
  try { return localStorage.getItem(COOKIE_KEY); } catch (_) { return null; }
}

function saveConsent(value) {
  try { localStorage.setItem(COOKIE_KEY, value); } catch (_) { /* tryb prywatny */ }
}

function enableAnalytics() {
  // Tu wklej kod analityki, jeśli będzie potrzebna.
  // Uruchomi się dopiero po kliknięciu „Akceptuję wszystkie".
}

let cookieTimer;

function showCookieBar() {
  if (!cookieBar) return;
  clearTimeout(cookieTimer);
  cookieBar.classList.remove('is-leaving');
  cookieBar.hidden = false;
  document.body.classList.add('cookies-open');
}

/* baner wyjeżdża (.2 s), dopiero potem znika z drzewa dokumentu */
function hideCookieBar() {
  if (!cookieBar || cookieBar.hidden) return;
  document.body.classList.remove('cookies-open');
  cookieBar.classList.add('is-leaving');
  clearTimeout(cookieTimer);
  cookieTimer = setTimeout(() => {
    cookieBar.hidden = true;
    cookieBar.classList.remove('is-leaving');
  }, 220);
}

if (cookieBar) {
  const consent = readConsent();
  if (!consent) showCookieBar();
  else if (consent === 'accept') enableAnalytics();

  cookieBar.addEventListener('click', (e) => {
    const choice = e.target.closest('[data-cookie]');
    if (!choice) return;
    const value = choice.dataset.cookie;
    saveConsent(value);
    if (value === 'accept') enableAnalytics();
    hideCookieBar();
  });
}

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-cookie-reopen]')) showCookieBar();
});

/* ────────────────────────────────────────────
   7. START
   ──────────────────────────────────────────── */
const fromHash = SECTIONS.indexOf(location.hash.replace('#', ''));
select(fromHash > -1 ? fromHash : 0, false);

/* ────────────────────────────────────────────
   8. EKRAN POWITALNY
   Znak z logo to siatka 5×4 kropek. Krople zlewają się parami —
   najpierw w poziomie, potem w pionie, potem po skosie — aż ułożą
   się dokładnie tak, jak w znaku. Wtedy wchodzi jego obrys.
   ──────────────────────────────────────────── */
(() => {
  const loader = document.getElementById('loader');
  const html   = document.documentElement;
  const release = () => html.classList.remove('is-loading');

  if (!loader) { release(); return; }

  const drops = [...loader.querySelectorAll('.drop')];
  const COLS = 5, ROWS = 4;
  const PX = 20, PY = 81.04 / 4;
  const cx = (c) => PX * (c + 0.5);
  const cy = (r) => PY * (r + 0.5);
  const at = (r, c) => drops[r * COLS + c];

  /* Odległość środków, przy której dwie krople zlewają się
     w czytelną pigułkę (promień kropli to 7.6). */
  const SKLEJONE = 11.2;

  // ── układy par ──────────────────────────────
  const poziome = [];
  for (let r = 0; r < ROWS; r++) { poziome.push([[r,0],[r,1]], [[r,2],[r,3]]); }

  const pionowe = [];
  for (let c = 0; c < COLS; c++) { pionowe.push([[0,c],[1,c]], [[2,c],[3,c]]); }

  const skosne = [
    [[0,0],[1,1]], [[0,3],[1,4]], [[1,2],[2,3]],
    [[2,0],[3,1]], [[2,2],[3,3]],
  ];

  /* Układ ze znaku: jedna para pozioma, dwie pionowe
     i sześć po skosie — odczytane wprost z logo. */
  const zeZnaku = [
    [[0,0],[0,1]],                 // pozioma, lewy górny róg
    [[0,2],[1,2]], [[1,4],[2,4]],  // pionowe
    [[0,3],[1,4]], [[1,1],[2,0]],  // skosy
    [[1,3],[2,2]], [[2,1],[3,0]],
    [[2,1],[3,2]], [[2,3],[3,4]],
  ];

  // ── przesunięcia kropek dla danego układu par ──
  function ustaw(pary) {
    const ruch = new Map();
    const dodaj = (r, c, dx, dy) => {
      const k = r + ',' + c;
      const v = ruch.get(k) || { dx: 0, dy: 0, n: 0 };
      v.dx += dx; v.dy += dy; v.n += 1;
      ruch.set(k, v);
    };

    pary.forEach(([a, b]) => {
      const ax = cx(a[1]), ay = cy(a[0]);
      const bx = cx(b[1]), by = cy(b[0]);
      const dist = Math.hypot(bx - ax, by - ay);
      const krok = (dist - SKLEJONE) / 2;        // ile przejeżdża każda
      const ux = (bx - ax) / dist * krok;
      const uy = (by - ay) / dist * krok;
      dodaj(a[0], a[1],  ux,  uy);
      dodaj(b[0], b[1], -ux, -uy);
    });

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const v = ruch.get(r + ',' + c);
        // kropla w kilku parach jedzie średnią — zostaje węzłem
        const dx = v ? v.dx / v.n : 0;
        const dy = v ? v.dy / v.n : 0;
        at(r, c).style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)`;
      }
    }
  }

  /* Fala: każda kropla rusza z opóźnieniem zależnym od jej miejsca, a kierunek
     fali zmienia się z kroku na krok. Równy start wszystkich kropli naraz
     czytał się jak mechanizm; nierówny — jak ciecz. */
  const odSrodka = (r, c) => Math.hypot(c - 2, (r - 1.5) * 1.3);
  const fale = [
    (r, c) => c * 34 + r * 12,                       // z lewej
    (r, c) => r * 40 + c * 10,                       // z góry
    (r, c) => (COLS - 1 - c) * 30 + r * 18,          // z prawej
    (r, c) => odSrodka(r, c) * 42,                   // ze środka
  ];
  const poDropach = (fn) => drops.forEach((d) => {
    const [r, c] = d.dataset.rc.split(',').map(Number);
    fn(d, r, c);
  });
  const ustawFala = (pary, f) => {
    ustaw(pary);
    poDropach((d, r, c) => d.style.setProperty('--d', Math.round(f(r, c)) + 'ms'));
  };

  // krople wyskakują od środka na zewnątrz; drobny, stały „szum" łamie symetrię
  poDropach((d, r, c) => {
    const szum = ((r * 7 + c * 13) % 5) * 11;
    d.style.animationDelay = Math.round(odSrodka(r, c) * 52 + szum) + 'ms';
  });

  /* Odstępy między krokami maleją (460 → 380 → 320 ms): zlewanie przyspiesza,
     a że każdy ruch trwa dłużej niż odstęp, kolejny krok „przejmuje" kropelki
     w biegu (przejścia CSS startują od bieżącej pozycji, nie od zera). */
  const kroki = [
    [ 500, poziome, 0],
    [ 960, pionowe, 1],
    [1340, skosne , 2],
    [1660, zeZnaku, 3],
  ];

  /* Pełne składanie znaku z kropel trwa ok. 3,3 s — świetne za pierwszym razem,
     ale męczące, gdy ktoś wraca z polityki prywatności albo odświeża stronę.
     Kolejne wejścia w tej samej sesji pokazują gotowy znak i od razu wpuszczają. */
  const SEEN_KEY = 'poukladane-intro';
  let seen = false;
  try { seen = sessionStorage.getItem(SEEN_KEY) === '1'; } catch (_) { /* tryb prywatny */ }
  const quick = reduceMotion || seen;

  let czasomierze = [];
  if (!quick) {
    kroki.forEach(([t, uklad, f]) => czasomierze.push(setTimeout(() => ustawFala(uklad, fale[f]), t)));
    // krople wracają na siatkę znaku (falą od środka) i rosną do jego rozmiaru
    czasomierze.push(setTimeout(() => {
      ustawFala([], fale[3]);
      poDropach((d, r, c) => d.style.setProperty('--rd', Math.round(odSrodka(r, c) * 34) + 'ms'));
      loader.classList.add('is-settling');
    }, 2250));
    // obrys dorysowuje przewężenia — znak jest gotowy
    czasomierze.push(setTimeout(() => loader.classList.add('is-final'), 2800));
  } else {
    loader.classList.add('is-quick', 'is-settling', 'is-final');
  }

  // ── chowanie ────────────────────────────────
  const HOLD = reduceMotion ? 700 : (seen ? 650 : 3350);
  const FLY = 800;                       // musi się zgadzać z .loader__mark.is-flying w CSS
  const start = Date.now();
  let zamkniete = false;
  const mark = loader.querySelector('.loader__mark');

  /* Znak leci do logo w nagłówku: widać, dokąd „poszedł" ekran powitalny,
     zamiast zniknąć w mgle. Lot tylko wtedy, gdy znak jest już cały i logo
     jest na ekranie; w każdym innym przypadku zwykłe zanikanie. */
  const celLotu = () => {
    const logo = document.querySelector('.masthead .logo');
    if (!logo || !mark || !loader.classList.contains('is-final')) return null;
    const t = logo.getBoundingClientRect();
    if (!t.width || t.bottom <= 0 || t.top >= innerHeight) return null;
    const m = mark.getBoundingClientRect();
    // znak w logo.png zajmuje 276 z 1154 px szerokości i całą wysokość
    const tw = t.width * (276 / 1154);
    return {
      s: tw / m.width,
      dx: (t.left + tw / 2) - (m.left + m.width / 2),
      dy: (t.top + t.height / 2) - (m.top + m.height / 2),
    };
  };

  const hide = () => {
    if (zamkniete) return;
    zamkniete = true;
    czasomierze.forEach(clearTimeout);
    try { sessionStorage.setItem(SEEN_KEY, '1'); } catch (_) { /* tryb prywatny */ }

    const cel = quick ? null : celLotu();
    loader.classList.add('is-leaving');

    // jednorazowe wejście treści (CSS: html.is-intro) — nie wraca przy zmianie zakładek
    html.classList.add('is-intro');
    setTimeout(() => html.classList.remove('is-intro'), 2700);

    if (!cel) {
      loader.classList.add('is-done');
      release();
      setTimeout(() => loader.remove(), 800);
      return;
    }

    html.classList.add('is-flying');           // logo w nagłówku czeka na znak
    mark.classList.add('is-flying');
    mark.style.transform = `translate(${cel.dx.toFixed(2)}px, ${cel.dy.toFixed(2)}px) scale(${cel.s.toFixed(4)})`;
    setTimeout(() => {
      html.classList.remove('is-flying');      // logo zajmuje miejsce znaku…
      html.classList.add('is-landed');
      setTimeout(() => html.classList.remove('is-landed'), 900);
      release();
      requestAnimationFrame(() => loader.remove());   // …a ekran znika bez migotania
    }, FLY + 20);
  };

  const finish = () => setTimeout(hide, Math.max(0, HOLD - (Date.now() - start)));

  if (document.readyState === 'complete') finish();
  else window.addEventListener('load', finish, { once: true });

  // bezpiecznik: cokolwiek się stanie, po 6 s strona jest dostępna
  setTimeout(hide, 6000);

  loader.addEventListener('click', hide);
  window.addEventListener('keydown', hide, { once: true });
})();

/* ────────────────────────────────────────────
   9. ZESPÓŁ — okno z pełnym opisem
   Przycisk „więcej” otwiera natywny <dialog>: Esc zamyka,
   ogniskowa zostaje w środku, tło jest nieklikalne.
   Portret w oknie wczytuje się dopiero przy pierwszym otwarciu.
   ──────────────────────────────────────────── */
document.querySelectorAll('.person__toggle').forEach((btn) => {
  const dialog = document.getElementById(btn.dataset.bio);
  if (!dialog) return;

  btn.addEventListener('click', () => {
    const photo = dialog.querySelector('img[data-src]');
    if (photo) {
      markPending(photo);
      photo.src = photo.dataset.src;
      photo.removeAttribute('data-src');
    }
    dialog.showModal();
    const text = dialog.querySelector('.bio__text');
    if (text) text.scrollTop = 0;
  });
});

/* Zamykanie jest krótsze niż otwieranie (.18 s vs .34 s): okno odjeżdża, zanim
   użytkownik zdąży je zauważyć, a fokus wraca na przycisk „więcej" (robi to <dialog>). */
function closeDialog(dialog) {
  if (!dialog.open || dialog.classList.contains('is-closing')) return;
  if (reduceMotion) { dialog.close(); return; }
  dialog.classList.add('is-closing');
  setTimeout(() => {
    dialog.classList.remove('is-closing');
    dialog.close();
  }, 190);
}

document.querySelectorAll('.bio').forEach((dialog) => {
  const close = dialog.querySelector('.bio__close');
  if (close) close.addEventListener('click', () => closeDialog(dialog));

  // kliknięcie w tło poza oknem też zamyka
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) closeDialog(dialog);
  });

  // Esc: przejmujemy, żeby zamknięcie też się animowało
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeDialog(dialog);
  });
});

/* ────────────────────────────────────────────
   10. ZDJĘCIA — łagodne pojawienie po wczytaniu
   Tylko dla zdjęć, które jeszcze się nie wczytały (leniwe, wolne łącze);
   te z pamięci podręcznej są od razu. Bez JS wszystko jest widoczne.
   ──────────────────────────────────────────── */
function markPending(img) {
  img.classList.add('is-pending');
  const ready = () => img.classList.remove('is-pending');
  img.addEventListener('load', ready, { once: true });
  img.addEventListener('error', ready, { once: true });
  setTimeout(ready, 8000);   // bezpiecznik: zdjęcie nigdy nie zostaje niewidoczne
}

document.querySelectorAll('figure img').forEach((img) => {
  if (!img.complete) markPending(img);
});

/* ────────────────────────────────────────────
   11. KONTAKT — „Skopiuj adres"
   ──────────────────────────────────────────── */
const copyBtn = document.querySelector('[data-copy]');
if (copyBtn) {
  const status = document.querySelector('[data-copy-status]');
  let copyTimer;

  const flash = (ok) => {
    clearTimeout(copyTimer);
    if (ok) copyBtn.dataset.state = 'done';
    if (status) status.textContent = ok
      ? 'Skopiowano adres e-mail do schowka'
      : 'Nie udało się skopiować — zaznacz adres ręcznie';
    copyTimer = setTimeout(() => {
      delete copyBtn.dataset.state;
      if (status) status.textContent = '';
    }, 2200);
  };

  copyBtn.addEventListener('click', async () => {
    const text = copyBtn.dataset.copy;
    try {
      await navigator.clipboard.writeText(text);
      flash(true);
    } catch (_) {
      // starsze przeglądarki / brak HTTPS: zaznaczenie + execCommand
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (__) { /* nic */ }
      ta.remove();
      copyBtn.focus();
      flash(ok);
    }
  });
}
