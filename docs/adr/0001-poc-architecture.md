# ADR 0001: POC on Power Platform with a C# kernel

Date: 2026-11-02. Status: accepted.

## Context

The client's talent-acquisition team wants to see four cooperating recruitment agents working in Teams. The builders are business users with Power Apps, Dataverse, Copilot Studio and AI Builder in their environment and no Azure subscription. The deliverable is a proof of concept to win confidence, not a production system.

## Decision

- Build on Power Platform: Dataverse for the case file, Power Automate for the agent flows and Adaptive Cards, AI Builder prompts for every model call, one model-driven Power App with custom pages pinned as a Teams tab, and a Copilot Studio agent that only reposts cards and answers questions.
- Keep the rules that make the showcase credible in a small C# Dataverse plugin kernel with three Custom APIs: redaction, screening (quote verification and triage) and state transitions. These are unit-tested and never reimplemented in a flow or a prompt.
- Deliberately leave out everything that does not change what the audience sees: security roles, business units, column security, idempotency ledgers, dead-letter handling, per-agent solutions, automated evals.
- One solution, sixteen tables, five cards, six flows.

## Consequences

- The TA team can build and own all low-code parts; developers own only the kernel.
- A demo user with environment admin rights could edit a status or a locked criterion by hand. The demo script avoids this; phase 2 adds access control with its own ADR.
- Rule-based redaction will miss some personal data that a named-entity model would catch. The recall test over the synthetic set measures this; Azure Document Intelligence and Presidio remain the phase-2 upgrade if recall is too low.
- Everything is tied to one Power Platform environment and its licences; moving to the deployment environment is an export and import of one solution plus a plugin registration.

## Alternatives considered

- Pro-code on Azure Functions and Azure SQL with a custom Teams tab: stronger guarantees, but no Azure subscription and no developers on the TA team.
- Pure low-code with the rules in Power Fx and flow conditions: no kernel to register, but quote verification, triage and transitions would be untestable and easy to break.
