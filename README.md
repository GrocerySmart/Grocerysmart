# GrocerySmart

Find the cheapest store for every item on your grocery list. Shoppers enter a ZIP code (or share their location), pick up to 3 nearby stores of any chain, build a list, and see the best per-unit price for each item and how much a split trip saves.

Live site: https://grocerysmart.github.io/Grocerysmart/ (preview with sample prices: add `?demo=1`)

## How it fits together

| Part | Where | What it does |
| --- | --- | --- |
| Website | This repository, published by GitHub Pages | The app shoppers use. Lists and stores are saved on the shopper's own phone; no account needed. |
| Store finder | OpenStreetMap (Overpass API) + Zippopotam.us | Finds grocery stores of every chain near a ZIP code or location. |
| Price service | `apps-script/Code.gs`, in the "GrocerySmart Prices" Google Sheet | Serves prices, saves receipt photos to Drive, refreshes Kroger-family prices every morning. |
| Item list | `catalog.js` (and the Catalog tab in the sheet) | The items GrocerySmart compares. Keep ids the same in both. |
| Settings | `config.js` | `api` = the price service's web app address. |

## Where prices come from
- **Kroger and its sister chains** (Ralphs, Fred Meyer, King Soopers, Harris Teeter, and others): Kroger's public Products API, refreshed daily, only for stores shoppers have picked (Kroger allows 10,000 lookups a day).
- **Every other chain:** shopper receipt and flyer photos. Claude reads them and adds the prices to the sheet's Prices tab with source `receipt`.
- **Walmart:** to be added through Walmart's affiliate API once approved.

## Setting up the price service (one time)
1. Create a Google Sheet named **GrocerySmart Prices**.
2. Extensions → Apps Script. Replace the code with `apps-script/Code.gs`, save.
3. Reload the sheet. Use the **GrocerySmart** menu: *Set up this sheet*, then *Enter Kroger keys* (paste them there yourself; never put them in this repository).
4. In Apps Script: Deploy → New deployment → Web app → Execute as **Me**, access **Anyone** → Deploy. Copy the web app address into `config.js` as `api`.

Prices are estimates; stores can change them at any time.
