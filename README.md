# Extraction navigator

A small web app for coffee. Say your espresso had 18 g of coffee, 36 g in the cup
and a TDS of 9%. The app shows that as a point on a chart: 18% extraction. Pick
another point, and it tells you how to get there: first the ratio, then the grind.

![The chart with a current brew and a target, next to the steps to get there](screenshot.png)

TDS is how much of your drink is dissolved coffee. Extraction is how much of the
dry coffee ended up in the drink. You need a refractometer to measure TDS.

## What it does

- Espresso, pour over and immersion.
- Loads the last shot from a Meticulous espresso machine.
- Reads TDS from a DiFluid R2 over Bluetooth.
- Weighs a pour over on the Meticulous scale and fills in dose and yield.
- Saves brews with a note, in your browser only.
- Installs on your phone's home screen and opens without internet.

Bluetooth needs a browser with Web Bluetooth, such as Chrome on Android. The
Meticulous must be on the same network. Its address is stored only in your
browser, and the browser may ask for permission to reach it.

## Run it

```sh
npm start
```

Then open <http://localhost:8000>. There is nothing to install or build. You need
Python for the local server, and Node 22 or newer for the tests.

## Test it

```sh
npm test
```

The tests cover the calculations and the reading of shots, R2 messages and scale
weights. They don't cover the page itself or real devices.

## Publish it

Put the path of your web folder in a file called `.deploy-target`. Git ignores
this file, so the address stays private. Then run:

```sh
npm run deploy
```

This runs the tests and copies the `app` folder there. The site must use HTTPS,
or Bluetooth and installing won't work.

If you change an icon, give the file a new name. Browsers and Cloudflare can keep
the old picture for hours. If you change `sw.js`, raise the number after `?v=` in
`index.html` for the same reason.

## Files

- `app/index.html`: the whole app.
- `app/sw.js`: keeps a copy of the app for when you are offline.
- `app/navigator.json`: the name, icons and colors of the installed app.
- `icon.svg`: the source of the icon pictures.

## How the directions are worked out

Extraction is yield × TDS ÷ dose. For immersion, the water you added is used
instead of the yield.

A new target needs a new ratio, and that part is exact. What the new ratio does
to extraction is an estimate: more water extracts more, but less and less as you
go. The app uses a curve that levels off at 28%. Whatever gap is left becomes the
grind advice, so measure again after each change.
