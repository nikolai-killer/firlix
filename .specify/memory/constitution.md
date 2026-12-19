<!--
Sync Impact Report
Version change: unversioned scaffold → 1.0.0 (initial constitution)
Modified principles:
- PRINCIPLE_1_NAME placeholder → I. Inventory-Centered Product
- PRINCIPLE_2_NAME placeholder → II. Inventory Integrity
- PRINCIPLE_3_NAME placeholder → III. Single-Operator Access
- PRINCIPLE_4_NAME placeholder → IV. Proportionate Verification
- PRINCIPLE_5_NAME placeholder → V. Simple Deployment
Added sections: Product & Security Constraints; Development Workflow & Quality Gates.
Removed sections: None.
Follow-up TODOs: Confirm the original ratification date (TODO(RATIFICATION_DATE)).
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

## Product & Security Constraints

- Authentication configuration MUST be explicit and documented. Secrets MUST NOT be committed to
  the repository or replaced by a production default credential.
- The supported account model is one operator credential pair. Multi-user or role-based access is
  out of scope unless this constitution is amended.
- The root-level Compose deployment instructions MUST state any required environment or persistent
  storage configuration.

## Development Workflow & Quality Gates

- Changes to inventory behavior MUST include focused automated verification of the affected
  behavior, with additional integration coverage only where component boundaries require it.
- Authentication changes MUST verify both accepted and rejected credential paths.
- Compose or deployment changes MUST be checked for valid configuration and documented startup
  requirements.
- Reviews MUST check relevant principles and constraints; test coverage MUST be proportionate to
  the behavior and failure impact rather than measured by a fixed percentage.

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

**Version**: 1.0.0 | **Ratified**: TODO(RATIFICATION_DATE): confirm original adoption date | **Last Amended**: 2026-12-18
