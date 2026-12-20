# Feature Specification: Bilingual Language Switch

**Feature Branch**: `main`

**Created**: 2026-12-20

**Status**: Draft

**Input**: User description: "Please make the application be available in german. German should be the default. There should be a switch between the languages on the top right."

## Clarifications

### Session 2026-12-20

- Q: Should Firlix remember the language choice on each browser/device, synchronize it across devices, or reset to German on every visit? → A: Reset to German on every visit.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Use the application in German by default (Priority: P1)

A store operator opens Firlix without a previously selected language and sees the application in German. They can use the sign-in and inventory workflows with German interface labels and messages.

**Why this priority**: German is the required default language and makes the application immediately usable for its intended German-speaking operator.

**Independent Test**: Start with no saved language choice, open the application, and verify the sign-in screen and each primary inventory view display German interface text, including labels, navigation, validation, and status messages.

**Acceptance Scenarios**:

1. **Given** no language has previously been selected, **When** the operator opens Firlix, **Then** the application displays German as the active language.
2. **Given** German is active, **When** the operator visits sign-in, session, catalog, import, and export views, **Then** all application-generated interface labels and messages on those views are available in German.
3. **Given** German is active, **When** the application displays a validation, error, confirmation, or help message, **Then** the message is shown in German rather than left untranslated in English.

---

### User Story 2 - Switch the interface language (Priority: P1)

The operator can use a language switch in the top-right corner to change between German and English from any application view. The selected language is applied consistently during the current visit while preserving the operator's current work. Each new visit starts in German.

**Why this priority**: Operators need to choose either supported language without losing their place or restarting their work, while German remains the predictable default on each new visit.

**Independent Test**: From the sign-in screen and from an active inventory view, select English and then navigate to another view. Verify the selected language remains active during that visit and current form entries and session context are preserved. End the visit, open Firlix again, and verify German is active.

**Acceptance Scenarios**:

1. **Given** any application view is open, **When** the operator looks at the top-right area, **Then** a clearly labeled German/English language switch is available.
2. **Given** German is active, **When** the operator selects English, **Then** the current view's application-generated interface text changes to English without leaving the view or losing entered form values or active session context.
3. **Given** English is active, **When** the operator selects German, **Then** the current view's application-generated interface text changes to German and the German option is clearly identified as active.
4. **Given** the operator selected English, **When** they navigate to another view during the same visit, **Then** English remains active.
5. **Given** the operator selected English during a previous visit, **When** they open Firlix for a new visit, **Then** German is active.
6. **Given** the operator uses keyboard navigation, **When** they reach the language switch, **Then** they can identify and change the selected language without using a pointer.

---

### Edge Cases

- Each new visit starts in German, regardless of the language selected during a previous visit; a language change remains active only while navigating during the current visit.
- A language is changed while a form contains unsaved values: the values and current view remain intact.
- A language is changed during an active inventory session: the session, scan history, and totals remain unchanged.
- The selected language is changed while a validation or error message is visible: the visible message is displayed in the newly selected language.
- German and English text differ in length: controls and page layouts remain readable without clipped or overlapping text.
- User-entered names, catalog descriptions, and established structured import/export file formats are not rewritten when the interface language changes.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The application MUST provide German and English versions of its application-generated interface text, including navigation, labels, instructions, validation messages, errors, confirmations, status messages, and help text.
- **FR-002**: The application MUST select German when a new visit begins.
- **FR-003**: The application MUST display a clearly labeled German/English language switch in the top-right area on every application view, including sign-in and authenticated views.
- **FR-004**: When the operator selects a language, the application MUST apply it to all application-generated interface text on the current view without requiring the operator to leave that view.
- **FR-005**: Changing the language MUST preserve entered form values, the current view, the active inventory session, and its saved data.
- **FR-006**: The application MUST retain the operator's selected language across navigation within the current visit. A new visit MUST start in German, regardless of the language selected during a previous visit.
- **FR-007**: The language switch MUST identify its choices as “Deutsch” and “English” and communicate which language is currently active.
- **FR-008**: The language switch MUST be usable by keyboard and MUST have an accessible name and selected-state indication.
- **FR-009**: The interface MUST remain readable and usable in both languages across supported screen sizes; translated text MUST NOT be clipped, overlap other content, or hide the language switch.
- **FR-010**: Changing the interface language MUST NOT alter user-entered values, catalog data, session records, or the established structure of import and export files.

### Key Entities *(include if data involved)*

- **Active Language Selection**: The operator's selected interface language, German or English, which remains active during the current visit and resets to German on a new visit.
- **Localized Interface Text**: Application-generated labels and messages presented in the currently selected language.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of application-generated interface text in the sign-in and primary inventory views is available in both German and English, with no untranslated interface text in either language mode.
- **SC-002**: In 100% of test starts for a new visit, the application opens in German.
- **SC-003**: The language switch is present in the top-right area on 100% of sign-in and primary inventory views and lets the operator change language without losing the current view, entered values, or active session.
- **SC-004**: At least 9 out of 10 representative test users can locate the language switch and change languages without assistance within 10 seconds; at least 4 out of 5 rate the language labels as clear.
- **SC-005**: In 100% of test cases where English was selected during a previous visit, opening Firlix for a new visit shows German as the active language.
- **SC-006**: In 100% of test cases where the operator navigates between application views during a visit, the most recently selected language remains active.

## Assumptions

- German and English are the two supported interface languages, consistent with the project constitution; German is the default.
- A language selection applies only during the current visit and remains active across navigation within that visit. It is not retained for a later visit; each new visit starts in German.
- The language switch uses the visible labels “Deutsch” and “English” and is placed consistently in the top-right area, including on narrow screens.
- This feature localizes application interface text. User-entered names, imported catalog content, and established structured import/export file formats remain unchanged.
- The application continues to follow its existing accessible interaction and responsive layout requirements.
