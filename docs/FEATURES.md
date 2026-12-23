# Features

We have implemented and successfully deployed 4 significant features to make Kindera production-ready, data-driven, and engaging for volunteers and corporate partners, followed by an Admin Impact Dashboard, Security updates, and Corporate analytics details.

---

## 🔒 1. Attendance-Locked Hour Logging
* **Server Action Restriction**:
  - Modified `logMyHoursAndFeedback` server action in `actions.js`.
  - Volunteers can now **only** log hours for past events where their attendance has been pre-verified and marked as **Attended** (`attended: true`) by their Corporate SPOC or Admin.
  - Any direct API/action attempt to log hours for unmarked events is rejected.
* **Client UI Updates**:
  - On the volunteer dashboard `/dashboard/my-impact`, past events that haven't been marked by the SPOC yet hide the "Log Hours" form.
  - Instead, they show a visual status badge: **"Pending Attendance"**.
  - Once their attendance is officially checked by the SPOC, the **"Log Hours"** action button appears.

---

## 🏆 2. Volunteer Participation History Panel
* **Dedicated "My Participation History" Panel**:
  - Embedded inside the **Volunteer Impact Dashboard** (`/dashboard/my-impact`).
  - Displays a clean history list of all events the volunteer has successfully attended.
  - Features clear type indicator badges:
    - **Global Event** (blue badge with globe icon)
    - **Internal Event** (green badge with building icon, displaying organization name)
  - Displays logged hours contribution (e.g. `4 hrs logged`) and offers a direct **"Certificate"** button to preview or print their dynamic certificate of appreciation.

---

## 🌎 3. Corporate Member Registration for Global Events
* **Registration Flow**:
  - Individual corporate members (`org_member` role) can now register directly for public global events (created by NGOs or Admins) **if and only if** their Corporate SPOC has already registered the organization for that global event.
  - If their SPOC **has not** registered yet, the page blocks registration and prompts them to message their SPOC (retaining organized group slot counts).
  - If their SPOC **has** registered, the member is shown an encouraging banner: *"Your Corporate SPOC has registered your organization for this event! You can register individually below to join the team."* and can submit their registration form.
* **Server-side validation**: Added checks in `registerForEventLoggedIn` so any attempt to bypass the frontend and register without the SPOC's pre-registration is rejected.

---

## 📅 4. All Events History Panel (Admin & Employees)
* **Comprehensive Historical Analytics Dashboard**:
  - Accessible via the **"All Events History"** card in the Admin/Employee Control Centre at [/admin/events-history](/admin/events-history).
  - Shows a list of **all events** (both public global events and private internal corporate events).
  - Displays key aggregated metrics per event:
    - **Joined**: The total number of volunteers registered.
    - **Attended**: The total number of volunteer attendances marked.
    - **Hours Logged**: The sum of volunteer hours contributed.
  - Shows creator names, roles, and organizations for clear ownership mapping.
  - Allows search by title/creator and filters by **Event Type** (Global vs Corporate) and **Status** (Upcoming vs Ended).
* **Aggregated Stats**: Top KPI cards displaying platform totals (Total Events, Total Registrations, Total Attendances, and Total Volunteered Hours).
* **Optimization**: Built using optimized Mongoose aggregations, mapping registrations and attendance totals in single queries to ensure fast loading times.

---

## 🏢 5. SPOC-Created Internal Event Restrictions & Indicators
* **Strict Member Registration Restriction**:
  - Private/internal events created by a Corporate SPOC can **only** be registered for by corporate employees (`org_member`) of the same company, whichever of the company's SPOCs created the event or their login.
  - Other users (like guests, other corporate members, or different SPOCs) are blocked on the server actions level with descriptive error messages.
* **SPOC Control Indicator**:
  - Fixed a `[object Object]` population bug in `getEventById` query permission logic, resolving the 404 error page redirection when SPOCs viewed their own events.
  - Instead of the "Register" button on the events page, every SPOC of the hosting company sees a badge on the company's internal events: **"✨ Your company's event. Ask your employees to register."** 

