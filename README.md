# Diamond Stop Back Office (prototype)

A back office for one convenience store, drawn in IBM's Carbon design (White theme).
All figures are invented. Nothing here reads or writes real store data.

## What is here

- `prototype/back-office.html` is the whole interface: sections, sample data and the rules that link them.
- `prototype/carbon-kit.js` is IBM's real Carbon code, bundled into one script: the web components, the charts, the icons and the White theme values. It is generated; do not edit it by hand.
- `kit/` builds that script. To update Carbon or add a component: `cd kit && npm install && npm run build`. Needs Node.js; the Mac app build does not. If Node.js is not installed, a copy can live in `kit/.node` (ignored by git): run `PATH="$PWD/.node/bin:$PATH" npm run build` from `kit/`.
- `Sources/BackOffice/BackOfficeApp.swift` is the Mac app. It shows that page in a window and adds a menu bar, shortcuts, printing and saving.
- `Resources/fonts` holds IBM Plex Sans (SIL Open Font License, see `LICENSE.txt` there), so the app works offline.

## Real figures (this Mac only)

`tools/reports_to_backoffice.py` copies the store's real figures out of the Reports app into `~/Library/Application Support/DiamondStopBackOffice/real-data.json`. It copies Reports' files to a temporary folder, reads only the copies and deletes them; Reports never changes. In the Mac app, the Data menu switches between Sample data and Real data. Edits in Real mode go to `real-working.json`; Data, Discard my changes starts again from the converted copy. Real data files are never committed.

## Made-up situations

The sample data carries thirteen situations from June to November 2026 where a figure has to be edited: a pay advance nobody wrote down, a drive-off, lottery rung wrong three different ways, a miscounted deposit, a mistyped tank reading, a load entered from the driver's ticket, a charge on the wrong account, a returned check, a short-shipped invoice, a payment entered on the wrong day and a payment entered twice. The Review section lists them, explains each one and links to where it is fixed. A line clears by itself when the figures agree again.

## Build the Mac app

On a Mac with Xcode or the Swift toolchain (macOS 14 or later):

    ./scripts/build-app.sh
    open "build/Diamond Stop Back Office.app"

The Swift code was written on Linux and has not been compiled yet. If the build stops, the error will be in `BackOfficeApp.swift`.

## In the Mac app

- Command-1 to Command-9 jump to the first nine sections; the Go menu lists all of them.
- Command-N opens the main entry for the section you are in. Command-F goes to search. Command-P prints the current screen, or saves it as a PDF.
- Custom reports, Export: saves the report as CSV or PDF through the Mac save panel. In a browser, export needs the Mac app.
- Transactions, Import: reads one day of receipts from a CSV with the columns time, receipt, cashier, paid by, account and total. They replace the made-up sample for that day. `prototype/sample-receipts.csv` is an example.
- Entries are saved to `~/Library/Application Support/DiamondStopBackOffice/prototype-data.json`. "Reset sample data" in the sidebar deletes that file.
