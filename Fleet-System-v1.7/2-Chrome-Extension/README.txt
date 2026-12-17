FLEET PERMIT TRACKER - MOI HELPER (Chrome extension)
=====================================================
Works on: https://fees2.moi.gov.qa/ (traffic violation inquiry)

INSTALL (2 minutes)
1. RIGHT-CLICK the zip > Extract All (do not load the .zip itself; Chrome cannot load a zip).
2. Open the extracted folder. You must see manifest.json directly inside it. If you only see another
   folder, open that one.
3. In Chrome open  chrome://extensions
4. Turn on "Developer mode" (top right).
5. Click "Load unpacked" and select the folder that contains manifest.json, then press Select Folder.
6. Pin the extension (puzzle icon) if you want quick access.

If Chrome shows an error, it names the problem in red on the extension card. Send me that text.

LOAD YOUR VEHICLES
1. In the Fleet Permit Tracker: Database > Export > "This database - JSON backup" > Copy.
2. Click the extension icon, paste into the box and press "Load pasted data".
   (Or choose a .json file such as fleet-data-backup.json from the project zip.)
   Data stays inside Chrome on this computer. Owner ID numbers are never read or stored.

OWNER ID NUMBERS (for "Fill ID number")
- Click the extension icon > "Owner ID numbers" > paste owner-ids.json (or choose the file) > Load owner IDs.
- IDs are stored only inside Chrome on this computer. Keep owner-ids.json private.

USE
1. Open the MOI violation inquiry page. A small "Fleet Permit Tracker" panel appears at the bottom left.
2. Identify: type a plate number in the search, or run a search. If the plate is in your fleet, the panel shows
   the vehicle, owner, profile and permit status (Expired / N days to expire / Valid).
3. Fill: pick a vehicle in the panel and press "Fill plate number". It opens the vehicle-number tab and fills
   the plate number. Then choose the plate type / letters if needed and press the site's search button.
   If the field cannot be found, the plate is copied so you can paste it.

CHECK DATA AGAINST THE SITE
- The panel compares the permit expiry date with an expiry date shown on the MOI page, when the page shows one.
- The site is treated as correct. If the dates differ you see "Mismatch" with both dates and a "Use site date" button.
- You can also type the date you see on the site and press Compare.
- Accepted changes are listed under "Pending tracker updates". Press "Copy changes for tracker", then in the tracker open
  Database > Apply site changes and paste. The tracker updates the matching vehicles.

NOTES
- Built from the page's visible labels. If MOI changes the page, field detection may need a small update.
- The extension does not press search, pay, or send anything on your behalf.
- Update data any time by importing a new .json file.

SHARED FOLDER (both databases in one folder)
- Make one folder, for example "Fleet Data".
- Tracker: Database > "Save to shared folder..." and choose that folder. It writes tracker-database.json.
  (If the page is not allowed to write to folders, the data is copied instead: paste it into a file named
  tracker-database.json in that folder.)
- Extension: click the icon > "Open shared folder page" > Choose folder > the same folder. It reads
  tracker-database.json (vehicles, owner IDs) and writes helper-database.json (the dates it saw on the MOI site).
  Press "Sync now" any time.
- Tracker: Data check > Import helper data > Choose shared folder. Mismatches are listed; the MOI date is the real one.
- The helper only knows dates for plates you have searched on the MOI page. Others show "Not checked".
- tracker-database.json contains owner ID numbers. Keep the folder private.
