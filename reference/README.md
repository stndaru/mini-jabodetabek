# Schedule reference — offline PDF fallback

The timetable is normally built from the KCI public API
(`scripts/build-timetable.ts`). That API is rate-limited and occasionally hangs.
This folder is the **offline fallback**: the official KAI Commuter PDF transcribed
verbatim, which `scripts/build-timetable-pdf.ts` bakes straight into
`src/data/timetable.json` with no network.

> Source PDF: **Jadwal Commuter Line Jabodetabek — Februari 2026** (KAI Commuter).
> It lists each train as `NOMOR KA` (train number) + `RELASI` (origin–destination)
> with per-station times.

## Coverage

| PDF pages | Line(s)            | Reference file(s)                        |
|-----------|--------------------|------------------------------------------|
| 1–4       | Bogor, Nambo       | `bogor-nambo-feb-2026.txt` (+ `-2/-3/-4`)|
| 5–8       | Cikarang / Bekasi  | **not transcribed — see below**          |
| 9–10      | Rangkasbitung      | `rangkasbitung-feb-2026.txt`             |
| 11–12     | Tangerang          | `tangerang-feb-2026.txt`                 |
| 13        | Tanjung Priok      | `tanjungpriok-feb-2026.txt`              |

The **Cikarang/Bekasi loop is intentionally omitted**. Its PDF pages are laid out
on a looping corridor with "Full Racket" coupled services (e.g.
`Ckr-Mri-Kpb - Kpb-Pse-Bks`), so a train's times do **not** fill a contiguous
column range and can't be aligned positionally from the flattened text. The
builder therefore keeps the API-derived trips for `cikarang` and `cikarangpse`
and replaces only the five linear lines above.

## File format

Each data row is `NOMOR_KA  RELASI  <station times in travel order>`; `#` lines
and blanks are ignored. `Ls` marks Gambir (GMR), a non-KRL pass-through that
occupies a column but is skipped. The builder derives each train's line and stop
list from its RELASI + the per-line station-code sequence in
`scripts/build-timetable-pdf.ts` (no column headers needed in the data rows).

The Bogor/Nambo pages are split across four files only because of transcription
size; all four feed the same two candidate lines.

## Rebuild from the PDF

```sh
bun run scripts/build-timetable-pdf.ts
```

Output (current PDF): 780 trips across the five linear lines + 365 kept
Cikarang-loop trips = 1145 total, 0 rows skipped, no empty stations. The builder
validates each row by requiring its time count to match the origin→destination
stop count, and logs any mismatch instead of guessing.

> To go back to the live API instead, run `bun run scripts/build-timetable.ts`.
