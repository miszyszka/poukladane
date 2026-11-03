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

dots.forEach((dot, index) => {
  dot.addEventListener('change', () => select(index));
});

// strzałki przełączają zakładki
document.querySelector('.nav__track').addEventListener('keydown', (e) => {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const next = (current + step + SECTIONS.length) % SECTIONS.length;
  dots[next].focus();
  select(next);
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

function onScrollFrame() {
  const y = window.scrollY;

  // belka jest sticky w CSS — klasa służy tylko do cienia
  // i do schowania logo na telefonie
  document.body.classList.toggle('is-stuck', y > 40);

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

function showCookieBar() {
  if (!cookieBar) return;
  cookieBar.hidden = false;
  document.body.classList.add('cookies-open');
}

function hideCookieBar() {
  if (!cookieBar) return;
  cookieBar.hidden = true;
  document.body.classList.remove('cookies-open');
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

  // krople pojawiają się po przekątnej, jedna po drugiej
  drops.forEach((d) => {
    const [r, c] = d.dataset.rc.split(',').map(Number);
    d.style.animationDelay = (r + c) * 32 + 'ms';
  });

  const kroki = [
    [ 520, poziome],
    [1060, pionowe],
    [1600, skosne ],
    [2120, zeZnaku],
  ];

  let czasomierze = [];
  if (!reduceMotion) {
    kroki.forEach(([t, uklad]) => czasomierze.push(setTimeout(() => ustaw(uklad), t)));
    // krople wracają na siatkę znaku i rosną do jego rozmiaru
    czasomierze.push(setTimeout(() => {
      ustaw([]);
      loader.classList.add('is-settling');
    }, 2600));
    // obrys dorysowuje przewężenia — znak jest gotowy
    czasomierze.push(setTimeout(() => loader.classList.add('is-final'), 2960));
  } else {
    loader.classList.add('is-settling', 'is-final');
  }

  // ── chowanie ────────────────────────────────
  const HOLD = reduceMotion ? 700 : 3550;
  const start = Date.now();
  let zamkniete = false;

  const hide = () => {
    if (zamkniete) return;
    zamkniete = true;
    czasomierze.forEach(clearTimeout);
    loader.classList.add('is-done');
    release();
    setTimeout(() => loader.remove(), 800);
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
      photo.src = photo.dataset.src;
      photo.removeAttribute('data-src');
    }
    dialog.showModal();
    const text = dialog.querySelector('.bio__text');
    if (text) text.scrollTop = 0;
  });
});

document.querySelectorAll('.bio').forEach((dialog) => {
  const close = dialog.querySelector('.bio__close');
  if (close) close.addEventListener('click', () => dialog.close());

  // kliknięcie w tło poza oknem też zamyka
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
});
