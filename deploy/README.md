# Putting Smriti online

The web app runs on Vercel, the API on one Google Cloud machine (Ubuntu 24.04), because it needs a disk that stays and a WebSocket.
Use the personal accounts for both. `setup.sh` builds the machine and updates it; `pack.py` packs the books, saved sound and keys.

The API's address is its fixed IP address under sslip.io, which needs no account: `203.0.113.7` is `203-0-113-7.sslip.io`.

## First time

1. **Web app**, for its address. In `web/`: `npx vercel login`, `npx vercel link`, then the variables of `.env.example` for production
   (`npx vercel env add NAME production`), with `NEXT_PUBLIC_API_URL=https://<IP with dashes>.sslip.io`. Clerk stays on its development keys:
   production keys don't work on a `vercel.app` address.
2. **Machine**: a fixed address, ports 80 and 443 open, a 30 GB standard disk.
3. **Send and set up**, from the repository root:

   ```bash
   api/.venv/Scripts/python.exe deploy/pack.py https://<app>.vercel.app "$TEMP/smriti.tgz"
   gcloud compute scp "$TEMP/smriti.tgz" deploy/setup.sh smriti-api:/tmp/ --zone=ZONE --project=PROJECT
   rm "$TEMP/smriti.tgz"   # it holds the keys
   gcloud compute ssh smriti-api --zone=ZONE --project=PROJECT --command="sudo DEPLOY_KEY='<public key>' BUDGET_SUBSCRIPTION=projects/PROJECT/subscriptions/budget-guard bash /tmp/setup.sh <IP with dashes>.sslip.io"
   ```

4. **Deploy the web app**: `npx vercel --prod` in `web/`. The `NEXT_PUBLIC_` variables are built in, so a changed one needs a new deploy.

## The pipeline

`.github/workflows/deploy.yml` tests every push and pull request. What reaches `master` and passes goes live: the API first, then the web app.
If the new API doesn't come up, the server goes back to the one before, and the web app isn't touched. Settings, books and readers' data stay.

It needs four secrets on GitHub: `DEPLOY_SSH_KEY`, whose public half may only run `smriti-update` on the machine, `VERCEL_TOKEN`, which is for
this one project (`vercel tokens create NAME --project ID`), `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID`. The machine's address and key are in the file.

## Stopping at ₹5

Everything is within Google's free tier but traffic: ₹11 a GB after the first in a month. `smriti-guard` runs every 5 minutes and turns the machine
off when its own count of the traffic comes to ₹5 (about 1.45 GB), or when Google's budget "Smriti: stop at 5 rupees" says so. Google's figures can
come more than a day late, so theirs is the second line. The budget also sends an email at ₹1, ₹2.50 and ₹5.

Stopped, the machine costs nothing, and the web app opens but can't reach its books. To start it again:

```bash
gcloud compute instances start smriti-api --zone=us-east1-b --project=smriti-api-23178
```

In the same month it stops again 15 minutes later, unless `LIMIT_INR` in `/etc/default/smriti-guard` and the budget are raised first.
`sudo journalctl -u smriti-guard -n 5` says how much was sent.

## Afterwards

- Something in `deploy/` changed: the pipeline doesn't touch the machine's own setup. Send `setup.sh` and run it again.
- A setting: edit `/srv/smriti/api/.env`, then `sudo systemctl restart smriti`. `WEB_ORIGIN` must be the web app's exact address, without a slash at
  the end, or every sign-in and call is refused.
- What went wrong: `sudo journalctl -u smriti -n 50`.

## What it can cost

`DAILY_SPEND_INR` (₹50) is the most Sarvam may cost in a day, for all readers and everything together, by our own ledger. After that, talking,
new narration and new books wait for the next day (UTC); reading, and sound made before, go on. Requests under way can carry it a little over.
