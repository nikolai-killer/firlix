<!--
Sync Impact Report
Version change: 1.1.0 → 1.1.1 (PATCH: removed unavailable ratification-date metadata)
Modified principles: None.
Added principles: None.
Added sections: None.
Removed sections: None.
Removed metadata: Ratified date field; no ratification date was established.
Follow-up TODOs: None.
-->
# Firlix Constitution

## Core Principles

### I. Inventory-Centered Product
Firlix MUST serve inventory work for a toy and book store. Product records and stock workflows
MUST accommodate both books and toys without assumptions that exclude either category.

### II. Inventory Integrity
Inventory operations MUST preserve accurate, consistent stock quantities. Invalid stock changes
MUST be rejected, and accepted changes MUST be reflected in subsequent views of inventory.

### III. Single-Operator Access
Firlix MUST support exactly one configured username/password pair and MUST validate credentials
before granting access. Missing or invalid credential configuration MUST fail closed; incorrect
login attempts MUST be denied. The application MUST NOT introduce additional accounts, roles, or
hard-coded default credentials without amending this constitution.

### IV. Proportionate Verification
Automated tests MUST cover critical inventory behavior, credential validation, and material
regressions. Tests MUST be focused on meaningful behavior; duplicate tests, arbitrary coverage
quotas, and test infrastructure disproportionate to this application MUST be avoided.

### V. Simple Deployment
The application MUST be deployable from the repository root using one Docker Compose configuration
and the documented configuration inputs. Starting the application MUST NOT require manually
assembling or starting its components in a separate sequence.

### VI. German-First Localization
All user-facing application content, including navigation, validation messages, and help text, MUST
be available in German and English. German MUST be the initial language when no explicit language
selection is provided. Localization changes MUST be verified in both languages so users receive a
consistent experience throughout the application.

## Product & Security Constraints

- Authentication configuration MUST be explicit and documented. Secrets MUST NOT be committed to
  the repository or replaced by a production default credential.
- The supported account model is one operator credential pair. Multi-user or role-based access is
  out of scope unless this constitution is amended.
- The root-level Compose deployment instructions MUST state any required environment or persistent
  storage configuration.
- User-facing application content MUST preserve the German and English availability and German
  default required by the German-First Localization principle.

## Development Workflow & Quality Gates

- Changes to inventory behavior MUST include focused automated verification of the affected
  behavior, with additional integration coverage only where component boundaries require it.
- Authentication changes MUST verify both accepted and rejected credential paths.
- Compose or deployment changes MUST be checked for valid configuration and documented startup
  requirements.
- Localization changes MUST verify that affected user-facing content is available in both German
  and English and that German remains the default when no language is selected.
- Reviews MUST check relevant principles and constraints; test coverage MUST be proportionate to the
  behavior and failure impact rather than measured by a fixed percentage.

## Governance

This constitution is the authoritative source for project-wide principles and constraints. Every
proposed amendment MUST include its rationale, affected principles or sections, and any required
migration or follow-up actions. The project owner MUST approve amendments before they are adopted.

Constitution versions use semantic versioning: MAJOR for incompatible governance changes, MINOR for
new principles or materially expanded requirements, and PATCH for clarifications or non-semantic
wording changes. Every adopted amendment MUST update this version and the last-amended date.

Feature specifications, plans, implementation reviews, and deployment reviews MUST check compliance
with applicable principles. Any approved exception MUST document its scope and rationale; an
exception does not change the constitution. Unresolved conflicts MUST be addressed by amending the
constitution before the conflicting requirement is treated as approved.

**Version**: 1.1.1 | **Last Amended**: 2026-12-20