---

## 🏢 6. Employee Dashboard: Create NGO Login
* **Dedicated NGO Registration Flow**:
  - Added a new **"Create NGO Login"** card to the Employee / Team dashboard (`DashboardClient.js`).
  - Allows team members (with `employee` role) to create login credentials and upload legal verification documents (12A, 80G, FCRA) on behalf of NGO partners.
  - Automatically restricts the Select role dropdown to **NGO Representative** only when accessed by an employee, ensuring they can only register NGO users.
  - Updated server-side authorization in `registerUser` and `adminUploadNGODocument` server actions to allow employees to perform this action securely, rejecting any attempt to create other user roles (like admins or SPOCs).
  - Wrapped the registration form in `<Suspense>` to handle URL queries (`?role=ngo`) safely during server-side pre-rendering.
* **NGO ID is optional**: The NGO ID / Registration Number field on sign-up and on Register New User is optional. An NGO left without one gets a generated internal id such as `NGO-3F9A1C2B`, because monthly reports are keyed by it. An entered ID is stored trimmed.

---

## 🏢 7. Individual Corporation Stats & Engaged Events History
* **Interactive Table**: Admin can navigate to [/admin/corporate](/admin/corporate).
* **View Stats Modal**:
  - Added a new **"View Stats"** button for each organization.
  - Clicking this triggers an asynchronous load via `getOrgStats(orgName)` server action.
  - Opens a beautiful popup modal summarizing that specific corporation's data:
    - **KPIs**: Volunteered Hours, Employees Joined, Events Attended, NGOs Engaged, Impacted Lives, and Avg Rating Given.
    - **Hours Monthly Trend Chart**: Displays a scalable bar chart of monthly hours volunteered by their team over the past 6 months.
    - **Engaged Events History**: Lists all events that this organization's members participated in.
      - **Global vs Personal/Corp badges**: Displays blue **"Global"** or green **"Personal/Corp"** tags next to the event name.
      - Shows total hours contributed by that organization's members to the event.
      - Displays the exact employee volunteer attendance count per event.

---

## 📊 8. Homepage Stats Reverted
* **Original Static Stats Restored**: Reverted the public homepage back to the original static counters (`100+` NGOs, `100k+` People Helped, `1,000+` Events Conducted).
* **Scope**: Keeps actual database metrics secure and visible only inside the private **Admin Control Center / Dashboards**.

---

## 📞 9. Curated Opportunities Bottom CTA Restored
* **Banner Restored**: Re-added the **"Don't see your occasion? We curate opportunities year-round."** CTA banner right under the infinite auto-scrolling opportunities carousel.
* **Direct Email Contact**: The **"Get Started →"** button now points directly to a pre-filled mail link:
  - **To**: `volunteering@kindera.co`
  - **CC**: `contactkindera@gmail.com`
  - Makes it super simple and friction-free for visitors to get in touch.

---

## 📈 10. Admin Impact Dashboard & CSR ROI
* **Server Action Aggregations**: Added `getAdminImpactStats()` to actions.js. It dynamically aggregates all attendance records to calculate total stats, events completed by month, and top engaged organizations by hours.
* **Premium Dashboard Client**:
  - Found under the new dashboard option **Impact Dashboard** in the Control Centre.
  - Displays top-level KPI cards (Total Volunteered Hours, Beneficiaries Impacted, NGO Partners, Corporate Partners).
  - **Completed Events Bar Chart**: An SVG-powered monthly bar chart representing completing events over the past 6 months.
  - **Top Engaged Organizations**: Displays ranks of corporate clients, total hours logged, and volunteer count with custom gradient progress bars representing volunteer share.
  - **Export PDF Report**: Integrated browser print stylesheets to easily print clean landscape CSR reports directly to paper or save as PDF.

---

## 🔐 11. Security Updates: JWT Secret Rotation
* **Local Rotation**: Updated `.env.local` to use a secure, randomly generated 64-character hexadecimal key for `JWT_SECRET`.
* **Verification**: Ensured token signing and validation algorithms work flawlessly with the new 256-bit cryptographically secure key.
* **Production Recommendation**: Please update the `JWT_SECRET` in **Vercel's Environment Variables** to match a new 64-character random key for production.

