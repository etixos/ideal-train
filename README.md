# Diamond Stop Back Office (prototype)

A back office for one convenience store, drawn in IBM's Carbon design (White theme).
All figures are invented. Nothing here reads or writes real store data.

## What is here

- `prototype/back-office.html` is the whole interface: sections, sample data and the rules that link them.
- `Sources/BackOffice/BackOfficeApp.swift` is the Mac app. It shows that page in a window and adds a menu bar, shortcuts, printing and saving.
- `Resources/fonts` holds IBM Plex Sans (SIL Open Font License, see `LICENSE.txt` there), so the app works offline.

## Build the Mac app

On a Mac with Xcode or the Swift toolchain (macOS 14 or later):

    ./scripts/build-app.sh
    open "build/Diamond Stop Back Office.app"

The Swift code was written on Linux and has not been compiled yet. If the build stops, the error will be in `BackOfficeApp.swift`.

## In the Mac app

- Command-1 to Command-9 jump to the first nine sections; the Go menu lists all of them.
- Command-N opens the main entry for the section you are in. Command-F goes to search. Command-P prints the current screen, or saves it as a PDF.
- Entries are saved to `~/Library/Application Support/DiamondStopBackOffice/prototype-data.json`. "Reset sample data" in the sidebar deletes that file.
