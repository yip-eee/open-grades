# Installing Open Grades without the App Store

You don't need the $99/year Apple Developer Program to run Open Grades on your own phone. This page covers four ways, best first.

| Way | Cost | Needs a computer | Lasts | Widgets + Live Activity | Risk |
| --- | --- | --- | --- | --- | --- |
| **A. SideStore** (free Apple ID) | Free | Once, to set up | 7 days, refreshes itself on the phone | Yes | Low |
| **B. Xcode on your Mac** (free Apple ID) | Free | Every 7 days | 7 days | Yes | None |
| **C. wsfteam.xyz** (shared certificates) | Free or a few $ | No | Until Apple revokes the certificate | Probably not | Medium to high |
| **D. Android .apk** | Free | No | Forever | Yes | None |

What a free Apple ID can't do: push notifications. The free iPhone build (`FREE_SIGNING=1`) leaves them out, so the nudge server can't wake the app; grade checks still run on iOS's normal background refresh, and local grade alerts, widgets and the class countdown all work. (iPhone pushes need a paid account anyway, for the APNs key.)

## Get the files

The **Sideload builds** workflow makes both files for you, on GitHub's computers.

1. Open the repo on GitHub > **Actions** > **Sideload builds** > **Run workflow** (pick `both`, `ios` or `android`).
2. Wait about 20 to 40 minutes.
3. Open the finished run, scroll to **Artifacts**, and download:
   - `OpenGrades-ios-unsigned-ipa` (a .zip holding `OpenGrades-unsigned.ipa`)
   - `OpenGrades-android-apk` (a .zip holding `OpenGrades.apk`)

You must be signed in to GitHub to download artifacts. They're kept for 30 days.

## A. SideStore (recommended for iPhone)

SideStore signs apps with your own free Apple ID, on the phone, and re-signs them every few days by itself, so after setup you never need the computer again (unless you erase the phone or SideStore itself lapses). It's open source: [sidestore.io](https://sidestore.io).

One-time setup (iPhone on iOS 15 or newer, with a passcode):

1. On the iPhone, install **LocalDevVPN** from the App Store, open it, tap **Connect** and allow the VPN. (It's a local loopback VPN; your traffic doesn't leave the phone through it.)
2. On your Mac, install **[iloader](https://github.com/nab138/iloader)** (open source). Plug in the iPhone by cable and tap **Trust**.
3. In iloader, sign in with your Apple ID (approve the sign-in on the phone and type the code), then install **SideStore (Stable)**.
4. On the iPhone: **Settings > General > VPN & Device Management** > trust your Apple ID. Then **Settings > Privacy & Security > Developer Mode** > on, and restart.
5. Connect LocalDevVPN, open SideStore, allow local network and notifications, and sign in with your Apple ID in SideStore's settings.

Install Open Grades:

6. AirDrop or save `OpenGrades-unsigned.ipa` to the iPhone's Files app.
7. In SideStore: **My Apps > +** > pick the .ipa. If it asks about the App Group or extensions, keep them.
8. Long-press the home screen > **+** to add the Grades, Next class, GPA and Recently graded widgets.

Keep in mind:

- A free Apple ID can have **3 sideloaded apps at once, SideStore included**, and register 10 app IDs a week. The widget extension may take a slot of its own, so Open Grades can use 2 of the 3.
- Apps last 7 days. SideStore refreshes them in the background when LocalDevVPN is connected; open SideStore now and then to be safe. A lapsed app won't open, but your data is still there after a refresh.
- To update, install the new .ipa over the old one the same way.

## B. Xcode on your Mac

Fully Apple's own path and nothing third-party, but you plug in (or be on the same Wi-Fi) every 7 days.

1. Install Xcode from the Mac App Store and open it once. **Xcode > Settings > Accounts > +** > sign in with your Apple ID. That creates a free "Personal Team".
2. On the iPhone: **Settings > Privacy & Security > Developer Mode** > on, restart. Plug it in and tap **Trust**.
3. In the repo:
   ```bash
   cd app
   npm ci
   FREE_SIGNING=1 npx expo prebuild --platform ios --clean
   open ios/OpenGrades.xcworkspace
   ```
4. In Xcode, select the **OpenGrades** project > for each target, **OpenGrades** and **ExpoWidgetsTarget**: **Signing & Capabilities** > tick **Automatically manage signing** > **Team** = your Personal Team. If Xcode says a bundle ID or the App Group is taken, add a suffix to it in both targets and in the App Groups list (e.g. `.nitish`) and keep them matching.
5. **Product > Scheme > Edit Scheme > Run > Build Configuration = Release** (so the app runs without your Mac's dev server).
6. Pick your iPhone at the top and press **Run** (▶).
7. On the iPhone: **Settings > General > VPN & Device Management** > trust your developer profile, then open the app.

Every 7 days, open the workspace and press Run again. Don't re-run `prebuild --clean` unless the app's config changed, because it resets the signing team.

## C. wsfteam.xyz (what it is, and why it's last)

wsfteam.xyz is a guide site run by a Discord group ("WSF"). The method it teaches:

- **Shared certificates.** Instead of your own Apple ID, apps are signed with a company "enterprise" certificate that's been passed around (free ones) or resold (its linked store sells "cheap certificates"). Apple only allows enterprise certificates for a company's own employees, so it revokes these when it finds them, and every app signed with one stops opening at once.
- **An "anti-revoke" DNS profile.** To slow that down, you install a configuration profile that routes the phone's DNS through their servers and blocks Apple's certificate-check servers. That means a group of strangers sees every site and service your phone looks up, and their own guide notes it breaks VPNs and some apps.
- **A signer app** (their "Portal" app, or Feather / ESign) that you install from their Discord, which signs .ipa files on the phone.

Why I don't recommend it for Open Grades:

- The app holds your school portal password and your grades. Running it under a certificate from unknown people, with their DNS filter on your phone and a signing app from a Discord link, is a lot of trust for no gain over SideStore, which is free and doesn't need any of it.
- Shared certificates usually can't register Open Grades' App Group, so the **widgets will probably show nothing** (the app itself and the Live Activity may still work).
- It can stop working any day, and you won't get warning.

If you still want to try it: use the same `OpenGrades-unsigned.ipa`, sign it on the phone with Feather (open source) rather than a website signer, and never type your Apple ID password into anything from that site. Remove the DNS profile (**Settings > General > VPN & Device Management**) if you stop using it.

## D. Android

1. Download `OpenGrades.apk` (from the workflow above) on the phone, or copy it over.
2. Tap it. Android asks to allow installs from that app (Chrome or Files): allow it, then **Install**.
3. Updates install over the top with the same steps; your data stays.

The .apk is signed with React Native's standard debug key, so it isn't meant for the Play Store, but it's fine for your own phone. It's built for 64-bit ARM phones, which is every Android phone from about 2017 on.