---

## 🛑 12. Event Capacity Enforcement
* **Server-side Checks**: Added logic to `registerForEvent` (guest signup) and `registerForEventLoggedIn` in `actions.js`. It queries the DB for all current registrations (with `pending` or `approved` status) and checks if the total meets the event's `capacity`.
* **Client-side Prevention**: 
  - Displays a clean **"{X} spots remaining"** badge in the event info sidebar.
  - Automatically changes to a red **"Event Full"** badge when capacity is reached.
  - For SPOC group bookings, the number of corporate employees (`org_member`) input is dynamically capped at the remaining spots left (`max={spotsLeft}`).
  - Disables the **"Complete Registration"** button and displays **"Event Fully Booked"** if no capacity is left.

---

## 🏆 13. Volunteer Attendance & Certificates
* **End-to-End Tracking**: Once a Corporate SPOC or Admin logs/saves attendance for an event on `/dashboard/attendance/[eventId]`, the volunteer hours are dynamically calculated and cached directly on `User.totalVolunteerHours`.
* **Dynamic Certificate Generation**:
  - Volunteers can go to their **[Volunteer Impact Dashboard](/dashboard/my-impact)**.
  - Completed events where they were marked as attended will show a new **"🏆 Certificate"** button.
  - Clicking this opens an elegant, high-fidelity **Certificate of Appreciation** modal.
  - Volunteers can click **"Print / Save PDF"** to print or download a landscape certificate. Dedicated print styles ensure only the certificate itself is exported, hiding all navigation bars and modal overlays.

---

## 🤝 14. Public NGO Partners Page (`/partners`)
* **No Authentication Required**: Removed the auth-gate so anyone (including potential corporate clients) can browse NGO partners.
* **Premium Search & Filter UI**:
  - Built a beautiful client interface at [/partners](/partners).
  - Search bar allows searching by NGO name, program description, or focus areas.
  - Focus Area quick-filter badges dynamically generated based on DB data.
  - Detailed cards with NGO names, locations, focus areas, descriptions, program checklists, impact summaries, and linkouts to their websites.
  - Added a link to "NGO Partners" in the public navbar (`HomePageHeader.js`).

---

## 🏢 15. Companies as Records
* **Admin-managed companies**: Only admins create, rename, archive and restore companies, and set any company's logo, at [/admin/companies](/admin/companies). Kindera staff (`employee`) cannot open that page or make those changes; they still see the company list where they need it (NGO Partners).
* **Registration against a company**: Admins register SPOCs and corporate employees (`org_member`) against a company instead of typing an organisation name.
* **Public signup**: The public signup page offers Volunteer and NGO only. Corporate accounts are created by admins.
* **Shared company dashboard**: All SPOCs of a company see one shared dashboard. Any of them can manage the company's events, registrations and attendance, and delete the company's internal events from the events history page (public events cannot be deleted there).
* **Internal events**: Internal events are visible only to the company that created them. Public events stay visible to everyone.
* **Corporate overview**: The admin corporate overview shows one row per company and lists every SPOC, including pending ones. Archived companies drop out of the overview.
* **Employee IDs in the Excel upload**: On Generate Logins → Excel Upload, an `ID`, `Employee ID` or `Emp ID` column becomes the login as `<company>-<ID>` (for Microsoft and ID 1001, `microsoft-1001`). The ID is lowercased, and characters other than letters, digits, `.`, `_` and `-` become `-`. Without an ID the login comes from the `Email`/`Username` column, otherwise it is generated. An ID that repeats in the sheet, or whose login already exists, fails that row only and is reported.
* **Email on the account**: Every user can add, change or remove their email on [/settings](/settings) ("Used for event updates and notifications"). Emails are stored lowercased, must look like `name@domain.tld`, and two accounts can never share one ("That email is already used by another account"). The Excel upload stores the `Email` column on each new account: an invalid address is ignored, and one already in use (or repeated in the sheet) is left off; the account is still created and the upload warns with a count. The guest event registration form stores a valid email, leaves off one that is already in use, and refuses a malformed one. The admin detailed attendance export now has separate **Volunteer Username** and **Volunteer Email** columns.

