# KLAP! Gra w klepanie much

Przeglądarkowa gra zręcznościowa: muchy chodzą po monitorze, a Ty masz klapkę zamiast kursora.
Czysty HTML, CSS i JavaScript (moduły ES), bez builda i bez zależności. Grafika powstaje na canvasie,
dźwięki w Web Audio, więc repo nie zawiera obrazków ani plików audio.

## Uruchomienie lokalne

Moduły ES nie działają z `file://`, potrzebny jest dowolny serwer statyczny:

```sh
npm start        # http://localhost:8080
npm test         # testy zasad, zapisu wyników i ruchu owadów (Node 22+)
```

## Zasady

| Runda | Sceneria | Co nowego |
|---|---|---|
| 1 | Kuchnia | same muchy, bez płoszenia |
| 2 | Pulpit | klapnięcie obok muchy płoszy ją na 1,2 do 4,5 s, potem ląduje |
| 3 | Łąka | dochodzą osy, pszczoły i biedronki (punkty ujemne) |
| 4 | Serwerownia | szybsze muchy, które uciekają spod wiszącej klapki |
| 5 | Noc | ciemność, widać tylko okolicę klapki |

- Punkty za muchę: 10, 20 lub 30 zależnie od wielkości.
- Kilka much jednym klapnięciem: suma razy liczba much, najwyżej ×5.
- Trafiony owad chroniony: tylko kara, muchy z tego samego klapnięcia się nie liczą. Wynik może być ujemny.
- Trzy klapnięcia pod rząd po co najmniej dwie muchy: +15 s, a owady w tej rundzie przyspieszają o 12%.
  Pudło, pojedyncza mucha albo kara przerywa serię.
- Lecącego owada trafia tylko środek klapki.

Sterowanie: lewy przycisk myszy (lub spacja) klap, `P`/`Esc` pauza, `M` strona klapki, `D` dźwięk.

## Gdzie co jest

- `js/config.js`: liczby do strojenia (czas, liczba owadów, wielkość klapki, punkty, szybkości)
- `js/rules.js`: punktacja i combo
- `js/world.js`: ruch owadów, płoszenie, trafienia
- `js/scenes.js`, `js/bugs-art.js`, `js/swatter.js`, `js/fx.js`: rysowanie
- `js/audio.js`: synteza dźwięków
- `js/store.js`: ranking w `localStorage` (klucz `klap.v1`)
- `js/main.js`: przebieg gry, sterowanie, menu

Adres z `?debug` wystawia stan gry w konsoli jako `window.klap`.

## Wdrożenie na GitHub Pages

Workflow `.github/workflows/pages.yml` uruchamia testy, a po pushu do `master` publikuje stronę.
Wdrożenie jest pomijane, dopóki repozytorium jest prywatne. Po jego upublicznieniu:

1. **Settings → Pages → Build and deployment → Source: GitHub Actions**
2. **Actions → Testy i GitHub Pages → Run workflow**

Gra pojawi się pod adresem <https://olekstomek.github.io/fly-swatting/>.

## Licencje fontów

Dela Gothic One i Barlow Semi Condensed, obie na licencji SIL OFL 1.1 (pliki w `fonts/`).
