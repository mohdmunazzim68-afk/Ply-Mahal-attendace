# Ply Mahal Bareilly – Attendance App

A web app (PWA) that installs like an app on phones and uses a wide layout on desktop.

## Getting started
1. Install Node.js 22 or later (the database library does not run on older versions).
2. Open a terminal in the project folder:
   ```
   npm install
   npm start
   ```
3. Open `http://localhost:3000` in a browser. The first visit shows the form to create the **Owner account**.
4. Sign in as the Owner and use Team Management to add HR, Managers and Employees. Set up departments, shifts and offices (GPS) from the menu.

## Interface
- **Desktop:** web layout with a left sidebar. Use the **Web / Mobile** switch at the top to preview the mobile layout.
- **Mobile:** five buttons at the bottom: Home, Logs, Celebrations, Leaves, More.

## Using it on phones (required)
The camera (selfie) and GPS work only over **HTTPS** (localhost is the exception). Host the server on an HTTPS domain
(Render, Railway, or a VPS with Nginx/Caddy), open the site in Chrome and choose "Add to Home screen".

## Data on the server
### Free and permanent: Turso (required on Render)
1. Create a free account at https://turso.tech and create **two databases**, for example `plymahal` and `plymahal-selfies`.
2. For each database, copy its URL (starts with `libsql://`) and create an auth token with read and write access.
3. In Render > your service > **Environment**, add:

| Key | Value |
| --- | --- |
| `TURSO_DATABASE_URL` | URL of `plymahal` |
| `TURSO_AUTH_TOKEN` | token of `plymahal` |
| `SELFIE_DATABASE_URL` | URL of `plymahal-selfies` |
| `SELFIE_AUTH_TOKEN` | token of `plymahal-selfies` |

Never put tokens in GitHub. On Render the app does not start without these four values.

Selfies are kept for 365 days and capped at 4 GB (`SELFIE_KEEP_DAYS`, `SELFIE_MAX_MB`). Attendance records are not deleted by this.

### Your own computer or server
Without the four values, data is stored in the `data/` folder (change with `DATA_DIR`). Keep it on a persistent disk and back it up.

Port: `PORT` environment variable (default 3000).

## Rules applied by the app
- Roles: there is one Owner, who can create any number of HR and Manager accounts. HR and Managers can create employees and departments and edit records, but cannot create HR or Manager accounts.
- Weekly off: Thursday (configurable in Settings). Leave: 1 day of CL + PL combined per month, reset monthly. HWP (Half Day Without Pay) has no limit.
- Breaks: employees can punch out and punch in again (up to 6 times a day). Working hours are the total of in-office sessions. Late arrival is based on the first punch in, and overtime on the last punch out.
- Late: arriving after shift start plus the 15 minute grace period is late. Every 3rd late arrival marks that day as a Half Day. HR, a Manager or the Owner can correct a day or waive the late mark from Attendance > Edit.
- Day status: work of at least the full day minimum (default 8 hours) is Present, at least the half day minimum (4.5 hours) is Half Day, and less is Absent. These are set per shift.
- Salary = Monthly salary / days in the month x Payable days (Present = 1, Half Day = 0.5, PL/CL = 1, Weekly Off = 1).
- Pay slips: employees request one or more months (one slip per month) and download the PDF after approval. The current month is available once it ends.
- Attendance Muster Roll (Excel): Attendance > Muster Roll > Download.
- Every change is recorded in the Audit Log.

## Notes
- Removing a member first deactivates the account. The Owner can then use Delete Permanently, which erases the account and all of its records.
- All dates and times are in IST (Asia/Kolkata), whatever the server timezone.
- If someone forgets their password, the Owner or HR can generate a new one from Team Management > Login ID.