---

## 🤝 16. My NGOs (company-private NGO partners)
* **Public or company NGOs**: An NGO partner card with no company is a public partner, shown on `/ngo-partners` and `/partners` as before. A card with one or more companies is private to those companies: only that company's SPOCs and employees (and Kindera staff) can see it, and it never appears to anyone else.
* **Staff manage them** at [/admin/ngo-partners](/admin/ngo-partners). Each card shows its companies as chips, or "Public partner". A filter above the list narrows it to all partners, public partners, or one company. The add/edit form has a **Companies** checklist; leave it empty to keep the partner public. SPOCs cannot add or edit NGOs.
* **Import from Excel**: Staff tick the companies (none = public partners), choose an `.xlsx` file and import. Columns: `name`, `description`, `focusAreas`, `programs`, `impact`, `registeredOffice`, `location`, `website` (header case does not matter; `name` and `description` are required; separate several programs with semicolons; up to 500 rows). The result reads "Created N, skipped M" and lists each skipped row by its Excel row number with the reason.
* **Generate login**: Each card has a **Generate login** button. A dialog then shows the username and a random password with copy buttons; the password is shown once. Afterwards the card shows "Login: <username>". An NGO with a login linked to a company card can create events for that card's companies only; the event is visible only to that company.
* **My NGOs page**: SPOCs and employees (`org_spoc`, `org_member`) get a **My NGOs** link in the navbar, opening [/dashboard/my-ngos](/dashboard/my-ngos): read-only cards for the company's NGOs, each with an "N upcoming events" badge. When the company has none: "Your company has no NGOs yet. Kindera adds them for you — contact your Kindera team."

## ✉️ 17. Email verification and password reset
* **Verify email**: In **Settings → Email**, saving a new address sends a "Verify your email" link; the card shows **Verified** or **Not verified** with a **Send verification link** button. Changing the email clears verification.
* **Forgot password**: The login page has a **Forgot password?** link ([/forgot-password](/forgot-password)). Entering a username or email sends a reset link to the account's **verified** email; the link opens [/reset-password](/reset-password), works once and expires in 30 minutes. The page always shows the same message, so it does not reveal which accounts exist.
* **Limits**: 3 emails of each kind per account per hour; pending and rejected accounts can't reset by email.
* **Setup**: Needs a Resend account, DNS records on kindera.co (GoDaddy) and three env vars. See [docs/EMAIL_SETUP.md](EMAIL_SETUP.md). Without them nothing is sent; in local development the links are printed in the terminal.
* **Expired sessions**: If an account is deleted while someone is still signed in to it, their next page load takes them to the login form and clears the old sign-in, instead of looping between pages on a blank screen. Pages send visitors to login with `redirectToLogin()` from `src/lib/auth.js`; the middleware clears the cookie on `/login?session=expired`.

---

## 🤝 18. Event host on NGO events
* Events an NGO creates show **"Hosted by {NGO name}"** under the title wherever upcoming events are listed: the homepage, `/home`, `/events` and the dashboard. Events created by admins, employees or companies show no host line.
* The name is the NGO's organisation name (`User.ngoName`), falling back to the account name. If the NGO account is deleted, the line disappears.
* `getHomeEvents`, `getEvents` and `getEventById` return it as `host`, worked out once on the server by `ngoHostName()` in `src/lib/eventHost.js`. Pages render it with the shared `EventHost` component.

---

