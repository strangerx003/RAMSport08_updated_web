# 11 — User Manual

This manual describes how to use RAMSport as it exists in this build. Screens are described by
purpose rather than pixel layout, because the UI is responsive.

---

## 1. Getting started

### 1.1 Sign in

1. Open the application URL.
2. Enter your **username** and **password**, or choose **Continue with Google** /
   **Continue with Microsoft** if your administrator approved your email.
3. After sign-in you land on the **Dashboard**.

If your OAuth email is not approved, you are taken to an **Access denied** page. Ask your
administrator for an invitation, or use the contact form.

> Each new browser tab starts at the login screen. This is intentional.

### 1.2 Cloud storage

RAMSport stores project files in **your own Google Drive or Microsoft OneDrive** when a storage
provider is connected for your account. The Files page opens straight to the file manager and no
longer shows a connection prompt.

Your files stay in your drive. The application server keeps only account metadata and encrypted
access tokens.

---

## 2. The workspace

### 2.1 Navigation

The left navigation contains:

- **Dashboard** — overview and storage status.
- **Data Register** — component baseline.
- **RBD** — reliability block diagrams.
- **FTA** — fault trees.
- **Weibull Analysis** — life data.
- **RAM Prediction** — MIL-HDBK-217F.
- **FMECA** — risk and criticality.
- **LCC — Preventive** and **LCC — Corrective** — life-cycle cost.
- **Spare Parts** — stock recommendations.
- **RCIL** / **SCIL** — under development.
- **Profile** — your name and avatar.
- **Admin** — only for administrators.

### 2.2 Theme and profile

Use the theme control in the shell to switch light/dark. Open the profile menu to edit your display
name or avatar.

---

## 3. Projects and files

A **project** is a folder. Everything for one system lives inside it.

### 3.1 Create a project

1. Open **Files** (or the open/save dialog in any module).
2. Choose **New → Project**.
3. Enter a name. Names must be unique within their folder.

### 3.2 Create folders and documents

- **New → Folder** creates a sub-folder.
- **New → Document** creates a typed document (Data Register, RBD, FTA, …).
- The extension is chosen for you and determines which workbench opens it.

### 3.3 Browse and search

- Use the breadcrumb to move up.
- Use back/forward to retrace navigation.
- Use search to find a file anywhere in the project.
- Switch between **details** and **grid** views.
- Sort by name, size or date.

### 3.4 Rename and delete

- Select an item and choose **Rename**, or press `F2`.
- Choose **Delete**, or press `Delete`.
- Multi-select with `Ctrl`/`Shift` to delete several items.
- Renaming to an existing sibling name is rejected.

### 3.5 Import components from CSV

In the Data Register, use **Import CSV**. The file should have a header row matching the register
columns (tag, description, system, qty, lambda, mttr, mission, criticality, status). Rows are
validated before import.

### 3.6 Keyboard shortcuts

| Key | Action |
|---|---|
| `F2` | Rename selected item |
| `Delete` | Delete selected item(s) |
| `Enter` | Open selected item |
| `Esc` | Cancel edit / close dialog |
| `Ctrl`/`Shift` + click | Multi-select |

---

## 4. Data Register

The Data Register is the **single source of components** for every module.

1. Open or create a `.dreg` document inside your project.
2. Add rows or import a CSV.
3. Fill in tag, description, system, quantity, failure rate (λ), MTTR, mission time, criticality
   and status.
4. The grid autosaves. You can also save explicitly.

Every analysis module resolves this register automatically. If no register exists, the module uses
a built-in starter set so you can begin immediately.

**Tip:** keep one register per project and place it in a `Data Register` folder for the most
predictable resolution.

---

## 5. Analysis modules

### 5.1 RBD

1. Open or create a `.rbd` document.
2. Add blocks from the left catalogue: drag a card onto the canvas, or click it.
   Data Register assets have a blue rail; reusable groups have a purple rail.
3. Connect blocks by dragging from one connection dot to another.
4. Link blocks to Data Register assets to inherit λ and MTTR.
5. Set redundancy (`r` of `n`) where needed.
6. Select blocks with a click, Ctrl/Cmd-click to add or remove one, or drag a marquee
   around several. Click empty canvas to clear the selection; `Delete` removes it.
7. Use **Select** and **Pan** to switch between selecting and moving the canvas.
   Ctrl/Cmd+Z and Ctrl/Cmd+Y undo and redo up to 60 steps.
8. With two or more blocks selected, choose **Name group** to create a reusable group.
   Groups are numbered `GRP-001`, `GRP-002`, … and appear in the catalogue.
