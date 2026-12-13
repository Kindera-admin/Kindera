# Email setup: verification and password reset

Kindera sends two kinds of email:

- **Verify your email:** sent when a user adds or changes the email in **Settings → Email**.
- **Reset your password:** sent from **Login → Forgot password?**.

Email goes through [Resend](https://resend.com). Until `RESEND_API_KEY` is set, nothing is sent. In local development, the links are printed in the terminal running `npm run dev`, so you can test the whole flow without an email account.

## 1. Create the Resend account

1. Sign up at https://resend.com with the Kindera email (for example contact@kindera.co).
2. Go to **Domains → Add Domain**, enter `kindera.co` and choose the region closest to India.
3. Resend shows the DNS records to add. Keep this page open. Currently that is one **TXT** record for DKIM, named `resend._domainkey`, and two **CNAME** records for sending, named `send` and `rsend`. Copy whatever Resend shows, since its records can change.

## 2. Add the DNS records in GoDaddy

1. Log in at https://dcc.godaddy.com, open **My Products → kindera.co → DNS** (or **Manage DNS**).
2. For **each** record Resend shows, click **Add New Record** and copy it across exactly:

   | Resend shows | In GoDaddy choose | Name / Host | Value |
   |---|---|---|---|
   | TXT `resend._domainkey` | **TXT** | `resend._domainkey` | the long `p=MIGf…` value Resend gives |
   | CNAME `send` | **CNAME** | `send` | the value Resend gives (e.g. `send.forge.rmta.net`) |
   | CNAME `rsend` | **CNAME** | `rsend` | the value Resend gives (e.g. `rsend-apne1.forge.rmta.net`) |
   | (recommended) TXT `_dmarc` | **TXT** | `_dmarc` | `v=DMARC1; p=none;` |

   - In GoDaddy's **Name** field, enter only the part **before** `kindera.co` (for example `send`, not `send.kindera.co`).
   - Don't change or delete the existing records. Those keep the website and the current `@kindera.co` mailbox working.
   - Leave **Enable receiving** off in Resend. It isn't needed and would touch the domain's mail records.
3. Save. Back in Resend, click **Verify DNS Records**. GoDaddy usually takes 5–30 minutes, occasionally a few hours. Resend's status page is the reliable check: when it says **Domain verified**, DNS is done.

## 3. Create the API key

In Resend, go to **API Keys → Create API Key**, name it `kindera-production`, give it **Sending access** only, and limit it to the `kindera.co` domain. Copy the key (it starts with `re_`). It is shown only once. Paste it straight into Vercel and nowhere else (not into chats or documents). Delete Resend's default "Onboarding" key once the real one works.

## 4. Add the variables

**Vercel → kindera-ngo → Settings → Environment Variables**, environment **Production**:

| Key | Value |
|---|---|
| `RESEND_API_KEY` | the `re_…` key (mark **Sensitive**) |
| `EMAIL_FROM` | `Kindera <no-reply@kindera.co>` |
| `APP_URL` | `https://www.kindera.co` |

Then **redeploy** Production.

Staging and your local `.env.local` use the same `RESEND_API_KEY` and `EMAIL_FROM`, but **`APP_URL` is different for each site**:

| Where | `APP_URL` |
|---|---|
| kindera-ngo (production) | `https://www.kindera.co` |
| kindera-staging | `https://kindera-staging.vercel.app` |
| local `.env.local` | `http://localhost:3000` |

`APP_URL` is the address the links in emails point to, so don't copy production's value into staging. Each site has its own database, and a link sent by staging but pointing at www.kindera.co opens a site that has never seen it. Use no trailing slash, and redeploy after changing it: a running deployment keeps its old value.

## 5. Test it

1. Log in, open **Settings → Email**, and save your own address. A "Verify your email" message should arrive within a minute. Click it, and Settings shows **Verified**.
2. Log out, click **Forgot password?**, and enter your username. Use the emailed link to set a new password, then log in with it.

Before clicking an emailed link, check it starts with the address of the site you're testing.

If something goes wrong:

- **Nothing arrives:** check spam, and look inside the earlier email's conversation. Gmail stacks emails with the same subject together, so a new one can hide under an old one. Then check **Resend → Logs** for the reason.
- **"Link not valid" or "invalid or has expired" on a fresh link:** the link most likely points at the other site. Fix that site's `APP_URL`, redeploy, wait for the deployment to show **Ready**, and send a new link. Links sent before the redeploy keep the old address.
- **"Email isn't set up on this site yet":** `RESEND_API_KEY` is missing from that project, or it hasn't been redeployed since the key was added.

## How it behaves

- **Only verified emails** can receive reset links. Changing your email un-verifies it, so typing someone else's address into Settings can't take over their account.
- **Link expiry:** reset links work once and expire after 30 minutes, and only the newest one works. Verification links expire after 24 hours.
- **Send limits:** each account can trigger at most 3 verification emails and 3 reset emails per hour.
- **Forgot password** always shows the same message, so it can't be used to find out which usernames or emails exist.
- **Inactive accounts:** pending and rejected accounts can't reset by email.
- Links are stored only as hashes in the `authtokens` collection, which empties itself a day after each link expires.
