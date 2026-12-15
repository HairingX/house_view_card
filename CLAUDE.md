# Conventions for this repository

House View Card, a Home Assistant dashboard card installed through HACS (a *Dashboard* repository). The card's files are in
`dist/`, as HACS takes them; every option is in `docs/configuration.md`, every address of a window in `docs/links.md`.

## Entities come from the YAML, always

- The card's code never names an entity and never finds one by itself: not by the start or end of its id, not by a translation
  key, not by its integration, not by the other entities on its device. Every entity the card uses is written in the YAML; a
  role not given is not shown.
- Device knowledge (which entities a given charger, car or washer has) belongs in the YAML, as examples in the docs. Never as
  defaults in the code.
- `python3 tools/check_no_entity_names.py` must report nothing.
- Values that differ per brand (the states a machine reports, the option that starts it) may have a common default, but can
  always be set in the YAML.

## Tests

The cases run the card in Chromium against a fake Home Assistant and a real house pack. Until this repository has a house of
its own to test with, they live with the owner's house, in a private repository, and run there against this repository's card:
a branch here is tested with that repository's branch of the same name, or its main. Every problem found gets a case that fails
without the fix, written and seen failing before the fix.

This repository's own check (`Check`) runs on every push: no entity named, every module parses, the version is well formed.

## Releasing

- `CARD_VERSION` in `dist/house_view_card.js` is the version. The owner runs the **Release** workflow from the Actions tab, on
  `main`: it tags the commit `v<CARD_VERSION>` and publishes the GitHub release, and refuses a version already released.
  HACS installs `dist/` at the newest release.
- A patch is raised in `CARD_VERSION` without asking; a minor or a major version only with the owner's approval.
- A change to what the configuration means is said in the release notes.

## Conventions

- Documentation, comments and commit messages are in English; labels in the card are in English.
- Comments explain why, never what; no history in comments.
- No private data in tracked files: no real IP addresses, hostnames, serial numbers, email addresses or people's names.
  Examples use made-up names and ids.