9. Read the system KPIs in the header.
10. Save, then export.

### 5.2 FTA

1. Open or create a `.fta` document.
2. Add the top event, intermediate events and basic events.
3. Add gates (AND, OR, …).
4. Enter failure rates and mission time for basic events.
5. Read the top-event probability.
6. Save and export.

### 5.3 Weibull Analysis

1. Open or create a `.wbl` document.
2. Enter time and quantity for each data point.
3. Mark suspended items (removed without failure).
4. Choose **MRR**, **MLE** or **WeiBayes**.
5. For MRR, choose the regression direction.
6. Set the confidence level.
7. Read β, η, B-lives, MTTF and the probability plot.
8. Save and export.

Confidence intervals are approximate and labelled as such.

### 5.4 RAM Prediction (MIL-HDBK-217F)

1. Open or create a `.217f` document.
2. Add parts and choose a model.
3. Enter stress, temperature, environment, quality and quantity.
4. Review the factor breakdown.
5. Read the total failure rate and MTBF.
6. Save and export.

### 5.5 FMECA

1. Open or create a `.fmeca` document.
2. Items are seeded from the Data Register.
3. For each item, add failure modes.
4. Set severity and frequency (EN 50126), or use MIL-STD-1629A criticality mode.
5. Add mitigations and remarks.
6. Review the risk matrix and worst risk.
7. Save and export.

### 5.6 LCC (Preventive / Corrective)

1. Open or create a `.lccpm` or `.lcccm` document.
2. Review the assets imported from the register.
3. Set task intervals, labour/material costs, discount rate, escalation and horizon.
4. Choose a reporting period.
5. Review cost by stage and category.
6. Save and export.

### 5.7 Spare Parts

1. Open or create a `.spares` document.
2. Review demand rates from the register.
3. Set lead time, review period and target service level.
4. Read the recommended stock and expected backorders.
5. Save and export.

---

## 6. Saving and exporting

### 6.1 Save

- Use **Save** in a module to open the save dialog.
- Choose the project folder and file name.
- The correct extension is added automatically.
- Re-saving updates the existing document.
- Saves are debounced; the status indicator confirms completion.

### 6.2 Export

1. Choose **Export** in a module.
2. Select a format: **PDF, DOCX, XLSX, PPTX, CSV** or **image**.
3. Review the preview and options.
4. Download the file.

Exports include inputs, results and method notes so a reviewer can reproduce the work.

---

## 7. Profile

1. Open **Profile**.
2. Set a display name.
3. Choose an avatar preset or upload a photo.
4. Save. Remove the photo with **Delete photo**.

---

## 8. Administration

Administrators see an **Admin** section.

### 8.1 Create a password account

1. Open **Admin → Users**.
2. Enter a username and a password of **12–128 characters**.
3. Create. The account is role `user`.

### 8.2 Delete an account

Select the account and delete it. Its profile, save locations and audit records are removed. Files
already in the user's drive are not deleted.

### 8.3 Invite an OAuth user

1. Open **Admin → Subscribers**.
2. Enter the email address (and provider if required).
3. Send the invitation.
4. The user signs in with that same Google/Microsoft address.

### 8.4 Revoke access

Revoke the subscriber. Future OAuth sign-ins are denied.

### 8.5 Enquiries

Open **Admin → Enquiries** to read contact-form submissions.

---

## 9. Troubleshooting

| Problem | Cause | What to do |
|---|---|---|
| "Connect Google Drive or OneDrive before saving project files" | No storage provider connected | Ask your administrator to connect the storage provider |
| Cannot sign in | Wrong credentials, or account disabled | Check with your administrator |
| OAuth says access denied | Email not invited/approved | Ask for an invitation |
| "A file or folder with that name already exists" | Duplicate sibling name | Choose another name |
| Document opens empty | Wrong extension or unsupported file | Check the file type |
| Export is blank | Nothing calculated yet | Enter inputs and recalculate |
| Signed out unexpectedly | 8-hour session expiry | Sign in again |
| Invitation email missing | Mail not configured | Ask the administrator to resend |

---

## 10. Good practice

- Keep one Data Register per project and update it before analysis.
- Name documents by system and revision (e.g. `Pump-Skid-RBD-RevB.rbd`).
- Save before exporting.
- Export a PDF alongside the editable JSON for review records.
- Record assumptions in the FMECA remarks and RBD notes.
- Back up your Google Drive/OneDrive folder — the application server does not hold your files.
