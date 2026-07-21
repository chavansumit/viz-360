# AI provider system

The app currently uses deterministic mock adapters identified by provider and model in every job. UI and domain code depend on capability names—script, breakdown, image, audio, animatic, render—not vendor SDKs.

A real adapter must accept the same selection-aware input snapshot, normalize provider errors, return persisted output assets, and preserve prompt/model/provenance metadata. Long-running work must advance through queued → preparing → generating → processing → completed, with failed and cancelled terminal alternatives.
