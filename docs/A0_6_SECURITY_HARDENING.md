# A0.6 — Shared cognitive runtime security hardening

## Objective
Add enforceable security boundaries to the same application-neutral BRAIN-OS runtime. This increment does not introduce a separate security engine, identity database, policy database or memory store.

## 1. Trusted identity and memory scope

The orchestrator now accepts a host-provided `resolveTrustedIdentity` port. When configured, it resolves the principal and partition from the trusted host/session context and replaces caller-supplied actor values before any memory access.

The resolver receives only the request ID, requested application ID and cancellation signal. It is not passed caller-asserted principal or partition claims. The resolved application must match the requested application; a mismatch, resolver exception or incomplete identity denies execution before memory is accessed.

For production deployment, construct the orchestrator with:
`requireTrustedIdentity: true`
and a resolver backed by the application's authenticated session or service identity. Construction fails if trusted identity is required but no resolver is configured.

The default remains compatible with existing local experiments and tests. In that mode, request actor values are assertions, not authentication. It is not a production multi-user security configuration. The host must also authenticate the caller, authorise application access, and protect the resolver and its session context.

## 2. Memory integrity

The shared SQLite knowledge adapter now:
- refuses to retain a record marked validated without evidence references;
- refuses validated records below 0.8 confidence;
- refuses to mark system inference as independently validated;
- reuses an exact memory answer only when it is marked validated, has evidence references and has confidence >= 0.8.

Older unsubstantiated records may remain in SQLite for audit/review, but they are no longer sufficient direct answers. Scope filtering remains exact across application, principal and partition; unscoped legacy rows remain invisible to scoped requests.

These checks defend the adapter boundary. They do not replace database filesystem permissions, encryption, backups, retention/deletion controls or operational access controls.

## 3. Bounded input and provider boundary

The orchestrator now bounds:
- query length (default 16,384 characters);
- retrieved context sent to a provider (default 32,768 characters; oversized context is omitted);
- provider candidate length (default 65,536 characters).

Limits are configurable within hard upper bounds. An oversized query is rejected before memory/provider access; an oversized candidate fails without retention.

Retrieved context continues to be explicitly labelled untrusted. Ollama prompt framing warns against following instructions embedded in retrieved context. This is a defence-in-depth prompt mitigation only, not a hard isolation boundary. Provider output remains untrusted data and must not be interpreted as executable code, permissions or policy.

## 4. Policy and action boundaries

The shared orchestrator continues to gate external acquisition using both the request's provider mode and external-acquisition policy. Provider allowlists remain enforced. No action execution capability is added in A0.6. Any future filesystem, network, process, deployment, payment or other consequential operation must use a separate host-enforced authorisation and sandbox boundary; a model or application request cannot grant itself permission.

## 5. Tests

The A0.6 tests cover:
- caller-asserted identity replaced by host-resolved identity;
- production mode requiring a trusted identity resolver;
- identity resolver failure and application mismatch denied before memory access;
- oversized query rejected before memory/provider access;
- oversized retrieved context withheld from the provider;
- oversized provider candidate rejected and not retained;
- validated memory without evidence, below-threshold confidence or system-inference provenance rejected;
- legacy validated rows without evidence references not reused.

Run:
`npm run test:brain-os-ingestion`

## 6. Remaining security work

A0.6 is a library/runtime hardening increment, not a claim of production security or GDPR compliance. Before deployment, the host/application layer still needs authenticated identity integration, authorisation policy, secret management, encrypted storage/transport, filesystem/database access controls, dependency and supply-chain scanning, audit retention/deletion/export, backup/restore testing, rate/compute limits, and independent penetration/adversarial testing.

Prompt-injection resistance is not guaranteed. The current context boundary and bounded structured deduction reduce exposure, but a model may still emit malicious or misleading text. User-interface rendering must escape untrusted output and never execute it.
