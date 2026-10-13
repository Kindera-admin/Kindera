# Email setup: verification and password reset

Kindera sends two kinds of email:

- **Verify your email:** sent when a user adds or changes the email in **Settings → Email**.
- **Reset your password:** sent from **Login → Forgot password?**.

Email goes through [Resend](https://resend.com). Until `RESEND_API_KEY` is set, nothing is sent. In local development, the links are printed in the terminal running `npm run dev`, so you can test the whole flow without an email account.

## 1. Create the Resend account

1. Sign up at https://resend.com with the Kindera email (for example contact@kindera.co).
2. Go to **Domains → Add Domain**, enter `kindera.co` and choose the region closest to India.
3. Resend shows a list of DNS records: one **MX**, one or two **TXT** (SPF), and one **TXT** for DKIM, named like `resend._domainkey`. Keep this page open.

## 2. Add the DNS records in GoDaddy

1. Log in at https://dcc.godaddy.com, open **My Products → kindera.co → DNS** (or **Manage DNS**).
2. For **each** record Resend shows, click **Add New Record** and copy it across exactly:

   | Resend shows | In GoDaddy choose | Name / Host | Value | Other |
   |---|---|---|---|---|
   | MX `send` | **MX** | `send` | the value Resend gives (e.g. `feedback-smtp.ap-northeast-1.amazonses.com`) | Priority `10` |
   | TXT `send` | **TXT** | `send` | the `v=spf1 include:amazonses.com ~all` value Resend gives | TTL default |
   | TXT `resend._domainkey` | **TXT** | `resend._domainkey` | the long `p=MIGf…` value Resend gives | TTL default |
   | (recommended) TXT `_dmarc` | **TXT** | `_dmarc` | `v=DMARC1; p=none;` | TTL default |

   - In GoDaddy's **Name** field, enter only the part **before** `kindera.co` (for example `send`, not `send.kindera.co`).
   - Don't change or delete the existing records. Those keep the website and current mailbox working.
3. Save. Back in Resend, click **Verify DNS Records**. GoDaddy usually takes 5–30 minutes, occasionally a few hours.

## 3. Create the API key

In Resend, go to **API Keys → Create API Key**, name it `kindera-production`, give it **Sending access** only, and limit it to the `kindera.co` domain. Copy the key (it starts with `re_`). It is shown only once.

## 4. Add the variables

**Vercel → kindera-ngo → Settings → Environment Variables**, environment **Production**:

| Key | Value |
|---|---|
| `RESEND_API_KEY` | the `re_…` key (mark **Sensitive**) |
| `EMAIL_FROM` | `Kindera <no-reply@kindera.co>` |
| `APP_URL` | `https://kindera.co` |

Then **redeploy** Production.

For staging (`kindera-staging` project, and your local `.env.local`), use the same `RESEND_API_KEY` and `EMAIL_FROM`, with `APP_URL` set to the staging address (for example `https://kindera-staging.vercel.app`, or `http://localhost:3000` locally).

## 5. Test it

1. Log in, open **Settings → Email**, and save your own address. A "Verify your email" message should arrive within a minute. Click it, and Settings shows **Verified**.
2. Log out, click **Forgot password?**, and enter your username. Use the emailed link to set a new password, then log in with it.

If nothing arrives, check the spam folder, then **Resend → Logs** for the reason.

## How it behaves

- **Only verified emails** can receive reset links. Changing your email un-verifies it, so typing someone else's address into Settings can't take over their account.
- **Link expiry:** reset links work once and expire after 30 minutes, and only the newest one works. Verification links expire after 24 hours.
- **Send limits:** each account can trigger at most 3 verification emails and 3 reset emails per hour.
- **Forgot password** always shows the same message, so it can't be used to find out which usernames or emails exist.
- **Inactive accounts:** pending and rejected accounts can't reset by email.
- Links are stored only as hashes in the `authtokens` collection, which empties itself a day after each link expires.