## 🎨 19. One look across the product pages
* Every signed-in page uses the same header (`PageHeader` / `PageTitle` in `src/components/PageHeader.js`): an Inter title, an optional one-line description and the page's actions on the right. Category labels above titles are gone.
* Pages share one width (`PAGE_WIDTH`, 6xl); single-column forms such as Create Event and Settings use `FORM_WIDTH` (2xl).
* Status chips come from one component: `StatusBadge` for approval, event and attendance states, and `Badge` (`src/components/ui/badge.jsx`) with five tones for everything else.
* Off-palette purple and blue accents were moved onto the brand greens or the data colours, and primary buttons all use the standard brand button.
* Every route now has a loading skeleton shaped like its page (`PageSkeleton` in `src/components/SkeletonPulse.js`).

---

## 👤 20. Full user profiles for admins
* **Everything stored, in one place**: On [/admin/users](/admin/users), clicking a person opens their full profile. It covers contact (email with Verified / Not verified, mobile, and for NGOs and company SPOCs the contact person and their phone; emails and phone numbers are clickable), account (name, username, role, joined, last updated, and for company members the SPOC who created the login), organisation (company, NGO name and NGO ID, or employer), activity (volunteer hours, events attended, registrations), why they registered, event registrations with dates, and for NGOs their uploaded documents and 12A/80G/FCRA. Empty slots read "Not added".
* **Table**: An Email column shows each address or "Not added". A role filter covers every role, including Kindera employees, with counts. Search matches name, username, email, mobile, NGO ID and organisation.
* **Export CSV**: Exports every stored field except the password for the people in the current view.
* **Contact details in Settings**: Everyone can set their mobile number on [/settings](/settings). NGOs and company SPOCs also name the contact person who represents them, with that person's phone, and volunteers can set their employer. Phone numbers must have 7 to 15 digits.
* **Sign-up reason is saved**: The answer to "Why are you registering?" on public sign-up used to be discarded. It is now stored and shown to admins. Accounts created before this change have no saved reason.

---

## 🔗 21. Documents, uploads, links and pictures (December 2026)
* **Documents open**: PDFs uploaded by NGOs or sent in chat open in the browser under their own name; Word files download with the right name. They were stored without a file type, so browsers saved something nothing could open. `/api/file` serves the same stored file with its type, so files uploaded earlier work too. It needs a login and only reads Kindera's own storage.
* **Uploads**: the limit is 4 MB, the most the hosting accepts with room to spare, and a file over it is explained. Photos over the limit are made smaller automatically.
* **Homepage gallery and event pictures**: adding a gallery photo works again, and an event picture over 1 MB no longer stops the event from being created. Event pictures are now stored with the other uploads.
* **Registering without an account**: the form on a public event's page works again. It creates a volunteer account that waits for admin approval, together with the request to join.
* **Already registered**: opening an event you have joined shows your status instead of an empty form. A SPOC goes back to Events after registering, a member or volunteer to My Impact.
* **Links**: signed-out visitors who choose "Events" on the home page are asked to log in and then taken to the events, and login returns you to the page that sent you there. "NGO Partners" in the staff menu opens the page where partners are managed, and the menu lights up the section a page belongs to. Partner websites typed without https:// open properly.
* **Exports**: Export on [/dashboard/team](/dashboard/team) downloads the members in view as a CSV, and the Directory's Year list always starts with the current year.
* **Admins**: Generate Logins asks for the company when none was chosen, and Mark Attendance has a card on the dashboard. The latest event to start is at the top, and saving returns to the list.
* **NGO reports**: only admins and the NGO that sent a report can open [/reports](/reports), read it or submit one. The server refuses everyone else.
* **One record of who is signed in**: the menus, the Login button and the pages all follow the sign-in cookie. Links to the login page use `LoginLink`.
* **Logo on every page**: signed-out visitors get a bar with the Kindera logo, linking home, on every page.
* **Pictures**: Edit at [/admin/companies](/admin/companies) opens one form for the name and the picture. A company's or NGO's picture comes from its own record each time (`src/lib/pictures.js`) and shows in the menu, chat, Corporate Overview, Directory, NGO Documents, Manage Users, the impact page and "Hosted by" on events.
* **Messages on phones**: shows either the contact list or the conversation, with a way back.

---

## 🚀 Verification
- [x] Ran `npm run build` locally — **successfully compiled** with no errors.
- [x] Committed changes locally to main branch.

