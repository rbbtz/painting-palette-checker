# Painting Palette Checker

**A palette can be beautiful on a wall and unreadable on a screen. This shows which colors work, and repairs the ones that nearly do.**

[Open the live demo](https://rbbtz.github.io/painting-palette-checker/)

[![Test](https://github.com/rbbtz/painting-palette-checker/actions/workflows/test.yml/badge.svg)](https://github.com/rbbtz/painting-palette-checker/actions/workflows/test.yml)

![Van Gogh painting on flat color taken from the picture, with its palette beside it](docs/screenshot.png)

---

## The problem

Designers often borrow a palette from a picture. Painters choose colors to sit beside each other. Text needs the opposite: a strong difference between light and dark.

The six works in the demo show how rarely the two goals meet. Each gives 15 color pairs:

| Work | Pairs readable as body text |
|---|---|
| Katsushika Hokusai, *Under the Wave off Kanagawa*, ca. 1830 to 1832 | 6 |
| Vincent van Gogh, *Wheat Field with Cypresses*, 1889 | 2 |
| Tōshūsai Sharaku, *Ichikawa Ebizō IV as Takemura Sadanojō*, 1794 | 2 |
| Edouard Manet, *Boating*, 1874 | 1 |
| Johannes Vermeer, *Young Woman with a Water Pitcher*, ca. 1662 | 0 |
| Gustav Klimt, *Mäda Primavesi*, 1912 to 1913 | 0 |

The Klimt has a second problem. Its purple and its green are plainly different to most people and look nearly the same to someone with green-blindness.

## Who it is for

**Primary user:** a designer building a palette from artwork, for a museum site, an exhibition page or a brand.

**Job to be done:** when I fall for a set of colors, tell me which pairs I can set text in, so I find out before the accessibility review does.

## What it does

| Feature | Why it is there |
|---|---|
| Pulls six colors from a picture | Starts from the artwork, not from a color wheel |
| Shows every color as text on every other | The failures are visible, so nobody has to interpret a number |
| Suggests the nearest color that passes | "Fail" is not useful on its own. A replacement is. |
| Simulates three kinds of color blindness | Names the pairs that stop being different |
| Accepts your own picture | It is read in the browser and never uploaded |
| Copies the palette as CSS | The result goes straight into a project |
| Click the picture to pick a color | Reaches the small accents that an average misses |
| A poster, a web page and a ticket | A palette can pass every test and still look wrong in use |
| Light and dark versions | Gives every color a job and adjusts any that would be hard to read |
| Fix the palette | Applies the smallest change that makes each color readable on the ground |
| Design tokens and Tailwind | Matches how design and engineering teams share colors |

## How the design works

The strongest color in the picture fills the wall, with a darker square behind the painting. Below it, every color pair is shown as a square on a ground, the format Josef Albers used from 1950 to study how colors change each other. The rest of the page is black and white, so the only color is the color being judged.

## How it works

All the color math is in [`src/color.js`](src/color.js), separate from the page so it can be tested.

- **Contrast** follows [WCAG 2.2](https://www.w3.org/TR/WCAG22/#contrast-minimum): 4.5 for body text and 3 for large text. Displayed numbers round down, so 4.499 never looks like a pass.
- **Extraction** groups pixels in OKLab, a color space built to match how different two colors look. The starting points are chosen by distance and not at random, so a picture always gives the same palette.
- **Repairs** change lightness only and keep the hue, taking the smallest step that reaches 4.5.
- **Color blindness** uses the simulation published by Machado, Oliveira and Fernandes in 2009, at full strength.

### What the first version got wrong

My first extraction averaged pixels evenly. Brushwork puts blue next to yellow, so the averages came out gray, and Van Gogh's gold field turned into dull olive. Stronger colors now count for more. The black backdrop in some museum photographs was also being read as paint, so the script trims it.

## Limits

- Six colors cannot stand for a whole painting. Small accents, like the red poppies in the Van Gogh, are left out.
- The simulation shows complete color blindness. Many people have a milder form.
- Contrast is one part of accessibility. Font size, weight and spacing matter too.
- The colors come from photographs of the works, so they depend on lighting and on the camera.

## How I would measure it

These are proposed measures. The project has not been tested with users yet.

- **Outcome:** share of palettes that leave the tool with at least one readable pair
- **Leading signal:** how often a suggested repair is accepted without editing
- **Guardrail:** repaired colors that a designer says no longer feel like the original

## What I would do next

1. Watch five designers use it on a real project and see whether they accept the repairs.
2. Search The Met's collection from the page.

## Run it

Download the folder and open `index.html`. There is nothing to install.

Run the tests with Node 20 or later:

```
npm test
```

```
index.html             the page
src/color.js           contrast, extraction, repair, simulation, roles and exports
src/app.js             interface
data/works.js          catalog details for six public domain paintings, and the first image
data/more.js           the other five images, loaded after the page is on screen
scripts/get_works.py   downloads the images from The Met's collection API
test/                  tests, including published reference values
```

Built with JavaScript, Python, HTML and CSS, with no frameworks.

## Image credits

All six images are public domain, from [The Met's Open Access collection](https://www.metmuseum.org/art/collection). Each one links to its catalog page in the demo. This project is not affiliated with The Met.

## Quality checks

GitHub Actions runs these on every change:

| Check | Tool |
|---|---|
| Code style and common mistakes | [Biome](https://biomejs.dev) |
| Calculations | Node's built-in test runner |
| Every page in a real browser, at desktop and phone size | [Playwright](https://playwright.dev) |
| Accessibility rules, WCAG 2.1 AA | [axe](https://github.com/dequelabs/axe-core) |

```
npm install
npm run lint
npm test
npm run e2e
```

## About

I'm [Rob Betz](https://github.com/rbbtz), a product manager in Brooklyn with degrees in art history and in painting and drawing.

MIT License for the code.
