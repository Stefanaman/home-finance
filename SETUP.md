# Setting up Home finance

About 20 minutes, once. You need the Google account that will own the data sheet.
Nothing personal is ever stored in this repository: it only holds the app's code.

## 1. Publish the app on GitHub Pages (2 minutes)

GitHub Pages is free only for public repositories. The repository holds code only, so making it public is safe.

1. Open the repository's **Settings → General**, scroll to **Danger Zone → Change repository visibility**, and choose **Public**.
2. Open **Settings → Pages**. Under **Build and deployment**, pick **Deploy from a branch**, branch **main**, folder **/ (root)**, and press **Save**.
3. After a minute the app is live at **https://stefanaman.github.io/home-finance/**. Opening it now shows the demo option; sign-in comes after step 2.

## 2. Create the Google sign-in (about 15 minutes)

1. Go to <https://console.cloud.google.com/> and sign in with your Google account.
2. Click the project picker at the top, then **New project**. Name it `Home finance` and press **Create**. Make sure it is selected.
3. Open <https://console.cloud.google.com/apis/library/sheets.googleapis.com> and press **Enable** (the Google Sheets API).
4. Open <https://console.cloud.google.com/auth/overview> (Google Auth Platform) and press **Get started**:
   - App name: `Home finance`. User support email: your address.
   - Audience: **External**.
   - Contact email: your address. Agree to the policy and press **Create**.
5. Go to **Audience**. Leave the publishing status as **Testing**. Under **Test users** press **Add users** and add both of your Google addresses (yours and Imogen's). Only these two accounts will be able to sign in.
6. Go to **Data access → Add or remove scopes**, tick **…/auth/spreadsheets** (search for "Sheets"), press **Update**, then **Save**.
7. Go to **Clients → Create client**:
   - Application type: **Web application**. Name: `Home finance web`.
   - **Authorised JavaScript origins → Add URI**: `https://stefanaman.github.io`
   - Leave redirect URIs empty and press **Create**.
8. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`). It is not a secret, so you can paste it straight into the chat, and it gets added to `js/config.js`.

## 3. First sign-in and the data sheet

1. Open the app and press **Sign in with Google**.
2. Google shows **"Google hasn't verified this app"**. That is expected for an app only the two of you use. Press **Continue**, then allow access to Google Sheets.
3. Press **Create a new data sheet**. A sheet called *Home finance data* appears in your Google Drive. You can move it into a shared folder.
4. In Google Drive, **share the sheet with Imogen as an Editor**.
5. In the app, go to **Settings → Copy set-up link for the other phone** and send that link to Imogen. When she opens it and signs in, her app uses the same sheet.

## 4. Install it

- **Android (Chrome):** open the app, tap **⋮ → Add to home screen → Install**.
- **Windows (Chrome or Edge):** open the app, click the install icon at the right of the address bar (or **⋮ → Cast, save and share → Install page as app**). It gets its own window, Start menu entry and optional desktop shortcut.

Then, on each device, **Settings → Fingerprint lock** turns on the fingerprint, face or Windows Hello check when the app opens.

## 5. Connect the documents folder (about 5 minutes)

The Documents section needs one more Google switch. Do this once, signed in as the account that owns the Google Cloud project.

1. Open <https://console.cloud.google.com/apis/library/drive.googleapis.com>, check the project at the top is `Home finance`, and press **Enable** (the Google Drive API).
2. In **Google Auth Platform → Data access → Add or remove scopes**, tick **…/auth/drive.readonly** and **…/auth/drive.file**, press **Update**, then **Save**. Leave the publishing status as **Testing**.
3. In the app, go to **Records → Documents → Connect Google Drive**. Google asks for approval again: tick every box.
4. Paste the link to your documents folder, or type its name and pick it.
5. On the other phone, open **Records → Documents → Connect Google Drive**. The folder is already known. That Google account needs to be an **Editor** of the folder to add scans.

What this allows: the app can read any file in your Drive, and can add files. Google only lets it change or delete files it added itself. The app only ever looks in the folder you choose.

## Good to know

- Google sign-in lasts an hour at a time. When it runs out the app keeps showing your figures and a **Sign in** bar; one tap renews it.
- Important numbers and documents are never saved on the device. They load from Google each time.
- You can open and edit the sheet directly. Keep the first row of each tab (the column names) as it is.
