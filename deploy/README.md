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
   gcloud compute ssh smriti-api --zone=ZONE --project=PROJECT --command="sudo bash /tmp/setup.sh <IP with dashes>.sslip.io BRANCH"
   ```

4. **Deploy the web app**: `npx vercel --prod` in `web/`. The `NEXT_PUBLIC_` variables are built in, so a changed one needs a new deploy.

## Afterwards

- New API code: push it, then run the last command of step 3 again. Readers' data stays.
- A setting: edit `/srv/smriti/api/.env`, then `sudo systemctl restart smriti`. `WEB_ORIGIN` must be the web app's exact address, without a slash at
  the end, or every sign-in and call is refused.
- What went wrong: `sudo journalctl -u smriti -n 50`.

## What it can cost

`DAILY_SPEND_INR` (₹50) is the most Sarvam may cost in a day, for all readers and everything together, by our own ledger. After that, talking,
new narration and new books wait for the next day (UTC); reading, and sound made before, go on. Requests under way can carry it a little over.
