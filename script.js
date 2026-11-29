/* ════════════════════════════════════════════
   POUKŁADANE — skrypt
   ════════════════════════════════════════════ */

const SECTIONS = ['osrodek', 'specjalisci', 'obszary', 'kontakt'];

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

  panels.forEach(p => {
    p.classList.remove('is-leaving', 'enter-left', 'enter-right', 'leave-left', 'leave-right');
    p.style.top = '';
    p.style.clipPath = '';
  });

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
    prev.style.top = '';
    prev.style.clipPath = '';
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
   w połowie (albo za końcem) krótszego panelu. Skok jest natychmiastowy:
   html ma scroll-behavior: smooth, więc behavior: 'instant' podajemy wprost. */
function jumpToTop() {
  if (window.scrollY === 0) return;
  // 'instant' wprost — samo nadpisanie scroll-behavior w stylu bywało ignorowane
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
}

/* Zmiana zakładki jest jednym płynnym ruchem: strony przesuwają się w bok,
   a jednocześnie (tą samą krzywą i w tym samym czasie) przewinięcie wraca na górę
   i wysokość treści płynnie dopasowuje się do nowej strony.
   Wcześniej scroll skakał na górę natychmiast, a gdy nowa strona była krótsza,
   przeglądarka dodatkowo ucinała pozycję — stąd gwałtowny „wskok" na telefonie. */
const panelsEl = document.querySelector('.panels');
const easeInOutCubic = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;   // = --ease-travel

let glideRaf;
let heightAnim;

function glideToTop(ms) {
  cancelAnimationFrame(glideRaf);
  const y0 = window.scrollY;
  if (y0 <= 0) return;
  const t0 = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    window.scrollTo({ top: y0 * (1 - easeInOutCubic(t)), left: 0, behavior: 'instant' });
    if (t < 1) glideRaf = requestAnimationFrame(step);
  };
  glideRaf = requestAnimationFrame(step);
}

/* Płynne przewinięcie do dowolnego miejsca — własne, bo wbudowane „smooth”
   na części telefonów skacze albo jest zbyt szybkie. Czas rośnie z odległością. */
function smoothTo(top) {
  cancelAnimationFrame(glideRaf);
  top = Math.max(0, top);
  if (reduceMotion) { window.scrollTo({ top, behavior: 'instant' }); return; }
  const y0 = window.scrollY;
  const dist = Math.abs(top - y0);
  if (dist < 2) return;
  const ms = Math.min(1100, Math.max(450, 350 + dist * .25));
  const t0 = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    window.scrollTo({ top: y0 + (top - y0) * easeInOutCubic(t), behavior: 'instant' });
    if (t < 1) glideRaf = requestAnimationFrame(step);
  };
  glideRaf = requestAnimationFrame(step);
}

// użytkownik zaczyna przewijać sam — nie walczymy z nim
['touchstart', 'wheel', 'keydown', 'mousedown'].forEach((type) => {
  window.addEventListener(type, () => cancelAnimationFrame(glideRaf), { passive: true, capture: true });
});

function goTab(index) {
  if (index === current) return;
  cancelAnimationFrame(glideRaf);
  const y = window.scrollY;
  const ms = travelMs();

  /* Ruch wyłącznie w bok: od razu skaczemy na górę, a odjeżdżającą stronę
     przesuwamy o tyle samo w górę — na ekranie stoi dokładnie tam, gdzie była,
     i tylko odjeżdża w bok. Nowa strona wjeżdża już od swojej góry. */
  if (y > 0 && !reduceMotion) {
    // dokument nie może się skrócić w trakcie, bo przeglądarka ucięłaby pozycję
    panelsEl.style.minHeight = (y + window.innerHeight) + 'px';
  }
  select(index);
  if (y > 0) {
    const leaving = panels.find(p => p.classList.contains('is-leaving'));
    if (leaving) {
      leaving.style.top = -y + 'px';
      leaving.style.clipPath = `inset(${y}px -100vw 0 -100vw)`;
    }
    jumpToTop();
  }
  clearTimeout(heightAnim);
  heightAnim = setTimeout(() => { panelsEl.style.minHeight = ''; }, ms + 60);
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
  // ta sama zakładka — po prostu płynnie na górę; inna — tylko w bok
  if (index === current) {
    smoothTo(0);
    return;
  }
  goTab(index);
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
const phoneLayout = matchMedia('(max-width: 760px)');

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

  // wskazówka „przewiń" na okładce gaśnie, gdy tylko ktoś zacznie przewijać
  document.body.classList.toggle('has-scrolled', y > 24);

  if (toTop) {
    // przycisk pokazuje się dopiero przy samym dole strony
    const docHeight = document.documentElement.scrollHeight;
    const atBottom = y + window.innerHeight >= docHeight - 240;
    // na telefonie przycisk jest zawsze pod ręką — po przewinięciu ok. jednego ekranu
    const phoneFar = phoneLayout.matches && y > window.innerHeight * .8;
    toTop.classList.toggle('is-visible', atBottom || phoneFar);
  }

  scrollTicking = false;
}

window.addEventListener('scroll', () => {
  if (scrollTicking) return;
  scrollTicking = true;
  requestAnimationFrame(onScrollFrame);
}, { passive: true });

/* ────────────────────────────────────────────
   OKŁADKA — zdjęcie na całą szerokość pod menu
   Szerokość bierzemy z clientWidth (bez paska przewijania — 100vw by go
   wliczało i zdjęcie wystawałoby pod pasek), a wysokość to reszta ekranu
   pod belką, więc treść zaczyna się dopiero po przewinięciu.
   ──────────────────────────────────────────── */
