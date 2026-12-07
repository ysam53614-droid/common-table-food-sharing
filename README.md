# Common Table

A full-stack food-sharing website that connects restaurants, hotels, shops, and households with NGOs and community organizations across India.

## Run locally

1. Install Node.js 22.5 or later.
2. From this folder, run `npm start`.
3. Open [http://localhost:3000](http://localhost:3000).

No package installation is required. The server uses Node's built-in HTTP, crypto, and SQLite modules. The SQLite database is created in `data/commontable.sqlite` on first run and persists between restarts.

For development with automatic server restarts, run `npm run dev`. Run `npm run check` to check the JavaScript syntax.

## Public deployment

The Render Blueprint in `render.yaml` runs the full application in Singapore with a persistent SQLite data disk and a health check. Connect the GitHub repository to Render and deploy the Blueprint from the Render dashboard. The Starter web service and its 1 GB persistent disk are paid resources (currently about $7.25/month; confirm the latest [Render pricing](https://render.com/pricing) before deploying). GitHub Pages alone cannot run the API or persist accounts and donations.

## Use the site

- Create an **NGO / community organization** account to browse, save, and reserve available donations.
- Create a **donor** account to post surplus food and confirm pickups after an NGO reserves it.
- Sign in or create an account with an email address and password on the dedicated account page.
- Browse all listings across India, select a city, or allow browser location access to find listings within 150 km.
- Reservation details show the donor's email to the reserving organization, and the organization’s name and email to the donor.
- Sample listings across Indian cities are included to make it easy to try the site. They use example email addresses and are not real donors.

The map uses city-level coordinates for demonstration. It is an interactive, illustrative India map, not turn-by-turn navigation or street-level geocoding.

The app is a self-hosted starter, not a managed public service. Before deploying it to the internet, configure HTTPS and a production database, set `NODE_ENV=production` so session cookies are marked secure, and add email verification, password recovery, monitoring, and backups. Email is used for sign-in and pickup coordination; the local app does not send verification emails.
