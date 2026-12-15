# Patients & consultations

The nutritionist's daily tool: patients, their consultations with
measurements, nutrition history, internal notes and the home screen. This is
the reference for the Patients & consultations epic (#73). Every ticket of
the epic fills in its own section in the same pull request as the change.

**Status: in progress (#73).** What is built and verified is described per
section; the epic is done when every ticket is closed and this doc matches
what runs in production.

Domain terms and layout: [CLAUDE.md](../CLAUDE.md). Design export §6–§9 and
§13 (2026-11-19) is the visual reference; this doc records the decisions the
implementation adds on top of it.

Non-negotiables for every ticket (from #73): clinic isolation with specs,
Spanish i18n in `apps/web/src/i18n/es.ts`, every new spec component shown at
`/dev/components`, and this doc updated in the same pull request. The
«Próximamente» features are placeholders only — do not build them.

## Patients

### Patient list: search, sort and weight summary (#77)

**Status: implemented.** `GET /api/clinic/patients?q=&sort=` returns
`patientListItemSchema[]`: the patient plus `lastConsultation
{ date, weightKg }`, `currentWeight` and `trendWeightKg` (nulls when there
are no consultations, or fewer than two for the trend).

- **Search is accent-insensitive with `translate()`, not `unaccent`.** The
  filter folds Spanish accents (`áéíóúüñç…`) to base letters on both the
  name (`firstName || ' ' || lastName`) and the query, then `LIKE '%q%'`.
  `translate()` is plain SQL: it needs no `CREATE EXTENSION` (no migration,
  no owner-role step) and behaves identically on PGlite and Neon, so the
  repository specs test the real thing. `%`, `_` and `\` in the query are
  escaped so they match literally. Rejected: `unaccent` + an expression
  index and `pg_trgm` — index-friendly search matters at thousands of rows;
  a per-clinic list is far smaller, and the fold function would need the
  same expression index anyway. Revisit if a clinic's list grows past a few
  thousand patients.
- **The summary comes from correlated subqueries**, not a join: two
  scalar subqueries fetch the two latest non-deleted consultations' weights
  (`::float8` so the driver returns numbers) and one the latest date
  (`::text` so it stays `YYYY-MM-DD`). Soft-deleted consultations never
  count. Sorting repeats no logic: the query wraps the enriched selection
  in a subquery and orders outside it.
- **Default sort is `recent`**: latest consultation first, patients without
  consultations last (`NULLS LAST`), ties broken by last and first name.
  `sort=name` is the plain alphabetical order the list had before.
- **The trend is rounded to two decimals in the mapper** — the difference
  of two `numeric(5,2)` weights leaks float error otherwise
  (`69.5 - 70.05 = -0.5499…`). A trend of `null` (not `0`) means «fewer
  than two consultations», so the UI can tell «no data» apart from «no
  change».
- The response shape changed under the existing web list, which keeps
  working because Zod strips unknown keys; #90 builds the real list on the
  new fields. The default order of the current list screen changes to
  «most recent consultation first», which is the design's order (§8).

### Patient create and edit forms (#78)

**Status: implemented.** `/patients/new` and `/patients/$patientId/edit`,
one `PatientForm` in both modes — the first clinical write flow of the web
app.

- **The date is typed `dd/mm/aaaa` and parsed with `lib/parse.ts`** (never
  by hand, CLAUDE.md §5): a local extension of `createPatientSchema`
  overrides only `birthDate` (text → refined → transformed to
  `YYYY-MM-DD`), so the shared schema stays the single source of the rules
  and the API receives ISO. Refine messages are codes (`invalid`,
  `future`) the form maps to Spanish; the API re-validates the same rules.
- **Sex uses `ChoiceField` (spec 9), extended with an optional `error`
  prop** that renders `FieldError` and wires `aria-invalid` /
  `aria-describedby` on the radio group — the component had no error state
  before.
- **After create, navigate to the profile with a history-state flag**
  (`state: { patientCreated: true }`) that shows the success notice there:
  a flash message with no clinical data, gone on the next navigation.
  After edit the form stays and shows the notice inline; the next change
  clears it (spec 31: it must never say «guardado» over unsaved data).
- **Both mutations invalidate `patientKeys.all`**, which the detail key
  nests under, so the list and any open profile refetch without a manual
  refresh. API failures surface as a `FormAlert` above the form (the same
  pattern as auth), not as field errors.
- **Route structure:** the profile moved from `$patientId.tsx` to
  `$patientId/index.tsx` so `$patientId/edit.tsx` is a sibling leaf, not a
  child — as a child it rendered inside the profile (which has no
  `<Outlet/>`) and ran the profile's loader.
- The «Nuevo paciente» CTA lives on the list header and the «Editar»
  action in the profile's `CardAction`; both are real links styled with
  `buttonVariants` (navigation stays navigation).

### New and edit consultation forms (#79)

**Status: implemented.** `/patients/$patientId/nueva-consulta` and
`/patients/$patientId/consultas/$consultationId/editar`, one
`ConsultationForm` in both modes.

- **Draft state, not React Hook Form.** The ticket's UX is «save disabled
  until valid» with live diffs per keystroke — the same pattern the inline
  record editors (`records-table`, `record-cards`) already use with
  `record-draft.ts`. RHF + `zodResolver` (the #78 pattern) shines with
  per-field errors on submit; here validation is «`readConsultationFormDraft`
  returns null», shown as the `weightRequired` message by the disabled
  button (which the Button spec requires: a disabled button always has a
  nearby explanation). The existing `draftFrom`/`readDraft` stay untouched
  for the inline editors; the form gets its own helpers in the same file
  (`emptyConsultationFormDraft`, `consultationFormDraftFrom`,
  `readConsultationFormDraft`, `readConsultationFormMeasures`), adding
  height (`parseHeightInput`: `162` → 1,62 m) and notes.
- **Live diffs are `diffConsultations` on the partial parses**, computed
  only once the draft has a usable date and weight and never for a date
  before the previous consultation (the util throws on a negative span).
  Rendered with `ChangeText`, so the form's «−2,0 kg» is byte-identical to
  the records table's. Previous values ride the `FormField` `hint` slot
  («Anterior: 70,5 kg»).
- **In edit mode the «previous» is the consultation before the edited
  one** (the list is most-recent-first, so the next index), and the edited
  record comes from the cached list — there is no single-consultation GET;
  an id missing from the list is a 404 page, like a foreign record.
- **Both modes navigate back to the profile** with the flash notice. The
  #78 `patientCreated` history flag became a `notice` union
  (`'patient-created' | 'consultation-saved'`) in `app/router.tsx` — one
  flash slot, mapped to its text in the profile.
- **Writes invalidate `patientKeys.all`**: the consultation keys nest
  under it, and the list's weight summary (#77) and the profile both
  refetch, so the new record shows first without a manual refresh.
- Entry points: «Nueva consulta» in the consultations section header and
  «Editar» on each record card, both real links with `buttonVariants`.

### Patient profile tabs (#81)

**Status: implemented.** The profile is a tabbed route (spec 5):
`/patients/$patientId` is Resumen (default, the consultations list) with
nested siblings `/historia`, `/control-medidas` and `/notas`.

- **`$patientId.tsx` is a layout route with only `<Outlet/>` and a
  validation loader.** It preloads the patient detail and turns 404/400
  into the profile's not-found page, so a deep link to any tab of an
  unknown, foreign or malformed id 404s exactly like the profile always
  did. Form routes (`edit`, `nueva-consulta`) stay plain children of this
  layout: they render outside the profile frame — this is the same
  child-route trap #78 documented, now solved by an actual `<Outlet/>`
  instead of demoting the profile to `index.tsx`.
- **The shared frame (`PatientShell`) wraps only the four tabs**: back
  link, flash notice, patient card and the tab bar around the tab's own
  content. The active tab is a prop of the route rendering it, never
  derived from the URL by hand — deep-linking and tab clicks are the same
  code path, and the tab bar (`SectionTabs`, spec 5) navigates on change.
- **Not-yet-wired tabs land with `ComingSoonCard` (spec 35)**, not blank
  screens: Historia (#87), Control de medidas (#83) and Notas (#84) each
  say what arrives and when. Resumen renders the existing consultation
  list, now without its patient loader — the layout owns patient
  validation, the index route only adds `consultationsQueryOptions`.
- Pacientes stays `aria-current` in the navigation on every tab for free:
  the nav links match by route prefix, and the tabs are nested paths.

### Summary tab (#82)

**Status: implemented.** Resumen is now the §9.2 snapshot: initial/current
weight cards, total change with its percentage, the weight chart, the
latest consultation and the (future) diagnosis chips.

- **The math lives in `@nutri/utils`** (`summarizeWeightEvolution`,
  `toWeightChartPoints`): pure functions over the consultation list the
  API returns newest-first, so the portal and any later screen reuse the
  same numbers. The percentage is against the initial weight, rounded to
  one decimal; each point's BMI is `null` when that consultation has no
  height.
- **`formatPercentChange` joins `lib/format`** — components never
  assemble `%` by hand.
- **The consultation list stays below the snapshot for now.** It is the
  only entry point to edit a past consultation until Control de medidas
  (#83) ships the same per-record edit links; removing it earlier would
  break that flow.
- **Diagnoses come from the nutrition history (#88).** `DiagnosesCard`
  shows «Clínico» and «Nutricional» rows with the history's free text and
  renders nothing until one is written. Below them sits the portal access
  card (#92, `PortalAccessCard`, see [portal.md](portal.md)), also shown
  under the empty state: inviting does not need a consultation.
- **No consultations → designed empty state** with a «Nueva consulta»
  action; the chart falls back to `SinglePoint` with one consultation.
- Reminder for specs: web tests resolve `@nutri/utils` from its built
  `dist`, so adding an export requires `pnpm nx build utils` before
  `vitest` sees it (same for `schemas`).
- **Measurements card (#116).** «Medidas · cambio desde el …» sits below
  the latest consultation, as in the design board `Propuesta-116-medidas`.
  - `summarizeMeasureChanges` (`@nutri/utils`, next to
    `toMeasureChartPoints`) compares, per measurement, the first and the
    latest consultation that recorded it. The header date is the earliest
    of those baselines; a measurement that started later says «· desde el
    …» on its row.
  - A measurement recorded once shows «Solo una medición: …» and «Falta
    una medición para comparar» (a «—» value on desktop); one never
    recorded is left out, and with no measurement at all the card does not
    render.
  - Phones list rows with a signed badge («−7 cm», green down / amber up,
    as designed, not the «Bajó …» wording of `TrendBadge`); from `md` up
    the four values are `StatCard` `mini` cells.

### Full patient list (#90)

**Status: implemented.** `/patients` is the §8 list: count, search, cards
on phones and a table on desktop, both built from the #77 summary.

- **Search runs on the server, not over the cached list.** The input is
  debounced 300 ms (`useDebouncedValue` in `lib/`, reusable by the home
  search of #86) and sends `q=`, so the accent-insensitive rule lives in
  one place (#77) and the web never filters clinical data it was not asked
  for. Each `q` has its own cache key (`patientKeys.list(q)`, nested under
  `patientKeys.all`, so every patient write still refreshes it); while a
  search is in flight the previous result stays on screen
  (`keepPreviousData`) instead of a loading state.
- **The search term is component state, not a URL parameter.** Coming
  back from a profile shows the whole list again. Putting `q` in the URL
  is cheap to add later if nutritionists ask to keep their search.
- **The order is the API's** (most recent consultation first, #77); the
  list never sorts client-side. The header says so
  («7 pacientes · ordenados por última consulta»); during a search it
  becomes «N resultados para «q»» and is announced (`aria-live`).
- **Cards and table come from the catalog** (`PatientRow` variant `list`,
  `PatientTable`, spec 22). Both are rendered and CSS switches them at the
  layout breakpoint (`md`, the same as the sidebar), so there is no
  JavaScript media query to keep in sync. The table's patient name became
  a link as in the design, next to «Ver ficha»: both are real links, so
  every row is reachable by keyboard.
- **A trend of `null` shows no chip on cards and «—» in the table**: fewer
  than two consultations is «no data», never «Sin cambio» (#77).
- **Empty states:** no patients and no matches both use `EmptyState`
  (spec 34) with the «Nuevo paciente» link; the header keeps its own CTA
  (an icon button on phones, a large button on desktop).
- **The list query's response shape is the #77 item**, so specs that stub
  `GET /api/clinic/patients` (auth routing, sign-out) return list items
  and wait with `findAllByText`: the name renders once per layout.

### Control de medidas tab (#83)

**Status: implemented.** `/patients/$patientId/control-medidas` charts
weight and the four measurements and lists every consultation with its
change against the one before (§9.5).

- **Two chart layouts, as designed.** Phones chart one measurement at a
  time, picked with `FilterChips` (spec 10), weight first; from `md` up the
  tab charts weight (`lg`) and the four measurements (`md`, two columns) at
  once. The chart order is the design's (weight, waist, hip, arm, leg) and
  differs on purpose from the records table's column order (weight, BMI,
  arm, waist, leg, hip), which also follows the design.
- **Series come from `toMeasureChartPoints` in `@nutri/utils`**, oldest
  first, skipping consultations that did not record that measurement. A
  measurement never recorded shows a designed `EmptyState` instead of an
  empty chart; one value falls back to the chart's single-point state.
  #116 reuses the helper for the summary's measurements card.
- **Records reuse the catalog components** (`RecordsTable` from `md`,
  `RecordCards` + `TotalChangeCard` on phones), paged three at a time like
  the design («Mostrando 1–3 de 4 consultas»). Page changes never touch the
  totals: «Cambio total» always spans every consultation.
- **«Editar» opens the consultation form (#79)** instead of the inline
  correction the catalog demoes. The record components gained an optional
  `editAction` prop that renders the action (here a `Link`); without it they
  keep the inline correction, which only `/dev/components` uses now.
- **«Nueva consulta»**: full-width at the bottom on phones, as designed; on
  wider screens it sits in the «Registros» header, because the patient
  frame (`PatientShell`, #81) owns the header the design puts it in and is
  shared by the four tabs.
- **Resumen keeps its consultation list for now.** #82 kept it until this
  tab shipped per-record edit links; it still stays because it is the only
  place that shows the notes of past consultations. Removing it needs a
  home for those notes first.

### Archiving a patient (#130)

**Status: implemented** (API and web). Product decision: the owner's comment
on #130 (2026-12-10). Design boards: `Archivar-*`, `Ficha-archivada-*`,
`Archivados-*` and `Restaurar-*`.

Archiving hides a patient from everyday use without deleting anything, and
it can be undone. It is not a delete: `deleted_at` stays for real soft
deletes, and no endpoint sets it on a patient.

**Endpoints** (staff, `@ClinicAccess()`):

| Method | Path                                            | Answer                                                    |
| ------ | ----------------------------------------------- | --------------------------------------------------------- |
| POST   | `/api/clinic/patients/:patientId/archive`       | 200, the patient with `archivedAt` set                    |
| POST   | `/api/clinic/patients/:patientId/restore`       | 200, the patient with `archivedAt: null`                  |
| GET    | `/api/clinic/patients?status=archived&q=&sort=` | the «Archivados» list (same item shape and search as #77) |

- **`archivedAt` is on every patient response** (`patientSchema`, ISO or
  `null`), so the profile can show «Archivado» and «Restaurar» from the data
  it already loads.
- **Both actions return the patient** (not 204), so the web can update the
  profile cache from the answer instead of refetching.
- **Idempotent.** Archiving an archived patient answers 200 and keeps the
  first `archivedAt`; restoring an active patient answers 200 and changes
  nothing. A double click or a retried request never fails. Rejected: 409
  on a repeat — the end state is what the caller asked for either way.
- **`updated_at` keeps its value**, as with `last_viewed_at` (#85):
  archiving is a state of the record, not an edit of the patient's data.
  `archived_at` itself says when it happened. Nobody records who archived
  (no `archived_by`); add it with an audit need.
- **Owner and nutritionist only** (the portal-access rule D9,
  [portal.md](portal.md)); an assistant gets 403. The role is checked
  before anything about the patient, so a 403 reveals nothing about it.
  Assistants still read `archivedAt` and the archived list. _(Assumed in the
  decision; confirm or change.)_
- **Another clinic's, a missing or a soft-deleted patient → 404**, the same
  answer as for any unknown id; nothing is written.
- The list query gained `status` (`active` by default, or `archived`); the
  `q` search and the `sort` options work the same in both.

**Hidden while archived:** the patient list and its search (#77/#90),
Inicio (today's consultations, «Vistos recientemente» and `patientCount`,
#85) and the portal (below). Each query filters `archived_at IS NULL`
next to `deleted_at IS NULL` in the repository that owns the table.

**Still reachable while archived:** `GET /api/clinic/patients/:id` and every
tab (consultations, Control de medidas, notes, nutrition history, portal
access list), so a deep link opens the profile in its archived state, from
which it can be restored. Related records are untouched: they disappear
with the patient and come back on restore.

**Writes while archived are allowed.** Editing the patient
(`PATCH /patients/:id`), consultations, notes and the history keep working;
nothing in the data model makes them unsafe, and blocking them would only
add 409s to handle. The web does not offer them: the design makes the
archived profile read-only (below). Portal invitations are the exception,
refused by the API too.

**Portal** (decided in #130; see [portal.md](portal.md)):

- While archived, the portal treats the patient as missing: the profile
  leaves `/api/portal/me` and `/api/auth/me` (`patientAccess`), and its
  portal routes answer like any patient the user cannot see (404, or 403
  when it was the user's only profile). A user left with no profile gets
  `portalAccessEnded: true` and sees «Sin acceso».
- **Grants are not revoked**: restoring brings the profile back without a
  new invitation. The clinic still lists the patient's grants.
- A pending invitation of an archived patient reads as `invalid` (lookup
  and acceptance answer `INVITATION_INVALID`, the same as a cancelled
  link). The invitation row is not cancelled, so after a restore the same
  link works again until it expires.
- Creating or resending an invitation for an archived patient answers
  **409 `PATIENT_ARCHIVED`** (new shared error code) before anything is
  written; restore the patient first. Reading and cancelling the pending
  invitation still work.

**Storage:** nullable `patients.archived_at` (`timestamptz`), migration
`0007_patient_archived_at`; no index (every query already filters by
`clinic_id`, which is indexed). The seed adds Rosa Villalobos, an archived
patient of the first clinic with two old consultations, so the «Archivados»
view has data.

**Specs:** repository on PGlite (archive keeps the first time and
`updated_at`, restore, list/search by status, recent and count exclusion,
foreign and deleted patients untouched), service (roles, 404, mapping),
portal (grants hidden and back on restore, invitation lookup, create and
resend refused, acceptance refused) and HTTP (`app.module.spec`: the whole
flow, another clinic's patient answers exactly like a missing one and is
not written, assistants 403, CSRF).

**Web:**

- **«Más acciones» (`ActionMenu`) replaces the «Editar» button** of the
  profile card and holds «Editar datos del paciente» and «Archivar
  paciente»: a menu from `md`, a bottom sheet on phones. Assistants only get
  the first one. The rule is `canManagePatients` (`features/auth/clinic-role.ts`),
  shared with the portal access card.
- **Archiving asks first (`ConfirmDialog` with `tone="primary"`)** because it
  can be undone; red stays for what cannot. The line about the portal shows
  only when somebody has access.
- **Then the user lands on the list with a `FloatingNotice`** and a
  «Restaurar» that works as undo, without a second confirmation. The history
  entry stores only `archivedPatientId`: the browser keeps it after sign-out,
  so it must never carry a name. The notice is sticky at the end of the
  column rather than fixed, so it never covers the last row.
- **An archived profile is only to read.** The banner says since when and
  offers «Restaurar» (assistants read who can). No tab shows an edit, a new
  consultation, a note form or a portal action (`useIsPatientArchived`), and
  Historia nutricional shows its answers as text (`HistoryReadOnly`) instead
  of disabled fields. A link to one of the forms redirects to the profile
  (`requireActivePatient`).
- **«Acceso al portal» reads «En pausa»** and says that access comes back on
  restore. A pending invitation says its link does not work meanwhile.
- **`/patients/archivados`** is linked below the patient list with its count,
  which comes from the same query the view uses. Restoring there asks first
  and stays on the view, so several patients can be restored in a row.
- **Caches** (`features/patients/archive.ts`): the two lists have separate
  keys (`patientKeys.lists(status)`). The answer of the API is applied first
  (the patient leaves their list, the profile gets `archivedAt`), then
  `invalidateConsultationViews` refetches every view of patients, Inicio and
  the portal. Without the first step the patient would flash in the list.

## Nutrition history

### Nutrition history data (#87)

**Status: implemented (API).** One editable history per patient (§9.3), no
versions: the design calls it «formulario editable». #88 builds the form.

**Endpoints** (staff, `@ClinicAccess()`, 404 for another clinic's patient):

| Method | Path                                      | Answer                                                       |
| ------ | ----------------------------------------- | ------------------------------------------------------------ |
| GET    | `/api/clinic/patients/:patientId/history` | `{ history: NutritionHistory \| null }` (null before saving) |
| PUT    | `/api/clinic/patients/:patientId/history` | the saved `NutritionHistory`; creates or replaces it         |

- **`GET` wraps the history** so «no history yet» (`history: null`, 200) is
  never confused with a missing or foreign patient (404).
- **`PUT` replaces the whole history.** A field left out is cleared, like
  the form that always sends every field. Fields: `historyDate` (required,
  not after the clinic's today, not before the birth date), initial `weightKg` and
  `heightM` (optional, same limits as a consultation), `guide` («Guía»),
  `clinicalDiagnosis`, `nutritionalDiagnosis`, `antecedents`,
  `otherPathologies` (up to 30, trimmed, unique ignoring case) and
  `observations`.
- **BMI is not stored**: compute it from `weightKg` and `heightM` with
  `@nutri/utils`, and read it with the minor note (`bmi.minor`) for patients
  under 18.
- **Personal data stays on the patient.** Name, address, phone, birth date
  and sex in the design's «Datos personales» card are the patient's fields
  (`PATCH /api/clinic/patients/:id`, #78); the history does not copy them.

**Antecedents (shared catalog).**

- **Keys** live in `antecedentKeySchema` (`@nutri/schemas`), in the form's
  order: `hypertension` (HTA), `heartDisease`, `cholesterol`, `diabetes`,
  `stress`, `triglycerides`, `insomnia`, `headache`, `allergies`,
  `constipation`, `fluidRetention`, `lowBackPain`, `menstruation`,
  `menopause`, `anxiety`, `gastritis`, `circulationProblems`. Labels are UI
  text and belong in `es.ts` (#88).
- **Answers are tri-state**: `yes`, `no` or `unanswered` (the form's second
  tap). The table stores only `yes`/`no` in a jsonb map; a missing key is
  unanswered. The response lists **every applicable key**, `unanswered`
  included, so the form needs no defaults of its own.
- **Conditional antecedents** (`ANTECEDENT_CONDITIONS` and
  `applicableAntecedents` in `@nutri/utils`, shared by API and form), judged
  by sex and age **on the history date**:
  - `menstruation`: women from 9 years (earliest usual menarche).
  - `menopause`: women from 40 years. The design's 33-year-old Laura does
    not see it.

  These ages are a product decision of this ticket; changing them is a
  one-line change in `ANTECEDENT_CONDITIONS`.

- **Non-applicable keys on `PUT`**: `yes`/`no` is **rejected** with 400
  `VALIDATION_ERROR` and `details[].path` `antecedents.<key>`, so a form
  bug or a stale form surfaces instead of storing an answer nobody sees.
  `unanswered` is accepted and dropped, so a client may send every key it
  knows.
- **Answers that stop applying** (e.g. the patient's sex is corrected later)
  stay in the row but leave the response; the next save drops them.

**Storage** (`nutrition_histories`, migration `0004_nutrition_histories`):
composite foreign key `(patient_id, clinic_id)` named
`nutrition_histories_patient_clinic_fk` (the generated name passes
Postgres's 63-byte limit), soft delete, and a partial unique index on
`patient_id WHERE deleted_at IS NULL`. The `PUT` is one
`INSERT … ON CONFLICT DO UPDATE` on that index, so two concurrent saves
cannot create two histories; a soft-deleted history is kept and a new one
starts on the next save. The update only touches a row of the caller's
clinic (`setWhere`).

**Isolation specs**: repository (read, insert and overwrite across clinics),
service (404 propagates before any write) and HTTP (`app.module.spec`:
another clinic's history answers 404 on `GET` and `PUT`, nothing is
written, and no `clinicId`/`deletedAt` leaves the API).

**For #88 and the summary:** the seed gives the first patient a history.
The summary shows `clinicalDiagnosis` and
`nutritionalDiagnosis` as written (#88, «Nutrition history form»).

### Nutrition history form (#88)

**Status: implemented.** `/patients/$patientId/historia` is the §9.3 form
(boards `Historia-Laura-movil` and `-escritorio`). Saving `PUT`s the whole
history and stays on the tab with «Historia nutricional guardada.».

- **React Hook Form + `zodResolver`** over `historyFormSchema(patient)`
  (`features/nutrition-history/history-form-schema.ts`), which extends the
  shared `upsertNutritionHistorySchema`: date, weight and height arrive as
  typed text (`lib/parse`) and leave as API values; the date must be
  readable, not future and not before the birth date.
- **Personal data is not editable here.** The design repeats name,
  address, phone, birth date and sex as inputs, but they are the patient's
  fields: the form shows the age on the history date (computed) and the
  sex, and a line points to «Más acciones» in the profile (#78, #130). The patient
  frame above the tabs already shows the rest.
- **Antecedents** list only the keys that apply on the typed history date
  (`visibleAntecedents`, reusing `applicableAntecedents`), with the
  «X respondidos · Y sin responder» counter and the note «No se muestra
  «Menopausia»…» for hidden ones. The body sends only `yes`/`no` answers of
  applicable keys (`answersToSend`), so an answer left behind by a date
  change never reaches the API, which would reject it.
- **Other pathologies**: «Agregar otra patología» opens a name field;
  blank, repeated (ignoring case, like the API) or over 30 is refused in
  Spanish before saving; each row has «Quitar».
- **BMI** is live from weight and height (`BmiResult`), with the minor note
  judged on the history date.
- **Save button**: in the header and at the end on wider screens, the
  sticky `SaveBar` on phones (spec 36), as designed.
- **Summary diagnoses**: the design shows clinical diagnoses as chips,
  but the history stores free text («Estreñimiento y ansiedad.»), and
  splitting it would guess. `DiagnosesCard` shows each diagnosis as
  written; chips need a structured field first.
- `FormField` gained an optional `id`, so `<output for>` (age, BMI) can
  point at the fields it is computed from.

## Notes

### Internal patient notes (#80)

**Status: implemented (API + table).** `GET`/`POST`
`/api/clinic/patients/:patientId/notes` and `DELETE .../notes/:noteId`.
The web tab shipped with #84.

- **Notes are nutritionist-only.** They live under `/api/clinic` like the
  rest of the staff API and are never exposed to the portal — the portal
  reads through its own read-only endpoints, which do not include them.
- **Own module (`modules/notes`), not inside patients.** One Nest module
  per domain (CLAUDE.md §5); notes will grow (the #84 tab), and the module
  mirrors consultations: controller → service → repository, patient
  existence asserted through `PatientsService`, 404 identical for missing,
  foreign and soft-deleted records.
- **Table `patient_notes`** with the same composite foreign key as
  consultations (`(patient_id, clinic_id) → patients(id, clinic_id)`, so a
  note's patient must belong to its clinic) and soft delete.
  `created_by → users` is stored for audit but **not exposed by the API
  yet**: a bare user uuid means nothing to the UI, and the design's notes
  screen does not show an author; when one is wanted, the response gains a
  display name through a join, not the raw id.
- **Body rules in the shared schema:** trimmed, 1–2000 characters
  (`NOTE_BODY_MAX_LENGTH`, exported for the #84 form).
- The seed truncates `patient_notes` (its FK to `patients` requires it)
  and leaves two fictional notes on the first patient for local dev.

### Notes tab (#84)

**Status: implemented.** `/patients/$patientId/notas` renders the notes:
create form on top, most recent first below, delete behind a
confirmation.

- **`NotesTab` re-renders the API order, never sorts client-side**: the
  list comes back most-recent-first and the web only draws it, so «create
  → appears on top» holds by construction (the mutation invalidates
  `noteKeys.byPatient` and the refetch returns the new order).
- **The form extends `createNoteSchema` with error codes**, the
  patient-form pattern: `required` / `too-long` map to Spanish in the
  component. Saving uses `mutate` (not `mutateAsync`), so a failed save
  stays in `createNote.isError` and cannot reject out of the submit
  handler; the success notice hides on the next edit (spec 31).
- **Delete asks through `ConfirmDialog`**, a new generic dialog over Base
  UI (shown at `/dev/components`); cancel never calls the API. There is
  no undo: notes are soft-deleted server-side, but nothing restores them
  yet, so the copy says the note stops appearing rather than promising
  irreversibility it cannot enforce.
- **`apiClient` gained `delete`** (204-without-body), mirroring
  `postEmpty`.
- Dates come from `formatDate(note.createdAt)` — never formatted by hand.
  The note text never reaches the portal: the tab lives under `/api/clinic`
  routes, and the portal API has no notes endpoint (#80).

## Consultations

### Editing and deleting a consultation (#76)

**Status: implemented.** `PATCH` and `DELETE` on
`/api/clinic/patients/:patientId/consultations/:consultationId`.

- **Editing replaces the editable fields with the same validations as
  create** (`updateConsultationSchema` in `@nutri/schemas`, an alias of
  `createConsultationSchema`): date not after the clinic's today (#131; the
  form says so under the field and keeps saving disabled), weight required and
  within bounds, optional measurements, notes up to 2000 characters. Weight
  staying required keeps «at least one measurement» structural — a
  corrected consultation can never end up with no measurement. Rejected: a
  partial patch like `updatePatientSchema` — the correction form (#79)
  submits the whole record anyway, and the full shape keeps the invariant
  without an extra refine.
- **Soft delete only:** `DELETE` sets `deleted_at` to the service clock time
  (clinical records are never physically deleted, CLAUDE.md §6). The row
  disappears from the list; further `PATCH`/`DELETE` answer 404.
- **A consultation from another clinic behaves exactly like a missing one:**
  the repository filters by `clinicId`, `patientId`, `id` and
  `deleted_at IS NULL` on both writes, and the service maps «no row» to 404. Probed ids reveal nothing.
- Repository methods accept an optional `tx` like the other repositories,
  for the day a write spans modules.

### Deleting a consultation from the web (#129)

**Status: implemented.** The edit form
(`/patients/$patientId/consultas/$consultationId/editar`) ends with
«Eliminar consulta», a `danger` button below a divider, apart from «Guardar
consulta» so it is never hit by mistake. The new-consultation form has no
such button.

- **Confirmation names the date** through `ConfirmDialog`: «¿Eliminar la
  consulta del 02/06/2026?», with what changes («Dejará de aparecer en la
  ficha, en Control de medidas y en Inicio, y la evolución del peso se
  calculará sin ella»). Cancel closes the dialog and sends nothing.
- **No «Deshacer».** The API soft-deletes (#76) but has no restore
  endpoint, so an `UndoNotice` would promise something the app cannot do.
  As with notes (#84), the copy says the consultation stops appearing
  rather than claiming it is gone forever. If a restore endpoint ever
  ships, the undo can follow it.
- **One invalidation for every write.** `invalidateConsultationViews`
  (`features/consultations/api.ts`) invalidates `patientKeys.all` (list
  trend, profile, Resumen, Control de medidas: the consultation keys nest
  under it), `homeKeys.all` (Inicio's «Consultas de hoy») and
  `portalKeys.all` (the same account may also use the portal as a
  guardian). Create and edit now use it too; before #129 they left Inicio
  stale until its 30 s `staleTime` ran out.
- **Navigate after the refetch.** The mutation resolves once the active
  queries refetched, then the form navigates to the profile with the
  `consultation-deleted` flash notice («Consulta eliminada»), so the
  profile never shows the deleted record for a moment. Meanwhile the edit
  route keeps the consultation it opened with (a `useState` snapshot, keyed
  by `consultationId`): the refetched list no longer has it, and the form
  must keep rendering until the navigation.
- **A failed delete** closes the dialog and shows a `FormAlert` right above
  the button («No pudimos eliminar la consulta. Inténtalo de nuevo.»); the
  form and its unsaved edits stay.

### Consultation hour and type (#118)

**Status: implemented.** Decided on 2026-12-10 (comment on #118): an optional
stored hour, and a type that is derived, never stored.

- **`consultations.time`** (migration `0009_consultation_time`) is a nullable
  `time` without time zone: the clinic-local hour somebody wrote down, like
  `date` next to it. The API speaks `HH:MM` (`timeOfDaySchema`); Postgres
  returns seconds and the mapper cuts them. Optional on create and update;
  since `PATCH` replaces every field (#76), a client that omits it clears it,
  so the edit form always sends it. Consultations from before #118 have none.
- **`type`** is `first` («Primera consulta») for the patient's oldest
  non-deleted consultation and `follow_up` («Control») for the rest. It is
  computed on every read and in the answer of a create or update; a `type`
  sent by a client is ignored. Deleting or re-dating a consultation can move
  «first» to another one, with nothing to migrate. «Seguimiento online» was
  left out: it would need a stored type.
- **One order, everywhere:** date, hour, `created_at`, id, in
  `consultationOrder` (`apps/api/src/database/consultation-order.ts`). The
  list, the weights of the patient list, «previous», «first» and today's list
  all use it; never write that order by hand. The web compares with
  `comesAfter` (`record-draft.ts`).
- **A consultation without an hour counts as the last of its day.** It has to
  go somewhere, and this is where the design puts it in Inicio («al final de
  la lista»). Consequence: after a 15:00 visit and an older one saved without
  an hour on the same day, the one without an hour is the latest. Adding its
  hour fixes it.
- **Pre-filled with «now» in the clinic's zone** (`momentIn`, over
  `timeOfDayIn` in `@nutri/utils`), never the device's. It is only true for
  today, so while the user has not typed an hour it follows the date: another
  date empties it, and «Hoy» offers the hour of that click. A typed or
  cleared hour is never touched again.
- **Typing it:** `parseTimeInput` accepts `09:15`, `9:15`, `0915` and `915`,
  because a phone's numeric keypad has no colon; leaving the field shows how
  it was read. An unreadable hour blocks saving and is explained on leaving
  the field.
- **No «not in the future» rule for the hour**: the rule stays on the date.
- **The live diff hides** when the typed date and hour come before the
  previous consultation, as it already did for an earlier date.
- **The form has no type selector**, although the proposal board drew one:
  the decision made it derived.
- **The portal does not show the hour or the type.** Its responses are
  unchanged (allowlist in `portalConsultationSchema`); only its order follows
  the hour.
- The profile's consultation cards show «09:15 · Control» under the date.
  Control de medidas keeps its own tags («Última consulta», «Consulta 2 de
  4»), and its oldest row already said «Primera consulta».
- The seed gives an hour to the latest visit of the first four patients.

## Navigation

### Coming soon screen (#89)

**Status: implemented.** `/proximamente` (staff layout, so signed-out
callers never reach it) shows the four future features as `ComingSoonCard`s
(spec 35) under a «Próximamente» heading, matching design §13. The features
themselves are not built.

- **One list drives the menu and the screen.** `comingSoonItems` in
  `nav-items.ts` gained a `feature` key into `t.comingSoon.features`; the
  sidebar's disabled entries, the screen's cards and the catalog all map
  over it, so the order and icons cannot drift apart.
- **The sidebar keeps the four disabled entries** under the heading, as the
  design's desktop sidebar does: they are the roadmap list, not buttons.
  Only the «Próximamente» heading is a link (`comingSoonTo`, passed by the
  `_clinic` layout); it takes the active style (`primary-soft`) on the
  screen and is now `min-h-touch` tall, since it became a control.
- **The phone bar's third cell got its route** (`/proximamente`), so both
  navigations reach the screen and mark it `aria-current="page"` there.
- **Nothing on the screen is actionable.** The cards are articles with a
  «Próximamente» badge; there are no buttons or links that do nothing
  (spec covered).

## Home

### Home data (#85)

**Status: implemented (API).** `GET /api/clinic/home` returns
`homeSchema`: `date` (the clinic's «today»), `todayConsultations`,
`todayCount`, `recentPatients` and `patientCount`. `POST
/api/clinic/patients/:patientId/views` (204) records that a profile was
opened. The screen itself is #86.

- **«Today» is the calendar date in the clinic's time zone** (#131), so the
  list changes day at the clinic's midnight, not at UTC's. The response
  carries `date`, and the screen shows the same day the server used instead
  of computing its own. Reasons and rules:
  [Time zones and calendar dates](architecture.md#time-zones-and-calendar-dates).
- **Recently viewed = `patients.last_viewed_at`** (decided 2026-11-20; an
  events/audit table is a later expansion, explicitly out of scope). The
  list is the latest `RECENT_PATIENTS_LIMIT` (4, the design's count)
  patients with a view, newest first, each with the date of their latest
  non-deleted consultation. Patients never opened are not listed.
- **A view is recorded by a `POST`, not by `GET /patients/:id`.** The
  ticket said «set on getById», but CLAUDE.md §6 says a safe method never
  changes state (`CsrfGuard` lets `GET` through unchecked), and the router
  prefetches that `GET` when the pointer hovers a link
  (`defaultPreload: 'intent'`), which is not a visit. The web sends it from
  the profile layout since #86 (see «Home screen» below). The stamp keeps
  `updated_at` unchanged: a view is not an edit of the patient's data.
- **Today's consultations come by hour**, then those without one in
  registration order (see «Consultation hour and type»). Each carries the
  weight change against the same patient's previous non-deleted consultation
  in that same order: a
  second consultation on the same day compares with the first one. A first
  consultation has `weightChangeKg: null`, not `0`, so the screen can tell
  «first visit» from «no change». The change is rounded to two decimals in
  the mapper (same float-leak reason as the list's trend, #77).
  Consultations of soft-deleted patients do not count.
- **Hour and type** came with #118: each consultation of the day carries
  `time` (or null) and the derived `type`.
- **Own module (`modules/home`), no repository.** It owns no data: the
  service reads through `PatientsService` and `ConsultationsService`, as
  cross-module access must (CLAUDE.md §5). The queries live in the
  repositories that own each table, scoped by `clinicId` with
  `deleted_at IS NULL`; the HTTP spec proves a second clinic's patients,
  views and consultations never reach the payload.
- `patientCount` feeds «Ver todos los pacientes (N)» on desktop.
- The seed marks four patients as recently viewed, an hour apart, so the
  home has data locally; there are no consultations dated today in the
  seed (its latest visit is three days back).

### Home screen (#86)

**Status: implemented.** `/inicio` is the staff start screen (§7): signing
in, `/` and the «Inicio» nav item all land there (`homePath()` returns
`/inicio` for staff). Its loader fills `homeQueryOptions()`.

- **The date is the API's `date`**, not the browser's: the heading
  («Hoy · 04/10/2026») and «Consultas de hoy» come from the same answer, so
  they never disagree around midnight. The greeting («Buenos días», «Buenas
  tardes» from 12:00, «Buenas noches» from 19:00 until 05:00) follows the
  device's hour (`features/home/greeting.ts`), which only changes words.
- **Search reuses the list's server search** (`patientListQueryOptions(q)`,
  #77/#90) with the same 300 ms debounce. Results appear under the field as
  `PatientRow` `search` rows linking to each profile; no match shows the
  designed empty state with «Nuevo paciente». The query is not kept in the
  URL, like the patient list.
- **Sections:** «Consultas de hoy» (count, then «58,4 kg · subió 1,3 kg»
  per consultation; a first consultation shows only the weight) and
  «Vistos recientemente» (avatar, age, last consultation) plus «Ver todos
  los pacientes (N)». Both have designed empty states, never a blank
  section. Phones stack one card per row; from `md` each section is a card
  whose rows are divided by lines, two columns side by side, as designed.
  The rows are the catalog's `PatientRow` (`today`, `recent`), restyled on
  desktop by class, so no new spec component was needed.
- **Hour and type** (#118): «09:15», then «27 años · Control». A list where
  only some have an hour shows «—» for the rest, and one where none has an
  hour has no hour column. The weight sits under the name, and at the end of
  the row from `xl`.
- **Not built, on purpose:** the phone's top bar with the brand: no other
  staff screen has one, and the bottom bar already names the section.
- **Recording views:** the `$patientId` layout calls
  `useRecordPatientView`, which posts `.../views` once per visit to a
  patient's area: moving between tabs and forms of the same patient keeps
  the layout mounted and posts nothing more, and a ref absorbs Strict
  Mode's second effect run. It runs from an effect, never a loader, so
  hover preloads are not visits. A failed post is swallowed (the list just
  misses that visit); a successful one invalidates the home query.
- `PatientSummary.lastConsultation.weightKg` became nullable so
  «Vistos recientemente», which only has a date, reuses the row without a
  fake weight.