const rootStyle = document.documentElement.style;
let lastW = 0;
function sizeCover() {
  const w = document.documentElement.clientWidth;
  // na telefonie pasek adresu zmienia wysokość okna przy przewijaniu —
  // przeliczamy tylko przy zmianie szerokości, żeby okładka nie skakała
  if (w === lastW) return;
  lastW = w;
  rootStyle.setProperty('--vw', w + 'px');
  if (masthead) rootStyle.setProperty('--mh', masthead.offsetHeight + 'px');
}
sizeCover();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { lastW = 0; sizeCover(); });

const cue = document.querySelector('[data-cover-cue]');
if (cue) {
  cue.addEventListener('click', () => {
    // na komputerze hasło leży na zdjęciu — wtedy przewijamy od razu do akapitów
    const intro = document.getElementById('osrodek-tresc');
    const onCover = intro && getComputedStyle(intro).position === 'relative' && intro.closest('.lede') &&
                    matchMedia('(min-width: 981px)').matches;
    const target = onCover ? document.querySelector('.story') : intro;
    if (!target) return;
    // ile belki zostaje na ekranie po przyklejeniu (górna część wyjeżdża)
    const hidden = -(parseFloat(getComputedStyle(masthead).top) || 0);
    const visible = masthead.offsetHeight - hidden;
    const top = target.getBoundingClientRect().top + window.scrollY - visible;
    smoothTo(top);
  });
}

window.addEventListener('resize', () => {
  sizeCover();

  // rozstaw kropek jest inny na wąskich ekranach, więc po zmianie
  // szerokości okna wskaźnik trzeba przeliczyć od nowa
  ball.style.transform = `translateX(${current * pitch()}px)`;   // po zmianie szerokości okna, bez animacji

  if (scrollTicking) return;
  scrollTicking = true;
  requestAnimationFrame(onScrollFrame);
}, { passive: true });

if (toTop) {
  toTop.addEventListener('click', () => {
    smoothTo(0);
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
// dawny adres #cennik prowadzi teraz do kontaktu, gdzie jest notka o cenach
const startKey = location.hash.replace('#', '') === 'cennik' ? 'kontakt' : location.hash.replace('#', '');
const fromHash = SECTIONS.indexOf(startKey);
select(fromHash > -1 ? fromHash : 0, false);
requestAnimationFrame(() => document.querySelector('.nav').classList.add('is-ready'));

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

/* ────────────────────────────────────────────
   12. KONTAKT — numer telefonu ukryty pod „pokaż numer”
   Numer jest w HTML (link tel:), ale widać go dopiero po kliknięciu.
   ──────────────────────────────────────────── */
document.querySelectorAll('[data-phone]').forEach((box) => {
  const btn = box.querySelector('.tile__show');
  const tel = box.querySelector('.tile__tel');
  btn.addEventListener('click', () => {
    btn.hidden = true;
    tel.hidden = false;
    tel.focus();
  });
});

/* ────────────────────────────────────────────
   13. MENU NA TELEFON
   Belka stoi w miejscu (logo nie znika), kropki zastępuje przycisk.
   Otwarcie: kreski składają się w krzyżyk, a zakładki wchodzą jedna
   po drugiej. Zamknięcie jest szybsze niż otwarcie.
   ──────────────────────────────────────────── */
const burger = document.querySelector('.burger');
const mnav = document.getElementById('mnav');
if (burger && mnav) {
  const links = [...mnav.querySelectorAll('.mnav__link')];
  const mark = () => links.forEach((l, i) => l.classList.toggle('is-active', i === current));

  const setOpen = (open) => {
    mnav.classList.toggle('is-open', open);
    document.body.classList.toggle('mnav-open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Zamknij menu' : 'Otwórz menu');
    if (open) { mark(); links[current].focus({ preventScroll: true }); }
  };

  burger.addEventListener('click', () => setOpen(!mnav.classList.contains('is-open')));
  // wybór zakładki: najpierw zamykamy menu, przełączenie robi wspólny obsługiwacz [data-goto]
  mnav.addEventListener('click', (e) => { if (e.target.closest('.mnav__link')) setOpen(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && mnav.classList.contains('is-open')) { setOpen(false); burger.focus(); }
  });
  document.addEventListener('panelchange', mark);
  // po powiększeniu okna do układu z kropkami menu nie może zostać otwarte
  matchMedia('(min-width: 761px)').addEventListener('change', (m) => { if (m.matches) setOpen(false); });
}

/* ────────────────────────────────────────────
   14. PARALAKSA — minimalna
   Okładka: zdjęcie zjeżdża wolniej niż strona (do 110 px).
   Duże zdjęcia: przesuwają się o 60 px w czasie przejazdu przez ekran.
   ──────────────────────────────────────────── */
if (!reduceMotion) {
  let plxTick = false;
  const plx = () => {
    plxTick = false;
    const vh = window.innerHeight;
    const coverImg = document.querySelector('.cover img');
    if (coverImg && coverImg.offsetParent) {
      const shift = Math.min(window.scrollY * .3, 110);
      coverImg.style.translate = `0 ${(-110 + shift).toFixed(1)}px`;
    }
    document.querySelectorAll('.wide-figure img').forEach((img) => {
      const r = img.parentElement.getBoundingClientRect();
      if (!r.height || r.bottom < -100 || r.top > vh + 100) return;
      const p = Math.min(1, Math.max(0, (vh - r.top) / (vh + r.height)));
      img.style.translate = `0 ${(-60 * (1 - p)).toFixed(1)}px`;
    });
  };
  const queue = () => { if (!plxTick) { plxTick = true; requestAnimationFrame(plx); } };
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue, { passive: true });
  document.addEventListener('panelchange', () => requestAnimationFrame(plx));
  plx();
}
