# GrocerySmart

Find the cheapest store for every item on your grocery list. Shoppers enter a ZIP code (or share their location), pick up to 3 nearby stores of any chain, build a list, and see the best per-unit price for each item and how much a split trip saves.

Live site: https://grocerysmartapp.com (also https://grocerysmart.github.io/Grocerysmart/; preview with sample prices: add `?demo=1`)

## How it fits together

| Part | Where | What it does |
| --- | --- | --- |
| Website | This repository, published by GitHub Pages | The app shoppers use. Lists and stores are saved on the shopper's own phone; no account needed. |
| Store finder | OpenStreetMap (Overpass API) + Zippopotam.us | Finds grocery stores of every chain near a ZIP code or location. |
| Price service | `apps-script/Code.gs`, a standalone Apps Script project (grocerysmart.help@gmail.com) that uses the "GrocerySmart Prices" Google Sheet | Serves prices, saves receipt photos to Drive, refreshes Kroger-family prices every morning. |
| Item list | `catalog.js` (and the Catalog tab in the sheet) | The items GrocerySmart compares. Keep ids the same in both. |
| Receipt items | Prices tab rows whose itemId starts with `r:` | Every item read from a receipt or flyer (not just the starter list). The id is `r:<name>|<unit>|<amount>`, e.g. `r:Rotel Original Diced Tomatoes & Green Chilies 10 oz|each|1`; the site shows these by name with no code change. |
| Settings | `config.js` | `api` = the price service's web app address. |

## Where prices come from
- **Kroger and its sister chains** (Ralphs, Fred Meyer, King Soopers, Harris Teeter, and others): Kroger's public Products API, refreshed daily, only for stores shoppers have picked (Kroger allows 10,000 lookups a day).
- **Every other chain:** shopper receipt and flyer photos. Claude reads them and adds the prices to the sheet's Prices tab with source `receipt`.
- **Walmart:** to be added through Walmart's affiliate API once approved.

## Setting up the price service (one time)
1. Create a Google Sheet named **GrocerySmart Prices** and put its ID in `SHEET_ID` at the top of `apps-script/Code.gs`.
2. At script.google.com, create a new project, paste in `apps-script/Code.gs`, save, and run `setup`.
3. Project Settings → Script Properties: add `KROGER_ID` and `KROGER_SECRET` (paste them there yourself; never put them in this repository). Run `testKroger`.
4. Deploy → New deployment → Web app → Execute as **Me**, access **Anyone** → Deploy. Copy the web app address into `config.js` as `api`.

Prices are estimates; stores can change them at any time.
